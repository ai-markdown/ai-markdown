/* global process, console */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  checkPackedAdapterTypes,
  checkPackedEngineMath,
  checkPackedIndependent,
  checkPackedMathAdapters,
} from './check-packed-isolated.mjs';
import { INDEPENDENT, RELEASE_TAG_PATTERN, TRAIN, releaseDirectories } from './release-packages.mjs';

// Install actual tarballs outside the workspace. No source aliases or symlinks
// can hide missing dependencies, declaration leaks or broken CSS subpaths.
const root = resolve(import.meta.dirname, '..');
const releaseIndex = process.argv.indexOf('--release');
const releaseTag = releaseIndex < 0 ? null : process.argv[releaseIndex + 1];
assert(releaseIndex < 0 || RELEASE_TAG_PATTERN.test(releaseTag ?? ''), 'Expected --release <tag>');
const defaultInstall = process.argv.includes('--default-install');
assert(!defaultInstall || releaseTag, '--default-install requires --release');
const manifestFor = (dir) =>
  JSON.parse(
    releaseTag
      ? execFileSync('git', ['show', `${releaseTag}:packages/${dir}/package.json`], { cwd: root, encoding: 'utf8' })
      : readFileSync(join(root, 'packages', dir, 'package.json'), 'utf8')
  );
