import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect } from './impact.mjs';

for (const quote of ['true', 'false'])
  test(`classifies raw paths and declarations with core.quotePath=${quote}`, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'soak-paths-'));
    t.after(() => rmSync(cwd, { force: true, recursive: true }));
    const git = (...args) =>
      execFileSync(
        'git',
        ['-c', 'user.email=a@example.org', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args],
        { cwd, encoding: 'utf8' }
      ).trim();
    git('init', '-q');
    git('config', 'core.quotePath', quote);
    const commit = () => {
      git('add', '-A');
      git('commit', '-qm', 'test');
      return git('rev-parse', 'HEAD');
    };
    const check = () => {
      const base = git('rev-parse', 'HEAD');
      return inspect(base, commit(), cwd);
    };
    const corpus = 'corpus/documents/';
    const file = (name) => join(cwd, name);
    for (const dir of ['docs', corpus, 'packages/engine/src']) mkdirSync(file(dir), { recursive: true });
    writeFileSync(file('README.md'), '');
    commit();
    const names = ['中文', ' before', 'after ', 'quote"', 'line\nbreak', 'with\ttab'];
    for (const name of names) writeFileSync(file(corpus + name), '');
    const added = check();
    for (const name of names) assert.ok(added.reasons.some((reason) => reason.startsWith(corpus + name + ':')));
    for (const name of names) renameSync(file(corpus + name), file('docs/' + name + '.md'));
    assert.equal(check().required, true);
    for (const name of names) writeFileSync(file('docs/' + name + '.md'), 'changed');
    assert.equal(check().required, false);
    const declarations = ['ts', 'mts', 'cts'].map((ext) => file('packages/engine/src/module.d.' + ext));
    for (const path of declarations) writeFileSync(path, 'declare const x: number');
    assert.equal(check().required, false);
    for (const path of declarations) writeFileSync(path, 'declare const x: string');
    assert.equal(check().required, false);
    for (const path of declarations) rmSync(path);
    assert.equal(check().required, false);
    for (const path of declarations) writeFileSync(path, 'declare const x: number');
    writeFileSync(file('packages/engine/src/runtime.ts'), 'export const x = 1');
    assert.deepEqual(check().suites, ['engine', 'core', 'react', 'vue']);
  });

test('only release train tags can shorten the automatic comparison range', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'soak-tags-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.email=a@example.org', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' }
    ).trim();
  git('init', '-q');
  git('commit', '--allow-empty', '-qm', 'initial');
  const base = git('rev-parse', 'HEAD');
  assert.equal(inspect(undefined, 'HEAD', cwd).base, null);
  git('tag', 'v1.0.0');
  mkdirSync(join(cwd, 'corpus/documents'), { recursive: true });
  writeFileSync(join(cwd, 'corpus/documents/a.md'), 'input');
  git('add', '-A');
  git('commit', '-qm', 'input');
  git('tag', 'v2-temp');
  git('tag', 'v3.13.3');
  git('tag', 'rehype-katex-v1.0.0');
  git('branch', 'v1.0.0');
  git('commit', '--allow-empty', '-qm', 'docs');
  const result = inspect(undefined, 'HEAD', cwd);
  assert.equal(result.base, base);
  assert.equal(result.required, true);
});
