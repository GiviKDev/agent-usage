import test from 'node:test';
import assert from 'node:assert/strict';
import { correlate, type Span } from '../src/core/correlation.ts';

const node = (
  id: string | null,
  kind: string,
  parent: string | null,
  data: Partial<Span> = {},
): Span => ({
  source: 'demo',
  trace: 't',
  id,
  kind,
  parent,
  ...data,
});
const root = (id: string, session: string, turn: string, units: number | null) =>
  node(id, 'submission', 'host', { session, chat: 'main', turn, units, input: 999 });
const call = (id: string | null, parent: string, input: number, output: number | null) =>
  node(id, 'attempt', parent, { input, output, units: 500 });
const binding = (session: string, turn: string, work: string[]) => ({
  source: 'demo',
  session,
  chat: 'main',
  turn,
  work,
});
const A = 'demo/repo#42',
  B = 'demo/repo#87';
const links = [
  binding('X', '1', [A]),
  binding('X', '2', [B]),
  binding('Y', '1', [A]),
  binding('X', '3', [A]),
  binding('X', '4', [B, A]),
  binding('X', '6', [A]),
  binding('X', '6', [B]),
];
const spans = [
  node('host', 'wrapper', null, { input: 999 }),
  root('a', 'X', '1', 500),
  call('1', 'a', 40, 8),
  node('tool', 'tool', 'a'),
  node('child', 'subagent', 'tool', { units: 500, input: 999 }),
  call('2', 'child', 10, 2),
  root('b', 'X', '2', 240),
  call('3', 'b', 12, null),
  call('4', 'b', 12, 3),
  root('c', 'Y', '1', 200),
  call('5', 'c', 20, 4),
  root('d', 'X', '3', 50),
  call('6', 'd', 5, 1),
  root('e', 'X', '4', 80),
  call('7', 'e', 8, 2),
  root('f', 'X', '5', null),
  call('8', 'f', 3, 0),
  call('9', 'missing', 4, 1),
  root('g', 'X', '6', 60),
  call('10', 'g', 6, 1),
];

await test('P0: independent bucket oracle for tokens and root units', () => {
  const result = correlate(spans, links);
  assert.deepEqual(result.groups, {
    [A]: {
      calls: 4,
      input: 75,
      output: 15,
      missingInput: 0,
      missingOutput: 0,
      units: 750,
      missingUnits: 0,
    },
    [B]: {
      calls: 2,
      input: 24,
      output: 3,
      missingInput: 0,
      missingOutput: 1,
      units: 240,
      missingUnits: 0,
    },
    ['shared ' + A + ' + ' + B]: {
      calls: 1,
      input: 8,
      output: 2,
      missingInput: 0,
      missingOutput: 0,
      units: 80,
      missingUnits: 0,
    },
    unassigned: {
      calls: 2,
      input: 7,
      output: 1,
      missingInput: 0,
      missingOutput: 0,
      units: null,
      missingUnits: 1,
    },
    ambiguous: {
      calls: 1,
      input: 6,
      output: 1,
      missingInput: 0,
      missingOutput: 0,
      units: 60,
      missingUnits: 0,
    },
  });
  assert.deepEqual(result.diagnostics, { missingParent: 1, conflictingBinding: 1, noBinding: 1 });
});

await test('late parents, duplicate routes and seeded permutations preserve facts', () => {
  const expected = correlate(spans, links);
  assert.deepEqual(correlate(spans.toReversed(), links.toReversed()), expected);
  for (let seed = 1; seed <= 20; seed++) {
    let state = seed;
    const shuffled = spans.map((s) => ({
      ...s,
      route: 'second',
      prompt: 'CANARY',
      resource: { name: 'CANARY' },
    }));
    for (let i = shuffled.length - 1; i > 0; i--) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    assert.deepEqual(correlate(shuffled, links), expected);
    assert.deepEqual(correlate([...shuffled, ...spans], links), expected);
  }
  const orphan = call('1', 'a', 40, 8);
  assert.equal(correlate([orphan], links).diagnostics.missingParent, 1);
  assert.equal(correlate([orphan, ...spans], links).groups[A]?.input, 75);
});

