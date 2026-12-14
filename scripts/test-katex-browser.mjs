/* global console, document, getComputedStyle */
import assert from 'node:assert/strict';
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
