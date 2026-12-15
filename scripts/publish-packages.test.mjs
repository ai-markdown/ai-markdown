/* global process, Response, console */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  chmodSync,
  rmSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { registryMetadata } from './registry-metadata.mjs';
import { INDEPENDENT, RELEASE_TAG_PATTERN, releaseDirectories } from './release-packages.mjs';

function mockRegistry(t, responses) {
  const delays = [];
  let now = Date.parse('2026-01-01T00:00:00Z');
  t.mock.method(Date, 'now', () => now);
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'setTimeout', (resolve, ms) => {
    delays.push(ms);
    now += ms;
    resolve();
  });
  const requests = t.mock.method(globalThis, 'fetch', async () => {
    const response = responses.shift();
    if (response instanceof Error) throw response;
    assert(response, 'unexpected registry request');
    return response;
  });
  return { delays, requests: requests.mock };
}

test('registry reads respect Retry-After and keep installer headers across transport failures', async (t) => {
  const { delays, requests } = mockRegistry(t, [
    Object.assign(new Error('timeout'), { name: 'TimeoutError' }),
    new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }),
    new Response(null, { status: 429, headers: { 'Retry-After': '8' } }),
    Response.json({ versions: {} }),
  ]);
  assert.deepEqual(await registryMetadata('pkg', { install: true }), { versions: {} });
  assert.deepEqual(delays, [1000, 2000, 8000]);
  for (const {
    arguments: [url, options],
  } of requests.calls) {
    assert.equal(url, 'https://registry.npmjs.org/pkg');
    assert.equal(options.headers.Accept, 'application/vnd.npm.install-v1+json');
  }
});

test('outages have a hard attempt limit and never look like unpublished packages', async (t) => {
  const { delays, requests } = mockRegistry(
    t,
    [502, 503, 504, 502].map((status) => new Response(null, { status }))
  );
  await assert.rejects(registryMetadata('pkg/1.0.0'), /502 pkg\/1\.0\.0/);
  assert.deepEqual(delays, [1000, 2000, 4000]);
  assert.equal(requests.callCount(), 4);
});

test('retry waits fit both the per-read budget and the outer visibility deadline', async (t) => {
  const { delays } = mockRegistry(t, [
    new Response(null, { status: 429, headers: { 'Retry-After': '100' } }),
    new Response(null, { status: 503, headers: { 'Retry-After': 'Thu, 01 Jan 2026 00:00:08 GMT' } }),
  ]);
  await assert.rejects(registryMetadata('pkg'), /429 pkg/);
  await assert.rejects(registryMetadata('pkg', { deadline: Date.now() + 5000 }), /503 pkg/);
  await assert.rejects(registryMetadata('pkg', { deadline: Date.now() }), /deadline exceeded/);
  assert.deepEqual(delays, []);
});

test('only missing versions return null, permanent HTTP and invalid JSON errors fail immediately', async (t) => {
  const { delays } = mockRegistry(t, [
    new Response(null, { status: 404 }),
    new Response(null, { status: 403 }),
    new Response('invalid'),
    Response.json(null),
  ]);
  assert.equal(await registryMetadata('pkg'), null);
  await assert.rejects(registryMetadata('pkg'), /403 pkg/);
  await assert.rejects(registryMetadata('pkg'), SyntaxError);
  await assert.rejects(registryMetadata('pkg'), /Invalid registry metadata/);
  assert.deepEqual(delays, []);
});

test('the math plugin can ship independently and precedes engine on new trains', () => {
  const tag = 'rehype-katex-v1.0.0';
  assert.match(tag, RELEASE_TAG_PATTERN);
  assert.deepEqual(releaseDirectories(tag), ['rehype-katex']);
  assert(!releaseDirectories('v3.9.0').includes('rehype-katex'));
  const next = releaseDirectories('v3.10.0');
  assert(next.includes('rehype-katex') && next.indexOf('rehype-katex') < next.indexOf('engine'));
});

