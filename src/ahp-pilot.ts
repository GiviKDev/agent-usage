import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { connect } from 'node:net';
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

export function pilots(input: unknown) {
  const candidates = [];
  for (const entry of list(input).map(obj)) {
    const host = obj(entry.host);
    if (host.type !== 'editor') continue;
    for (const s of list(entry.sessions).map(obj)) {
      if (s.provider !== 'copilotcli' || obj(s._meta ?? {}).workspaceless !== true) continue;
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
        });
      }
    }
  }
  return candidates;
}

// This is a projection, not a content-free transport. Never serialize the snapshot.
export function projectUsage(snapshot: unknown, uri: string) {
  const state = obj(snapshot);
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
        turn: handle(uri, id),
        startedAt: time(t.startedAt),
        durationMs: count(t.duration),
        complete: t.state === 'complete',
        input: sum('inputTokens'),
        lastCallInput: count(usage.inputTokens),
        lastCallOutput: count(usage.outputTokens),
        output: sum('outputTokens'),
        cached: sum('cachedTokens'),
        nanoAiu: count(obj(meta.copilotUsage ?? {}).totalNanoAiu),
        lastRequest: typeof request === 'string' && request ? handle(uri, request) : null,
      };
    });
  return { historyMayBePartial: !!state.turnsNextCursor, active: !!state.activeTurn, turns };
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

async function inspect(pilot: ReturnType<typeof pilots>[number]) {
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
            resolve(projectUsage(obj(obj(response.result).snapshot).state, pilot.uri));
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
      args.length === 2 &&
      args[0] === '--fictional-chat' &&
      /^[a-f0-9]{24}$/.test(args[1] ?? '')
    ) {
      const matches = pilots(code('ps --json --all')).filter((p) => p.handle === args[1]);
      if (matches.length !== 1 || !matches[0]) throw new Error();
      const pilot = matches[0];
      console.log(
        JSON.stringify({
          handle: pilot.handle,
          createdAt: pilot.createdAt,
          ...(await inspect(pilot)),
        }),
      );
    } else throw new Error();
  } catch {
    console.error(
      'AHP pilot unavailable. Use --list or --fictional-chat HANDLE with one disposable Copilot chat on a supported Windows editor host.',
    );
    process.exitCode = 1;
  }
}
