/* global process, console, URL */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Compile and run one consumer in both module formats. Each temporary
// install contains only the package under test and its host dependencies.
function checkEntries(cwd, source) {
  for (const ext of ['mts', 'cts']) writeFileSync(join(cwd, 'consumer.' + ext), source);
  execFileSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc',
      '--strict',
      '--exactOptionalPropertyTypes',
      '--module',
      'NodeNext',
      '--target',
      'ES2022',
      'consumer.mts',
      'consumer.cts',
    ],
    { cwd, stdio: 'inherit' }
  );
  for (const ext of ['mjs', 'cjs']) execFileSync(process.execPath, ['consumer.' + ext], { cwd, stdio: 'inherit' });
}

// Compile the existing public API fixture in two real, separate installs.
// The combined NodeNext matrix can accidentally satisfy a foreign framework import.
export async function checkPackedAdapterTypes(packages, contract) {
  const shared = [
    'typescript',
    'katex',
    '@ai-markdown/core',
    '@ai-markdown/engine',
    '@ai-markdown/rehype-katex',
    '@ai-markdown/remark-mark-highlight',
    '@ai-markdown/code-language-detector',
  ];
  for (const [framework, host] of [
    ['react', ['react', 'react-dom', '@types/react', '@types/react-dom']],
    ['vue', ['vue', '@vue/server-renderer']],
  ]) {
    const adapter = '@ai-markdown/' + framework;
    const dependencies = Object.fromEntries([...shared, adapter, ...host].map((name) => [name, packages[name]]));
    await withConsumer(dependencies, (cwd) => {
      writeFileSync(join(cwd, 'adapter.ts'), contract.replaceAll('@ai-markdown/react', adapter));
      execFileSync(
        process.execPath,
        [
          'node_modules/typescript/bin/tsc',
          '--noEmit',
          '--strict',
          '--exactOptionalPropertyTypes',
          '--module',
          'Preserve',
          '--moduleResolution',
          'Bundler',
          '--target',
          'ES2022',
          'adapter.ts',
        ],
        { cwd, stdio: 'inherit' }
      );
    });
    console.log('Isolated Bundler types passed for ' + adapter);
  }
}

