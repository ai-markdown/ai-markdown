/* global process */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { content } from './math-content.mjs';

const require = createRequire(import.meta.url);
const [mode, target] = process.argv.slice(2);
const esm = mode === 'import';
const load = (name) => (esm ? import(name) : require(name));
// Resolve without preloading either entry. A renderer spy alone misses
// unused KaTeX imports from micromark-extension-math's HTML re-export.
const expected = ['katex'];
if (target !== 'legacy' && target !== 'rehype-katex') expected.push('katex/contrib/mhchem');
const urls = expected.map((specifier) =>
  esm ? import.meta.resolve(specifier) : pathToFileURL(require.resolve(specifier)).href
);
const loaded = [];
// Observe both module systems on Node 22.12 too, before module.registerHooks.
const session = new Session();
session.connect();
try {
  session.on('Debugger.scriptParsed', ({ params: { url } }) => {
    if (url.includes('/node_modules/katex/')) loaded.push(url);
  });
  await session.post('Debugger.enable');
  if (target === 'plugins') {
    const catalogs = [];
    for (const name of ['engine', 'react', 'vue']) {
      catalogs.push(await load('@ai-markdown/' + name + '/plugins'));
      assert.deepEqual(loaded, [], name + '/plugins must not load KaTeX');
    }
    const engine = await load('@ai-markdown/engine');
    for (const catalog of catalogs) {
      assert.equal(catalog.defaultEnginePlugins, engine.defaultEnginePlugins);
      assert(Object.isFrozen(catalog.defaultEnginePlugins));
      assert.equal(catalog.defaultEnginePlugins.length, 5);
      for (const plugin of catalog.defaultEnginePlugins) {
        assert(Object.isFrozen(plugin));
        assert.equal(catalog[plugin.name], plugin);
        assert.equal(plugin, engine[plugin.name]);
      }
    }
  } else if (target === 'engine' || target === 'legacy') {
    await checkEngine(await load('@ai-markdown/engine'));
  } else if (target === 'rehype-katex') {
    await load('@ai-markdown/rehype-katex');
  } else {
    await checkAdapter(await load('@ai-markdown/' + target));
  }
  assert.deepEqual(loaded.sort(), urls.sort(), target + ' loaded unexpected KaTeX modules in ' + mode);
} finally {
  session.disconnect();
}

async function checkEngine(engine) {
  const { unified } = await import('unified');
  const { default: remarkParse } = await import('remark-parse');
  const { default: remarkStringify } = await import('remark-stringify');
  const { default: remarkRehype } = await import('remark-rehype');
  const processor = unified().use(remarkParse).use(engine.buildCoreRemarkPlugins([])).use(remarkStringify);
  const source = '$$x^2$$\n\n$$\ny\n$$\n';
  const tree = processor.parse(source);
  // Plain text could survive a round trip even with the syntax plugin missing.
  assert.equal(tree.children[0].children[0].type, 'inlineMath');
  assert.equal(tree.children[1].type, 'math');
  assert.equal(processor.stringify(tree), source);
  const renderer = unified().use(remarkRehype).use(engine.buildCoreRehypePlugins(engine.sanitizeSchema, 'test-'));
  const html = renderer.runSync(tree);
  assert(html.children.some((node) => node.properties?.className?.includes('katex-display')));
  if (target === 'legacy') return;

  const elements = [];
  function visit(node) {
    elements.push(node);
    node.children?.forEach(visit);
  }
  visit(renderer.runSync(processor.parse(engine.preprocessAIMDContent(content))));
  const count = (name) => elements.filter((node) => node.tagName === name).length;
  assert.equal(count('msub'), 6);
  assert.equal(count('msup'), 2);
  assert.equal(count('mfrac'), 2);
  assert(elements.some((node) => node.value === '→'));
  assert(!elements.some((node) => node.properties?.className?.includes('katex-error')));

  // A host can keep an existing registration. Its per-call overrides must
  // not change a subsequent invocation on the same KaTeX instance.
  const host = esm ? (await import('katex')).default : require('katex');
  const water = '\\ce{H2O}';
  const original = host.renderToString(water);
  assert.match(original, /<msub>/);
  await load('katex/contrib/mhchem');
  assert.doesNotMatch(host.renderToString(water, { macros: { '\\ce': 'X' } }), /<msub>/);
  assert.equal(host.renderToString(water), original);
}

async function checkAdapter(adapter) {
  const props = { content, enginePlugins: [] };
  let html;
  if (target === 'vue') {
    const { createSSRApp, h } = await load('vue');
    const { renderToString } = await load('@vue/server-renderer');
    html = await renderToString(createSSRApp({ render: () => h(adapter.default, props) }));
  } else {
    const { createElement } = await load('react');
    const { renderToString } = await load('react-dom/server');
    let element = createElement(adapter.default, props);
    if (target === 'react-mantine') {
      const { MantineProvider } = await load('@mantine/core');
      element = createElement(MantineProvider, null, element);
    }
    html = renderToString(element);
  }
  assert.equal(html.match(/class="katex"/g)?.length, 8);
  assert.equal(html.match(/<msub>/g)?.length, 6);
  assert.equal(html.match(/<msup>/g)?.length, 2);
  assert.equal(html.match(/<mfrac>/g)?.length, 2);
  assert(html.includes('→') && html.includes('$\\ce{H2O}$') && !html.includes('katex-error'));
  if (esm) writeFileSync(target + '.html', html);
}
