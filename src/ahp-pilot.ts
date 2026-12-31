import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

type Obj = Record<string, unknown>;
function obj(value: unknown): Obj {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid record');
  return value as Obj;
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Invalid list');
  return value;
}
function str(value: unknown) {
  if (typeof value !== 'string' || !value) throw new Error('Invalid identifier');
  return value;
}
function time(value: unknown) {
  return new Date(Date.parse(str(value))).toISOString();
}
function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}
function handle(...ids: string[]) {
  return createHash('sha256').update(JSON.stringify(ids)).digest('hex').slice(0, 24);
}

export function pilots(input: unknown, selectedSession?: string) {
  const candidates = [];
  for (const entry of list(input).map(obj)) {
    const host = obj(entry.host);
    if (host.type !== 'editor') continue;
    for (const s of list(entry.sessions).map(obj)) {
      if (s.provider !== 'copilotcli') continue;
      if (selectedSession !== undefined) {
        if (s.resource !== selectedSession) continue;
        if (list(s.chats).length !== 1) throw new Error('Ambiguous chat');
      } else if (obj(s._meta ?? {}).workspaceless !== true) continue;
      const instance = str(host.instanceId);
      const session = str(s.resource);
      for (const chat of list(s.chats).map(obj)) {
        const uri = str(chat.resource);
        if (!uri.startsWith('ahp-chat:/')) continue;
        candidates.push({
          instance,
          uri,
          handle: handle(instance, session, uri),
          createdAt: time(s.createdAt),
          directory:
            Array.isArray(s.workingDirectories) && s.workingDirectories.length === 1
              ? str(s.workingDirectories[0])
              : undefined,
        });
      }
    }
  }
  return candidates;
}

// Match only the exact editor-issued session. A link identifies a scope, not a
// credential, the issue being worked on, or who supplied the link.
export function resolveSession(input: unknown, ref: string) {
  const resource = ref.replace(/^agent-host-session:\/\/ahp-session\//, 'ahp-session:/');
  if (!/^ahp-session:\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(resource))
    throw new Error('Unsupported session reference');
  const matches = pilots(input, resource);
  if (matches.length !== 1 || !matches[0]) throw new Error('No unique Copilot chat');
  return matches[0];
}

function repository(value: string) {
  if (!/^[a-zA-Z0-9-]+\/[\w.-]+$/.test(value)) throw new Error('Invalid repository');
  return value.toLowerCase();
}

export function checkedOrigin(expected: string, remote: string) {
  const target = repository(expected);
  const path = remote
    .trim()
    .toLowerCase()
    .replace(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)/, '');
  if (path === remote.trim().toLowerCase() || (path !== target && path !== target + '.git'))
    throw new Error('Origin mismatch');
  return target;
}

function verifiedRepository(directory: string | undefined, expected: string) {
  const url = new URL(str(directory));
  if (url.protocol !== 'file:' || url.hostname || url.search || url.hash)
    throw new Error('Expected a local checkout');
  const cwd = fileURLToPath(url);
  if (!/^[a-z]:\\/i.test(cwd)) throw new Error('Expected local drive');
  const remote = execFileSync('git', ['config', '--local', '--get-all', 'remote.origin.url'], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
    timeout: 5000,
  });
  return checkedOrigin(expected, remote);
}

// Opt-in only. Match the entire instruction, never a mention inside prose,
// quoted material, a tool result, or the assistant's response.
function proposal(message: unknown, repo: string) {
  if (!message || typeof message !== 'object') return null;
  const { origin, text } = message as Obj;
  if (
    !origin ||
    typeof origin !== 'object' ||
    (origin as Obj).kind !== 'user' ||
    typeof text !== 'string' ||
    text.length > 180
  )
    return null;
  const match =
    /^(?:please +)?(?:implement|fix|review|switch(?: +back)? +to|work +on) +(?:(?:issue|pr|pull request) +)?(?:([a-z0-9-]+\/[\w.-]+))?#([1-9]\d{0,14})[.!]?$/i.exec(
      text.trim(),
    );
  if (!match || (match[1] && match[1].toLowerCase() !== repo)) return null;
  return repo + '#' + match[2];
}

