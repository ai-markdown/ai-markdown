/* global process, console */
import { execFileSync } from 'node:child_process';
import { accessSync, constants, statSync, mkdtempSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildDigest, freezeBuild } from './build.mjs';
import { sampleResources } from './resources.mjs';
import { runCommand } from './supervisor.mjs';
import { NODE_RANGE, supportsNode } from './runtime.mjs';

export function git(root, ...args) {
  const output = execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 ** 2,
  });
  return args.includes('-z') ? output : output.trim();
}

export function repository(root, ref = 'HEAD') {
  const commit = git(root, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
  return { commit, tree: git(root, 'rev-parse', commit + '^{tree}'), dirty: !!git(root, 'status', '--porcelain') };
}

export async function toolchain(root, signal, env = process.env) {
  if (!supportsNode(process.version)) throw Error('Node ' + NODE_RANGE + ' required, found ' + process.version);
  const pinned = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).packageManager.match(
    /^pnpm@([\d.]+)/
  )?.[1];
  if (!pinned) throw Error('Missing pnpm packageManager pin');
  // A global pnpm may populate its per-project version cache on first use.
  // Supervise that work too so closing the SSH pipe can stop it immediately.
  const dir = mkdtempSync(join(tmpdir(), 'soak-version-'));
  const log = join(dir, 'version.log');
  try {
    const result = await runCommand({
      root,
      command: 'pnpm',
      args: ['--version'],
      env,
      signal,
      log,
      timeoutMs: 300000,
    });
    if (result.status !== 'passed')
      throw Object.assign(Error('pnpm --version ' + result.status + (result.error ? ': ' + result.error : '')), {
        unresolved: !result.groupGone,
      });
    const versions = readFileSync(log, 'utf8')
      .split(/\r?\n/)
      .filter((line) => /^\d+\.\d+\.\d+$/.test(line));
    if (versions.length !== 1 || versions[0] !== pinned)
      throw Error('Expected pnpm ' + pinned + ', found ' + (versions.join(', ') || 'no version'));
    return { node: process.version, pnpm: versions[0] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Honor the selected runtime. The installed CI pin is a fallback only.
export function localNode(root, versionInUse = process.version, suites = []) {
  const usable = (v) => supportsNode(v) && suites.every((suite) => supportsNode(v, suite));
  if (usable(versionInUse)) return process.execPath;
  const home = process.env.HOME;
  if (!home) return process.execPath;
  const version = readFileSync(join(root, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
  if (!usable(version)) return process.execPath;
  for (const path of [
    join(home, '.local/share/mise/installs/node', version, 'bin/node'),
    join(home, '.nvm/versions/node', 'v' + version, 'bin/node'),
  ]) {
    try {
      accessSync(path, constants.X_OK);
      if (statSync(path).isFile()) return path;
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP'].includes(error.code)) throw error;
    }
  }
  return process.execPath;
}

// An IPC child inherits the launcher's selected runtime. Re-executing the
// child would discard the handover channel. Resolve symlinks before exec.
export function preferLocalNode(root, suites) {
  if (process.connected) return;
  const node = localNode(root, process.version, suites);
  if (realpathSync(node) === realpathSync(process.execPath)) return;
  process.execve(node, [node, ...process.argv.slice(1)], {
    ...process.env,
    PATH: [dirname(node), process.env.PATH].filter(Boolean).join(':'),
  });
}

export async function prepare(root, signal, log, { isolated = false } = {}) {
  const input = repository(root);
  if (input.dirty) throw Error('Expected a clean, isolated checkout');
  const env = Object.fromEntries(
    ['HOME', 'PATH', 'TMPDIR', 'TMP', 'TEMP', 'PNPM_HOME', 'XDG_CACHE_HOME', 'SYSTEMROOT']
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]])
  );
  Object.assign(env, {
    PATH: dirname(process.execPath) + ':' + env.PATH,
    // Slow links may need more than a minute for a single locked tarball.
    // The supervisor still bounds the complete install independently.
    pnpm_config_fetch_timeout: '300000',
    CI: 'true',
    TZ: 'UTC',
    LANG: 'C',
    LC_ALL: 'C',
  });
  const versions = await toolchain(root, signal, env);
  for (const args of [['install', '--frozen-lockfile'], ['build']]) {
    const result = await runCommand({ root, command: 'pnpm', args, env, signal, log, timeoutMs: 1200000 });
    if (result.status !== 'passed')
      throw Object.assign(Error('pnpm ' + args.join(' ') + ' ' + result.status + ' (' + log + ')'), {
        unresolved: !result.groupGone,
      });
  }
  const after = repository(root);
  if (after.dirty || after.commit !== input.commit) throw Error('Build changed checkout');
  const build = isolated ? freezeBuild(root) : { buildDigest: buildDigest(root) };
  return { ...versions, ...build, resources: sampleResources(), ...after };
}

export async function prepareLocal({ root, commit, batchId, stateDir, signal }) {
  const dir = join(stateDir, 'work', batchId);
  const log = join(stateDir, 'prepare-' + batchId + '.log');
  const checkout = mkdtempSync(dir + '-');
  try {
    for (const args of [
      ['clone', '--local', '--no-checkout', '--', resolve(root), checkout],
      ['-C', checkout, 'checkout', '--detach', commit],
    ]) {
      const result = await runCommand({
        root,
        command: 'git',
        args,
        log,
        signal,
        env: { HOME: process.env.HOME, PATH: process.env.PATH },
        timeoutMs: 120000,
      });
      if (result.status !== 'passed')
        throw Object.assign(Error('Git preparation ' + result.status + ' (' + log + ')'), {
          unresolved: !result.groupGone,
        });
    }
    const build = await prepare(checkout, signal, log, { isolated: true });
    if (build.commit !== commit) throw Error('Checkout drift');
    return { ...build, root: checkout, stateDir };
  } catch (error) {
    if (!error.unresolved) rmSync(checkout, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = mkdtempSync(join(tmpdir(), 'soak-build-'));
  console.log(JSON.stringify(await prepare(process.cwd(), undefined, join(dir, 'build.log'))));
  rmSync(dir, { force: true, recursive: true });
}
