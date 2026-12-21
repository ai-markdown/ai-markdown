/* global process, console, window, document, getComputedStyle, requestAnimationFrame, MutationObserver */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox, webkit } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const adapters = ['react', 'vue', 'react-mantine'];
const mountReact = `
  import { createElement as h, useEffect } from 'react';
  import { flushSync } from 'react-dom';
  import { createRoot, hydrateRoot } from 'react-dom/client';
  function App(props) {
    useEffect(() => { window.mounted = true; }, []);
    const body = h(Markdown, options(props));
    return Provider ? h(Provider, null, body) : body;
  }
  const root = window.initial
    ? hydrateRoot(host, h(App, window.initial), { onRecoverableError: (error) => console.error(String(error)) })
    : createRoot(host);
  window.update = (props) => flushSync(() => root.render(h(App, props)));
  window.dispose = () => root.unmount();`;
const mountVue = `
  import { h, shallowRef, createSSRApp, createApp, onMounted, nextTick } from 'vue';
  const current = shallowRef(window.initial);
  const app = (window.initial ? createSSRApp : createApp)({
    setup() {
      onMounted(() => { window.mounted = true; });
      return () => current.value ? h(Markdown, options(current.value)) : null;
    },
  });
  app.mount(host);
  window.update = async (props) => {
    current.value = props;
    await nextTick();
  };
  window.dispose = () => app.unmount();`;

