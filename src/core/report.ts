type Totals = {
  calls: number;
  input: number | null;
  output: number | null;
  missingInput: number;
  missingOutput: number;
};
type Group = Totals & { bucket: string };
function rows(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) throw new Error('Expected array');
  return data.map((value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Expected record');
    return value as Record<string, unknown>;
  });
}
function id(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_:.-]{1,160}$/.test(value))
    throw new Error('Invalid or missing identifier');
  return value;
}

function key(...values: unknown[]) {
  return JSON.stringify(values.map(id));
}

function turnKeyFor(session: unknown, chat: unknown, turn: unknown) {
  return JSON.stringify([id(session), chat == null ? null : id(chat), id(turn)]);
}

function references(list: unknown) {
  if (!Array.isArray(list)) throw new Error('Expected a list of references');
  return [
    ...new Set(
      list.map((ref: unknown) => {
        if (typeof ref !== 'string' || !/^[\w-]+\/[\w.-]+#[1-9]\d*$/.test(ref))
          throw new Error('Use owner/repo#number');
        return ref.toLowerCase();
      }),
    ),
  ].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function count(n: unknown) {
  if (n == null) return null;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0)
    throw new Error('Invalid token count');
  return n;
}

function totals(): Totals {
  return { calls: 0, input: null, output: null, missingInput: 0, missingOutput: 0 };
}

function add(group: Totals, input: number | null, output: number | null) {
  group.calls++;
  if (input == null) group.missingInput++;
  else group.input = count((group.input ?? 0) + input);
  if (output == null) group.missingOutput++;
  else group.output = count((group.output ?? 0) + output);
}

// Both inputs must belong to one workspace and one collector namespace.
// The adapter must supply leaf chat spans only. PRs are evidence, never a multiplier.
export function report(events: unknown, links: unknown) {
  return reduce(events, links).result;
}

type Detail = Totals & { requests: { input: number | null; output: number | null }[] };

// Only disclose the selected item's measurements, never raw join keys or other work.
export function delivery(events: unknown, links: unknown, target: string) {
  const bucket = references([target])[0]!;
  const { result, details } = reduce(events, links, bucket);
  const observed = result.groups.find((g) => g.bucket === bucket) ?? null;
  const turns = [...details.values()];
  const missingTurns = turns.filter((t) => !t.calls).length;
  const coverage =
    !observed || (observed.input === null && observed.output === null)
      ? 'unavailable'
      : missingTurns || observed.missingInput || observed.missingOutput
        ? 'partial'
        : 'observed';
  return { target: bucket, coverage, observed, missingTurns, turns };
}

function reduce(events: unknown, links: unknown, target?: string) {
  const details = new Map<string, Detail>();
  const byTurn = new Map<string, string | undefined>(),
    seen = new Map<string, string>(),
    groups = new Map<string, Group>();
  const result = { observed: totals(), duplicates: 0, excluded: 0, groups: [] as Group[] };
  for (const link of rows(links)) {
    const k = turnKeyFor(link.session, link.chat, link.turn);
    if (byTurn.has(k)) throw new Error('Ambiguous turn mapping');
    references(link.prs ?? []);
    const refs = references(link.work);
    if (target && refs.length === 1 && refs[0] === target)
      details.set(k, { ...totals(), requests: [] });
    byTurn.set(k, refs.length > 1 ? 'shared ' + refs.join(' + ') : refs[0]);
  }
  let source: string | undefined;
  for (const e of rows(events)) {
    if (e.op !== 'chat') {
      if (e.op !== 'invoke_agent' && e.op !== 'execute_tool') throw new Error('Unknown operation');
      result.excluded++;
      continue;
    }
    source ??= id(e.source);
    if (source !== e.source) throw new Error('Mixed source namespaces');
    const k = key(e.source, e.trace, e.span);
    const input = count(e.input),
      output = count(e.output);
    const session = e.session == null ? null : id(e.session);
    const turn = e.turn == null ? null : id(e.turn);
    const chat = e.chat == null ? null : id(e.chat);
    const signature = JSON.stringify([session, chat, turn, input, output]);
    if (seen.has(k)) {
      if (seen.get(k) !== signature) throw new Error('Conflicting duplicate span');
      result.duplicates++;
      continue;
    }
    seen.set(k, signature);
    const turnKey = session && turn ? turnKeyFor(session, chat, turn) : null;
    const detail = turnKey && details.get(turnKey);
    if (detail) {
      add(detail, input, output);
      detail.requests.push({ input, output });
    }
    const bucket = (turnKey && byTurn.get(turnKey)) || 'unassigned';
    const group = groups.get(bucket) ?? { bucket, ...totals() };
    groups.set(bucket, group);
    add(group, input, output);
    add(result.observed, input, output);
  }
  result.groups = [...groups.values()].sort((a, b) => a.bucket.localeCompare(b.bucket, 'en'));
  return { result, details };
}
