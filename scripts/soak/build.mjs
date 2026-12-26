import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const packages = ['engine', 'core', 'react', 'vue', 'code-language-detector', 'rehype-katex', 'remark-mark-highlight'];

// Include executable distributions and test sources. Absolute checkout paths,
// debug maps and OS-specific native dependencies are deliberately excluded.
export function buildDigest(root) {
  root = realpathSync(root);
  const hash = createHash('sha256');
  function include(name) {
    const path = join(root, name);
    if (!lstatSync(path).isFile()) throw Error('Expected regular file: ' + name);
    const bytes = readFileSync(path);
    hash.update(JSON.stringify([name, bytes.length])).update(bytes);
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
  return hash.digest('hex');
}