async function withConsumer(dependencies, check) {
  const cwd = mkdtempSync(join(tmpdir(), 'aimd-isolated-'));
  try {
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, dependencies }));
    execFileSync(
      'npm',
      ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org'],
      { cwd, stdio: 'inherit' }
    );
    await check(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

const highlight = (name) => `
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { remarkMarkHighlight } from ${JSON.stringify(name)};
const tree = unified().use(remarkParse).use(remarkMarkHighlight).parse('==marked==');
const paragraph = tree.children[0];
if (paragraph.type !== 'paragraph' || paragraph.children[0].type !== 'mark') throw new Error('Missing mark');
`;
const nestedHighlight = `
import remarkStringify from 'remark-stringify';
const writer = unified().use(remarkParse).use(remarkMarkHighlight).use(remarkStringify);
const structure = (value: unknown) => JSON.stringify(value, (key, val) => key === 'position' ? undefined : val);
for (const source of ['_==*x*==_', '___==***a**e*==___', '___*e*==word**=testword**(==(___']) {
  const original = structure(writer.parse(source));
  if (!original.includes('"type":"mark"')) throw new Error('Missing highlight in ' + source);
  const output = writer.stringify(JSON.parse(original));
  if (structure(writer.parse(output)) !== original) throw new Error('Changed nested highlight in ' + output);
}
`;
const detector = (name) => `
import { CodeLanguage, detectLanguage } from ${JSON.stringify(name)};
const result = detectLanguage('fn main() {\\n    let mut total = 0;\\n    println!("{}", total);\\n}');
if (result.language !== CodeLanguage.Rust) throw new Error('Missing Rust detection');
`;
const katexTypes = `
import plugin, { rehypeKatex, type Options } from '@ai-markdown/rehype-katex';
import { unified } from 'unified';
const options: Options = { macros: { R: 'R' }, output: 'htmlAndMathml', strict: 'ignore' };
unified().use(plugin, options).use(rehypeKatex);
const omitted: Options = { output: undefined, strict: undefined, macros: undefined, macroScope: undefined };
plugin(omitted);
plugin({ ...options, macroScope: 'shared' });
// @ts-expect-error only the documented scopes are supported
plugin({ macroScope: 'global' });
// @ts-expect-error the marker determines display mode
plugin({displayMode: true});
// @ts-expect-error the plugin handles the two render attempts
plugin({throwOnError: false});
`;

export async function checkPackedIndependent(name, tarball, browser = false, publishedVersion) {
  const directory = name.split('/').at(-1);
  const dependencies = { [name]: tarball, typescript: '^6.0.3' };
  if (directory === 'code-language-detector') {
    await withConsumer(dependencies, (cwd) => checkEntries(cwd, detector(name)));
  } else if (directory === 'remark-mark-highlight') {
    // Published versions through 1.0.6 only guaranteed the original parser contract.
    const nested = !publishedVersion || publishedVersion.localeCompare('1.0.6', undefined, { numeric: true }) > 0;
    if (nested) dependencies['remark-stringify'] = '^11.0.0';
    await withConsumer({ ...dependencies, 'remark-parse': '^11.0.0', unified: '^11.0.5' }, (cwd) =>
      checkEntries(cwd, highlight(name) + (nested ? nestedHighlight : ''))
    );
  } else {
    assert.equal(directory, 'rehype-katex', `Missing consumer check for ${directory}`);
    await checkPackedKatex(tarball, browser);
  }
  console.log(`Isolated consumer passed for ${name}`);
}

function assertSingleKatex(cwd, version) {
  const { packages } = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
  assert.deepEqual(
    Object.keys(packages).filter((path) => path.endsWith('node_modules/katex')),
    ['node_modules/katex'],
    'Expected only the host installation of KaTeX'
  );
  assert.equal(packages['node_modules/katex'].version, version);
}

export async function checkPackedEngineMath(packages) {
  // Supply both workspace plugins from the same candidate, even before
  // those versions exist on npm. The host must be outside KaTeX 0.16.x.
  const dependencies = {
    '@ai-markdown/engine': packages['@ai-markdown/engine'],
    '@ai-markdown/remark-mark-highlight': packages['@ai-markdown/remark-mark-highlight'],
    '@ai-markdown/rehype-katex': packages['@ai-markdown/rehype-katex'],
    katex: '0.19.1',
    unified: '^11.0.5',
    'remark-parse': '^11.0.0',
    'remark-rehype': '^11.1.2',
    'remark-stringify': '^11.0.0',
  };
  await withConsumer(dependencies, (cwd) => {
    assertSingleKatex(cwd, dependencies.katex);
    const probe = 'engine-math-consumer.mjs';
    copyFileSync(new URL('./fixtures/' + probe, import.meta.url), join(cwd, probe));
    // A fresh module cache for each format and export condition.
    for (const conditions of [[], ['--conditions=development']]) {
      for (const mode of ['import', 'require']) {
        execFileSync(process.execPath, [...conditions, probe, mode], { cwd, stdio: 'inherit' });
      }
    }
  });
  console.log('Packed engine uses only host KaTeX and round-trips inline and display math in ESM and CommonJS');
}

// Exercise the oldest supported release in each line and a recent host.
async function checkPackedKatex(tarball, browser) {
  const probe = readFileSync(new URL('./fixtures/katex-consumer.mjs', import.meta.url));
  for (const katex of ['0.16.0', '0.17.0', '0.18.2', '0.19.0', '0.19.1']) {
    const dependencies = {
      '@ai-markdown/rehype-katex': tarball,
      katex,
      unified: '^11.0.5',
      vfile: '^6.0.3',
      ...(browser ? { 'hast-util-to-html': '^9.0.5' } : { typescript: '^6.0.3' }),
    };
    await withConsumer(dependencies, async (cwd) => {
      assertSingleKatex(cwd, katex);
      if (browser) {
        const { checkKatexBrowser } = await import('./test-katex-browser.mjs');
        await checkKatexBrowser(cwd, katex);
        return;
      }
      writeFileSync(join(cwd, 'probe.mjs'), probe);
      execFileSync(process.execPath, ['probe.mjs', katex], { cwd, stdio: 'inherit' });
      checkEntries(cwd, katexTypes);
      console.log(`Standalone ESM/CJS plugin and declarations passed with KaTeX ${katex}`);
    });
  }
}
