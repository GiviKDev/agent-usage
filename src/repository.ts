import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import desired from '../.github/repository.json' with { type: 'json' };

type Body = Record<string, string | boolean | null>;
type Api = (method: 'GET' | 'PATCH' | 'POST', path: string, body?: Body) => unknown;
const keys = [
  'description',
  'has_issues',
  'allow_squash_merge',
  'allow_merge_commit',
  'allow_rebase_merge',
  'delete_branch_on_merge',
] as const;
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
export function validate(x: unknown) {
  if (
    !record(x) ||
    Object.keys(x).length !== 3 ||
    x.name !== 'agent-usage' ||
    x.visibility !== 'private' ||
    !record(x.settings)
  )
    throw new Error('Expected private agent-usage baseline');
  const settings = x.settings;
  if (
    Object.keys(settings).length !== keys.length ||
    keys.some((k) => typeof settings[k] !== (k === 'description' ? 'string' : 'boolean')) ||
    !(settings.allow_merge_commit || settings.allow_rebase_merge || settings.allow_squash_merge)
  )
    throw new Error('Invalid managed settings');
}

function current(api: Api, target: string) {
  const repo = api('GET', 'repos/' + target);
  if (
    !record(repo) ||
    typeof repo.id !== 'number' ||
    !Number.isSafeInteger(repo.id) ||
    repo.id <= 0 ||
    repo.full_name !== target ||
    repo.visibility !== desired.visibility ||
    repo.archived !== false ||
    !record(repo.permissions) ||
    repo.permissions.admin !== true
  )
    throw new Error('Repository identity, visibility or admin access not verified');
  const before: Body = {},
    after: Body = {};
  for (const k of keys) {
    const value = repo[k];
    if (
      k === 'description' ? value !== null && typeof value !== 'string' : typeof value !== 'boolean'
    )
      throw new Error('Missing or invalid GitHub setting: ' + k);
    if (value !== desired.settings[k]) {
      before[k] = value as Body[string];
      after[k] = desired.settings[k];
    }
  }
  return { id: repo.id, before, after };
}

// The digest binds a human-reviewed preview to a fresh read. It is not authorization.
export function reconcile(api: Api, target: string, create = false, approved?: string) {
  validate(desired);
  const [owner, name, ...extra] = target.split('/');
  if (
    !owner ||
    !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(owner) ||
    name !== desired.name ||
    extra.length
  )
    throw new Error('Specify OWNER/agent-usage');
  const path = 'repos/' + target;
  function discover() {
    if (!create) return { operation: 'update', target, ...current(api, target) };
    const user = api('GET', 'user');
    if (
      !record(user) ||
      user.login !== owner ||
      typeof user.id !== 'number' ||
      !Number.isSafeInteger(user.id) ||
      user.id <= 0
    )
      throw new Error('Bootstrap requires authenticated personal owner');
    // Only explicit bootstrap may accept an unavailable name. POST cannot replace an existing repository.
    if (api('GET', path) !== notFound) throw new Error('Repository exists; use update mode');
    return {
      operation: 'create',
      target,
      ownerId: user.id,
      after: { name: desired.name, private: true, auto_init: false, ...desired.settings },
    };
  }
  const plan = discover();
  const digest = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  if (approved === undefined) return { plan, digest };
  if (approved !== digest) throw new Error('Plan changed or unapproved; review again');
  if (Object.keys(plan.after).length === 0) return { verified: true, changed: false };
  const response = api(create ? 'POST' : 'PATCH', create ? 'user/repos' : path, plan.after);
  const result = current(api, target);
  if (
    !record(response) ||
    response.id !== result.id ||
    ('id' in plan && result.id !== plan.id) ||
    Object.keys(result.after).length
  )
    throw new Error('Write not verified; reconcile before retry');
  return { verified: true, changed: true };
}

export const notFound = Symbol('not-found');
const gh: Api = (method, path, body) => {
  try {
    const output = execFileSync(
      'gh',
      [
        'api',
        '--hostname',
        'github.com',
        '--method',
        method,
        path,
        ...(body ? ['--input', '-'] : []),
      ],
      {
        input: JSON.stringify(body ?? {}),
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: 30000,
        windowsHide: true,
      },
    );
    return JSON.parse(output) as unknown;
  } catch (error) {
    if (
      method === 'GET' &&
      record(error) &&
      typeof error.stderr === 'string' &&
      /\(HTTP 404\)/.test(error.stderr)
    )
      return notFound;
    throw new Error(
      'GitHub request failed. Read current state before retrying; no automatic retries.',
    );
  }
};

if (import.meta.main) {
  try {
    const [command, target, ...args] = process.argv.slice(2);
    if (command === 'validate' && !target) {
      validate(desired);
      console.log('Valid repository baseline');
    } else {
      const create = args[0] === '--create';
      if (create) args.shift();
      if (
        !target ||
        !(
          (command === 'plan' && args.length === 0) ||
          (command === 'apply' &&
            args.length === 2 &&
            args[0] === '--approve' &&
            /^[a-f0-9]{64}$/.test(args[1] ?? ''))
        )
      )
        throw new Error(
          'Expected plan OWNER/agent-usage [--create] or apply OWNER/agent-usage [--create] --approve DIGEST',
        );
      console.log(JSON.stringify(reconcile(gh, target, create, args[1]), null, 2));
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Repository operation failed');
    process.exitCode = 1;
  }
}
