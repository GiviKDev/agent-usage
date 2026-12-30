import test from 'node:test';
import assert from 'node:assert/strict';
import { planDelivery } from '../src/github-plan.ts';

const base = {
  complete: true,
  pending: false,
  issue: null,
  pr: null,
  linkedIssues: [],
  parent: null,
  hasDiff: true,
};

await test('issue first: prepare only the missing PR and link', () => {
  assert.deepEqual(planDelivery({ ...base, issue: 42 }), ['draft-pr', 'link']);
  assert.deepEqual(planDelivery({ ...base, issue: 42, hasDiff: false }), []);
});

await test('PR first: no duplicate PR or assumed allocation across linked issues', () => {
  const review = { ...base, pr: 87, hasDiff: false };
  assert.deepEqual(planDelivery(review), ['create-issue', 'link']);
  assert.deepEqual(planDelivery({ ...review, linkedIssues: [42, 57] }), []);
  assert.deepEqual(planDelivery({ ...review, issue: 42, linkedIssues: [57] }), ['link']);
});

await test('discovery: parent, draft and link converge on retry after fresh reads', () => {
  const intent = { ...base, parent: 10 };
  assert.deepEqual(planDelivery(intent), ['create-sub-issue', 'draft-pr', 'link']);
  assert.deepEqual(planDelivery({ ...intent, pending: true }), ['reconcile']);
  const recovered = { ...intent, issue: 42, currentParent: 10, pr: 87 };
  assert.deepEqual(planDelivery(recovered), ['link']);
  assert.deepEqual(planDelivery({ ...recovered, linkedIssues: [42] }), []);
  assert.deepEqual(planDelivery({ ...base, hasDiff: false }), ['create-issue']);
});

await test('incomplete reads, conflicting parent or invalid identity never propose writes', () => {
  for (const delta of [
    { complete: false },
    { pending: undefined },
    { issue: 0 },
    { issue: 42, parent: 42 },
    { issue: 42, parent: 10, currentParent: 20 },
    { linkedIssues: [42] },
    { issue: 42, pr: 42 },
    { issue: undefined },
  ]) {
    assert.deepEqual(planDelivery({ ...base, ...delta }), ['reconcile']);
  }
});
