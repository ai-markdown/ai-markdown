import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { preview } from 'astro';
import { INDEPENDENT, TRAIN } from '../../../scripts/release-packages.mjs';
import { pages, withoutReadmeHeader } from './content.mjs';
import { summary } from './llms.mjs';
import { markdownFiles, markdownPagesIntegration, pageMarkdown } from './markdown-pages.mjs';
import { archiveSlugs, packageDocs } from './navigation.mjs';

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

test('framework selection only filters marked panels outside code fences', () => {
  const example = ['~~~~md', '**React**', '', '', '<!-- /framework-tabs -->', '[code](a.md)', '~~~~~'];
  const source = [
    '**React**',
    '<!-- framework-tabs -->',
    '**React**',
    '```',
    '**Vue**',
    '```',
    '**Vue**',
    ...example,
    '<!-- /framework-tabs -->',
    '[after](b.md)',
  ].join('\n');
  assert.equal(
    pageMarkdown(source, (url) => '/' + url, 'Vue'),
    ['**React**', '**Vue**', ...example, '[after](/b.md)', ''].join('\n')
  );
  assert.throws(() => pageMarkdown(source, (url) => url, 'React + Mantine'), /Missing React \+ Mantine/);
});

const files = markdownFiles('https://example.com', '/base/');
test('llms.txt lists every page in both languages, with links that work anywhere', () => {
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

function sources(text) {
  return Array.from(text.matchAll(/^\[(?:Source|来源)\]\(([^)]+)\)$/gm), (match) => match[1]);
}

for (const prefix of ['', 'zh-cn/']) {
  const url = `https://example.com/base/${prefix}`;
  const get = (file) => files.get(prefix + file);
  const index = get('llms.txt');
  const overview = get('docs/guides/coding-agents.md');
  const full = get('llms-full.txt');
  const small = get('llms-small.txt');
  test(`${prefix}llms-full.txt includes each page once and separates historical material`, () => {
    const expected = pages().filter((page) => (page.locale ? page.locale + '/' : '') === prefix);
    const chapters = sources(full);
    assert.equal(chapters.length, expected.length);
    for (const { slug } of expected) {
      const href = `https://example.com/base/${slug}.md`;
      assert.ok(chapters.includes(href), href);
      assert.ok(full.includes(files.get(slug + '.md')), slug);
    }
    const history = ['docs/guides/release-highlights', ...archiveSlugs].map((slug) => url + slug + '.md');
    assert.deepEqual(chapters.slice(-history.length), history);
    assert.deepEqual(
      sources(small),
      ['quick-start', 'streaming-input', 'engine-and-core', 'url-sanitization'].map(
        (slug) => `${url}docs/guides/${slug}.md`
      )
    );
    assert.ok(Buffer.byteLength(small) < Buffer.byteLength(full) / 10);
  });

  test(`${prefix}llms.txt and the overview link to every published package and collection`, () => {
    const names = [...TRAIN, ...INDEPENDENT];
    assert.deepEqual(packageDocs.map(({ name }) => name).sort(), names.sort());
    const [main, optional] = index.split('## Optional\n');
    assert.ok(main.includes('`main`'));
    assert.match(main, /engine-and-core\.md\).*CSV/);
    assert.match(optional, /llms-small\.txt\).*?(?:Streaming input|流式输入)/);
    assert.ok(overview.includes(`](${url}llms.txt)`));
    for (const file of ['llms-full.txt', 'llms-small.txt', ...names.map((name) => `llms/${name}.txt`)]) {
      const text = get(file);
      const link = `](${url}${file})`;
      assert.ok(overview.includes(link), file);
      assert.ok(!main.includes(link), file);
      assert.ok(optional.includes(`${link}: ${Math.ceil(Buffer.byteLength(text) / 1000)} kB`), file);
      assert.ok(text.includes(`](${url}llms.txt)`), file);
      assert.ok(text.split('\n---\n', 1)[0].includes('`main`'), file);
      assert.ok(
        sources(text).every((source) => source.startsWith(url + 'docs')),
        file
      );
    }
    for (const { name, slug, framework, guides } of packageDocs) {
      const text = get(`llms/${name}.txt`);
      assert.ok(text.includes(`# @ai-markdown/${name}\n`));
      const chapters = [slug, ...guides.map((guide) => `docs/guides/${guide}`)];
      assert.deepEqual(
        sources(text),
        chapters.map((slug) => url + slug + '.md')
      );
      if (framework) {
        const labels = [...text.matchAll(/^\*\*(React|Vue|React \+ Mantine)\*\*$/gm)].map((match) => match[1]);
        assert.deepEqual([...new Set(labels)], [framework]);
        assert.ok(text.includes(`from '@ai-markdown/${name}'`));
      }
    }
  });
}

test('the dev server uses the original URL before Astro rewrites base and trailing slash', () => {
  let serve;
  const server = {
    resolvedUrls: { local: ['http://localhost:4321/preview/'] },
    watcher: { on() {} },
    middlewares: {
      use(handler) {
        serve = handler;
      },
    },
  };
  markdownPagesIntegration(undefined, '/preview/').hooks['astro:server:setup']({ server });
  function request(originalUrl, method = 'GET') {
    let type;
    const res = {
      setHeader(key, value) {
        if (key === 'Content-Type') type = value;
      },
      end(body) {
        this.body = body;
      },
    };
    serve({ originalUrl, url: originalUrl.replace('/preview/', '/') + '/', method }, res, () => {});
    return { type, body: res.body };
  }
  const response = request('/preview/zh-cn/llms/engine.txt?v=1');
  assert.equal(response.type, 'text/plain; charset=utf-8');
  assert.match(response.body, /http:\/\/localhost:4321\/preview\/zh-cn\/docs\/engine\.md/);
  assert.deepEqual(request('/preview/docs.md', 'HEAD'), { type: 'text/markdown; charset=utf-8', body: undefined });
  assert.equal(request('/llms.txt').type, undefined);
  assert.equal(request('/preview/unknown.md').type, undefined);
  assert.equal(request('/preview/llms.txt', 'POST').type, undefined);
});

test('Astro static preview declares UTF-8 for direct navigation to Markdown and agent files', async (t) => {
  const root = mkdtempSync(resolve(tmpdir(), 'aimd-preview-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, content] of files) {
    const target = resolve(root, 'dist', file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  writeFileSync(resolve(root, 'dist/404.html'), '<h1>404</h1>');
  const base = '/preview/';
  const server = await preview({
    root,
    base,
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
    integrations: [markdownPagesIntegration(undefined, base)],
  });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.port}${base}`;
  for (const [file, content] of files) {
    const response = await globalThis.fetch(origin + file + '?v=1');
    assert.equal(response.status, 200);
    const mime = file.endsWith('.md') ? 'text/markdown' : 'text/plain';
    assert.equal(response.headers.get('content-type'), `${mime}; charset=utf-8`, file);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(Buffer.from(content)), file);
  }
  const missing = await globalThis.fetch(origin + 'zh-cn/llms/missing.txt');
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type'), /^text\/html/);

  // Another server in the same process can own the same path.
  const other = createServer((_, response) => response.end('other'));
  await new Promise((ready) => other.listen(0, '127.0.0.1', ready));
  t.after(() => other.close());
  const unrelated = await globalThis.fetch(`http://127.0.0.1:${other.address().port}${base}llms.txt`);
  assert.equal(unrelated.headers.get('content-type'), null);
});
