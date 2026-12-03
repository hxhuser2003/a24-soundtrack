import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sourceClosure, sourceIdentity } from '../source-identity';

test('the closure follows relative and @/ imports, and a transitive change changes the hash', () => {
  const root = mkdtempSync(join(tmpdir(), 'a24-identity-'));
  try {
    mkdirSync(join(root, 'lib'));
    mkdirSync(join(root, 'scripts'));
    writeFileSync(join(root, 'scripts/run.mts'), 'import { a } from "../lib/a";\nimport fs from "node:fs";\n');
    writeFileSync(join(root, 'lib/a.ts'), 'import type { B } from "@/lib/b";\nexport const a = 1;\n');
    writeFileSync(join(root, 'lib/b.ts'), 'export { c } from "./c";\nexport type B = 1;\n');
    writeFileSync(join(root, 'lib/c.ts'), 'export const c = 1;\n');
    writeFileSync(join(root, 'lib/unused.ts'), 'export const u = 1;\n');
    writeFileSync(join(root, 'package-lock.json'), '{}');
    assert.deepEqual(sourceClosure(['scripts/run.mts'], root), ['lib/a.ts', 'lib/b.ts', 'lib/c.ts', 'scripts/run.mts']);
    const before = sourceIdentity(['scripts/run.mts'], root);
    assert.ok(before.files.includes('package-lock.json'));
    writeFileSync(join(root, 'lib/c.ts'), 'export const c = 2;\n');
    assert.notEqual(sourceIdentity(['scripts/run.mts'], root).hash, before.hash);
    writeFileSync(join(root, 'lib/unused.ts'), 'export const u = 2;\n');
    const after = sourceIdentity(['scripts/run.mts'], root).hash;
    writeFileSync(join(root, 'lib/unused.ts'), 'export const u = 3;\n');
    assert.equal(sourceIdentity(['scripts/run.mts'], root).hash, after);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an unresolvable local import fails closed', () => {
  const root = mkdtempSync(join(tmpdir(), 'a24-identity-'));
  try {
    writeFileSync(join(root, 'run.mts'), 'import { x } from "./missing";\n');
    assert.throws(() => sourceClosure(['run.mts'], root), /Cannot resolve "\.\/missing"/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the live evaluator fingerprint covers every current behavior dependency', () => {
  const files = sourceClosure(['scripts/eval.mts'], resolve('.'));
  for (const f of ['lib/agent.ts', 'lib/llm.ts', 'lib/tools.ts', 'lib/reasons.ts', 'lib/playlist.ts', 'lib/lyrics.ts', 'lib/lyrics-policy.ts', 'lib/lyrics-guidance.ts', 'lib/scene-guidance.ts', 'scripts/source-identity.ts']) {
    assert.ok(files.includes(f), `${f} missing from ${files.join(', ')}`);
  }
});
