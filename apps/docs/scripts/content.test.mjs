import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { INDEPENDENT, TRAIN } from '../../../scripts/release-packages.mjs';
import { pages, root, generated, syncContent } from './content.mjs';

test('the translated Vue props table covers the same props with descriptions', () => {
  const english = 'apps/docs/content/reference/vue.md';
  const props = (source) => {
    const table = readFileSync(resolve(root, source), 'utf8').match(/^\|\s*prop\s*\|.*(?:\n\|.*)+/im);
    assert.ok(table, source);
    return new Set(
      table[0]
        .split('\n')
        .slice(2)
        .map((row) => {
          const cells = row.match(/^\|\s*`(\w+)`\s*\|[^|]+\|\s*\S.*\|$/);
          assert.ok(cells, source + ' ' + row);
          return cells[1];
        })
    );
  };
  const expected = props(english);
  for (const { source, canonicalSource } of pages()) {
    if (canonicalSource === english && source !== english) assert.deepEqual(props(source), expected, source);
  }
});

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

  const tables = [
    'apps/docs/content/guides/getting-started.md',
    'apps/docs/content/reference/react.md',
    'apps/docs/content/reference/react-mantine.md',
    'packages/engine/README.md',
  ];
  for (const { source, canonicalSource = source } of pages()) {
    if (tables.includes(canonicalSource)) check(source, tableRow);
    if (canonicalSource === 'apps/docs/content/guides/architecture.md') {
      // The module layout uses both source trees and inline package directory names.
      check(source, /(?:^|`)packages\/([\w-]+)(?:\/src\/\s|`)/gm);
    }
    if (canonicalSource === 'apps/docs/content/guides/index.md') {
      const index = read(source);
      for (const name of INDEPENDENT) {
        assert.ok(index.includes(`packages/${name}/README.md)`), `${source} lacks ${name}`);
      }
    }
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

test('adapter routes publish complete site references and edit their canonical sources', () => {
  syncContent();
  for (const name of ['react', 'vue', 'react-mantine']) {
    const source = `apps/docs/content/reference/${name}.md`;
    const page = pages().find((entry) => entry.source === source);
    assert.ok(page);
    assert.ok(page.aliases.includes(`packages/${name}/README.md`));
    assert.equal(page.slug, name === 'react-mantine' ? 'docs/react/mantine' : `docs/${name}`);
    const output = readFileSync(resolve(generated, `${page.slug}.md`), 'utf8');
    assert.ok(output.includes(`/edit/main/${source}`));
    assert.ok(output.includes(name === 'vue' ? '## Component props' : '## Props API Reference'));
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

test('translated quick starts retain the verified framework examples', () => {
  for (const name of ['react-quick-start', 'vue-quick-start', 'react-mantine-quick-start']) {
    const source = `apps/docs/content/guides/${name}.md`;
    const original = readFileSync(resolve(root, source), 'utf8');
    const translated = readFileSync(resolve(root, 'apps/docs/content/translations/zh-cn', source), 'utf8');
    const example = /^```(?:tsx|vue)\n[\s\S]*?^```/m;
    assert.ok(original.match(example), source);
    assert.equal(translated.match(example)?.[0], original.match(example)[0], source);
  }
});
