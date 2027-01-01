import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const units = [
  'developerMinutes',
  'inputTokens',
  'outputTokens',
  'cachedTokens',
  'summedTurnMs',
  'nanoAiu',
] as const;
type Unit = (typeof units)[number];
type Metrics = Record<Unit, number | null>;
type Summary = { version: 1; issue: string; estimate: Metrics; actual: Metrics | null };
const marker = '<!-- agent-usage:v1 ';

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error('Invalid summary or ambiguous destination');
}
function record(value: unknown) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}
function count(n: unknown): number {
  requireValid(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0);
  return n;
}
function metrics(value: unknown): Metrics {
  const data = record(value);
  requireValid(
    Object.keys(data).length === units.length && units.every((k) => Object.hasOwn(data, k)),
  );
  return Object.fromEntries(
    units.map((k) => [k, data[k] === null ? null : count(data[k])]),
  ) as Metrics;
}

// Only an independently reviewed selection, never --suggest or --skill-review.
// A missing turn value makes that entire dimension unavailable for comparison.
export function selectedUsage(value: unknown, issue: string) {
  const data = record(value);
  requireValid(
    data.issue === issue && data.attribution === 'proposed' && data.historyMayBePartial === false,
  );
  const turns = count(data.settledTurns);
  requireValid(turns > 0 && count(data.cancelledTurns) <= turns);
  const result = metrics(
    Object.fromEntries(
      units.map((k) => {
        if (k === 'developerMinutes') return [k, null];
        const { known, missing } = record(data[k]);
        requireValid(count(missing) <= turns);
        return [k, missing === 0 ? count(known) : null];
      }),
    ),
  );
  requireValid(units.some((k) => result[k] !== null));
  return result;
}

export function render(data: Summary) {
  const rows = units.map((k) => {
    const a = data.actual?.[k] ?? null,
      e = data.estimate[k];
    return (
      '| ' + [k, e ?? '—', a ?? '—', a === null || e === null ? '—' : a - e].join(' | ') + ' |'
    );
  });
  return [
    '### Agent usage · ' + data.issue,
    '',
    '| Metric | Original estimate | Observed | Δ |',
    '| --- | ---: | ---: | ---: |',
    ...rows,
    '',
    'Copilot · reviewed turn selection only. Δ = observed − estimate. Missing values are unknown. Turn time is not human effort; AI units are not invoiced cost.',
    '',
    marker + JSON.stringify(data) + ' -->',
  ].join('\n');
}

export function parse(body: string, issue: string): Summary {
  const start = body.indexOf(marker);
  requireValid(start >= 0 && body.endsWith(' -->'));
  const raw = record(JSON.parse(body.slice(start + marker.length, -4)));
  const result: Summary = {
    version: 1,
    issue,
    estimate: metrics(raw.estimate),
    actual: raw.actual === null ? null : metrics(raw.actual),
  };
  requireValid(
    render(result) === body &&
      (!result.actual ||
        (result.actual.developerMinutes === null && units.some((k) => result.actual?.[k] != null))),
  );
  return result;
}

type Api = (path: string, write?: { method: 'POST' | 'PATCH'; body: string }) => unknown;
const github: Api = (path, write) => {
  const args = ['api', '--hostname', 'github.com', path];
  if (write) args.push('--method', write.method, '--input', '-');
  else if (path.endsWith('/comments')) args.push('--paginate', '--slurp');
  return JSON.parse(
    execFileSync('gh', args, {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      input: write ? JSON.stringify({ body: write.body }) : '',
      timeout: 30000,
    }),
  );
};
function read(api: Api, issue: string, author: number) {
  const match = /^([a-zA-Z0-9-]+\/[\w.-]+)#([1-9]\d*)$/.exec(issue);
  requireValid(match && match[1]!.split('/')[1] !== '.' && match[1]!.split('/')[1] !== '..');
  const root = 'repos/' + match[1] + '/issues';
  const path = root + '/' + match[2];
  const item = record(api(path));
  requireValid(!item.pull_request && item.url === 'https://api.github.com/' + path);
  const pages = api(path + '/comments');
  requireValid(Array.isArray(pages) && pages.every(Array.isArray));
  let found;
  for (const value of pages.flat() as unknown[]) {
    const comment = record(value);
    requireValid(typeof comment.body === 'string');
    if (
      !comment.body.includes('<!-- agent-usage:') &&
      !comment.body.startsWith('### Agent usage · ')
    )
      continue;
    requireValid(!found && record(comment.user).id === author);
    found = { id: count(comment.id), data: parse(comment.body, issue), body: comment.body };
  }
  return {
    found,
    root,
    path,
    closed: item.state === 'closed',
    completed: item.state_reason === 'completed',
  };
}

