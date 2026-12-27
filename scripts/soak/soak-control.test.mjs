import process from 'node:process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, copyFileSync, mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { spawnSync } from 'node:child_process';

import { TASK_FILES } from './soak-contract.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const temp = (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), 'aimd-soak-control-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const put = (path, data) => writeFileSync(path, JSON.stringify(data));
test('coverage entries own their marked source and name each executed suite', (t) => {
  const dir = temp(t);
  const tools = resolve(dir, 'scripts/soak');
  mkdirSync(tools, { recursive: true });
  for (const file of ['coverage.mjs', 'assert-coverage-map.mjs', 'soak-contract.mjs', 'test-inventory.json'])
    copyFileSync(resolve(root, 'scripts/soak', file), resolve(tools, file));
  cpSync(resolve(root, 'scripts/soak/profiles'), resolve(tools, 'profiles'), { recursive: true });
  const map = JSON.parse(readFileSync(resolve(root, 'scripts/soak/coverage-map.json')));
  for (const entry of map.entries) {
    for (const name of [entry.source, ...entry.tests]) {
      mkdirSync(resolve(dir, name, '..'), { recursive: true });
      copyFileSync(resolve(root, name), resolve(dir, name));
    }
  }
  const check = () => {
    put(resolve(tools, 'coverage-map.json'), map);
    return spawnSync(process.execPath, [resolve(tools, 'assert-coverage-map.mjs')], { encoding: 'utf8' });
  };
  assert.equal(check().status, 0);
  const entry = map.entries.find((e) => e.id === 'math-preview');
  const source = entry.source;
  entry.source = entry.tests[0];
  assert.match(check().stderr, /math-preview.*marker/);
  entry.source = source;
  entry.tests = entry.tests.filter((file) => !file.endsWith(TASK_FILES['math-preview']));
  assert.match(check().stderr, /math-preview.*suite/);
});
