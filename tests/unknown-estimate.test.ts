import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, render } from '../src/summary.ts';

const estimate = {
  developerMinutes: null,
  inputTokens: null,
  outputTokens: null,
  cachedTokens: null,
  summedTurnMs: null,
  nanoAiu: null,
};
const actual = { ...estimate, nanoAiu: 0 };
const summary = {
  version: 1 as const,
  issue: 'demo/board#42',
  estimate,
  actual,
};

await test('round-tripping keeps unknown estimates null and zero actual units', () => {
  const parsed = parse(render(summary), summary.issue);

  assert.deepEqual(summary.estimate, {
    developerMinutes: null,
    inputTokens: null,
    outputTokens: null,
    cachedTokens: null,
    summedTurnMs: null,
    nanoAiu: null,
  });
  assert.equal(summary.actual.nanoAiu, 0);
  assert.deepEqual(parsed, summary);
});
