import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, split, counterDelta, type Turn } from '../src/core/accounting.ts';

const a: Turn = {
  chat: 'a',
  turn: '1',
  revision: 2,
  inclusiveInput: 100,
  nanoAiu: 500,
  status: 'completed',
};
const b: Turn = { ...a, chat: 'b', inclusiveInput: 20, nanoAiu: 200 };

await test('inclusive totals replace updates and reconnect snapshots without adding direct or child counts', () => {
  const final = {
    ...a,
    lastCall: 15,
    direct: 70,
    child: 30,
    draft: 'CANARY',
    tool: { error: 'CANARY' },
  };
  const stream = [{ ...a, revision: 1, inclusiveInput: 40 }, final, final, b, final];
  const expected = {
    input: 120,
    units: 700,
    missingInput: 0,
    missingUnits: 0,
    pending: 0,
    conflicts: 0,
    residual: 60,
  };
  assert.deepEqual(summarize(stream, 760), expected);
  assert.deepEqual(summarize(stream.toReversed(), 760), expected);
  assert.deepEqual(summarize([a, { ...b, inclusiveInput: null }], 760), {
    ...expected,
    input: 100,
    missingInput: 1,
  });
});

await test('queued work, late cancellation, conflicting revisions and reset remain distinct', () => {
  const queued = { ...b, status: 'queued' as const };
  assert.equal(summarize([queued], null).pending, 1);
  const cancel = {
    ...a,
    revision: 3,
    status: 'cancelled' as const,
    inclusiveInput: 0,
    nanoAiu: null,
  };
  const r = summarize([cancel, a, queued], null);
  assert.equal(r.input, 0);
  assert.equal(r.missingUnits, 1);
  assert.equal(r.units, null);
  assert.equal(summarize([a, { ...a, nanoAiu: 501 }], 760).conflicts, 1);
  assert.deepEqual(
    [counterDelta(null, 100), counterDelta(100, 100), counterDelta(100, 130), counterDelta(130, 5)],
    [null, 0, 30, null],
  );
  assert.throws(() => summarize([{ ...a, inclusiveInput: -1 }], null), RangeError);
});

await test('reviewed allocations conserve units, reject stale edits and leave original available for undo', () => {
  const original = 5;
  const weights = new Map([
    ['B', 5000],
    ['A', 5000],
  ] as const);
  assert.deepEqual(
    [...split(original, weights, 2, 2)],
    [
      ['A', 3],
      ['B', 2],
    ],
  );
  assert.throws(() => split(original, weights, 1, 2), /Stale/);
  assert.throws(() => split(original, new Map([['A', 99]]), 2, 2), /basis/);
  assert.equal(split(original, new Map([['shared', 10000]]), 3, 3).get('shared'), 5);
  for (const n of [0, 1, 9, 17, Number.MAX_SAFE_INTEGER]) {
    const amounts = split(
      n,
      new Map([
        ['A', 1234],
        ['B', 8766],
      ]),
      0,
      0,
    );
    assert.equal(
      [...amounts.values()].reduce((x, y) => x + y, 0),
      n,
    );
  }
});
