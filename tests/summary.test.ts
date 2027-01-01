import test from 'node:test';
import assert from 'node:assert/strict';
import { history, plan, selectedUsage } from '../src/summary.ts';
import { previewIssue, projectUsage } from '../src/ahp-pilot.ts';
import estimate from '../examples/estimate.json' with { type: 'json' };
import schema from '../docs/summary.schema.json' with { type: 'json' };

const issue = 'demo/board#42';
const snapshot = projectUsage(
  {
    resource: 'CANARY',
    turns: [
      {
        id: 'CANARY',
        state: 'complete',
        startedAt: '2026-01-01T00:00:00Z',
        duration: 100,
        message: { text: 'CANARY' },
        usage: {
          _meta: {
            copilotUsage: { totalNanoAiu: 0 },
            turnTokenTotals: [{ inputTokens: 80, outputTokens: 10 }],
          },
        },
      },
    ],
  },
  'CANARY',
);
const usage = previewIssue(snapshot, issue, [snapshot.turns[0]!.turn]);

function fixture() {
  const comments: { body: string; id: number; user: { id: number } }[] = [];
  const writes: string[] = [];
  const item = {
    url: 'https://api.github.com/repos/demo/board/issues/42',
    state: 'closed',
    state_reason: 'completed',
  };
  const api: NonNullable<Parameters<typeof plan>[4]> = (path, write) => {
    if (path === 'user') return { id: 12 };
    if (path === 'repos/demo/board/issues/42') return item;
    if (!write) {
      assert.equal(path, 'repos/demo/board/issues/42/comments');
      return [[{ body: 'ordinary CANARY' }], comments];
    }
    assert.equal(
      path,
      write.method === 'POST'
        ? 'repos/demo/board/issues/42/comments'
        : 'repos/demo/board/issues/comments/71',
    );
    writes.push(write.method);
    return (comments[0] = { body: write.body, id: 71, user: { id: 12 } });
  };
  function preview(mode: string, input: unknown) {
    const result = plan(issue, mode, input, undefined, api);
    assert.ok(result && 'digest' in result && result.digest);
    return result.digest;
  }
  return { api, comments, writes, item, preview };
}

await test('Copilot snapshot → estimate → reviewed replacement → completed history', () => {
  const { api, comments, writes, item, preview } = fixture();
  const digest = preview('estimate', estimate);
  assert.deepEqual(writes, []);
  assert.throws(() => plan(issue, 'estimate', { ...estimate, inputTokens: 1 }, digest, api));
  plan(issue, 'estimate', estimate, digest, api);
  assert.deepEqual(history([issue], api).samples, []);
  assert.throws(() => preview('estimate', { ...estimate, inputTokens: 1 }));
  const update = preview('reviewed', usage);
  plan(issue, 'reviewed', usage, update, api);
  plan(issue, 'reviewed', usage, update, api);
  assert.deepEqual(writes, ['POST', 'PATCH']);
  assert.doesNotMatch(comments[0]!.body, /CANARY|settledTurns|attribution/);
  assert.match(comments[0]!.body, /inputTokens \| 1000 \| 80 \| -920/);
  const result = history([issue, issue], api);
  assert.equal(result.samples.length, 1);
  assert.deepEqual(result.samples[0]?.estimate, estimate);
  assert.deepEqual(
    result.estimates.map((v) => v.unit),
    schema.$defs.metrics.required,
  );
  assert.deepEqual(
    result.estimates.map((v) => v.median),
    [null, 80, 10, null, 100, 0],
  );
  assert.equal(result.estimates[1]?.meanAbsoluteError, 920);
  assert.equal(result.estimates[0]?.compared, 0);
  item.state = 'open';
  assert.deepEqual(history([issue], api).samples, []);
});
await test('fail closed on stale, edited, foreign, duplicate and PR destinations', () => {
  const { api, comments, preview, item, writes } = fixture();
  assert.throws(() => preview('reviewed', usage));
  plan(issue, 'estimate', estimate, preview('estimate', estimate), api);
  const first = comments[0]!;
  const digest = preview('reviewed', usage);
  comments[0] = { ...first, body: first.body + 'CANARY' };
  assert.throws(() => plan(issue, 'reviewed', usage, digest, api));
  comments[0] = { ...first, user: { id: 13 } };
  assert.throws(() => preview('reviewed', usage));
  comments[0] = first;
  comments.push(first);
  assert.throws(() => preview('reviewed', usage));
  comments.pop();
  Object.assign(item, { pull_request: {} });
  assert.throws(() => preview('reviewed', usage));
  assert.deepEqual(writes, ['POST']);
});
await test('reject partial history, other targets, suggestion groups and invalid metrics', () => {
  for (const invalid of [
    { historyMayBePartial: true },
    { issue: 'demo/board#43' },
    { attribution: 'verified' },
    { settledTurns: 0 },
    { inputTokens: { known: -1, missing: 0 } },
  ])
    assert.throws(() => selectedUsage({ ...usage, ...invalid }, issue));
  assert.throws(() => selectedUsage({ work: [usage] }, issue));
  assert.equal(
    selectedUsage({ ...usage, inputTokens: { known: 80, missing: 1 }, settledTurns: 2 }, issue)
      .inputTokens,
    null,
  );
  assert.throws(() => fixture().preview('estimate', { ...estimate, prompt: 'CANARY' }));
});
