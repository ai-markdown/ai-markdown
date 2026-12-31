import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { env, stdout } from 'node:process';
import { URL } from 'node:url';
import { fromHtml } from 'hast-util-from-html';
import { visit } from 'unist-util-visit';
import { INDEPENDENT, TRAIN } from '../../../scripts/release-packages.mjs';
import { root, pages } from './content.mjs';
import { normalizeBase } from './links.mjs';
import { locales } from '../src/i18n/config.mjs';
import { movedPages } from './moved-pages.mjs';

const dist = resolve(root, env.DOCS_DIST || 'apps/docs/dist');
const base = normalizeBase(env.DOCS_BASE);
const origin = new URL(env.DOCS_SITE_URL || 'https://docs.invalid').origin;
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? dir === dist && entry.name === 'storybook'
            ? []
            : files(resolve(dir, entry.name))
          : resolve(dir, entry.name)
      )
    )
  ).flat();
}
const html = (await files(dist)).filter((file) => file.endsWith('.html'));
const documents = new Map();
const failures = [];
for (const file of html) {
  const tree = fromHtml(await readFile(file, 'utf8'));
  const ids = new Set();
  const headings = [];
  const links = [];
  let markdown;
  let agentIndex;
  visit(tree, 'element', (node) => {
    const id = node.properties.id;
    if (id) {
      // A translated heading can generate the same fragment as a compatibility anchor.
      if (ids.has(id)) failures.push(`${relative(dist, file)}: duplicate id #${id}`);
      ids.add(id);
      if (/^h[2-6]$/.test(node.tagName)) headings.push(id);
    }
    // Astro gives the generated 404 a virtual /404/ canonical, not a routable page.
    if (file === resolve(dist, '404.html') && node.tagName === 'link' && node.properties.rel?.includes('canonical'))
      return;
    if (node.tagName === 'link') {
      const { type, rel, href } = node.properties;
      if (type === 'text/markdown' && rel?.includes('alternate')) markdown = href;
      if (type === 'text/plain' && rel?.includes('help')) agentIndex = href;
    }
    for (const key of ['href', 'src']) if (typeof node.properties[key] === 'string') links.push(node.properties[key]);
  });
  documents.set(file, { ids, headings, links, tree, markdown, agentIndex });
}
const notFound = documents.get(resolve(dist, '404.html'));
assert(notFound, 'Missing static 404 page');
let noindex = false;
visit(notFound.tree, 'element', (node) => {
  if (node.tagName === 'meta' && node.properties.name === 'robots')
    noindex = String(node.properties.content).includes('noindex');
  if (node.tagName === 'link')
    assert(
      !node.properties.rel?.some((rel) => ['canonical', 'alternate'].includes(rel)),
      '404 must not advertise nonexistent translated routes'
    );
});
assert(noindex, 'The static 404 page must not be indexed');
for (const [locale, config] of Object.entries(locales)) {
  const prefix = locale === 'root' ? '' : `${locale}/`;
  // A representative API table exercises the complete Markdown → HTML pipeline.
  const vue = documents.get(resolve(dist, prefix + 'docs/vue/index.html'));
  // Both reading areas expose the same local files, including on a subpath deployment.
  const integration = documents.get(resolve(dist, prefix + 'docs/guides/api/core-engine-contracts/index.html'));
  const packages = [...TRAIN, ...INDEPENDENT].map((name) => `llms/${name}.txt`);
  for (const document of [vue, integration]) {
    for (const path of ['docs/guides/coding-agents/', 'llms.txt', 'llms-small.txt', 'llms-full.txt', ...packages]) {
      const target = base + prefix + path;
      assert.ok(document.links.includes(target), `Missing Coding Agents link: ${target}`);
    }
  }
  const headers = [];
  const labels = [];
  visit(vue.tree, 'element', ({ tagName, properties, children }) => {
    if (tagName === 'th' && properties.role === 'columnheader') headers.push(children[0].value);
    if (tagName === 'td' && properties.dataLabel) labels.push(properties.dataLabel);
  });
  assert.ok(headers.length >= 3, 'Missing responsive prop table in ' + prefix + 'docs/vue');
  assert.deepEqual(labels.slice(0, 2), headers.slice(1, 3), 'Use the localized column names on phones');

  for (const [pageRoute, sidebar] of [
    ['', false],
    ['docs', true],
    ['examples', false],
  ]) {
    const route = `${prefix}${pageRoute}`;
    const document = documents.get(resolve(dist, route, 'index.html'));
    assert(document, `Missing ${route || 'homepage'}`);
    let html;
    const options = [];
    const icons = [];
    let brandLink;
    visit(document.tree, 'element', (node) => {
      if (node.tagName === 'html') html = node;
      if (node.tagName === 'option') options.push(node);
      if (node.tagName === 'link' && node.properties.rel?.includes('icon')) icons.push(node.properties.href);
      if (node.tagName === 'a' && node.properties.className?.includes('brand-title')) brandLink = node;
    });
    assert.equal(html.properties.lang, config.lang);
    assert.deepEqual(icons, [`${base}favicon.svg`], `Wrong favicon on ${route || 'homepage'}`);
    // The mobile header hides the wordmark, leaving only a decorative SVG.
    if (pageRoute) assert.equal(brandLink?.properties.ariaLabel, 'AI Markdown', `Unnamed home link on ${route}`);
    if (pageRoute === '') {
      for (const id of ['top', 'inspect', 'try', 'report', 'start', 'theme', 'language']) {
        assert(document.ids.has(id), `Missing homepage target: ${prefix}#${id}`);
      }
      assert.equal(document.agentIndex, `${base}${prefix}llms.txt`);
      assert.equal(html.properties.dataGuides, `${base}${prefix}docs/guides/`);
      for (const slug of ['quick-start', 'release-highlights', 'incremental-rendering']) {
        const guide = `${base}${prefix}docs/guides/${slug}/`;
        assert(document.links.includes(guide), `Missing localized homepage link: ${guide}`);
      }
    }
    assert.equal('dataHasSidebar' in html.properties, sidebar, `Wrong sidebar on ${route || 'homepage'}`);
    for (const theme of ['auto', 'light', 'dark']) assert(options.some((option) => option.properties.value === theme));
    for (const [targetLocale, targetConfig] of Object.entries(locales)) {
      const targetPrefix = targetLocale === 'root' ? '' : `${targetLocale}/`;
      const target = `${base}${targetPrefix}${pageRoute ? `${pageRoute}/` : ''}`;
      assert(
        options.some(
          (option) =>
            option.properties.value === target &&
            option.children.some((child) => child.type === 'text' && child.value === targetConfig.label)
        ),
        `Missing language target: ${target}`
      );
    }
    assert(document.links.includes(`${base}${prefix}docs/`), 'Docs navigation must enter the documentation area');
    assert(
      document.links.includes(`${base}${prefix}examples/`),
      'Examples navigation must enter the embedded workspace'
    );
  }
}
for (const from of Object.keys(movedPages))
  for (const prefix of ['', 'zh-cn/'])
    if (!documents.has(resolve(dist, prefix + from, 'index.html')))
      failures.push(`Missing moved page: ${prefix}${from}`);

