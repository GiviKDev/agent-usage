import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pilots,
  projectUsage,
  resolveSession,
  previewIssue,
  checkedOrigin,
  suggestWork,
} from '../src/ahp-pilot.ts';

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

await test('exact session and link select one Copilot chat even with concurrent workspaces', () => {
  const uuid = '12345678-1234-1234-1234-123456789012';
  const resource = 'ahp-session:/' + uuid;
  const scoped = { ...session, resource, _meta: { workspaceless: false } };
  const inventory = [{ host, sessions: [session, scoped] }];
  const candidate = resolveSession(inventory, resource);
  assert.equal(candidate.uri, uri);
  assert.deepEqual(
    resolveSession(inventory, 'agent-host-session://ahp-session/' + uuid),
    candidate,
  );
  assert.throws(() => resolveSession(inventory, resource + '/other'));
  assert.throws(() => resolveSession(inventory, resource + '?chat=other'));
  assert.throws(() => resolveSession([...inventory, ...inventory], resource));
  for (const bad of [
    { ...scoped, provider: 'codex' },
    { ...scoped, chats: [] },
    { ...scoped, chats: [...scoped.chats, { resource: 'ahp-chat:/other' }] },
  ]) {
    assert.throws(() => resolveSession([{ host, sessions: [bad] }], resource));
  }
});

await test('active turn handle survives settlement without leaking draft, tool data or usage', () => {
  const live = projectUsage(
    { ...snapshot, turns: [], activeTurn: { ...turn, secret: 'CANARY' } },
    uri,
  );
  assert.ok(live.activeTurn);
  assert.equal(live.turns.length, 0);
  assert.doesNotMatch(JSON.stringify(live), /CANARY|secret|inputTokens|responseParts/);
  assert.equal(live.activeTurn, projectUsage(snapshot, uri).turns[0]?.turn);
  assert.equal(projectUsage(snapshot, uri).activeTurn, null);
});

await test('issue preview is a proposed subtotal, not a copy of the session', () => {
  const receipt = projectUsage(
    {
      ...snapshot,
      turns: [
        turn,
        { ...turn, id: 'other', usage: {} },
        { ...turn, id: 'cancelled', state: 'cancelled' },
      ],
    },
    uri,
  );
  const [a, b, c] = receipt.turns;
  assert.ok(a && b && c);
  const r = previewIssue(receipt, 'demo/repo#42', [a.turn, a.turn, b.turn]);
  assert.equal(r.attribution, 'proposed');
  assert.equal(r.settledTurns, 2);
  assert.deepEqual(r.inputTokens, { known: 15, missing: 1 });
  assert.deepEqual(r.nanoAiu, { known: 12, missing: 1 });
  assert.deepEqual(r.summedTurnMs, { known: 126, missing: 0 });
  assert.deepEqual(previewIssue(receipt, 'demo/repo#42', [b.turn]).inputTokens, {
    known: null,
    missing: 1,
  });
  assert.ok(!JSON.stringify(r).includes(a.turn));
  assert.doesNotMatch(JSON.stringify(r), /CANARY|startedAt|lastRequest/);
  const mixed = previewIssue(receipt, 'demo/repo#42', [a.turn, c.turn, c.turn]);
  assert.equal(mixed.cancelledTurns, 1);
  assert.equal(mixed.settledTurns, 2);
  assert.deepEqual(mixed.inputTokens, { known: 30, missing: 0 });
  assert.deepEqual(mixed.nanoAiu, { known: 24, missing: 0 });
  for (const keys of [[], ['unknown']])
    assert.throws(() => previewIssue(receipt, 'demo/repo#42', keys));
  assert.throws(() => previewIssue({ ...receipt, activeTurn: a.turn }, 'demo/repo#42', [a.turn]));
  assert.throws(() => previewIssue(receipt, 'bad reference', [a.turn]));
});

await test('unmetered cancellation stays unknown and unsettled states remain ineligible', () => {
  const receipt = projectUsage(
    {
      ...snapshot,
      turns: [
        { ...turn, id: 'cancel', state: 'cancelled', usage: {} },
        { ...turn, id: 'pending', state: 'running' },
        { ...turn, id: 'unexpected', state: 'future' },
      ],
    },
    uri,
  );
  const [cancel, pending, unexpected] = receipt.turns;
  assert.ok(cancel && pending && unexpected);
  const subtotal = previewIssue(receipt, 'demo/repo#42', [cancel.turn]);
  assert.deepEqual(subtotal.nanoAiu, { known: null, missing: 1 });
  assert.deepEqual(subtotal.inputTokens, { known: null, missing: 1 });
  for (const row of [pending, unexpected])
    assert.throws(() => previewIssue(receipt, 'demo/repo#42', [row.turn]));
});