for (const version of ['3.0.0-rc.1', '3.0.0', '3.8.0', '3.10.0']) {
  test(`publication channels and scoped bootstrap credentials (${version})`, () => {
    const root = mkdtempSync(join(tmpdir(), 'aimd-publish-auth-'));
    try {
      mkdirSync(join(root, 'scripts'));
      mkdirSync(join(root, 'bin'));
      mkdirSync(join(root, 'state'));
      mkdirSync(join(root, 'runner'));
      for (const script of [
        'publish-packages.mjs',
        'check-release.mjs',
        'release-packages.mjs',
        'registry-metadata.mjs',
      ])
        copyFileSync(resolve('scripts', script), join(root, 'scripts', script));
      const rootManifest = JSON.parse(readFileSync('package.json', 'utf8'));
      rootManifest.version = version;
      writeFileSync(join(root, 'package.json'), JSON.stringify(rootManifest));
      // 3.8.0 is the first train that carries the stylesheet package.
      const packages = releaseDirectories('v' + version);
      for (const name of packages) {
        mkdirSync(join(root, 'packages', name), { recursive: true });
        const manifest = JSON.parse(readFileSync(resolve('packages', name, 'package.json'), 'utf8'));
        if (!INDEPENDENT.includes(name)) manifest.version = version;
        // Peers on another train package carry the exact train version.
        for (const peer of Object.keys(manifest.peerDependencies ?? {}))
          if (/^@ai-markdown\/(?:react|styles)$/.test(peer)) manifest.peerDependencies[peer] = version;
        writeFileSync(join(root, 'packages', name, 'package.json'), JSON.stringify(manifest));
      }
      const command = `#!/usr/bin/env node
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2), tool = path.basename(process.argv[1]);
if (args.includes('pack')) process.exit(0);
let name;
if (tool === 'npm') {
  name = 'vue';
  const config = process.env.NPM_CONFIG_USERCONFIG;
  if (!config || !fs.readFileSync(config, 'utf8').includes('$'+'{FIRST_PUBLISH_NPM_TOKEN}')) throw Error('missing isolated placeholder config');
} else {
  name = args[args.indexOf('--filter') + 1].split('/').pop();
  if (process.env.NPM_CONFIG_USERCONFIG) throw Error('bootstrap credential leaked to OIDC subprocess');
}
fs.writeFileSync(path.join('state', name), tool, { flag: 'wx' });
`;
      for (const name of ['pnpm', 'npm']) {
        const file = join(root, 'bin', name);
        writeFileSync(file, command);
        chmodSync(file, 0o755);
      }
      const mock = `import fs from 'node:fs';
const failures = new Set();
if (process.env.SIMULATE_OUTAGE) globalThis.setTimeout = fn => queueMicrotask(fn);
globalThis.fetch = async (url) => {
 const decoded = decodeURIComponent(url).replace('https://registry.npmjs.org/', '');
 const name = decoded.replace('-/package/', '').split('/')[1];
 const pkg = JSON.parse(fs.readFileSync('packages/' + name + '/package.json'));
 const published = fs.existsSync('state/' + name);
 // Replay the train interruption at engine, then lag during installer and tag verification.
 if (process.env.SIMULATE_OUTAGE && name === 'engine') {
   const key = decoded + ':' + published;
   if (!failures.has(key)) {
     failures.add(key);
     return new Response(null, { status: 502 });
   }
   if (published && decoded === pkg.name && !failures.has('lag')) {
     failures.add('lag');
     return new Response(null, { status: 404 });
   }
 }
 const tags = { [pkg.version.includes('-') ? pkg.version.split('-')[1].split('.')[0] : 'latest']: pkg.version };
 if (process.env.SIMULATE_LATEST === name) tags.latest = pkg.version;
 if (decoded.startsWith('-/package/')) return Response.json(tags);
 if (!published) return new Response('', { status: 404 });
 const manifest = { name: pkg.name, version: pkg.version, dist: { tarball: 'https://example.invalid/packed.tgz' } };
 return Response.json(decoded.split('/').length > 2 ? manifest : { versions: { [pkg.version]: manifest } });
};`;
      writeFileSync(join(root, 'mock.mjs'), mock);
      const env = {
        ...process.env,
        PATH: join(root, 'bin') + ':' + process.env.PATH,
        RUNNER_TEMP: join(root, 'runner'),
        FIRST_PUBLISH_NPM_TOKEN: 'test-placeholder-only',
        FIRST_PUBLISH_PACKAGE: '@ai-markdown/vue',
        // Simulate the release workflow running from the pushed tag, which is
        // the ref provenance must record. Set explicitly: a CI runner's own
        // GITHUB_REF (a pull request or branch ref) would otherwise leak in.
        GITHUB_ACTIONS: 'true',
        GITHUB_REF: 'refs/tags/v' + version,
      };
      delete env.NPM_CONFIG_USERCONFIG;
      const outage = version === '3.10.0' ? { SIMULATE_OUTAGE: '1' } : {};
      execFileSync(
        process.execPath,
        ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
        { cwd: root, env: { ...env, ...outage }, stdio: 'pipe', timeout: 15000 }
      );
      assert.equal(readFileSync(join(root, 'state/vue'), 'utf8'), 'npm');
      for (const name of packages.filter((name) => name !== 'vue'))
        assert.equal(readFileSync(join(root, 'state', name), 'utf8'), 'pnpm');
      assert(!readdirSync(join(root, 'runner/first-publish-packs')).includes('first-publish.npmrc'));
      const run = (name) =>
        execFileSync(
          process.execPath,
          ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
          { cwd: root, env: { ...env, SIMULATE_LATEST: name }, stdio: 'pipe', timeout: 15000 }
        );
      if (version.includes('-')) {
        assert.throws(() => run('react'), /remove the unintended latest dist-tag/);
        assert.throws(() => run('vue'), /remove the unintended latest dist-tag/);
      } else assert.match(run('react').toString(), /Verified installer metadata and latest tag/);
      // Existing packages must all publish through OIDC without bootstrap secrets.
      for (const name of packages) rmSync(join(root, 'state', name));
      const oidcEnv = { ...env };
      delete oidcEnv.FIRST_PUBLISH_NPM_TOKEN;
      delete oidcEnv.FIRST_PUBLISH_PACKAGE;
      execFileSync(
        process.execPath,
        ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
        { cwd: root, env: oidcEnv, stdio: 'pipe', timeout: 15000 }
      );
      for (const name of packages) assert.equal(readFileSync(join(root, 'state', name), 'utf8'), 'pnpm');
      // A workflow_dispatch run started from a branch would attach provenance
      // naming refs/heads/<branch>, which scripts/check-published-release.mjs
      // rejects. The upload must fail before the first publish subprocess.
      for (const name of packages) rmSync(join(root, 'state', name));
      const branchEnv = { ...oidcEnv, GITHUB_REF: 'refs/heads/main' };
      assert.throws(
        () =>
          execFileSync(
            process.execPath,
            ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
            { cwd: root, env: branchEnv, stdio: 'pipe', timeout: 15000 }
          ),
        (error) => {
          assert.match(error.stderr.toString(), /provenance must reference the release tag \(refs\/tags\/v/);
          assert.match(error.stderr.toString(), /Refusing to upload from refs\/heads\/main/);
          return true;
        }
      );
      assert.deepEqual(readdirSync(join(root, 'state')), [], 'no package may be uploaded from a branch ref');
      // Outside GitHub Actions there is no workflow ref to record; the check
      // stays out of the way of the mocked local runs above.
      const localEnv = { ...branchEnv };
      delete localEnv.GITHUB_ACTIONS;
      execFileSync(
        process.execPath,
        ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
        { cwd: root, env: localEnv, stdio: 'pipe', timeout: 15000 }
      );
      for (const name of packages) assert.equal(readFileSync(join(root, 'state', name), 'utf8'), 'pnpm');
      // Everything is now published, so a branch-ref recovery run has nothing
      // to upload and finishes on the skip path without touching the check.
      const recovery = execFileSync(
        process.execPath,
        ['--import', join(root, 'mock.mjs'), 'scripts/publish-packages.mjs', 'v' + version],
        { cwd: root, env: { ...branchEnv, ...outage }, stdio: 'pipe', timeout: 15000 }
      ).toString();
      for (const name of packages) assert.match(recovery, new RegExp(`Already published: @ai-markdown/${name}@`));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