// This is a projection, not a content-free transport. Never serialize the snapshot.
export function projectUsage(snapshot: unknown, uri: string, scope = uri, suggestRepo?: string) {
  const state = obj(snapshot);
  const repo = suggestRepo === undefined ? undefined : repository(suggestRepo);
  if (state.resource !== uri) throw new Error('Wrong chat');
  const seen = new Set<string>();
  const turns = list(state.turns)
    .map(obj)
    .map((t) => {
      const id = str(t.id);
      if (seen.has(id)) throw new Error('Duplicate turn');
      seen.add(id);
      const usage = obj(t.usage ?? {});
      const meta = obj(usage._meta ?? {});
      const modelCall = obj(meta['vscode.modelCall'] ?? {});
      const request = modelCall.serviceRequestId;
      const totals = meta.turnTokenTotals == null ? [] : list(meta.turnTokenTotals).map(obj);
      function sum(key: string) {
        let total: number | null = null;
        for (const row of totals) {
          const n = count(row[key]);
          if (n === null) return null;
          total = count((total ?? 0) + n);
          if (total === null) return null;
        }
        return total;
      }
      return {
        turn: handle(scope, id),
        ...(repo ? { proposal: proposal(t.message, repo) } : {}),
        startedAt: time(t.startedAt),
        durationMs: count(t.duration),
        complete: t.state === 'complete',
        cancelled: t.state === 'cancelled',
        input: sum('inputTokens'),
        lastCallInput: count(usage.inputTokens),
        lastCallOutput: count(usage.outputTokens),
        output: sum('outputTokens'),
        cached: sum('cachedTokens'),
        nanoAiu: count(obj(meta.copilotUsage ?? {}).totalNanoAiu),
        lastRequest: typeof request === 'string' && request ? handle(scope, request) : null,
      };
    });
  return {
    historyMayBePartial: !!state.turnsNextCursor,
    active: !!state.activeTurn,
    activeTurn:
      state.activeTurn && typeof obj(state.activeTurn).id === 'string' && obj(state.activeTurn).id
        ? handle(scope, str(obj(state.activeTurn).id))
        : null,
    turns,
  };
}

