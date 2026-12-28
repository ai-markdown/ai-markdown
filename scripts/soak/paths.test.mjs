import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forRelease, inspect } from './impact.mjs';
import { SUITES } from './soak-contract.mjs';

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

test('the candidate pins a published train instead of inferring publication from pushed tags', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'soak-tags-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.email=a@example.org', '-c', 'user.name=test', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' }
    ).trim();
  git('init', '-q');
  const pointer = join(cwd, 'scripts/soak/train-base.json');
  const commit = (name) => {
    git('add', '-A');
    git('commit', '-qm', name);
    return git('rev-parse', 'HEAD');
  };
  const fallback = () => {
    const result = inspect(undefined, 'HEAD', cwd);
    assert.equal(result.base, null);
    assert.equal(result.required, true);
    assert.deepEqual(result.suites, SUITES);
    assert.equal(result.smokeRequired, true);
    const standalone = forRelease(result, 'rehype-katex-v1.0.0');
    assert.equal(standalone.required, false);
    assert.equal(standalone.smokeRequired, true);
  };
  writeFileSync(join(cwd, 'package.json'), '{"version":"1.0.0"}');
  commit('initial');
  const base = git('rev-parse', 'HEAD');
  fallback();
  git('tag', '-a', 'v1.0.0', '-m', 'published');
  mkdirSync(join(cwd, 'scripts/soak'), { recursive: true });
  writeFileSync(pointer, JSON.stringify({ tag: 'v1.0.0', commit: base }));
  const pinned = commit('record publication');
  const clean = inspect(undefined, pinned, cwd);
  assert.equal(clean.base, base);
  assert.equal(clean.required, false);
  assert.equal(clean.smokeRequired, false);
  mkdirSync(join(cwd, 'corpus/documents'), { recursive: true });
  writeFileSync(join(cwd, 'corpus/documents/a.md'), 'input');
  writeFileSync(join(cwd, 'package.json'), '{"version":"1.0.1"}');
  const failed = commit('input');
  git('tag', 'v2-temp');
  git('tag', 'v1.0.1');
  assert.equal(inspect(undefined, failed, cwd).base, base);
  git('tag', 'rehype-katex-v1.0.0');
  git('branch', 'v1.0.0');
  git('commit', '--allow-empty', '-qm', 'docs');
  writeFileSync(pointer, JSON.stringify({ tag: 'v1.0.1', commit: failed }));
  fallback();
  const recovery = (tag, commit) => inspect(undefined, 'HEAD', cwd, undefined, { tag, commit });
  assert.equal(recovery('v1.0.10', failed).base, null);
  assert.equal(recovery('v1.0.1', base).base, null);
  const result = recovery('v1.0.1', failed);
  assert.equal(result.base, base);
  assert.equal(result.required, true);
  assert.equal(inspect(failed, 'HEAD', cwd).required, false);
  git('tag', 'v1.0.10', failed);
  assert.equal(recovery('v1.0.1', failed).base, null);
  git('tag', '-d', 'v1.0.1', 'v1.0.10');
  assert.equal(inspect(undefined, 'HEAD', cwd).base, base);
  git('tag', '-d', 'v1.0.0');
  fallback();
  git('tag', 'v1.0.0', failed);
  fallback();
  git('tag', '-f', 'v1.0.0', base);
  git('tag', 'v9.9.9', base);
  for (const value of [
    'bad json',
    { tag: 'v1.0.0', commit: base.slice(0, 8) },
    { tag: 'v9.9.9', commit: base },
    { tag: 'rehype-katex-v1.0.0', commit: failed },
  ]) {
    writeFileSync(pointer, typeof value === 'string' ? value : JSON.stringify(value));
    commit('untrusted base');
    fallback();
    assert.equal(inspect(undefined, pinned, cwd).base, base);
  }
  const branch = git('branch', '--show-current');
  git('switch', '-qc', 'other', base);
  writeFileSync(join(cwd, 'package.json'), '{"version":"1.0.2"}');
  const other = commit('other branch');
  git('tag', 'v1.0.2');
  git('switch', '-q', branch);
  writeFileSync(pointer, JSON.stringify({ tag: 'v1.0.2', commit: other }));
  commit('unrelated train');
  fallback();
  writeFileSync(pointer, JSON.stringify({ tag: 'v1.0.0', commit: base }));
  commit('restore published base');
  assert.equal(inspect(undefined, 'HEAD', cwd).base, base);
  // A merge candidate can introduce an unrecorded train via its second parent.
  git('merge', '--no-ff', '-s', 'ours', '-m', 'merge side branch', other);
  fallback();
});
