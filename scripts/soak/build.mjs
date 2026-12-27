import { createHash } from 'node:crypto';
import { chmodSync, lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const packages = ['engine', 'core', 'react', 'vue', 'code-language-detector', 'rehype-katex', 'remark-mark-highlight'];

// Include executable distributions and test sources. Absolute checkout paths,
// debug maps and OS-specific native dependencies are deliberately excluded.
function inventory(root, freeze) {
  root = realpathSync(root);
  const files = [];
  const stamp = createHash('sha256');
  const device = lstatSync(root, { bigint: true }).dev;
  let reusable = true,
    precise = false;
  function include(name) {
    const path = join(root, name);
    let stat = lstatSync(path, { bigint: true });
    if (!stat.isFile()) throw Error('Expected regular file: ' + name);
    // Never change a shared inode or a target outside the disposable checkout.
    if (freeze && stat.nlink === 1n && realpathSync(path) === path && stat.mode & 0o222n) {
      chmodSync(path, Number(stat.mode & 0o555n));
      stat = lstatSync(path, { bigint: true });
    }
    if (stat.dev !== device || stat.nlink !== 1n || stat.mode & 0o222n) reusable = false;
    if (stat.ctimeNs % 1_000_000n !== 0n) precise = true;
    stamp.update(
      JSON.stringify([name, ...[stat.dev, stat.ino, stat.mode, stat.size, stat.ctimeNs, stat.mtimeNs].map(String)])
    );
    files.push({ name, path });
  }
  function tree(dir, pattern) {
    let count = 0;
    for (const file of readdirSync(join(root, dir), { recursive: true }).sort()) {
      if (pattern.test(file)) {
        include(dir + '/' + file);
        ++count;
      }
    }
    if (!count) throw Error('Missing soak inputs: ' + dir);
  }
  for (const file of ['package.json', '.nvmrc', 'pnpm-lock.yaml', 'pnpm-workspace.yaml']) include(file);
  tree('tests/sessions', /\.[cm]?[jt]sx?$/);
  for (const suite of ['engine', 'core', 'react', 'vue']) include('packages/' + suite + '/vitest.config.ts');
  for (const name of packages) {
    const dir = 'packages/' + name;
    include(dir + '/package.json');
    tree(dir + '/src', /\.[cm]?[jt]sx?$/);
    tree(dir + '/dist', /\.[cm]?js$/);
    const pkg = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
    for (const [dependency, version] of Object.entries(pkg.dependencies ?? {})) {
      if (!version.startsWith('workspace:')) continue;
      const resolved = realpathSync(join(root, dir, 'node_modules', dependency));
      const expected = realpathSync(join(root, 'packages', dependency.split('/').at(-1)));
      if (resolved !== expected) throw Error('Incorrect workspace link: ' + dependency);
    }
  }
  return { files, buildStamp: reusable && precise ? stamp.digest('hex') : undefined };
}

function contentDigest(files) {
  const hash = createHash('sha256');
  for (const { name, path } of files) {
    const bytes = readFileSync(path);
    hash.update(JSON.stringify([name, bytes.length])).update(bytes);
  }
  return hash.digest('hex');
}

// Only an isolated build can publish a host-local stamp. The plan still
// binds the complete byte digest shared across machines.
export function freezeBuild(root) {
  const { files, buildStamp } = inventory(root, true);
  return { buildDigest: contentDigest(files), buildStamp };
}

export function buildDigest(root, reference) {
  const { files, buildStamp } = inventory(root, false);
  if (buildStamp && buildStamp === reference?.buildStamp) return reference.buildDigest;
  return contentDigest(files);
}
