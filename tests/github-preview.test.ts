import assert from 'node:assert/strict';
import test from 'node:test';
import { preview } from '../src/github-preview.ts';
import fixture from '../examples/github-snapshot.json' with { type: 'json' };
import schema from '../github/fields.json' with { type: 'json' };

await test('reuse known owner fields, avoid shadow columns, and converge after provisioning', () => {
  const first = preview(fixture);
  assert.equal(first.blocked, false);
  assert.deepEqual(
    first.fields.map((f) => f.action),
    ['propose-column', ...Array(3).fill('propose-definition')],
  );
  const fields = schema.fields.map((field) => ({
    ...field,
    identityVerified: true,
    visibility: 'restricted',
    exposed: true,
  }));
  const next = preview({ ...fixture, fields, remainingOwnerSlots: 0, remainingProjectSlots: 0 });
  assert.equal(next.blocked, false);
  assert.ok(next.fields.every((f) => f.action === 'reuse'));
});

await test('block incomplete reads, collisions, unsafe visibility and exhausted capacity', () => {
  assert.throws(() => preview({ ...fixture, complete: false }));
  for (const changes of [
    { remainingProjectSlots: 3 },
    { remainingOwnerSlots: 2 },
    { fields: [...fixture.fields, ...fixture.fields] },
    { fields: [{ ...fixture.fields[0], visibility: 'public' }] },
    { fields: [{ ...fixture.fields[0], unit: 'seconds' }] },
  ]) {
    assert.equal(preview({ ...fixture, ...changes }).blocked, true);
  }
});
