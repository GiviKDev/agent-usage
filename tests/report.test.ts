import test from 'node:test';
import assert from 'node:assert/strict';
import { delivery, report } from '../src/core/report.ts';
import { probe } from '../src/probe.ts';
import { readFileSync } from 'node:fs';
import events from '../examples/usage.json' with { type: 'json' };
import links from '../examples/links.json' with { type: 'json' };

const call = events[1];
assert.ok(call);
await test('offline report rejects mixed sources instead of sharing a turn binding', () => {
  assert.throws(() => report([call, { ...call, source: 'another' }], links), /Mixed source/);
});
await test('probe counts flat and nested fields without emitting their values', async () => {
  const lines = readFileSync(
    new URL('../examples/trace-sample.txt', import.meta.url),
    'utf8',
  ).split('\n');
  const r = await probe([...lines, '{"unknown":"secret"}']);
  assert.deepEqual(r, {
    records: 4,
    unsupported: 1,
    chat: 2,
    summaries: 1,
    other: 0,
    chatWithIds: 2,
    chatWithConversation: 1,
    chatWithBothTokenFields: 1,
  });
});

await test('malformed probe input fails', async () => {
  await assert.rejects(probe(['not json']));
});
const demo = report(events, links);
const find = (name: string) => {
  const g = demo.groups.find((g) => g.bucket === name);
  assert.ok(g);
  return g;
};

await test('a switch and two PRs in the same session do not inflate totals', () => {
  assert.equal(find('demo/board#42').input, 2000);
  assert.equal(find('demo/board#42').output, 400);
  assert.equal(find('demo/board#57').input, 600);
  assert.equal(demo.observed.calls, 6);
  assert.equal(demo.observed.input, 3270);
  assert.equal(demo.duplicates, 1);
  assert.equal(demo.excluded, 1);
});

await test('parallel sessions with identical turn names stay separate', () => {
  assert.equal(find('demo/board#57').calls, 2);
  assert.equal(find('demo/board#57').missingOutput, 1);
  assert.equal(demo.observed.output, 625);
});

await test('shared work is conserved and unlinked calls stay visible', () => {
  assert.equal(find('shared demo/board#42 + demo/board#57').input, 600);
  assert.equal(find('unassigned').input, 70);
  for (const key of ['input', 'output', 'calls', 'missingInput', 'missingOutput'] as const)
    assert.equal(
      demo.groups.reduce((s, g) => s + (g[key] ?? 0), 0),
      demo.observed[key],
    );
});

await test('missing, zero, invalid and overflow are distinct', () => {
  const r = report([{ ...call, input: null, output: 0 }], []);
  assert.equal(r.observed.input, null);
  assert.equal(r.observed.output, 0);
  for (const input of [-1, '2', 0.1, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => report([{ ...call, input }], []));
  assert.throws(() => report([call, { ...call, span: 'new', input: Number.MAX_SAFE_INTEGER }], []));
});

await test('a missing or unknown turn is never guessed', () => {
  for (const turn of [undefined, 'other'])
    assert.equal(report([{ ...call, turn }], links).groups[0]?.bucket, 'unassigned');
});

await test('reject conflicting imports, invalid IDs and ambiguous mappings', () => {
  assert.throws(() => report([call, { ...call, output: 0 }], links));
  assert.throws(() => report([{ ...call, span: null }], links));
  assert.throws(() => report([call], [...links, links[0]]));
  assert.throws(() => report([call], [{ ...links[0], work: ['invalid'] }]));
  assert.throws(() => report([{ ...call, op: 'other' }], links));
});

await test('output contains only aggregate metadata and is replay-safe', () => {
  assert.deepEqual(report([...events].reverse(), links), demo);
  const r = report([{ ...call, prompt: 'private text', path: 'private path' }], links);
  assert.doesNotMatch(JSON.stringify(r), /private|alpha|prompt|path/);
});

await test('an existing PR can be the primary work item', () => {
  const r = report([call], [{ ...links[0], work: ['Demo/Board#87', 'demo/board#87'] }]);
  assert.equal(r.groups[0]?.bucket, 'demo/board#87');
});

await test('delivery scopes one issue, removes replay and excludes shared work and PR copies', () => {
  const r = delivery(events, links, 'Demo/Board#42');
  assert.equal(r.coverage, 'observed');
  assert.deepEqual(r.turns, [
    {
      calls: 2,
      input: 2000,
      output: 400,
      missingInput: 0,
      missingOutput: 0,
      requests: [
        { input: 1200, output: 300 },
        { input: 800, output: 100 },
      ],
    },
  ]);
  assert.doesNotMatch(JSON.stringify(r), /alpha|beta|#57|#87|#89|trace|span/);
  assert.equal(delivery(events, links, 'demo/board#87').coverage, 'unavailable');
  const partial = delivery(events, links, 'demo/board#57');
  assert.equal(partial.coverage, 'partial');
  assert.equal(partial.turns.length, 2);
  assert.equal(partial.observed?.missingOutput, 1);
});

await test('delivery isolates chat reuse and distinguishes missing observations from measured zero', () => {
  const target = 'demo/board#42';
  const mapped = [
    { ...links[0], chat: 'first' },
    { ...links[0], chat: 'second' },
  ];
  const first = { ...call, chat: 'first', input: 0, output: 0 };
  const second = { ...call, chat: 'second', span: 'other' };
  const partial = delivery([first, { ...call, span: 'unscoped' }], mapped, target);
  assert.equal(partial.missingTurns, 1);
  assert.equal(partial.observed?.input, 0);
  assert.equal(partial.coverage, 'partial');
  assert.equal(delivery([first, second], mapped, target).coverage, 'observed');
  assert.equal(delivery([call], mapped, target).coverage, 'unavailable');
  assert.equal(
    delivery([{ ...first, input: null, output: null }], mapped, target).coverage,
    'unavailable',
  );
  assert.throws(
    () => delivery([first, { ...first, chat: 'second' }], mapped, target),
    /Conflicting/,
  );
});