await test('opt-in suggestions use only direct user targets and never carry selection forward', () => {
  const messages = [
    'Implement #42',
    'Review PR #87',
    'Compare #42 and #87',
    'Switch back to issue Demo/App#42',
    'Continue',
    'Fix other/repo#42',
    'Work on #87',
    'Fix #42\nCANARY',
    'Fix #42',
    'Implement #42',
  ];
  const data = {
    ...snapshot,
    turns: messages.map((text, i) => ({
      ...turn,
      id: 'turn' + i,
      state: i === 3 ? 'cancelled' : i === 9 ? 'running' : 'complete',
      message: { text, origin: { kind: i === 8 ? 'assistant' : 'user' } },
    })),
  };
  const plain = projectUsage(data, uri);
  assert.ok(plain.turns.every((row) => !('proposal' in row)));
  const result = suggestWork(projectUsage(data, uri, 'scope', 'Demo/App'));
  assert.deepEqual(
    result.work.map((w) => [w.target, w.settledTurns, w.cancelledTurns, w.inputTokens.known]),
    [
      ['demo/app#42', 2, 1, 30],
      ['demo/app#87', 2, 0, 30],
    ],
  );
  assert.equal(result.unassigned.settledTurns, 5);
  assert.equal(result.unsettled, 1);
  assert.doesNotMatch(
    JSON.stringify(result),
    /CANARY|other|startedAt|lastRequest|Compare|Continue/,
  );
  assert.deepEqual(suggestWork(projectUsage(data, uri, 'new-host', 'demo/app')), result);
});

await test('reject wrong, ambiguous or credential-bearing origins before suggesting shorthand targets', () => {
  for (const remote of [
    'https://github.com/Demo/App.git',
    'git@github.com:demo/app',
    'ssh://git@github.com/demo/app.git',
  ]) {
    assert.equal(checkedOrigin('Demo/App', remote), 'demo/app');
  }
  for (const remote of [
    'demo/app',
    'https://github.com/demo/other',
    'https://github.com.example/demo/app',
    'https://CANARY@github.com/demo/app',
    'https://github.com/demo/app\nhttps://github.com/demo/app',
  ]) {
    assert.throws(() => checkedOrigin('demo/app', remote), /Origin mismatch/);
  }
});

await test('skill review isolates semantic handoffs from direct commands and forbids fallback on conflict', () => {
  const marker = 'Delivery target: Demo/Repo#3';
  const row = (id: string, text: string, content: string) => ({
    ...turn,
    id,
    message: { origin: { kind: 'user' }, text },
    responseParts: [{ kind: 'markdown', content }],
  });
  const data = {
    ...snapshot,
    turns: [
      row('1', 'Can we improve the behavior in #3?', 'Done.\n' + marker),
      row('2', 'Add another check for that case.', marker),
      row('3', 'Switch to #4', marker),
      row('4', 'Compare #3 and #4', marker),
      row('5', 'Continue', 'CANARY'),
      row('6', 'Fix #3', 'Delivery target: other/repo#3'),
      row('7', 'Do the work.', marker + '\n' + marker),
      { ...row('8', 'Continue', marker), state: 'cancelled' },
      { ...row('9', 'Continue', marker), responseParts: [{ kind: 'toolCall', content: marker }] },
      row('10', 'Continue', '> ' + marker),
      row('12', 'Review https://github.com/demo/repo/pull/19', marker),
      row('13', 'Copy this:\n' + marker, marker),
      { ...row('11', 'Continue', marker), message: { origin: { kind: 'system' }, text: 'CANARY' } },
    ],
  };
  const result = suggestWork(projectUsage(data, uri, 'scope', 'demo/repo', true));
  assert.deepEqual(
    result.work.map((w) => [w.target, w.settledTurns, w.inputTokens.known]),
    [['demo/repo#3', 2, 30]],
  );
  assert.equal(result.conflicts.settledTurns, 6);
  assert.equal(result.unassigned.settledTurns, 5);
  assert.doesNotMatch(
    JSON.stringify(result),
    /CANARY|Delivery target|other\/repo|startedAt|lastRequest/,
  );
  const direct = suggestWork(projectUsage(data, uri, 'scope', 'demo/repo'));
  assert.equal(direct.unassigned.settledTurns, 11);
  assert.equal(direct.conflicts.settledTurns, 0);
});
