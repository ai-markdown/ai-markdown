import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import ts from 'typescript';
import { INDEPENDENT, TRAIN } from '../../../scripts/release-packages.mjs';
import { pages, root, syncContent } from './content.mjs';
import { pageMarkdown } from './markdown-pages.mjs';
import { packageDocs } from './navigation.mjs';

// The public API check validates these snapshots against the packages.
// Reading them here keeps docs CI independent of renderer builds.
function declaredProps(adapter) {
  const file = resolve(root, 'tooling/api-reports', adapter + '.api.txt');
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  const props = source.statements.find(
    (node) => ts.isInterfaceDeclaration(node) && node.name.text === 'AIMarkdownProps'
  );
  assert.ok(props?.members.length, file);
  return props.members.map((member) => member.name.getText(source)).sort();
}

function vueProps(markdown, source) {
  const table = markdown.match(/^\|\s*prop\s*\|.*(?:\n\|.*)+/im);
  assert.ok(table, source);
  return table[0]
    .split('\n')
    .slice(2)
    .map((row) => {
      const cells = row.match(/^\|\s*`(\w+)`\s+([^|]+)\|[^|]+\|\s*\S.*\|$/);
      assert.ok(cells, source + ' ' + row);
      const id = 'prop-' + cells[1].replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
      assert.ok(cells[2].includes(`id="${id}" href="#${id}"`), source + ' ' + id);
      return cells[1];
    });
}

