/* global process, AbortController, AbortSignal, console, setTimeout, clearTimeout */
import { spawn, execFile, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const run = promisify(execFile);
const quote = (text) => "'" + String(text).replaceAll("'", "'\\''") + "'";
const component = (name) => {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name ?? '')) throw Error('Invalid host or directory name');
  return name;
};

export function ssh(alias, command) {
  if (alias === 'local') throw Error('Remote execution requires an SSH alias');
  return spawn(
    'ssh',
    [
      '-T',
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=15',
      '-o',
      'ServerAliveInterval=15',
      '-o',
      'ServerAliveCountMax=4',
      '--',
      component(alias),
      command,
    ],
    { stdio: ['pipe', 'pipe', 'pipe'], detached: true }
  );
}

export const workerCommand = (root, nodePath) =>
  'cd ' + quote(root) + ' && exec ' + (nodePath ? quote(nodePath) : 'node') + ' scripts/soak/worker.mjs';

// A temporary repository keeps the source checkout and its refs untouched,
// including when the selected commit is no longer the tip of any branch.
export async function bundle(root, commit, directory, signal) {
  const deadline = AbortSignal.timeout(120000);
  signal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw Error('A full commit id is required');
  const objects = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-path', 'objects'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30000,
  }).trimEnd();
  const source = join(directory, 'source.git');
  const path = join(directory, 'source.bundle');
  await run(
    'git',
    ['init', '--quiet', '--bare', '--object-format=' + (commit.length === 64 ? 'sha256' : 'sha1'), source],
    { signal }
  );
  const options = { cwd: source, env: { ...process.env, GIT_ALTERNATE_OBJECT_DIRECTORIES: objects }, signal };
  await run('git', ['update-ref', 'refs/heads/soak', commit], options);
  await run('git', ['bundle', 'create', path, 'refs/heads/soak'], options);
  return path;
}