export function history(issues: string[], api: Api = github) {
  const author = count(record(api('user')).id);
  const samples: Summary[] = [];
  for (const issue of new Set(issues)) {
    const { found, closed, completed } = read(api, issue, author);
    if (closed && completed && found?.data.actual) samples.push(found.data);
  }
  const estimates = units.map((unit) => {
    const values = samples.flatMap((s) => s.actual?.[unit] ?? []).sort((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    const median =
      values.length === 0
        ? null
        : values.length % 2
          ? values[mid]!
          : values[mid - 1]! + (values[mid]! - values[mid - 1]!) / 2;
    const errors = samples.flatMap((s) => {
      const e = s.estimate[unit],
        a = s.actual?.[unit];
      return e === null || a == null ? [] : [Math.abs(a - e)];
    });
    const meanAbsoluteError = errors.length
      ? errors.reduce((avg, error, i) => avg + (error - avg) / (i + 1), 0)
      : null;
    return { unit, n: values.length, median, compared: errors.length, meanAbsoluteError };
  });
  return { samples, estimates };
}

export function plan(
  issue: string,
  mode: string,
  input: unknown,
  approval?: string,
  api: Api = github,
) {
  const author = count(record(api('user')).id);
  const { found, root, path } = read(api, issue, author);
  if (mode === 'inspect') return found?.data ?? null;
  requireValid(mode === 'estimate' || mode === 'reviewed');
  const estimate = mode === 'estimate' ? metrics(input) : found?.data.estimate;
  requireValid(
    estimate && (!found || JSON.stringify(estimate) === JSON.stringify(found.data.estimate)),
  );
  const actual = mode === 'reviewed' ? selectedUsage(input, issue) : (found?.data.actual ?? null);
  const body = render({ version: 1, issue, estimate, actual });
  if (found?.body === body) return { action: 'unchanged', id: found.id };
  const method = found ? 'PATCH' : 'POST';
  const destination = found ? root + '/comments/' + found.id : path + '/comments';
  const digest = createHash('sha256')
    .update(JSON.stringify([author, destination, found?.body, body]))
    .digest('hex');
  if (!approval) return { action: method, destination, body, digest };
  requireValid(approval === digest);
  const saved = record(api(destination, { method, body }));
  requireValid(
    saved.body === body && record(saved.user).id === author && (!found || saved.id === found.id),
  );
  return { action: method, id: count(saved.id) };
}

if (import.meta.main) {
  try {
    const [mode, issue, ...args] = process.argv.slice(2);
    requireValid(mode && issue);
    if (mode === 'history') console.log(JSON.stringify(history([issue, ...args]), null, 2));
    else {
      requireValid(
        mode === 'inspect'
          ? args.length === 0
          : args.length === 1 ||
              (args.length === 3 && args[1] === '--publish' && /^[a-f0-9]{64}$/.test(args[2]!)),
      );
      const input: unknown = args.length ? JSON.parse(readFileSync(args[0]!, 'utf8')) : null;
      const result = plan(issue, mode, input, args[2]);
      if (result && 'body' in result && result.body)
        console.log(result.destination + '\n' + result.body + '\nPreview digest: ' + result.digest);
      else console.log(JSON.stringify(result, null, 2));
    }
  } catch {
    console.error(
      'Summary unavailable. Check issue, author, baseline, reviewed scope and preview. Inspect remote state before retrying any write.',
    );
    process.exitCode = 1;
  }
}
