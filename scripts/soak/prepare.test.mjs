/* global process, AbortSignal */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { URL } from 'node:url';
import { parse } from 'yaml';
import { DOM_NODE_RANGE, NODE_RANGE } from './runtime.mjs';
import { toolchain } from './prepare.mjs';

test('worker ranges track the locked build, test and DOM tools', () => {
  const lock = parse(readFileSync(new URL('../../pnpm-lock.yaml', import.meta.url), 'utf8'));
  const ranges = (name) =>
    Array.from(
      new Set(
        Object.entries(lock.packages)
          .filter(([id]) => id.startsWith(name + '@'))
          .map(([, p]) => p.engines.node)
      )
    );
  assert.deepEqual(ranges('tsdown'), [NODE_RANGE]);
  assert.deepEqual(ranges('vitest'), ['^22.12.0 || ^24.0.0 || >=26.0.0']);
  assert.deepEqual(ranges('jsdom'), [DOM_NODE_RANGE]);
});

// Keep the preferred major different from this test process. Neither the
// user's version manager nor a real package manager participates.
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'soak-prepare-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pin = process.versions.node.startsWith('24.') ? '22.23.5' : '24.22.3';
  writeFileSync(join(root, '.nvmrc'), 'v' + pin + '\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ packageManager: 'pnpm@11.20.0' }));
  writeFileSync(join(root, 'pnpm'), '#!/bin/sh\necho "$TEST_PNPM"\n', { mode: 0o700 });
  const prepare = new URL('./prepare.mjs', import.meta.url).href;
  const run = (version = '11.20.0') =>
    spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'import {localNode, toolchain} from ' +
          JSON.stringify(prepare) +
          ';' +
          'console.log(JSON.stringify({selected:localNode("."),...await toolchain(".")}))',
      ],
      { cwd: root, encoding: 'utf8', timeout: 5000, env: { HOME: root, PATH: root, TEST_PNPM: version } }
    );
  const selected = () => {
    const child = run();
    assert.equal(child.status, 0, child.stderr);
    return JSON.parse(child.stdout);
  };
  return { root, pin, run, selected };
}

test('a supported local runtime may differ from the CI major while pnpm must stay pinned', (t) => {
  const { run, selected } = fixture(t);
  assert.deepEqual(selected(), { selected: process.execPath, node: process.version, pnpm: '11.20.0' });
  const mismatch = run('11.20.1');
  assert.notEqual(mismatch.status, 0);
  assert.match(mismatch.stderr, /Expected pnpm 11\.20\.0, found 11\.20\.1/);
});

test('a cold package manager lookup can be interrupted before installation', async (t) => {
  const { root } = fixture(t);
  writeFileSync(join(root, 'pnpm'), '#!/bin/sh\nexec /bin/sleep 30\n');
  await assert.rejects(toolchain(root, AbortSignal.timeout(300), { PATH: root }), /pnpm --version interrupted/);
});

test('the preferred installation must be an executable file at the exact CI pin', (t) => {
  const { root, pin, selected } = fixture(t);
  const mise = join(root, '.local/share/mise/installs/node', pin, 'bin');
  const nvm = join(root, '.nvm/versions/node', 'v' + pin, 'bin');
  mkdirSync(mise, { recursive: true });
  mkdirSync(nvm, { recursive: true });
  writeFileSync(join(mise, 'node'), 'incomplete install', { mode: 0o600 });
  assert.equal(selected().selected, process.execPath);
  writeFileSync(join(nvm, 'node'), '#!/bin/sh\n', { mode: 0o700 });
  assert.equal(selected().selected, join(nvm, 'node'));
  rmSync(join(mise, 'node'));
  writeFileSync(join(mise, 'node'), '#!/bin/sh\n', { mode: 0o700 });
  assert.equal(selected().selected, join(mise, 'node'));
});