async function remote(alias, script, input, signal) {
  // Allow both 20 minute build steps, package manager lookup and bundle transfer. SSH
  // keepalives cannot detect a wedged command on an otherwise healthy host.
  const deadline = AbortSignal.timeout(input ? 50 * 60000 : 60000);
  signal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  signal.throwIfAborted();
  const child = ssh(alias, script);
  let watchdog;
  child.once('close', () => clearTimeout(watchdog));
  let output = '',
    error = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (data) => {
    output = (output + data).slice(-65536);
  });
  child.stderr.on('data', (data) => {
    error = (error + data).slice(-4096);
  });
  const closed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) =>
      code === 0 ? resolve() : reject(Error(error.trim() || 'Remote command failed: ' + alias))
    );
  });
  const abort = () => {
    child.stdin.destroy();
    if (!watchdog && child.kill('SIGTERM')) {
      watchdog = setTimeout(() => child.kill('SIGKILL'), 5000);
      watchdog.unref();
    }
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    // Leave stdin open after the length-delimited bundle. The preparation
    // supervisor uses EOF to detect a lost controller, including SIGKILL.
    await Promise.all([
      closed,
      input ? pipeline(createReadStream(input), child.stdin, { end: false }) : child.stdin.end(),
    ]);
    signal.throwIfAborted();
    return output.trimEnd().split('\n').at(-1);
  } catch (problem) {
    abort();
    await closed.catch(() => {});
    signal.throwIfAborted();
    if (error.trim() && error.trim() !== problem.message) throw Error(error.trim(), { cause: problem });
    throw problem;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

function location(project, batchId) {
  return '"$HOME/.cache/ai-markdown-soak/' + component(project) + '/checkouts/' + component(batchId) + '"';
}

export async function prepareRemote({ alias, root, commit, project, batchId, signal }) {
  const parent = location(project, batchId);
  const checkout = randomUUID();
  const dir = mkdtempSync(join(tmpdir(), 'soak-bundle-'));
  try {
    const input = await bundle(root, commit, dir, signal);
    const line = await remote(
      alias,
      `set -eu
umask 077
parent=` +
        parent +
        `
dest="$parent/` +
        checkout +
        `"
mkdir -p "$parent"
mkdir "$dest"
trap 'rm -rf "$dest"' EXIT
command -v git >/dev/null || { echo 'git is required' >&2; exit 1; }
head -c ` +
        statSync(input).size +
        ` > "$dest/source.bundle"
git -c init.defaultBranch=soak clone -q --no-checkout "$dest/source.bundle" "$dest/repo"
git -C "$dest/repo" checkout -q --detach ` +
        commit +
        `
rm "$dest/source.bundle"
cd "$dest/repo"
supported_node() {
  "$1" --input-type=module -e 'import { supportsNode } from "./scripts/soak/runtime.mjs";
    process.exitCode = supportsNode(process.version) ? 0 : 1' >/dev/null 2>&1
}
if ! supported_node node; then
  version=$(sed 's/^v//' .nvmrc)
  for dir in "$HOME/.local/share/mise/installs/node/$version/bin" "$HOME/.nvm/versions/node/v$version/bin" \
    "$HOME/.local/share/mise/installs/node/lts/bin" "$HOME/.local/share/mise/installs/node/latest/bin" "$HOME/.nvm/current/bin"; do
    if [ -x "$dir/node" ] && supported_node "$dir/node"; then export PATH="$dir:$PATH"; break; fi
  done
fi
command -v node >/dev/null || { echo 'Node is required' >&2; exit 1; }
node --input-type=module -e 'import { supportsNode, NODE_RANGE } from "./scripts/soak/runtime.mjs";
  if(!supportsNode(process.version)) throw Error("Expected Node " + NODE_RANGE + ", found " + process.version)'
if [ -f package.json ]; then
  version=$(node -p 'require("./package.json").packageManager.split("@")[1].split("+")[0]')
  for dir in "$HOME/.local/share/mise/installs/pnpm/$version" "$HOME/.local/share/mise/installs/pnpm/$version/bin"; do
    if [ -x "$dir/pnpm" ]; then export PATH="$dir:$PATH"; break; fi
  done
fi
if ! command -v pnpm >/dev/null && [ -x "$HOME/.local/share/mise/installs/pnpm/latest/pnpm" ]; then
  export PATH="$HOME/.local/share/mise/installs/pnpm/latest:$PATH"
fi
command -v pnpm >/dev/null || { echo 'pnpm is required' >&2; exit 1; }
node scripts/soak/worker-remote.mjs ` +
        component(project) +
        `
rm -f "$dest.log"
trap - EXIT`,
      input,
      signal
    );
    const result = JSON.parse(line);
    if (!result.root.endsWith('/' + checkout + '/repo') || !result.buildDigest)
      throw Error('Incomplete remote preparation');
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function cleanupRemote({ alias, root, project, batchId }) {
  const parent = location(project, batchId);
  const id = /\/([a-f0-9-]{36})\/repo$/.exec(root)?.[1];
  if (!id) throw Error('Not an isolated soak checkout');
  // Delete only our generated checkout. Receipts and host identity live in
  // the independent state directory, even after a successful retrieval.
  await remote(
    alias,
    `set -eu
parent=` +
      parent +
      `
cd "$parent"
test "$(cd '` +
      id +
      `/repo' && pwd -P)" = ` +
      quote(root) +
      `
rm -rf './` +
      id +
      `'`
  );
}

// The remote preparation subprocess reads the same SSH pipe as the bundle
// importer. Explicitly tie its process group to EOF before any test lease.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stop = new AbortController();
  const abort = () => stop.abort();
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, abort);
  process.stdin.once('error', abort).once('end', abort).once('close', abort).resume();
  try {
    const { prepare } = await import('./prepare.mjs');
    const root = process.cwd();
    const stateDir = join(process.env.HOME, '.local/state/ai-markdown-soak', component(process.argv[2]));
    stop.signal.throwIfAborted();
    // Keep only the failing command's private log outside the disposable
    // checkout. No install output is sent through the controller ledger.
    const result = await prepare(root, stop.signal, dirname(root) + '.log', { isolated: true });
    stop.signal.throwIfAborted();
    console.log(JSON.stringify({ ...result, root, stateDir, nodePath: process.execPath }));
  } finally {
    process.stdin.destroy();
  }
}
