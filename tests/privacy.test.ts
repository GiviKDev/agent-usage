import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

await test('CLI output and parse failures do not echo synthetic content or paths', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'CANARY-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'sample.txt');
  const probe = (data: string, code: number) => {
    writeFileSync(file, data);
    const result = spawnSync(process.execPath, ['src/probe.ts', file], { encoding: 'utf8' });
    assert.equal(result.status, code);
    assert.doesNotMatch(result.stdout + result.stderr, /CANARY/);
  };
  probe(
    JSON.stringify({
      attributes: { 'gen_ai.operation.name': 'chat', prompt: 'CANARY', tool: { args: 'CANARY' } },
      resource: { name: 'CANARY' },
    }),
    0,
  );
  probe('{"CANARY":', 1);
  probe('{"unknown":"CANARY"}', 2);
});