await test('issuer and chat are both required, never infer from a reused session', () => {
  const a = root('a', 'X', '1', 10),
    c = call('1', 'a', 10, 2);
  const other = [a, c].map((s) => ({ ...s, source: 'other' }));
  const result = correlate(
    [a, c, ...other, { ...a, id: 'b', chat: 'secondary' }, call('2', 'b', 5, 1)],
    links,
  );
  assert.equal(result.groups[A]?.calls, 1);
  assert.equal(result.groups.unassigned?.calls, 2);
});

await test('bad facts are isolated; cycles terminate and conflicts never pick a winner', () => {
  const bad = [
    node('p', 'tool', 'q'),
    node('q', 'tool', 'p'),
    call('cycle-call', 'p', 1, 1),
    node('u', 'CANARY', null),
    call(null, 'a', 1, 1),
    call('1', 'a', 41, 8),
    call('bad', 'a', -1, 1),
  ];
  const result = correlate([...spans, ...bad], links);
  assert.equal(result.groups[A]?.input, 35);
  for (const reason of ['cycle', 'unknownKind', 'invalidId', 'conflictingSpan', 'invalidMeasure'])
    assert.equal(result.diagnostics[reason], 1);
  assert.deepEqual(correlate([...bad, ...spans], links), result);
  assert.doesNotMatch(JSON.stringify(result), /CANARY/);
});

await test('P1 control: identical observations cannot distinguish swapped task intent', () => {
  // Ground truth stays outside the observations. No skill or MCP invocation.
  const observed = [
    root('a', 'X', '1', 500),
    call('1', 'a', 40, 8),
    root('b', 'X', '2', 240),
    call('2', 'b', 12, 3),
  ];
  const unknown = correlate(observed, []);
  assert.deepEqual(Object.keys(unknown.groups), ['unassigned']);
  assert.equal(unknown.groups.unassigned?.input, 52);
  assert.equal(unknown.groups.unassigned?.units, 740);
  assert.equal(unknown.diagnostics.noBinding, 2);
  for (const [first, second] of [
    [A, B],
    [B, A],
  ] as const) {
    const labeled = correlate(observed, [binding('X', '1', [first]), binding('X', '2', [second])]);
    assert.equal(labeled.groups[first]?.input, 40);
    assert.equal(labeled.groups[second]?.input, 12);
  }
});

await test('P1 control: measure skill-only errors separately from exact submission coverage', () => {
  // A -> B -> A on X; concurrent Y; follow-up without a fresh task selection.
  // The labels are independent of both the skill proposals and the receipts.
  const truth = [A, B, A, B, B];
  const submissions = [
    root('a', 'X', '1', 500),
    root('b', 'X', '2', 240),
    root('c', 'X', '3', 50),
    root('d', 'Y', '1', 200),
    root('e', 'Y', '2', 70),
  ];
  const proposals = [A, A, null, B, null]; // wrong comparison issue, two skipped calls
  const receipts = [
    binding('Y', '1', [B]),
    binding('X', '3', [A]),
    binding('X', '2', [B]),
    binding('X', '1', [A]),
    binding('X', '1', [A]),
  ];
  const observations = submissions.flatMap((s, i) => [s, call('leaf' + i, s.id!, 2 ** i, 1)]);
  const result = correlate(observations.toReversed(), receipts);
  assert.deepEqual(
    [result.groups[A]?.input, result.groups[B]?.input, result.groups.unassigned?.input],
    [5, 10, 16],
  );
  assert.equal(result.groups.unassigned?.units, 70);
  // Score each submission, not just aggregate totals: swaps can conserve usage.
  const assigned = submissions.map((s) => Object.keys(correlate([s], receipts).groups)[0]);
  assert.deepEqual(assigned, [A, B, A, B, 'unassigned']);
  assert.equal(assigned.filter((x, i) => x !== 'unassigned' && x !== truth[i]).length, 0);
  assert.equal(proposals.filter((x) => x !== null).length, 3);
  assert.equal(proposals.filter((x, i) => x === truth[i]).length, 2);
  // A proposal with even a perfect turn ID is not independent intent.
  const unsafe = correlate(observations, [binding('X', '2', [proposals[1]!])]);
  assert.equal(unsafe.groups[A]?.input, 2);
  assert.equal(unsafe.groups[B], undefined);
});
