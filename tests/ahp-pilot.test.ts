import test from 'node:test';
import assert from 'node:assert/strict';
import { pilots, projectUsage } from '../src/ahp-pilot.ts';

const uri = 'ahp-chat:/CANARY';
const timestamp = '2026-01-01T00:00:00.000Z';
const session = {
  provider: 'copilotcli',
  resource: 'session',
  createdAt: timestamp,
  title: 'CANARY',
  _meta: { workspaceless: true },
  chats: [{ resource: uri }],
};
const host = { instanceId: 'editor-one', type: 'editor' };

await test('pilot limits discovery to folderless desktop Copilot and scopes handles by host', () => {
  const candidates = pilots([
    { host, sessions: [session, { ...session, provider: 'codex' }, { ...session, _meta: {} }] },
    { host: { ...host, instanceId: 'editor-two' }, sessions: [session] },
    { host: { ...host, type: 'standalone' }, sessions: [session] },
  ]);
  assert.equal(candidates.length, 2);
  assert.notEqual(candidates[0]?.handle, candidates[1]?.handle);
});

const turn = {
  id: 'CANARY',
  state: 'complete',
  startedAt: timestamp,
  duration: 63,
  message: { text: 'CANARY' },
  responseParts: [{ content: 'CANARY' }],
  usage: {
    inputTokens: 3,
    outputTokens: 2,
    _meta: {
      'vscode.modelCall': { serviceRequestId: 'CANARY' },
      copilotUsage: { totalNanoAiu: 12, sessionTotalNanoAiu: 500 },
      directTurnTokenTotals: [{ inputTokens: 50 }],
      turnTokenTotals: [
        { inputTokens: 10, outputTokens: 3, cachedTokens: 4 },
        { inputTokens: 5, outputTokens: 2, cachedTokens: 0 },
      ],
    },
  },
};
const snapshot = { resource: uri, title: 'CANARY', draft: 'CANARY', turns: [turn] };
await test('AHP projection emits no content, uses inclusive totals and separates the last call', () => {
  const result = projectUsage(snapshot, uri);
  assert.doesNotMatch(JSON.stringify(result), /CANARY|message|draft|responseParts|sessionTotal/);
  const row = result.turns[0];
  assert.ok(row);
  assert.deepEqual(
    [row.input, row.output, row.cached, row.nanoAiu, row.lastCallInput, row.lastCallOutput],
    [15, 5, 4, 12, 3, 2],
  );
  assert.deepEqual(projectUsage(snapshot, uri), result);
  assert.throws(() => projectUsage(snapshot, 'other'));
  assert.throws(() => projectUsage({ ...snapshot, turns: [turn, turn] }, uri));
});

await test('missing or invalid totals never fall back to the final request or to zero', () => {
  const result = projectUsage(
    {
      ...snapshot,
      turnsNextCursor: 'CANARY',
      activeTurn: { message: 'CANARY' },
      turns: [
        { ...turn, usage: { inputTokens: 5, _meta: { copilotUsage: { totalNanoAiu: -1 } } } },
      ],
    },
    uri,
  );
  assert.equal(result.historyMayBePartial, true);
  assert.equal(result.active, true);
  assert.equal(result.turns[0]?.input, null);
  assert.equal(result.turns[0]?.nanoAiu, null);
  assert.doesNotMatch(JSON.stringify(result), /CANARY/);
});
