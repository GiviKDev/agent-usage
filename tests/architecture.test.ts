import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname, sep } from 'node:path';
import test from 'node:test';
import { parseSync, Visitor } from 'oxc-parser';

const core = resolve('src/core');

// Every file is checked, so a helper cannot introduce an indirect dependency.
// Use syntax nodes, not text matching: don't mistake comments for imports.
function checkCore(file: string, source: string) {
  const parsed = parseSync(file, source);
  assert.equal(parsed.errors.length, 0, 'Unparseable core module: ' + file);
  function dependency(specifier: string) {
    const path = relative(core, resolve(dirname(file), specifier));
    if (
      !specifier.startsWith('.') ||
      !specifier.endsWith('.ts') ||
      specifier.includes('%') ||
      specifier.includes('\\') ||
      isAbsolute(path) ||
      path.startsWith('..' + sep)
    )
      throw new Error('Outside core: ' + file);
  }
  const forbidden = () => {
    throw new Error('Indirect module loading: ' + file);
  };
  new Visitor({
    ImportDeclaration(node) {
      dependency(node.source.value);
    },
    ExportNamedDeclaration(node) {
      if (node.source) dependency(node.source.value);
    },
    ExportAllDeclaration(node) {
      dependency(node.source.value);
    },
    ImportExpression: forbidden,
    TSImportType: forbidden,
    TSImportEqualsDeclaration: forbidden,
    CallExpression(node) {
      if (node.callee.type === 'Identifier' && node.callee.name === 'require') forbidden();
    },
  }).visit(parsed.program);
}

await test('core dependencies remain inside core, including type imports and re-exports', () => {
  const files = readdirSync(core, { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('.ts'),
  );
  assert.ok(files.length > 0);
  for (const name of files) {
    const file = resolve(core, name);
    checkCore(file, readFileSync(file, 'utf8'));
  }
});

await test('architecture rule rejects actual violations, not comments', () => {
  const path = resolve(core, 'example.ts');
  checkCore(path, "// import 'node:fs'\nexport { split } from './accounting.ts';");
  for (const source of [
    "import 'node:fs';",
    "import type {X} from '../github.ts';",
    "export * from './../storage.ts';",
    "export { default } from 'vscode';",
    'import(name);',
    "import('./accounting.ts');",
    "require('fs');",
    "type T = import('fs').Stats;",
  ]) {
    assert.throws(() => checkCore(path, source), /Outside core|Indirect module/);
  }
});

await test('source and tests cannot silently fall outside TypeScript discovery', () => {
  for (const dir of ['src', 'tests']) {
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' });
    assert.deepEqual(
      files.filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !f.endsWith('.ts')),
      [],
    );
    if (dir === 'tests')
      assert.deepEqual(
        files.filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')),
        [],
      );
  }
});
