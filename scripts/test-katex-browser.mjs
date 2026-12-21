/* global console, document, getComputedStyle, window */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox, webkit } from 'playwright';

// Resolve the plugin, stylesheet and font files from the same clean consumer.
// Embed the actual fonts so the test needs no asset server or system fonts.
export async function checkKatexBrowser(cwd, version) {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: cwd,
      contents: `
        import rehypeKatex from '@ai-markdown/rehype-katex';
        import { toHtml } from 'hast-util-to-html';
        import { unified } from 'unified';
        import 'katex/dist/katex.min.css';
        const children = ['math-inline', 'math-display'].map(name => ({
          type: 'element', tagName: 'code', properties: { className: [name] },
          children: [{ type: 'text', value: 'x^2' }],
        }));
        document.body.innerHTML = toHtml(unified().use(rehypeKatex).runSync({ type: 'root', children }));
      `,
    },
    bundle: true,
    platform: 'browser',
    outdir: join(cwd, 'bundle'),
    write: false,
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' },
  });
  const asset = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text;
  for (const type of [chromium, firefox, webkit]) {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      await page.setContent('<!doctype html><html><body></body></html>');
      await page.addStyleTag({ content: asset('.css') });
      await page.addScriptTag({ content: asset('.js') });
      const result = await page.evaluate(async () => {
        // fonts.ready can already be resolved before the first layout.
        const fonts = await document.fonts.load('16px KaTeX_Main', '2');
        const bases = [...document.querySelectorAll('.katex-html > .base, .katex-html > .katex-base')];
        const mathml = [...document.querySelectorAll('.katex-mathml')];
        return {
          font:
            fonts.some((face) => face.status === 'loaded') &&
            bases.every((base) => getComputedStyle(base).fontFamily.includes('KaTeX_Main')),
          layout: bases.map((base) => getComputedStyle(base).display),
          visible: bases.map((base) => base.offsetWidth > 1 && base.offsetHeight > 1),
          clipped: mathml.map((node) => getComputedStyle(node).overflow === 'hidden' && node.offsetWidth === 1),
          display: getComputedStyle(document.querySelector('.katex-display')).display,
        };
      });
      assert.deepEqual(
        result,
        {
          font: true,
          layout: ['inline-block', 'inline-block'],
          visible: [true, true],
          clipped: [true, true],
          display: 'block',
        },
        `${type.name()} with KaTeX ${version}`
      );
    } finally {
      await browser.close();
    }
  }
  console.log(`KaTeX ${version} stylesheet, fonts and formula layout passed in Chromium, Firefox and WebKit`);
}

// Build each production entry in isolation. Bundling every adapter into one
// page could accidentally register mhchem for an entry that dropped it.
async function chemistryBundle(cwd, target) {
  const mount =
    target === 'vue'
      ? `
      import { createSSRApp, h, onMounted } from 'vue';
      const app = createSSRApp({ setup() {
        onMounted(() => { window.mounted = true; });
        return () => h(Markdown, props);
      }});
      app.config.errorHandler = report;
      app.mount('#root');`
      : `
      import { createElement as h, useEffect } from 'react';
      import { hydrateRoot } from 'react-dom/client';
      ${target === 'react-mantine' ? "import { MantineProvider } from '@mantine/core';" : ''}
      function App() {
        useEffect(() => { window.mounted = true; }, []);
        const body = h(Markdown, props);
        return ${target === 'react-mantine' ? 'h(MantineProvider, null, body)' : 'body'};
      }
      hydrateRoot(document.getElementById('root'), h(App), { onRecoverableError: report, onUncaughtError: report });`;
  const { outputFiles, metafile } = await build({
    stdin: {
      resolveDir: cwd,
      contents: `
        import Markdown from '@ai-markdown/${target}';
        import { content } from './math-content.mjs';
        const props = { content, enginePlugins: [] };
        const report = error => console.error(String(error));
        ${mount}`,
    },
    bundle: true,
    platform: 'browser',
    external: ['mermaid'],
    minify: true,
    write: false,
    metafile: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const modules = Object.entries(Object.values(metafile.outputs)[0].inputs)
    .filter(([name, info]) => name.includes('node_modules/katex/') && info.bytesInOutput > 0)
    .map(([name]) => name.split('node_modules/katex/').at(-1));
  assert.deepEqual(modules.sort(), ['dist/contrib/mhchem.mjs', 'dist/katex.mjs'], target + ' browser module graph');
  return { code: outputFiles[0].text, html: readFileSync(join(cwd, target + '.html'), 'utf8') };
}

export async function checkChemistryBrowser(cwd, targets, version) {
  const css = await build({
    absWorkingDir: cwd,
    entryPoints: ['katex/dist/katex.min.css'],
    bundle: true,
    write: false,
    loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' },
  });
  const clients = await Promise.all(targets.map((name) => chemistryBundle(cwd, name)));
  for (const type of [chromium, firefox, webkit]) {
    const browser = await type.launch();
    try {
      for (const [index, { code, html }] of clients.entries()) {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        page.on('console', (message) => {
          if (['error', 'warning'].includes(message.type())) errors.push(message.text());
        });
        await page.setContent(`<!doctype html><div id="root">${html}</div>`);
        await page.addStyleTag({ content: css.outputFiles[0].text });
        await page.evaluate(() => {
          window.original = [...document.querySelectorAll('.katex')];
        });
        await page.addScriptTag({ content: code });
        await page.waitForFunction(() => window.mounted);
        const result = await page.evaluate(async () => {
          const font = await document.fonts.load('16px KaTeX_Main', '2');
          const nodes = (selector) => [...document.querySelectorAll(selector)];
          const formulas = nodes('.katex-html');
          return {
            font: font.some((face) => face.status === 'loaded'),
            hydrated: window.original.length === 8 && window.original.every((node) => node.isConnected),
            formulas: formulas.length,
            visible: formulas.every(
              (node) => node.offsetWidth > 1 && node.offsetHeight > 1 && getComputedStyle(node).visibility === 'visible'
            ),
            subscript: nodes('msub').length,
            charge: nodes('msup').some((node) => node.textContent.includes('3+')),
            arrow: nodes('mo').some((node) => node.textContent === '→'),
            units: nodes('mfrac').filter((node) => node.textContent === 'kJmol').length,
            code: document.querySelector('code')?.textContent,
            errors: nodes('.katex-error').length,
          };
        });
        const label = targets[index] + ' on ' + type.name() + ' with KaTeX ' + version;
        assert.deepEqual(errors, [], label);
        assert.deepEqual(
          result,
          {
            font: true,
            hydrated: true,
            formulas: 8,
            visible: true,
            subscript: 6,
            charge: true,
            arrow: true,
            units: 2,
            code: '$\\ce{H2O}$',
            errors: 0,
          },
          label
        );
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
  console.log(`KaTeX ${version} chemistry passed SSR and production hydration in Chromium, Firefox and WebKit`);
}
