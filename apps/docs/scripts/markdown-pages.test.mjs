import test from 'node:test';
import assert from 'node:assert/strict';
import { pages, withoutReadmeHeader } from './content.mjs';
import { markdownFiles, pageMarkdown, summary } from './markdown-pages.mjs';

test('page Markdown drops site-only markup and keeps code', () => {
  const source = [
    '# Title',
    '',
    '<span id="old"></span>',
    '',
    'Read [this](a.md#b) and `[code](a.md)`.',
    '',
    '<!-- framework-tabs -->',
    '',
    '**React**',
    '',
    '````md',
    '<span id="kept"></span>',
    '```',
    '[kept](a.md)',
    '````',
    '',
    '| `x` <a id="prop-x" href="#prop-x" aria-label="Link to x">#</a> | y |',
  ].join('\n');
  assert.equal(
    pageMarkdown(source, (url) => `/site/${url}`),
    [
      '# Title',
      '',
      'Read [this](/site/a.md#b) and `[code](a.md)`.',
      '',
      '**React**',
      '',
      '````md',
      '<span id="kept"></span>',
      '```',
      '[kept](a.md)',
      '````',
      '',
      '| `x` | y |',
      '',
    ].join('\n')
  );
});

test('summaries use the first sentence as plain text', () => {
  assert.equal(summary('# A\n\nUse [this](x) for `v3.1`. Then more.'), 'Use this for `v3.1`.');
  assert.equal(summary('# 甲\n\n先看[这里](x)。再看别处。'), '先看这里。');
  assert.equal(summary('# A\n\n**Archive.** **One** thing: this. Two.'), 'One thing: this.');
  assert.equal(
    summary('# 甲\n\n**历史档案，2026 年 9 月。** 本页记录 `3.0.0` 的验收过程。说明。'),
    '本页记录 `3.0.0` 的验收过程。'
  );
  assert.equal(summary('# 甲\n\n**归档**　从 1.x 迁移到 2.0。说明。'), '从 1.x 迁移到 2.0。');
  assert.equal(
    withoutReadmeHeader('\n[Docs](x) · [Site](y)\n\n[![npm](x)](y)\n[![b](x)](y)\n\nText.\n\n[a](b)'),
    'Text.\n\n[a](b)'
  );
  assert.equal(summary('# A\n\n```ts\nx\n```\n\nText.'), 'Text.');
});

test('only actual HTML links and images are rewritten, leaving inline examples intact', () => {
  const source = 'Keep `<a href="#…">` and `<img src="x">`. See <a href="a.md"><img src="x"></a>.';
  assert.equal(
    pageMarkdown(source, (url) => `/site/${url}`),
    'Keep `<a href="#…">` and `<img src="x">`. See <a href="/site/a.md"><img src="/site/x"></a>.\n'
  );
});

test('llms.txt lists every page in both languages, with links that work anywhere', () => {
  const files = markdownFiles('https://example.com', '/base/');
  for (const prefix of ['', 'zh-cn/']) {
    const index = files.get(`${prefix}llms.txt`);
    const path = `/base/${prefix}docs/vue`;
    assert.ok(index.includes(`\`${path}/\` → \`${path}.md\``));
    assert.ok(files.has(`${prefix}docs/vue.md`));
    const intro = files.get(`${prefix}docs.md`);
    for (const framework of ['react', 'vue', 'mantine']) {
      assert.ok(intro.includes(`](https://example.com/base/${prefix}docs/guides/quick-start/?framework=${framework})`));
    }
  }
  for (const { slug, locale } of pages()) {
    const index = files.get(`${locale ? `${locale}/` : ''}llms.txt`);
    assert.ok(index.includes(`](https://example.com/base/${slug}.md)`), slug);
    const relative = pageMarkdown(files.get(`${slug}.md`), (url) => (/^(?:[a-z]+:|\/\/)/i.test(url) ? url : 'BAD'));
    assert.doesNotMatch(relative, /\]\(BAD|="BAD/, `${slug} has a relative link`);
  }
});