// An explicit selection is a proposal, not proof of GitHub ownership.
// Build a fresh aggregate each time; never append a snapshot to a previous one.
export function previewIssue(
  snapshot: ReturnType<typeof projectUsage>,
  issue: string,
  selected: readonly string[],
) {
  if (!/^[a-zA-Z0-9-]+\/[\w.-]+#[1-9]\d*$/.test(issue) || !selected.length)
    throw new Error('Invalid selection');
  const byTurn = new Map(snapshot.turns.map((t) => [t.turn, t]));
  const turns = [...new Set(selected)].map((key) => {
    const turn = byTurn.get(key);
    if (!turn || (!turn.complete && !turn.cancelled) || key === snapshot.activeTurn)
      throw new Error('Turn not settled or not found');
    return turn;
  });
  return {
    issue,
    attribution: 'proposed',
    historyMayBePartial: snapshot.historyMayBePartial,
    ...subtotal(turns),
  };
}

type ObservedTurn = ReturnType<typeof projectUsage>['turns'][number];

function subtotal(turns: ObservedTurn[]) {
  function metric(key: 'input' | 'output' | 'cached' | 'durationMs' | 'nanoAiu') {
    let known: number | null = null,
      missing = 0;
    for (const turn of turns) {
      const value = turn[key];
      if (value === null) {
        missing++;
        continue;
      }
      known = count((known ?? 0) + value);
      if (known === null) throw new Error('Overflow');
    }
    return { known, missing };
  }
  return {
    settledTurns: turns.length,
    cancelledTurns: turns.filter((turn) => turn.cancelled).length,
    inputTokens: metric('input'),
    outputTokens: metric('output'),
    cachedTokens: metric('cached'),
    summedTurnMs: metric('durationMs'),
    nanoAiu: metric('nanoAiu'),
  };
}

export function suggestWork(snapshot: ReturnType<typeof projectUsage>) {
  const groups = new Map<string, ObservedTurn[]>();
  const unassigned: ObservedTurn[] = [];
  let unsettled = 0;
  for (const turn of snapshot.turns) {
    if ((!turn.complete && !turn.cancelled) || turn.turn === snapshot.activeTurn) {
      unsettled++;
      continue;
    }
    if (!turn.proposal) {
      unassigned.push(turn);
      continue;
    }
    const group = groups.get(turn.proposal) ?? [];
    group.push(turn);
    groups.set(turn.proposal, group);
  }
  return {
    attribution: 'proposed',
    historyMayBePartial: snapshot.historyMayBePartial,
    active: snapshot.active,
    unsettled,
    work: [...groups].map(([target, turns]) => ({ target, ...subtotal(turns) })),
    unassigned: subtotal(unassigned),
  };
}

function code(command: 'ps --json --all' | 'endpoints'): unknown {
  // Both commands are literals. No identifiers, credentials or user strings enter the shell.
  return JSON.parse(
    execFileSync('cmd.exe', ['/d', '/c', 'code agent ' + command], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 10000,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  ) as unknown;
}

async function inspect(pilot: ReturnType<typeof pilots>[number], suggestRepo?: string) {
  const endpoints = list(obj(code('endpoints')).endpoints)
    .map(obj)
    .filter((e) => e.instanceId === pilot.instance && e.type === 'editor');
  const e = endpoints[0];
  if (endpoints.length !== 1 || !e || e.protocolVersion !== '1.2.0')
    throw new Error('Unsupported host');
  const endpoint = obj(e.endpoint);
  const path = str(endpoint.path);
  if (endpoint.type !== 'socket' || !path.startsWith('\\\\.\\pipe\\'))
    throw new Error('Local pipe required');
  const ws = new WebSocket('ws://localhost/?tkn=' + encodeURIComponent(str(e.connectionToken)), {
    createConnection: () => connect(path),
    maxPayload: 8 * 1024 * 1024,
    perMessageDeflate: false,
    handshakeTimeout: 5000,
  });
  try {
    return await new Promise<ReturnType<typeof projectUsage>>((resolve, reject) => {
      const fail = () => reject(new Error('Host unavailable'));
      const timer = setTimeout(fail, 10000);
      ws.on('error', fail);
      ws.on('close', () => {
        clearTimeout(timer);
        fail();
      });
      const send = (id: number, method: string, params: Obj) =>
        ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
      ws.once('open', () =>
        send(1, 'initialize', {
          clientId: randomUUID(),
          protocolVersions: ['1.2.0'],
          initialSubscriptions: [],
        }),
      );
      let initialized = false;
      ws.on('message', (data) => {
        try {
          if (!Buffer.isBuffer(data)) throw new Error();
          const response = obj(JSON.parse(data.toString('utf8')));
          if (
            response.id === 1 &&
            !initialized &&
            obj(response.result).protocolVersion === '1.2.0'
          ) {
            initialized = true;
            send(2, 'subscribe', { channel: pilot.uri });
          } else if (response.id === 2 && initialized) {
            resolve(
              projectUsage(
                obj(obj(response.result).snapshot).state,
                pilot.uri,
                pilot.handle,
                suggestRepo,
              ),
            );
          } else if (response.error) fail();
        } catch {
          fail();
        }
      });
    });
  } finally {
    ws.terminate();
  }
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (process.platform !== 'win32' || process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE)
      throw new Error();
    if (args.length === 1 && args[0] === '--list') {
      console.log(
        JSON.stringify(
          pilots(code('ps --json --all')).map(({ handle, createdAt }) => ({ handle, createdAt })),
        ),
      );
    } else if (
      args[1] &&
      ((args[0] === '--session' &&
        (args.length === 2 ||
          (args[2] === '--preview' && args.length >= 5) ||
          (args[2] === '--suggest' && args.length === 4))) ||
        (args.length === 2 && args[0] === '--fictional-chat' && /^[a-f0-9]{24}$/.test(args[1])))
    ) {
      const inventory = code('ps --json --all');
      const matches =
        args[0] === '--session'
          ? [resolveSession(inventory, args[1])]
          : pilots(inventory).filter((p) => p.handle === args[1]);
      if (matches.length !== 1 || !matches[0]) throw new Error();
      const pilot = matches[0];
      const snapshot = await inspect(
        pilot,
        args[2] === '--suggest' ? verifiedRepository(pilot.directory, str(args[3])) : undefined,
      );
      const output =
        args[2] === '--suggest'
          ? suggestWork(snapshot)
          : args[2] === '--preview'
            ? previewIssue(snapshot, str(args[3]), args.slice(4))
            : { handle: pilot.handle, createdAt: pilot.createdAt, ...snapshot };
      console.log(JSON.stringify(output));
    } else throw new Error();
  } catch {
    console.error(
      'AHP pilot unavailable. Check the authorized session, local GitHub origin and arguments: --session REF [--suggest OWNER/REPO | --preview ITEM TURN...], --list or --fictional-chat HANDLE.',
    );
    process.exitCode = 1;
  }
}