async function bundle(adapter, repo = root) {
  const { outputFiles, metafile } = await build({
    stdin: {
      resolveDir: resolve(repo, 'packages', adapter),
      contents: `
        import Markdown from '@ai-markdown/${adapter}';
        import { AIMarkdownStreamingCursor } from '@ai-markdown/${adapter === 'vue' ? 'vue' : 'react'}';
        import 'katex/dist/katex.min.css';
        ${adapter === 'react-mantine' ? "import { MantineProvider as Provider } from '@mantine/core';" : 'const Provider = null;'}
        const host = document.getElementById('root');
        const options = ({cursor, ...props}) => cursor ? {...props, streamingCursor: AIMarkdownStreamingCursor} : props;
        ${adapter === 'vue' ? mountVue : mountReact}`,
    },
    outdir: 'dist',
    write: false,
    bundle: true,
    // Ignore the React package's local tsconfig alias to src/index.tsx.
    // Both measurement revisions and the hydration client use built exports.
    tsconfigRaw: {},
    metafile: true,
    external: ['mermaid'],
    minify: true,
    platform: 'browser',
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const inputs = new Set(Object.keys(metafile.inputs).map((path) => resolve(path)));
  for (const name of new Set([adapter, adapter === 'vue' ? 'vue' : 'react', 'engine', 'core'])) {
    assert(inputs.has(resolve(repo, 'packages', name, 'dist/index.js')), name + ' must use its built entry');
  }
  const text = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text;
  return { code: text('.js'), style: text('.css') };
}

async function ssr(adapter, props) {
  const require = createRequire(resolve(root, 'packages', adapter, 'package.json'));
  const Markdown = require('@ai-markdown/' + adapter).default;
  if (adapter === 'vue') {
    const { h, createSSRApp } = require('vue');
    return require('@vue/server-renderer').renderToString(createSSRApp({ render: () => h(Markdown, props) }));
  }
  const { createElement } = require('react');
  const element = createElement(Markdown, props);
  return require('react-dom/server').renderToString(
    adapter === 'react-mantine' ? createElement(require('@mantine/core').MantineProvider, null, element) : element
  );
}

async function run(page, adapter, client, blockMemo, directory) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (e) => {
    // The unmodified formal tree parses the CJK currency pair before
    // the display-only guard takes over. Never ignore hydration warnings.
    if (
      e.type() === 'warning' &&
      /Unicode text character "[减后]" used in math mode \[unicodeTextInMathMode\]/.test(e.text())
    )
      return;
    if (['error', 'warning'].includes(e.type())) errors.push(e.text());
  });
  const initial = { content: blockMemo ? 'fee $50 is $' : '> $$\n> x_i', streaming: true, blockMemo };
  const html = await ssr(adapter, initial);
  await page.setContent(`<!doctype html><div id="root">${html}</div>`);
  await page.addStyleTag({ content: client.style });
  await page.evaluate(async (props) => {
    window.initial = props;
    const root = document.getElementById('root');
    window.original = root.firstChild;
    window.failures = [];
    const monitor = new MutationObserver(() => {
      if (root.querySelector('.katex-error') || root.innerHTML.includes('AimdMathPreview')) {
        window.failures.push(root.textContent);
      }
    });
    monitor.observe(root, { childList: true, characterData: true, subtree: true });
    await document.fonts.load('16px KaTeX_Main', '2');
  }, initial);
  assert.equal(await page.locator('.katex,.katex-error').count(), 0, 'protected server output');
  await page.addScriptTag({ content: client.code });
  await page.waitForFunction(() => window.mounted);
  const next = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        )
    );
  await next();
  assert(await page.evaluate(() => window.original.isConnected), 'hydration replaced the server root');
  assert.equal(await page.locator('.katex-html').count(), blockMemo ? 0 : 1);
  const render = async (content, options = {}) => {
    await page.evaluate((props) => window.update(props), { content, streaming: true, blockMemo, ...options });
    await next();
    return page.evaluate(() => {
      const formulas = [...document.querySelectorAll('.katex-html')];
      return formulas.map((node) => {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height || getComputedStyle(node).visibility !== 'visible') return '';
        return node.textContent.replace(/[\s\u200b]/g, '');
      });
    });
  };

  const prefix = 'Keep this paragraph.\n\n';
  const first = prefix + 'before $\\frac{a+b';
  const last = first + '}{c+d}';
  const screenshot = (name) =>
    page.screenshot({ path: resolve(directory, adapter + '-' + blockMemo + '-' + name + '.png') });
  assert.match((await render(first, { cursor: true }))[0], /a\+b/);
  await screenshot('numerator');
  await page.evaluate(() => {
    const start = document.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(start);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    window.topBefore = start.getBoundingClientRect().top;
  });
  assert.match((await render(last, { cursor: true }))[0], /c\+d/);
  await screenshot('denominator');
  const checks = await page.evaluate(() => {
    const cursor = document.querySelector('[data-aimd-streaming-cursor] > span');
    const selected = window.getSelection().toString();
    // Exercise a real copy gesture without touching the machine clipboard.
    window.getSelection().selectAllChildren(document.getElementById('root'));
    document.addEventListener(
      'copy',
      (event) => {
        event.preventDefault();
        window.copied = window.getSelection().toString();
      },
      { once: true }
    );
    return {
      selected,
      shifted: document.querySelector('p').getBoundingClientRect().top !== window.topBefore,
      cursorHidden: cursor && !cursor.querySelector('[data-aimd-streaming-indicator]'),
      annotations: document.querySelectorAll('annotation').length,
    };
  });
  assert.deepEqual(
    checks,
    {
      selected: 'Keep this paragraph.',
      shifted: false,
      cursorHidden: true,
      annotations: 0,
    },
    adapter + ' selection and cursor'
  );
  await page.keyboard.press('ControlOrMeta+c');
  const copied = await page.evaluate(() => window.copied);
  assert.match(copied, /Keep this paragraph/);
  assert.doesNotMatch(copied, /AimdMathPreview|\\frac/);
  assert.match((await render(last + '$'))[0], /c\+d/);
  assert.equal(await page.locator('annotation').count(), 1);
  await render(last + '$ done', { cursor: true });
  assert.equal(await page.locator('[data-aimd-streaming-indicator]').count(), 1);
  assert.deepEqual(await render('满$100减$x_i$ 后 $a+b'), ['xi', 'a+b']);
  assert.deepEqual(await render('满$100减$x_i$ 后 $a+b', { math: false }), []);
  assert.deepEqual(await render('$$\nx_i'), ['xi']);
  assert.deepEqual(await render('$$\nx_i', { streaming: false }), []);
  const equation = '| A | B |\n|---|---|\n| Exercice 2\u00a0$ | x | = 2 $';
  assert.deepEqual(await render(equation), ['∣x∣=2']);
  const row = equation + ' | [Aide](/doc) |';
  for (const streaming of [true, false]) {
    assert.deepEqual(await render(row, { streaming }), ['∣x∣=2']);
    assert.equal(await page.locator('tbody td:first-child .katex-html').count(), 1);
    assert.equal(await page.locator('tbody td:nth-child(2) a').getAttribute('href'), '/doc');
  }
  const total = 'Exercise 2 $ sin(2x) $';
  assert.deepEqual(await render(total), ['sin(2x)']);
  for (const streaming of [true, false]) {
    assert.deepEqual(await render(total + ' $ [taxes](/doc), et non 40 $.', { streaming }), ['sin(2x)']);
    assert.equal(await page.locator('p a').getAttribute('href'), '/doc');
  }
  assert.deepEqual(await render('```math\nx+\\in'), ['x+']);
  assert.deepEqual(await render('```math\nx+\\infty+1'), ['x+∞+1']);
  await page.evaluate(async () => {
    await window.update({ content: '$x_i', streaming: true });
    window.dispose();
  });
  await next();
  assert.deepEqual(await page.evaluate(() => window.failures), [], adapter + ' transient DOM errors');
  assert.deepEqual(errors, [], adapter + ' browser errors');
}

if (process.argv[2] === '--measure' || process.argv[2] === '--endurance') {
  const timing = process.argv[2] === '--measure';
  if (timing) assert(process.argv[3], 'Usage: node scripts/test-math-preview.mjs --measure <built baseline>');
  const cycles = Number(process.argv[3] ?? 12);
  if (!timing) assert(Number.isSafeInteger(cycles) && cycles > 0, 'Expected positive cycles per interval');
  const { measure } = await import('../benchmarks/runner/math-preview.mjs');
  await measure(adapters, bundle, timing ? { baseline: resolve(process.argv[3]) } : { cycles });
} else {
  assert(!process.argv[2], 'Expected --measure, --endurance or no arguments');
  for (const type of [chromium, firefox, webkit]) {
    const directory = resolve(root, 'test-results/math-preview', type.name());
    mkdirSync(directory, { recursive: true });
    const browser = await type.launch();
    try {
      for (const adapter of adapters) {
        const client = await bundle(adapter);
        for (const blockMemo of [true, false]) {
          const page = await browser.newPage();
          try {
            await run(page, adapter, client, blockMemo, directory);
          } finally {
            await page.close();
          }
        }
        console.log(adapter + ' raw streaming math passed in ' + type.name());
      }
    } finally {
      await browser.close();
    }
  }
}
