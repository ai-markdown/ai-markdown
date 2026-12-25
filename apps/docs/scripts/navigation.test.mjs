import test from 'node:test';
import assert from 'node:assert/strict';
import { sidebar, readingNavigation } from './navigation.mjs';
import { pages } from './content.mjs';

test('every canonical topic appears once in the bilingual sidebar', () => {
  function flatten(nodes) {
    return nodes.flatMap((node) => (node.items ? [node, ...flatten(node.items)] : [node]));
  }
  const nodes = flatten(sidebar);
  const items = nodes.filter((node) => !node.items);
  const slugs = items.map((item) => item.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'Duplicate sidebar topic');
  assert.deepEqual(
    [...slugs].sort(),
    pages()
      .filter((page) => !page.locale)
      .map((page) => page.slug)
      .sort()
  );
  for (const item of nodes) {
    assert.ok(item.label);
    assert.match(item.translations['zh-CN'], /[\u3400-\u9fff]|React|Vue|Core|Engine|Mantine/);
  }
});

test('framework tutorials advance within their reading path in both deployments and languages', () => {
  for (const base of ['/', '/ai-markdown/']) {
    for (const locale of [undefined, 'zh-cn']) {
      const prefix = locale ? `${locale}/` : '';
      for (const [framework, next] of [
        ['react', 'streaming-chat-example'],
        ['vue', 'vue-streaming'],
        ['react-mantine', 'mantine-code-blocks'],
      ]) {
        const navigation = readingNavigation(`${prefix}docs/guides/${framework}-quick-start`, locale, base);
        assert.equal(navigation.prev, false);
        assert.equal(navigation.next.link, `${base}${prefix}docs/guides/${next}/`);
        if (locale) assert.match(navigation.next.label, /[\u3400-\u9fff]/);
      }
      for (const [from, to] of [
        ['guides/streaming-chat-example', 'guides/smooth-streaming'],
        ['guides/vue-streaming', 'guides/vue-customization'],
        ['guides/vue-ssr', 'vue'],
        ['guides/mantine-code-blocks', 'react/mantine'],
        ['guides/custom-typography', 'guides/design-tokens'],
        ['styles', 'guides/custom-typography'],
        ['guides/markdown-features', 'guides/code-blocks'],
        ['guides/streaming-input', 'guides/reading-sse'],
      ]) {
        const docs = prefix + 'docs/';
        assert.equal(readingNavigation(docs + from, locale, base).next.link, base + docs + to + '/');
        assert.equal(readingNavigation(docs + to, locale, base).prev.link, base + docs + from + '/');
      }
      assert.equal(readingNavigation(`${prefix}docs`, locale, base).prev, false);
      for (const slug of [
        'docs/engine',
        'docs/guides/benchmark',
        'docs/guides/releasing-3.0',
        'docs/guides/migrating-to-v2',
      ]) {
        assert.deepEqual(readingNavigation(`${prefix}${slug}`, locale, base), { prev: false, next: false });
      }
    }
  }
});

test('every pagination link stays in the same deployment and locale and has a return link', () => {
  const entries = pages();
  for (const base of ['/', '/preview/']) {
    const targets = new Map(entries.map((page) => [`${base}${page.slug}/`, page]));
    for (const { slug, locale } of entries) {
      const navigation = readingNavigation(slug, locale, base);
      for (const [key, reverse] of [
        ['next', 'prev'],
        ['prev', 'next'],
      ]) {
        const target = navigation[key];
        if (target === false) continue;
        assert.ok(target?.link, `Missing ${key} configuration on ${slug}`);
        const page = targets.get(target.link);
        assert.ok(page, target.link);
        assert.equal(page.locale, locale);
        assert.notEqual(page.slug, slug);
        assert.equal(readingNavigation(page.slug, locale, base)[reverse].link, `${base}${slug}/`, target.link);
      }
    }
  }
});
