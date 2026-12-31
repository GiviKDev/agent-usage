import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function run(file: string, ...args: string[]) {
  const result = spawnSync(process.execPath, ['src/' + file + '.ts', ...args], {
    encoding: 'utf8',
    timeout: 10000,
  });
  assert.ifError(result.error);
  return result;
}

await test('report CLI matches the independent sample totals and hides paths on failure', () => {
  const r = run('report', 'examples/usage.json', 'examples/links.json');
  assert.equal(r.status, 0);
  const data: unknown = JSON.parse(r.stdout);
  assert.ok(data && typeof data === 'object' && 'observed' in data);
  assert.deepEqual(data.observed, {
    calls: 6,
    input: 3270,
    output: 625,
    missingInput: 0,
    missingOutput: 1,
  });
  const bad = run('report', 'CANARY', 'examples/links.json');
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stderr + bad.stdout, /CANARY/);
});

await test('policy and field preview CLIs validate locally without GitHub access', () => {
  assert.equal(run('repository', 'validate').status, 0);
  const r = run('github-preview');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /offline-preview/);
  const bad = run('github-preview', 'examples/links.json');
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
});

await test('single-issue command returns only scoped request counts and fails closed', () => {
  const paths = ['examples/usage.json', 'examples/links.json'];
  const r = run('report', '--work', 'demo/board#42', ...paths);
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /alpha|beta|#57|#87/);
  assert.match(r.stdout, /"input": 2000/);
  const bad = run('report', '--work', 'CANARY', ...paths);
  assert.equal(bad.status, 1);
  assert.doesNotMatch(bad.stderr + bad.stdout, /CANARY/);
});

await test('AHP command errors do not echo input or raw errors', () => {
  const r = run('ahp-pilot', '--unknown', 'CANARY');
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert.doesNotMatch(r.stderr, /CANARY|stack|Error:/);
});
