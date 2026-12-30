import assert from 'node:assert/strict';
import test from 'node:test';
import desired from '../.github/repository.json' with { type: 'json' };
import { reconcile, validate, notFound } from '../src/repository.ts';

const target = 'demo/agent-usage';
const repo = {
  full_name: target,
  id: 123,
  visibility: 'public',
  archived: false,
  permissions: { admin: true },
  ...desired.settings,
};
type Api = Parameters<typeof reconcile>[0];

await test('reject unknown keys, unexpected visibility, missing permissions and partial reads', () => {
  validate(desired);
  for (const invalid of [
    { ...desired, visibility: 'private' },
    { ...desired, settings: { ...desired.settings, archived: true } },
    null,
  ])
    assert.throws(() => validate(invalid));
  for (const invalid of [
    notFound,
    { ...repo, permissions: {} },
    { ...repo, description: undefined },
    { ...repo, visibility: 'private' },
    { ...repo, full_name: 'another/name' },
    { ...repo, archived: true },
  ]) {
    assert.throws(() => reconcile(() => invalid, target));
  }
});

await test('fresh plan changes only managed drift, verifies and converges', () => {
  let state = { ...repo, description: 'previous', unmanaged: true };
  const writes: string[] = [];
  const api: Api = (method, path, body) => {
    assert.equal(path, 'repos/' + target);
    if (method === 'PATCH') {
      writes.push(method);
      assert.deepEqual(body, { description: desired.settings.description });
      state = { ...state, description: desired.settings.description };
    }
    return state;
  };
  const plan = reconcile(api, target);
  assert.equal(writes.length, 0);
  assert.throws(() => reconcile(api, target, false, 'invalid'), /unapproved/);
  assert.throws(
    () => reconcile(() => ({ ...state, id: 456 }), target, false, plan.digest),
    /changed/,
  );
  assert.equal(reconcile(api, target, false, plan.digest).verified, true);
  assert.equal(reconcile(api, target, false, reconcile(api, target).digest).changed, false);
  assert.deepEqual(writes, ['PATCH']);
});

await test('bootstrap is explicit, personal, public and never retried blindly', () => {
  let exists = false;
  const api: Api = (method, path, body) => {
    if (path === 'user') return { login: 'demo', id: 1 };
    if (method === 'POST') {
      assert.equal(path, 'user/repos');
      assert.equal(body?.private, false);
      assert.equal(body?.auto_init, false);
      exists = true;
    }
    return exists ? repo : notFound;
  };
  assert.throws(() => reconcile(api, 'other/agent-usage', true));
  const plan = reconcile(api, target, true);
  assert.equal(exists, false);
  assert.equal(reconcile(api, target, true, plan.digest).verified, true);
  assert.throws(() => reconcile(api, target, true, plan.digest), /exists/);
});

await test('failed post-write verification stops after one attempt', () => {
  let writes = 0;
  const api: Api = (method) => {
    if (method === 'PATCH') writes++;
    return { ...repo, has_issues: false };
  };
  assert.throws(() => reconcile(api, target, false, reconcile(api, target).digest), /not verified/);
  assert.equal(writes, 1);
});