const out = mkdtempSync(join(tmpdir(), 'ai-markdown-consumers-'));
// A release tag is installed as published: without a package that joined the train after it.
const atTag = (dir) => {
  try {
    execFileSync('git', ['cat-file', '-e', `${releaseTag}:packages/${dir}/package.json`], {
      cwd: root,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
};
// Package tags can precede the train and any other independent package.
const standalone = releaseTag && !releaseTag.startsWith('v');
const packages = releaseTag
  ? releaseDirectories(releaseTag).filter((dir) => standalone || atTag(dir))
  : [...INDEPENDENT, ...TRAIN];
const dependencies = {};
let hostKatex = false;
for (const dir of packages) {
  const manifest = manifestFor(dir);
  if (releaseTag) {
    execFileSync(
      'npm',
      [
        'pack',
        `${manifest.name}@${manifest.version}`,
        '--registry=https://registry.npmjs.org',
        '--pack-destination',
        out,
        '--ignore-scripts',
      ],
      { cwd: out, stdio: 'pipe', encoding: 'utf8' }
    );
  } else {
    execFileSync('pnpm', ['--filter', `./packages/${dir}`, 'pack', '--pack-destination', out], {
      cwd: root,
      stdio: 'pipe',
      encoding: 'utf8',
    });
  }
  const file = `${manifest.name.slice(1).replace('/', '-')}-${manifest.version}.tgz`;
  dependencies[manifest.name] = defaultInstall ? '*' : `file:${join(out, file)}`;
  const packed = JSON.parse(
    execFileSync('tar', ['-xOf', join(out, file), 'package/package.json'], { encoding: 'utf8' })
  );
  assert.equal(packed.name, manifest.name);
  assert.equal(packed.version, manifest.version);
  assert.equal(packed.private, undefined);
  for (const field of ['dependencies', 'peerDependencies']) {
    for (const [name, version] of Object.entries(packed[field] ?? {})) {
      assert(!name.startsWith('@ai-react-markdown/'), `${dir}: legacy dependency`);
      assert(!version.startsWith('workspace:'), `${dir}: unpublished workspace specifier`);
    }
  }
  if (!releaseTag && ['react', 'vue', 'engine'].includes(dir)) {
    const licenses = execFileSync('tar', ['-xOf', join(out, file), 'package/dist/THIRD_PARTY_LICENSES.txt'], {
      encoding: 'utf8',
    });
    assert(licenses.includes('lodash-es@'), dir + ': missing bundled lodash-es license');
  }
  if (dir === 'engine') {
    hostKatex = Boolean(packed.dependencies['@ai-markdown/rehype-katex']);
    if (packages.includes('rehype-katex')) {
      assert(hostKatex, 'engine must use the standalone KaTeX plugin');
    }
    if (hostKatex) {
      assert.equal(packed.dependencies['rehype-katex'], undefined);
      assert.equal(packed.dependencies['remark-math'], undefined);
    }
  }
  if (dir === 'core' || dir === 'react' || dir === 'vue')
    assert.equal(packed.dependencies['@ai-markdown/engine'], manifest.version);
  if (dir === 'react' || dir === 'vue') assert.equal(packed.dependencies['@ai-markdown/core'], manifest.version);
}
const browser = process.argv.includes('--browser');
// Read the original package name from the tagged manifest, including
// historical packages published before the scope rename.
if (standalone || !defaultInstall) {
  for (const dir of packages.filter((name) => INDEPENDENT.includes(name))) {
    if (browser && !standalone && dir !== 'rehype-katex') continue;
    const { name, version } = manifestFor(dir);
    await checkPackedIndependent(name, dependencies[name], browser, releaseTag ? version : undefined);
  }
}
if (standalone) process.exit(0);
// Older published adapters have no Vue plugin subpath or configuration factories.
const checkAdapterContract = !releaseTag || Boolean(manifestFor('vue').exports['./plugins']);
// Older tagged trains load only the host renderer and have no catalog export.
const chemistry = !releaseTag || Boolean(manifestFor('engine').exports['./plugins']);
if (hostKatex && !browser) await checkPackedEngineMath(dependencies, chemistry);
Object.assign(dependencies, {
  vue: '^3.5.13',
  '@vue/server-renderer': '^3.5.13',
  react: '^19.2.7',
  'react-dom': '^19.2.7',
  '@types/react': '^19.2.18',
  '@types/react-dom': '^19.2.7',
  ...Object.fromEntries(
    ['core', 'hooks', 'code-highlight'].map((name) => [
      `@mantine/${name}`,
      manifestFor('react-mantine').devDependencies[`@mantine/${name}`],
    ])
  ),
  'highlight.js': '^11.11.2',
  katex: '0.18.2',
  typescript: '^6.0.3',
});
// The rich browser fixture uses default code blocks, whose Mermaid renderer
// requires the optional peer. Plain consumer checks still omit it deliberately.
if (browser) dependencies.mermaid = manifestFor('react').peerDependencies.mermaid;
// Exercise the adapter's peer floor in Node and the installed Mantine
// version in the browser. Registry checks use the tagged manifests.
if (!releaseTag) {
  for (const [dir, names] of [
    ['react', ['react', 'react-dom']],
    ['vue', ['vue', '@vue/server-renderer']],
    ['react-mantine', ['@mantine/core', '@mantine/hooks', '@mantine/code-highlight']],
  ])
    for (const name of names)
      dependencies[name] =
        dir === 'react-mantine' && !browser
          ? '9.0.0'
          : JSON.parse(readFileSync(join(root, 'packages', dir, 'node_modules', name, 'package.json'), 'utf8')).version;
}
writeFileSync(
  join(out, 'package.json'),
  JSON.stringify({ name: 'packed-consumer', private: true, type: 'module', dependencies }, null, 2)
);
execFileSync(
  'npm',
  ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org'],
  {
    cwd: out,
    stdio: 'pipe',
    encoding: 'utf8',
  }
);
for (const dir of packages) {
  const installed = JSON.parse(readFileSync(join(out, 'node_modules/@ai-markdown', dir, 'package.json'), 'utf8'));
  if (hostKatex && ['rehype-katex', 'engine', 'core', 'react', 'vue', 'react-mantine'].includes(dir)) {
    assert.equal(installed.peerDependencies.katex, manifestFor('rehype-katex').peerDependencies.katex);
    assert(!installed.peerDependenciesMeta?.katex?.optional, dir + ': KaTeX must be a required peer');
  }
  assert.equal(installed.version, manifestFor(dir).version, `${dir}: installed version differs from release`);
}
if (chemistry) await checkPackedMathAdapters(dependencies, out, browser, !releaseTag);
// Releases up to 3.7.0 shipped stylesheets inside the adapter packages. From
// 3.8.0 every stylesheet comes from @ai-markdown/styles, and the adapters keep
// only what is their own.
const hasStyles = packages.includes('styles');
const adapterStylesheets = hasStyles
  ? ['@ai-markdown/react-mantine/styles.css']
  : [
      '@ai-markdown/react/typography/default.css',
      '@ai-markdown/react/typography/all.css',
      '@ai-markdown/react-mantine/styles.css',
      '@ai-markdown/vue/styles.css',
    ];
const componentStylesheets = hasStyles
  ? []
  : ['@ai-markdown/react/components/styles.css', '@ai-markdown/vue/components/styles.css'];
const probe = `
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const react = await import('@ai-markdown/react');
const core = await import('@ai-markdown/core');
const engine = await import('@ai-markdown/engine');
const Vue = await import('vue');
const adapter = await import('@ai-markdown/vue');
const vueServer = await import('@vue/server-renderer');
assert((await vueServer.renderToString(Vue.createSSRApp({ render: () => Vue.h(adapter.AIMarkdown, { content: '**Vue packed**' }) }))).includes('<strong>Vue packed</strong>'));
const cjsVue = require('@ai-markdown/vue');
assert((await require('@vue/server-renderer').renderToString(require('vue').createSSRApp({ render: () => require('vue').h(cjsVue.AIMarkdown, { content: '**Vue CJS**' }) }))).includes('<strong>Vue CJS</strong>'));
const React = await import('react');
const { renderToString } = await import('react-dom/server');
const html = renderToString(React.createElement(react.default, { content: '**Packed** [safe](https://example.com)' }));
assert(html.includes('<strong>Packed</strong>'));
assert(html.includes('https://example.com'));
const { MantineProvider } = await import('@mantine/core');
const { default: MantineMarkdown } = await import('@ai-markdown/react-mantine');
assert(renderToString(React.createElement(MantineProvider, {}, React.createElement(MantineMarkdown, { content: '**Mantine packed**' }))).includes('<strong>Mantine packed</strong>'));
// Importability alone misses CJS default interop failures inside the wrapper.
const CjsReact = require('react');
assert(require('react-dom/server').renderToString(CjsReact.createElement(require('@mantine/core').MantineProvider, {}, CjsReact.createElement(require('@ai-markdown/react-mantine').default, { content: '**Mantine CJS packed**' }))).includes('<strong>Mantine CJS packed</strong>'));
// Auto-detection resolves the packed detector dependency during server rendering. A detector package tag verifies
// against the train already on npm, which may predate react-mantine's use of the detector.
if (['core','react-mantine'].some(name => require('@ai-markdown/' + name + '/package.json').dependencies?.['@ai-markdown/code-language-detector'])) assert(renderToString(React.createElement(MantineProvider, {}, React.createElement(MantineMarkdown, { content: '\`\`\`\\nfn main() {\\n    let mut total = 0;\\n    println!("{}", total);\\n}\\n\`\`\`', codeBlock: { autoDetectUnknownLanguage: true } }))).includes('>rust<'));
assert.equal(typeof core.createPipelineSession, 'function');
assert.equal(typeof engine.createRegistry, 'function');
if (${hostKatex}) {
  // A matching version in npm ls says nothing about the renderer actually called.
  for (const esm of [true, false]) {
    const host = esm ? (await import('katex')).default : require('katex');
    const render = host.renderToString;
    const calls = [];
    host.renderToString = (value, options) => {
      calls.push([value.trim(), options.displayMode]);
      return render(value, options);
    };
    try {
      const content = '$$x^2$$\\n\\n$$\\ny\\n$$';
      const R = esm ? react.default : require('@ai-markdown/react').default;
      const V = esm ? adapter.AIMarkdown : cjsVue.AIMarkdown;
      // An external raw plugin would lose the workspace's guarded converter
      // on a clean install. Check both builds actually reparse the HTML.
      const raw = '<div>\\n<template.x>hi</template.x>\\n<strong>kept</strong>\\n</div>';
      assert(renderToString(React.createElement(R, { content: raw })).includes('<strong>kept</strong>'));
      const reactHtml = renderToString(React.createElement(R, { content }));
      assert.deepEqual(calls.splice(0), [['x^2', false], ['y', true]]);
      const vueHtml = await vueServer.renderToString(Vue.createSSRApp({ render: () => Vue.h(V, { content }) }));
      assert.deepEqual(calls, [['x^2', false], ['y', true]]);
      for (const markup of [reactHtml, vueHtml]) assert(markup.includes('class="katex-display"'));
    } finally {
      host.renderToString = render;
    }
  }
}
assert(!('DEFAULT_PAYLOAD' in engine));
for (const name of ['@ai-markdown/remark-mark-highlight', '@ai-markdown/code-language-detector', '@ai-markdown/core', '@ai-markdown/engine', '@ai-markdown/react', '@ai-markdown/react/plugins', '@ai-markdown/react-mantine', '@ai-markdown/vue', ...${JSON.stringify(chemistry ? ['@ai-markdown/engine/plugins', '@ai-markdown/vue/plugins'] : [])}]) {
  assert(require(name));
  assert(await import(name));
}
for (const name of ${JSON.stringify(adapterStylesheets)}) assert(require.resolve(name).endsWith('.css'));
assert.equal(typeof require('@ai-markdown/core').createPipelineSession, 'function');
const detector = require('@ai-markdown/code-language-detector');
assert.equal(detector.detectLanguage('fn main() {\\n    let mut total = 0;\\n    println!("{}", total);\\n}').language, detector.CodeLanguage.Rust);
`;
// Published Vue adapters through 3.8.1 used the original component-map prop.
const vueComponentsProp =
  releaseTag && manifestFor('vue').version.localeCompare('3.8.1', undefined, { numeric: true }) <= 0
    ? 'components'
    : 'customComponents';
const hasComponents = Boolean(manifestFor('react').exports['./components']);
// Releases up to 3.6.2 declared `node?: Element` on the rich components, which
// `exactOptionalPropertyTypes` rejects in `customComponents`. Those published
// tarballs cannot change, so only later releases and the working tree are held to it.
const exactOptional =
  !releaseTag || manifestFor('react').version.localeCompare('3.6.2', undefined, { numeric: true }) > 0;
// For the inputs below, `undefined` means the same as not passing them. Their
// types say so from the release that added `OptionalInput`; earlier tarballs
// declared them `foo?: T` and cannot change.
// The working tree is always checked.
// The Mermaid option types are importable from every entry that takes the
// options. They were added after 3.8.1, so an audit of an earlier release skips them.
const hasMermaidOptions =
  !releaseTag || manifestFor('react').version.localeCompare('3.8.1', undefined, { numeric: true }) > 0;
const mermaidTypes = `
import type { MermaidTheme as ReactMermaidTheme, MermaidLook as ReactMermaidLook, DiagramAnchor as ReactDiagramAnchor } from '@ai-markdown/react/components';
import type { MermaidTheme as VueMermaidTheme, DiagramAnchor as VueDiagramAnchor } from '@ai-markdown/vue/components';
import type { MermaidTheme as MantineMermaidTheme, MermaidLook as MantineMermaidLook } from '@ai-markdown/react-mantine';
import type { MermaidThemeSide as MantineMermaidThemeSide } from '@ai-markdown/react-mantine/components';
const mermaidSide: MantineMermaidThemeSide = { theme: 'base', themeVariables: { darkMode: true } };
const mermaidTheme: ReactMermaidTheme & VueMermaidTheme & MantineMermaidTheme = { light: 'default', dark: mermaidSide };
const mermaidLook: ReactMermaidLook & MantineMermaidLook = 'classic';
const mermaidAnchors: [ReactDiagramAnchor, VueDiagramAnchor] | undefined = undefined;
void [mermaidTheme, mermaidLook, mermaidAnchors];
`;
const acceptsUndefined =
  !releaseTag ||
  (exactOptional &&
    readFileSync(join(out, 'node_modules/@ai-markdown/engine/dist/index.d.ts'), 'utf8').includes('OptionalInput'));
// Each optional member of these types must therefore accept `undefined`, and
// the members a resolved output guarantees must stay free of it. A member
// declared `foo?: T` fails here by name.
const INPUT_TYPES = [
  [
    '@ai-markdown/react',
    'AIMarkdownProps',
    'AIMarkdownDocumentsProps',
    ...(!releaseTag ? ['AIMarkdownAccessibilityLabels'] : []),
    'UseSmoothStreamOptions',
    'UseDocumentSmoothStreamOptions',
    'AIMarkdownStreamingCursorProps',
    'AIMarkdownCustomComponents',
    'SmoothStreamOptions',
  ],
  [
    '@ai-markdown/react/components',
    'MarkdownCodeBlockOptions',
    'MarkdownImageOptions',
    'MarkdownTableOptions',
    'CodeHighlightToken',
    'CodeBlockOptions',
  ],
  [
    '@ai-markdown/react-mantine',
    'MantineAIMarkdownProps',
    'MantineBehaviorProps',
    ...(!releaseTag ? ['MantineMermaidLabels'] : []),
  ],
  [
    '@ai-markdown/vue',
    'AIMarkdownProps',
    'AIMarkdownDocumentsProps',
    ...(!releaseTag ? ['AIMarkdownAccessibilityLabels'] : []),
    ...(checkAdapterContract
      ? ['UseSmoothStreamOptions', 'UseDocumentSmoothStreamOptions']
      : ['SmoothStreamInput', 'DocumentSmoothStreamInput']),
  ],
  [
    '@ai-markdown/vue/components',
    'MarkdownCodeBlockOptions',
    'MarkdownImageOptions',
    'MarkdownTableOptions',
    ...(checkAdapterContract ? [] : ['MarkdownComponentProps']),
  ],
  ['@ai-markdown/core', 'PipelineFrameOptions', 'BuildBlocksOptions'],
  [
    '@ai-markdown/core/components',
    'CodeHighlightInput',
    'CodeBlockInput',
    'DiagramInput',
    'DiagramEngine',
    'SvgDiagramEngine',
    'CodeHighlightAdapter',
    'ImagePreviewHost',
  ],
  [
    '@ai-markdown/engine',
    'ExtractContributionsOptions',
    'LinkDef',
    'FootnoteDef',
    'RefRecord',
    'CrossChunkHandlerOptions',
    'DefLabelGrammarOptions',
    'DefLabelScannerOptions',
    'RehypeVerifyEngineTagsOptions',
    'RehypeRebaseHashLinksOptions',
  ],
];
const inputTypes = `
type AcceptsUndefined<T> = { [K in keyof T]: {} extends Pick<T, K> ? undefined : T[K] } extends T ? true : never;
${INPUT_TYPES.map(([from, ...names], group) =>
  [
    `import type { ${names.map((name) => `${name} as I${group}_${name}`).join(', ')} } from '${from}';`,
    ...names.map(
      (name) => `const i${group}_${name}: AcceptsUndefined<I${group}_${name}> = true; void i${group}_${name};`
    ),
  ].join('\n')
).join('\n')}
import type { ImagePreviewOptions } from '@ai-markdown/core/components';
import { resolveCodeBlockPolicy, createPierreHighlightAdapter, createPeleLoader } from '@ai-markdown/core/components';
import type { ${checkAdapterContract ? 'AIMarkdownCustomComponents' : 'MarkdownComponents'} as VueComponents } from '@ai-markdown/vue';
import { createMarkdownImage } from '@ai-markdown/react/components';
import type { MantineCodeBlockOptions, ResolvedMantineCodeBlockOptions } from '@ai-markdown/react-mantine';
import { advanceIncrementalParse, computeFreezeBoundary, resolveCrossChunkReference, createIncrementalLatexPreprocessor } from '@ai-markdown/engine';
const previewOptions: AcceptsUndefined<ImagePreviewOptions> = true;
const mantineOptions: AcceptsUndefined<MantineCodeBlockOptions> = true;
const advanceOptions: AcceptsUndefined<Parameters<typeof advanceIncrementalParse>[2]> = true;
const freezeOptions: AcceptsUndefined<Parameters<typeof computeFreezeBoundary>[1]> = true;
const referenceInput: AcceptsUndefined<Parameters<typeof resolveCrossChunkReference>[0]> = true;
const latexOptions: AcceptsUndefined<NonNullable<Parameters<typeof createIncrementalLatexPreprocessor>[0]>> = true;
const pierreOptions: AcceptsUndefined<Parameters<typeof createPierreHighlightAdapter>[0]> = true;
const diagramOptions: AcceptsUndefined<NonNullable<Parameters<typeof createPeleLoader>[1]>> = true;
void [previewOptions, mantineOptions, advanceOptions, freezeOptions, referenceInput, latexOptions, pierreOptions, diagramOptions];
// The members a resolved output guarantees carry no undefined, and it stays assignable to an index signature.
const policy = resolveCodeBlockPolicy();
const formatJson: boolean = policy.formatJson;
const interval: number = policy.highlightIntervalMs;
${
  !releaseTag
    ? `import { defaultMantineMermaidLabels } from '@ai-markdown/react-mantine';
const statusLabels: string[] = [defaultMantineMermaidLabels.retry, defaultMantineMermaidLabels.loadFailed];
void statusLabels;`
    : ''
}
declare const resolvedOptions: ResolvedMantineCodeBlockOptions;
const expanded: boolean = resolvedOptions.defaultExpanded;
const policyRecord: Record<string, unknown> = policy;
const resolvedRecord: Record<string, unknown> = resolvedOptions;
// Entries may be absent, mapped to another tag or rendered by a component.
${
  checkAdapterContract
    ? "const vueComponent: VueComponents = { pre: 'pre', img: undefined };"
    : 'declare const vueComponents: VueComponents;\nconst vueComponent: Parameters<typeof h>[0] = vueComponents.pre;'
}
void [formatJson, interval, expanded, policyRecord, resolvedRecord, vueComponent];
// Forwarding a value that may be undefined needs no conditional spread.
declare const maybeId: string | undefined;
declare const maybeFlag: boolean | undefined;
createElement(AIMarkdown, { content: '', documentId: maybeId, streaming: maybeFlag, customComponents: { pre: maybeFlag ? Code : undefined } });
createElement(MantineAIMarkdown, { content: '', codeBlock: { defaultExpanded: maybeFlag, formatJson: maybeFlag } });
createMarkdownCodeBlock({ formatJson: maybeFlag, renderers: { mermaid: undefined }, labels: { copy: maybeId } });
declare const maybeOpenChange: ((open: boolean) => void) | undefined;
// A handler declared for one action only was accepted while the callbacks were methods, and still is.
declare const zoomInOnly: (info: Parameters<NonNullable<ImagePreviewOptions['onTransform']>>[0] & { action: 'zoomIn' }) => void;
createMarkdownImage({ icons: { close: undefined }, labels: {}, preview: { onOpenChange: maybeOpenChange, afterOpenChange: maybeOpenChange, onChange: undefined, onTransform: zoomInOnly } });
// An engine that wraps another hands on what the inner one gave.
declare const innerEngine: I6_SvgDiagramEngine;
const wrappedEngine: I6_SvgDiagramEngine = {
  kind: 'svg',
  palette: innerEngine.palette,
  maxTextSize: innerEngine.maxTextSize,
  render: async (id, code, dark) => {
    const rendered = await innerEngine.render(id, code, dark);
    return { svg: rendered.svg, diagramType: rendered.diagramType, bindFunctions: rendered.bindFunctions };
  },
};
void wrappedEngine;
// An adapter that wraps another does the same.
declare const innerAdapter: I6_CodeHighlightAdapter;
const wrappedAdapter: I6_CodeHighlightAdapter = {
  languageFormat: innerAdapter.languageFormat,
  createSession: innerAdapter.createSession,
  supports: innerAdapter.supports,
  isReady: innerAdapter.isReady,
  prepare: innerAdapter.prepare,
  highlight: (request) => innerAdapter.highlight(request),
};
void wrappedAdapter;
h(VueMarkdown, { content: '', documentId: maybeId, streaming: maybeFlag, ${vueComponentsProp}: { pre: maybeFlag ? VueCode : undefined } });
`;
const componentsProbe = `
for (const suffix of ['components', 'components/code', 'components/code/plain', 'components/image', 'components/table']) {
  assert(await import('@ai-markdown/react/' + suffix)); assert(require('@ai-markdown/react/' + suffix));
  assert(await import('@ai-markdown/vue/' + suffix)); assert(require('@ai-markdown/vue/' + suffix));
}
for (const format of ['esm', 'cjs']) {
  const load = name => format === 'esm' ? import(name) : Promise.resolve(require(name));
  const adapter = await load('@ai-markdown/react');
  const rich = await load('@ai-markdown/react/components');
  const fence = String.fromCharCode(96).repeat(3);
  const markdown = [fence + 'mermaid', 'graph TD; A-->B', fence, '', 'text ![alt](https://example.com/image.png)', '', '| A | B |', '| - | - |', '| =SUM(A1) | -1 |'].join('\\n');
  const html = renderToString(React.createElement(adapter.default, { content: markdown, streaming: true, colorScheme: 'dark', customComponents: { pre: rich.MarkdownCodeBlock, img: rich.MarkdownImage, table: rich.MarkdownTable } }));
  assert(html.includes('${hasStyles ? 'data-aimd-color-scheme' : 'data-color-scheme'}="dark"')); assert(html.includes('graph TD;')); assert(html.includes('Copy table')); assert(!html.includes('<dialog')); assert(!html.includes('Preview image'));
  const v = await load('@ai-markdown/vue'); const vr = await load('@ai-markdown/vue/components');
  const vh = await vueServer.renderToString(Vue.createSSRApp({ render: () => Vue.h(v.AIMarkdown, { content: markdown, ${vueComponentsProp}: { pre: vr.MarkdownCodeBlock, img: vr.MarkdownImage, table: vr.MarkdownTable } }) }));
  assert(vh.includes('graph TD;')); assert(vh.includes('Copy table')); assert(!vh.includes('<dialog'));
  const m = await load('@ai-markdown/react-mantine/components');
  const mantine = await load('@mantine/core');
  if (${!releaseTag}) {
    const Markdown = (await load('@ai-markdown/react-mantine')).default;
    const source = defaults => renderToString(React.createElement(mantine.MantineProvider, {
      theme: {components: {
        CodeHighlight: { defaultProps: { copyLabel: 'Base' } },
        CodeHighlightTabs: { defaultProps: defaults }
      }}
    }, React.createElement(Markdown, { content: markdown })));
    assert(source({}).includes('aria-label="Base code"'));
    assert(source({copyLabel: 'Tabs'}).includes('aria-label="Tabs code"'));
    assert(!source({withCopyButton: false}).includes('aria-label="Base code"'));
  }
  assert(renderToString(React.createElement(mantine.MantineProvider, {}, React.createElement(adapter.default, { content: markdown, customComponents: { pre: m.MarkdownCodeBlock, img: m.MarkdownImage, table: m.MarkdownTable } }))).includes('Copy table'));
}
for (const name of ${JSON.stringify(componentStylesheets)}) assert(require.resolve(name).endsWith('.css'));
`;
// The stylesheet package has no JavaScript entry; its files resolve through
// the exports map, and the relative import inside one resolves on disk.
const stylesProbe = `
const fs = require('node:fs'), path = require('node:path');
const stylesheets = ['markdown', 'cursor', 'tokens', 'typography', 'image-generating', 'components', 'components/code', 'components/table', 'components/image', 'components/diagram'];
for (const name of stylesheets) {
  const file = require.resolve('@ai-markdown/styles/' + name + '.css');
  // Every relative import inside a stylesheet has to be in the tarball.
  for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/@import '(\\.[^']+)'/g)) assert(fs.existsSync(path.join(file, '..', target)), name + ': ' + target);
}
for (const name of ['@ai-markdown/vue/styles.css', '@ai-markdown/react/typography/default.css', '@ai-markdown/react/components/styles.css', '@ai-markdown/vue/components/styles.css', '@ai-markdown/core/styles/image-generating.css']) assert.throws(() => require.resolve(name), name);
`;
if (checkAdapterContract) {
  writeFileSync(join(out, 'composition.mjs'), readFileSync(join(root, 'scripts/fixtures/adapter-composition.mjs')));
}
writeFileSync(
  join(out, 'probe.mjs'),
  probe +
    (hasComponents ? componentsProbe : '') +
    (hasStyles ? stylesProbe : '') +
    (checkAdapterContract ? "\nawait import('./composition.mjs');" : '')
);
for (const conditions of [[], ['--conditions=development']])
  execFileSync(process.execPath, [...conditions, 'probe.mjs'], { cwd: out, stdio: 'pipe', encoding: 'utf8' });
const types = `
import { createElement } from 'react';
import { h } from 'vue';
import VueMarkdown, { useSmoothStream as useVueSmooth, type AIMarkdownProps as VueProps } from '@ai-markdown/vue';
const vueProps: VueProps = { content: 'Vue consumer' };
h(VueMarkdown, vueProps); void useVueSmooth;
import AIMarkdown, { AIMarkdownDocuments, createRemendPreprocessor, type AIMarkdownProps } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createPipelineSession, createSmoothCoordinator, createContributionSession } from '@ai-markdown/core';
import { createRegistry } from '@ai-markdown/engine';
import { CodeLanguage, StreamingLanguageDetector, detectLanguage, toHighlightJsLanguage, type LanguageDetectionResult } from '@ai-markdown/code-language-detector';
const detected: LanguageDetectionResult = new StreamingLanguageDetector().finalize('x');
const language: CodeLanguage | null = detected.language ?? detectLanguage('x').language;
if (language) toHighlightJsLanguage(language);
import * as plugins from '@ai-markdown/react/plugins';
const props: AIMarkdownProps = { content: 'Example[^x].\\n\\n[^x]: Footnote', contentPreprocessors: [createRemendPreprocessor()], documentId: 'doc' };
createElement(AIMarkdownDocuments, {}, createElement(AIMarkdown, props));
createElement(MantineAIMarkdown, props);
createPipelineSession(); createContributionSession(); void plugins;
const registry = createRegistry();
registry.registerChunk('chunk', new Set(), new Set());
// @ts-expect-error private registry implementation is not an adapter contract
registry._subscribers;
// @ts-expect-error private coordinator implementation is not an adapter contract
createSmoothCoordinator()._refcounts;
`;
const componentsTypes = `
import { MarkdownCodeBlock as Code, MarkdownImage as Image, MarkdownTable as Table, createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components';
createElement(AIMarkdown, { content: '', customComponents: { pre: Code, img: Image, table: Table } });
const CustomCode = createMarkdownCodeBlock({ renderers: { mermaid: false, custom: (props: CodeRendererInput) => createElement('span', {}, props.code) } });
createElement(AIMarkdown, { content: '', customComponents: { pre: CustomCode } });
import { MarkdownCodeBlock as VueCode, MarkdownImage as VueImage, MarkdownTable as VueTable } from '@ai-markdown/vue/components';
h(VueMarkdown, { content: '', ${vueComponentsProp}: { pre: VueCode, img: VueImage, table: VueTable } });
import { MarkdownCodeBlock as MantineCode, MarkdownImage as MantineImage, MarkdownTable as MantineTable } from '@ai-markdown/react-mantine/components';
createElement(MantineAIMarkdown, { content: '', customComponents: { pre: MantineCode, img: MantineImage, table: MantineTable } });
`;
const contract = checkAdapterContract ? readFileSync(join(root, 'scripts/fixtures/adapter-consumer.ts'), 'utf8') : '';
if (!releaseTag && !browser) await checkPackedAdapterTypes(dependencies, contract);
for (const ext of ['mts', 'cts']) {
  if (checkAdapterContract) {
    writeFileSync(join(out, `adapter-types.${ext}`), readFileSync(join(root, 'scripts/fixtures/adapter-types.ts')));
    for (const framework of ['react', 'vue']) {
      writeFileSync(
        join(out, `adapter-${framework}.${ext}`),
        contract.replaceAll('@ai-markdown/react', '@ai-markdown/' + framework)
      );
    }
  }
  writeFileSync(
    join(out, `consumer.${ext}`),
    types +
      (hasComponents ? componentsTypes : '') +
      (acceptsUndefined ? inputTypes : '') +
      (hasMermaidOptions ? mermaidTypes : '')
  );
  execFileSync(
    process.execPath,
    [
      join(out, 'node_modules/typescript/bin/tsc'),
      '--noEmit',
      '--strict',
      ...(exactOptional ? ['--exactOptionalPropertyTypes'] : []),
      '--skipLibCheck',
      'false',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--target',
      'ES2022',
      `consumer.${ext}`,
      ...(checkAdapterContract ? [`adapter-react.${ext}`, `adapter-vue.${ext}`, `adapter-types.${ext}`] : []),
    ],
    { cwd: out, stdio: 'pipe', encoding: 'utf8' }
  );
}
// Exercise the documented lower bound with the actual packed adapter too.
execFileSync(
  'npm',
  ['install', '--ignore-scripts', '--no-audit', '--no-fund', 'vue@3.5.13', '@vue/server-renderer@3.5.13'],
  { cwd: out, stdio: 'pipe', encoding: 'utf8' }
);
for (const conditions of [[], ['--conditions=development']])
  execFileSync(process.execPath, [...conditions, 'probe.mjs'], { cwd: out, stdio: 'pipe', encoding: 'utf8' });
for (const ext of ['mts', 'cts'])
  execFileSync(
    process.execPath,
    [
      join(out, 'node_modules/typescript/bin/tsc'),
      '--noEmit',
      '--strict',
      ...(exactOptional ? ['--exactOptionalPropertyTypes'] : []),
      '--skipLibCheck',
      'false',
      '--module',
      'NodeNext',
      '--moduleResolution',
      'NodeNext',
      '--target',
      'ES2022',
      `consumer.${ext}`,
      ...(checkAdapterContract ? [`adapter-react.${ext}`, `adapter-vue.${ext}`, `adapter-types.${ext}`] : []),
    ],
    { cwd: out, stdio: 'pipe', encoding: 'utf8' }
  );
for (const dir of ['engine', 'core']) {
  const dist = join(out, 'node_modules/@ai-markdown', dir, 'dist');
  for (const file of readdirSync(dist, { recursive: true }).filter((name) => /\.d\.(ts|cts)$/.test(name))) {
    assert(
      !/RegistryInternal|SmoothCoordinatorInternal|_refcounts|_reactIdMap/.test(readFileSync(join(dist, file), 'utf8')),
      `${dir}/${file}: private type leaked`
    );
  }
}
console.log(`Packed ESM/CJS, development, SSR, CSS, plugin, TypeScript and Vue 3.5.13 consumers passed: ${out}`);

if (browser) {
  assert(hasComponents, 'Component browser verification requires component exports');
  // Gallery ordering and nested scroll tracking arrived in 3.11, independently
  // of the earlier Vue component-map rename. Always test the working tree.
  const legacyBrowser =
    releaseTag && manifestFor('react').version.localeCompare('3.11.0', undefined, { numeric: true }) < 0;
  if (!legacyBrowser) {
    const { checkImageGallery } = await import('./test-image-gallery.mjs');
    await checkImageGallery(out);
  }
  const browserArgs = [join(root, 'scripts/test-rich-components.mjs'), out];
  if (legacyBrowser) browserArgs.push('--pre-3.11');
  if (vueComponentsProp === 'components') browserArgs.push('--legacy-vue-components');
  execFileSync(process.execPath, browserArgs, {
    cwd: root,
    stdio: 'inherit',
  });
}

if (hasComponents)
  execFileSync(process.execPath, [join(root, 'scripts/check-component-bundles.mjs'), out], {
    cwd: root,
    stdio: 'inherit',
  });
