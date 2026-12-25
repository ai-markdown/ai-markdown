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
    withoutReadmeHeader('\n[Docs](x) · [Site](y)\n\n[![npm](x)](y)\n[![b](x)](y)\n\nText.\n\n[a](b)'),
    'Text.\n\n[a](b)'
  );
  assert.equal(summary('# A\n\n```ts\nx\n```\n\nText.'), 'Text.');
});

test('llms.txt lists every page in both languages, with links that work anywhere', () => {
  const files = markdownFiles('https://example.com', '/base/');
  for (const { slug, locale } of pages()) {
    const index = files.get(`${locale ? `${locale}/` : ''}llms.txt`);
    assert.ok(index.includes(`](https://example.com/base/${slug}.md)`), slug);
    const relative = pageMarkdown(files.get(`${slug}.md`), (url) => (/^(?:[a-z]+:|\/\/)/i.test(url) ? url : 'BAD'));
    assert.doesNotMatch(relative, /\]\(BAD|="BAD/, `${slug} has a relative link`);
  }
});