// Bookmarks into the former task index have no incoming links in the current site.
const taskSections = [
  ['choose-your-adapter', '选择适配器'],
  ['by-scenario-start-here', '按任务查找指南'],
  ['streaming', '流式渲染'],
  ['content-and-styling', '内容与样式'],
  ['integrations-and-performance', '集成与性能'],
  ['api-reference', 'api-参考'],
  ['troubleshooting-and-upgrades', '故障排查与升级'],
  ['build-an-integration', '开发集成'],
  ['full-topic-index', '完整主题索引'],
  ['contributing', '参与贡献'],
  ['release-maintenance', '发布维护'],
  ['moved-sections', '已迁移的章节'],
];
for (const prefix of ['', 'zh-cn/']) {
  const targets = movedPages['docs/guides'].to.map((slug) => documents.get(resolve(dist, prefix + slug, 'index.html')));
  for (const [english, chinese] of taskSections) {
    for (const id of prefix ? [english, chinese] : [english]) {
      if (!targets.some((page) => page?.ids.has(id))) failures.push(`Missing bookmark: ${prefix}docs/guides/#${id}`);
    }
  }
}

for (const { slug, locale } of pages()) {
  const document = documents.get(resolve(dist, slug, 'index.html'));
  if (!document) {
    failures.push(`Missing page: ${slug}`);
    continue;
  }
  assert.equal(document.markdown, `${base}${slug}.md`, `Missing Markdown alternate on ${slug}`);
  assert.equal(document.agentIndex, `${base}${locale ? locale + '/' : ''}llms.txt`, `Missing agent index on ${slug}`);
  // Starlight keeps the current fragment when changing languages.
  if (locale) {
    const english = documents.get(resolve(dist, slug.slice(locale.length + 1), 'index.html'));
    for (const id of english?.headings ?? []) {
      if (!document.ids.has(id)) failures.push(`${slug}: missing English section anchor #${id}`);
    }
  }
}
for (const [file, { links }] of documents) {
  const pathname = `${base}${relative(dist, file)
    .replaceAll('\\', '/')
    .replace(/index\.html$/, '')}`;
  for (const href of links) {
    const url = new URL(href, `${origin}${pathname}`);
    // Standalone docs CI has no Storybook artifact; the assembled Pages check validates it.
    if (!env.DOCS_DIST && url.pathname.startsWith(`${base}storybook/`)) continue;
    if (url.origin !== origin) continue;
    if (!url.pathname.startsWith(base)) {
      failures.push(`${pathname}: outside base: ${href}`);
      continue;
    }
    let target = resolve(dist, decodeURIComponent(url.pathname.slice(base.length)));
    try {
      if ((await stat(target)).isDirectory()) target = resolve(target, 'index.html');
    } catch {
      failures.push(`${pathname}: missing ${href}`);
      continue;
    }
    if (url.hash && documents.has(target) && !documents.get(target).ids.has(decodeURIComponent(url.hash.slice(1))))
      failures.push(`${pathname}: missing anchor ${href}`);
  }
}
// Public links in GitHub and npm READMEs bypass the site's link rewriter.
// Check their actual destination against the same build, including /preview/.
for (const source of [
  'README.md',
  'CONTRIBUTING.md',
  ...[...TRAIN, ...INDEPENDENT].map((name) => 'packages/' + name + '/README.md'),
]) {
  const markdown = await readFile(resolve(root, source), 'utf8');
  for (const [, href] of markdown.matchAll(/\]\(https:\/\/ai-markdown\.github\.io\/([^)\s]*)\)/g)) {
    const url = new URL(href, 'https://ai-markdown.github.io/');
    const target = resolve(dist, url.pathname.slice(1), 'index.html');
    const document = documents.get(target);
    if (!document) failures.push(source + ': missing site page ' + href);
    else if (url.hash && !document.ids.has(decodeURIComponent(url.hash.slice(1))))
      failures.push(source + ': missing site anchor ' + href);
  }
}
// Search is part of the static deliverable, not just a development affordance.
await stat(resolve(dist, 'pagefind/pagefind.js'));
const searchIndex = JSON.parse(await readFile(resolve(dist, 'pagefind/pagefind-entry.json'), 'utf8'));
for (const { lang } of Object.values(locales)) {
  const index = searchIndex.languages[lang.toLowerCase()];
  assert(index?.page_count > 0, `Missing search index for ${lang}`);
}
if (failures.length) throw new Error(`Built-site links failed:\n${failures.join('\n')}`);
stdout.write(`Checked ${documents.size} HTML pages, all local links/anchors, and the Pagefind bundle.\n`);
