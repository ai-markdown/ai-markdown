/* global console */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { build } from 'esbuild';

// Snapshots guard each package against accidental edits. This check also
// catches an intentional edit that was made to only one adapter.
const require = createRequire(import.meta.url);
const adapters = ['react', 'vue'].map((name) => {
  const root = resolve('packages', name);
  const { exports, typesVersions } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
  return { root, exports, typesVersions };
});

// A context reader in a standalone Vue component must not pull in document
// creation, the Markdown pipeline or the registry implementation.
const vueComponents = Object.entries(adapters[1].exports)
  .filter(([key]) => key.startsWith('./components'))
  .flatMap(([, target]) => [target.import, target.require])
  .map((file) => resolve(adapters[1].root, file));
const { metafile } = await build({
  entryPoints: vueComponents,
  entryNames: '[dir]/[name]-[hash]',
  outdir: 'dist',
  bundle: true,
  packages: 'external',
  metafile: true,
  write: false,
});
for (const [file, { imports }] of Object.entries(metafile.inputs)) {
  for (const { path } of imports) {
    assert(!['@ai-markdown/core', '@ai-markdown/engine'].includes(path), file + ' pulls in ' + path);
  }
}

const entries = Object.keys(adapters[0].exports).sort();
assert.deepEqual(Object.keys(adapters[1].exports).sort(), entries, 'React and Vue package entry points');
const paths = entries.filter((entry) => entry !== './package.json');
// Vue's named slots have no React equivalent. All other named exports,
// including component-specific prop types, belong to both adapters.
const slotTypes = new Set(['MarkdownElementContext', 'MarkdownElementSlot']);
for (const format of ['import', 'require']) {
  const files = adapters.flatMap(({ root, exports }) =>
    paths.map((entry) => resolve(root, exports[entry].types[format]))
  );
  const program = ts.createProgram(files, {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    target: ts.ScriptTarget.ESNext,
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  });
  const checker = program.getTypeChecker();
  for (const entry of paths) {
    const surfaces = [];
    for (const { root, exports, typesVersions } of adapters) {
      const target = exports[entry];
      if (entry !== '.') {
        const subpath = entry.slice(2);
        assert.deepEqual(typesVersions['*'][subpath], [target.types.import], root + ' ' + entry);
        const stub = resolve(root, subpath);
        const meta = JSON.parse(readFileSync(resolve(stub, 'package.json'), 'utf8'));
        assert.equal(resolve(stub, meta.types), resolve(root, target.types.import));
      }
      const source = program.getSourceFile(resolve(root, target.types[format]));
      const names = checker.getExportsOfModule(checker.getSymbolAtLocation(source));
      const exported = (mask) =>
        names
          .filter((s) => {
            const decl = s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
            return decl.flags & mask;
          })
          .map((s) => s.name)
          .sort();
      const types = exported(ts.SymbolFlags.Type);
      const values = exported(ts.SymbolFlags.Value);
      for (const build of [target, target.development].filter(Boolean)) {
        const file = resolve(root, build[format]);
        const loaded = format === 'import' ? await import(pathToFileURL(file).href) : require(file);
        assert.deepEqual(Object.keys(loaded).sort(), values, file + ' runtime and declarations');
      }
      surfaces.push({ types, values });
    }
    const [react, vue] = surfaces;
    if (entry === '.') {
      for (const name of slotTypes) assert(vue.types.includes(name), 'Missing Vue slot type ' + name);
      vue.types = vue.types.filter((name) => !slotTypes.has(name));
    }
    assert.deepEqual(vue, react, entry + ' ' + format + ' adapter exports');
  }
}
console.log('React and Vue public exports match in ESM and CJS (' + paths.length + ' entries).');
