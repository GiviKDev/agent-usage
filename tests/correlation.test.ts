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