for (const [adapter, reference] of [
  ['react', 'apps/docs/content/guides/api/react-props.md'],
  ['vue', 'apps/docs/content/reference/vue.md'],
]) {
  test(adapter + ' props match the public declarations in every language', () => {
    const expected = declaredProps(adapter);
    const entries = pages().filter((page) => (page.canonicalSource ?? page.source) === reference);
    assert.ok(entries.length, reference);
    for (const { source } of entries) {
      const markdown = readFileSync(resolve(root, source), 'utf8');
      const names =
        adapter === 'vue'
          ? vueProps(markdown, source)
          : Array.from(markdown.matchAll(/^### `(\w+)`$/gm), (match) => match[1]);
      assert.deepEqual(names.sort(), expected, source);
    }
  });
}

test('public package lists match the release manifest in every language', () => {
  const expected = new Set([...TRAIN, ...INDEPENDENT]);
  const read = (source) => readFileSync(resolve(root, source), 'utf8');
  const check = (source, pattern) => {
    const names = Array.from(read(source).matchAll(pattern), (match) => match[1]);
    assert.deepEqual(new Set(names), expected, source);
  };
  const tableRow = /^\|\s*\[?`@ai-markdown\/([\w-]+)`/gm;
  check('README.md', tableRow);
  check('CONTRIBUTING.md', /^- \[`packages\/([\w-]+)`\]/gm);

  // Other pages link to these two lists instead of repeating them.
  const tables = ['apps/docs/content/index.md', 'apps/docs/content/guides/getting-started.md'];
  for (const { source, canonicalSource = source } of pages()) {
    if (tables.includes(canonicalSource)) check(source, tableRow);
    if (canonicalSource === 'apps/docs/content/guides/architecture.md') {
      // The module layout names each package in a heading or in the list below.
      check(source, /`packages\/([\w-]+)(?:\/src)?`/g);
    }
  }
});

test('adapter install commands agree across READMEs and guides in every language', () => {
  const read = (source) => readFileSync(resolve(root, source), 'utf8').replaceAll('\r\n', '\n');
  const { mermaid } = JSON.parse(read('packages/react-mantine/package.json')).peerDependencies;
  const examples = {
    react: '@ai-markdown/styles katex',
    vue: '@ai-markdown/styles katex',
    'react-mantine': `@ai-markdown/react @mantine/core @mantine/hooks @mantine/code-highlight highlight.js katex mermaid@${mermaid}`,
  };
  const guides = ['apps/docs/content/guides/quick-start.md', 'apps/docs/content/guides/getting-started.md'];
  const entries = pages();
  const sections = read('README.md').split(/^### /m);
  for (const [adapter, dependencies] of Object.entries(examples)) {
    const { framework } = packageDocs.find(({ name }) => name === adapter);
    const check = (source, markdown) => {
      const command = markdown.replace(/\\\n/g, '').match(/^```bash\n(pnpm add .+)$/m)?.[1];
      assert.equal(
        command?.replace(/[ \t]+/g, ' '),
        `pnpm add @ai-markdown/${adapter} ${dependencies}`,
        `${source} (${framework})`
      );
    };
    const heading = adapter === 'react-mantine' ? 'Mantine' : framework;
    check('README.md', sections.find((section) => section.startsWith(heading + '\n')) ?? '');
    const readme = `packages/${adapter}/README.md`;
    check(readme, read(readme));
    for (const { source, canonicalSource = source } of entries) {
      if (canonicalSource === `apps/docs/content/reference/${adapter}.md`) check(source, read(source));
      // Use the same panel selection as the per-framework Markdown exports.
      if (guides.includes(canonicalSource))
        check(
          source,
          pageMarkdown(read(source), (url) => url, framework)
        );
    }
  }
});

test('each package reference lists its public import paths in both languages', () => {
  const entries = pages();
  const missing = [];
  for (const name of [...TRAIN, ...INDEPENDENT]) {
    const file = `packages/${name}/README.md`;
    const manifest = JSON.parse(readFileSync(resolve(root, 'packages', name, 'package.json'), 'utf8'));
    const references = entries.filter(
      (page) => (page.canonicalSource ?? page.source) === file || page.aliases?.includes(file)
    );
    assert.ok(references.length, `Missing reference for ${name}`);
    for (const { source } of references) {
      // Match whole specifiers. A longer subpath cannot stand in for its parent.
      const text = readFileSync(resolve(root, source), 'utf8');
      const paths = new Set(Array.from(text.matchAll(/([`'"])(@ai-markdown\/[\w./-]+)\1/g), (match) => match[2]));
      for (const entry of Object.keys(manifest.exports)) {
        if (entry === './package.json') continue;
        const specifier = manifest.name + entry.slice(1);
        if (!paths.has(specifier)) missing.push(`${source}: ${specifier}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('documentation does not depend on Storybook stories', () => {
  // Docs and Storybook change independently. The site header links to /examples/.
  for (const { source } of pages()) {
    if (source.endsWith('release-highlights.md')) continue;
    const markdown = readFileSync(resolve(root, source), 'utf8');
    assert.doesNotMatch(markdown, /\]\((?:storybook:|[^)\s]*(?:\/storybook\/|\?path=\/(?:story|docs)\/))/, source);
  }
});

test('canonical sources and aliases have unambiguous routes', () => {
  const routes = new Set();
  const sources = new Set();
  for (const page of pages().filter((entry) => !entry.locale)) {
    assert.ok(!routes.has(page.slug), `Duplicate route: ${page.slug}`);
    routes.add(page.slug);
    assert.match(readFileSync(resolve(root, page.source), 'utf8'), /^# .+\n/);
    for (const source of [page.source, ...(page.aliases || [])]) {
      assert.ok(!sources.has(source), `Ambiguous source: ${source}`);
      sources.add(source);
    }
  }
});

test('adapter routes publish complete site references and edit their canonical sources', (t) => {
  // A local test must not rewrite the pagination base of a preview build or a running dev server.
  const generated = mkdtempSync(resolve(tmpdir(), 'aimd-docs-'));
  t.after(() => rmSync(generated, { recursive: true, force: true }));
  syncContent(generated);
  for (const name of ['react', 'vue', 'react-mantine']) {
    const source = `apps/docs/content/reference/${name}.md`;
    const page = pages().find((entry) => entry.source === source);
    assert.ok(page);
    assert.ok(page.aliases.includes(`packages/${name}/README.md`));
    assert.equal(page.slug, name === 'react-mantine' ? 'docs/react/mantine' : `docs/${name}`);
    const output = readFileSync(resolve(generated, `${page.slug}.md`), 'utf8');
    assert.ok(output.includes(`/edit/main/${source}`));
    assert.ok(
      output.includes({ react: '## Components', vue: '## Component props', 'react-mantine': '## Props' }[name])
    );
  }
});

test('every published English document has a Chinese source and canonical route', () => {
  const entries = pages();
  const english = entries.filter((entry) => !entry.locale);
  const chinese = entries.filter((entry) => entry.locale === 'zh-cn');
  assert.equal(chinese.length, english.length);
  for (const page of english) {
    const translated = chinese.find((entry) => entry.canonicalSource === page.source);
    assert.ok(translated, `Missing Chinese translation: ${page.source}`);
    assert.equal(translated.slug, `zh-cn/${page.slug}`);
    assert.match(readFileSync(resolve(root, translated.source), 'utf8'), /[\u3400-\u9fff]/);
    assert.deepEqual(translated.aliases, page.aliases);
  }
});

test('translations keep the examples on framework tabs and server-rendering pages', () => {
  // Four-backtick examples can contain a Markdown fence, including in a diff.
  const examples = (markdown) => markdown.match(/^(`{3,})(?:bash|tsx?|vue|js|mjs|diff)\n[\s\S]*?^\1$/gm) ?? [];
  for (const { source, canonicalSource, locale } of pages()) {
    if (locale !== 'zh-cn') continue;
    const english = readFileSync(resolve(root, canonicalSource), 'utf8');
    const chinese = readFileSync(resolve(root, source), 'utf8');
    const markers = (markdown) => markdown.match(/<!-- framework-tabs -->/g)?.length ?? 0;
    assert.equal(markers(chinese), markers(english), source);
    if (!markers(english) && !canonicalSource.endsWith('-ssr.md')) continue;
    assert.ok(examples(english).length, canonicalSource);
    assert.deepEqual(examples(chinese), examples(english), source);
  }
});

test('standalone examples include all direct dependencies and match across languages', () => {
  const guide = 'apps/docs/content/guides/engine-and-core.md';
  const markdown = readFileSync(resolve(root, guide), 'utf8');
  const translation = pages().find((page) => page.locale === 'zh-cn' && page.canonicalSource === guide);
  assert.ok(translation);
  const blocks = (text) => text.match(/^```(?:bash|js|html|text)\n[\s\S]*?^```$/gm);
  assert.deepEqual(blocks(readFileSync(resolve(root, translation.source), 'utf8')), blocks(markdown));

  // Readers can jump to a section and run only its install command.
  const parse = markdown.match(/^```js\n(\/\/ parse\.mjs\n[\s\S]*?)^```$/m)?.[1];
  assert.ok(parse, 'Missing parse.mjs');
  for (const section of markdown.split(/^## /m).slice(1)) {
    const title = section.split('\n')[0];
    const installed = section.match(/^pnpm add (.+)$/m)?.[1].split(' ');
    assert.ok(installed?.includes('katex'), title + ' needs katex');
    const snippet = section.match(/^```js\n([\s\S]*?)^```$/m)?.[1];
    assert.ok(snippet, title);
    const code = section.includes('`parse.mjs`') && snippet !== parse ? parse + snippet : snippet;
    const { importedFiles } = ts.preProcessFile(code);
    assert.ok(importedFiles.length, title);
    for (const { fileName } of importedFiles) {
      assert.ok(
        installed.some((pkg) => fileName === pkg || fileName.startsWith(pkg + '/')),
        title + ' needs ' + fileName
      );
    }
  }
});

test('React and Vue share the same SSE reader and protocol in every language', () => {
  const guide = 'apps/docs/content/guides/reading-sse.md';
  const sources = pages().filter((page) => (page.canonicalSource ?? page.source) === guide);
  const snippets = sources.map(({ source }) => {
    const markdown = readFileSync(resolve(root, source), 'utf8');
    return markdown.match(/^```ts\n\/\/ (?:chat-protocol|read-sse)\.ts\n[\s\S]*?^```/gm);
  });
  assert.ok(snippets.length);
  for (const files of snippets) {
    assert.equal(files?.length, 2);
    assert.deepEqual(files, snippets[0]);
  }
});
