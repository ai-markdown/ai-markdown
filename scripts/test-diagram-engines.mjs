/* global process, window, DOMParser, console */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

// Bundle the published adapter entry with real optional dependencies. Keep
// the WASM payload local so this also exercises a genuinely offline page.
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { createDiagramController, createPeleLoader, createOndineLoader } from './packages/core/dist/components/index.js';
      import { create } from 'ondine/compiler/wasm';
      import { wasm } from 'ondine/compiler/wasm/flowchart';
      window.diagrams = {
        createDiagramController,
        pele: createPeleLoader(() => import('pele')),
        ondine: createOndineLoader(async () => create({ modules: { flowchart: wasm } })),
        corrupt: createOndineLoader(async () => create({ modules: { flowchart: 'AAAA' } })),
      };
    `,
  },
  bundle: true,
  platform: 'browser',
  write: false,
});

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ offline: true });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const { createDiagramController, pele, ondine, corrupt } = window.diagrams;
    const flow = 'flowchart LR\n A[Start] --> B[End]';
    async function render(loader, code) {
      let fallbacks = 0;
      let controller;
      try {
        const view = await new Promise((resolve, reject) => {
          controller = createDiagramController(
            loader,
            ({ view, loadFailed }) => {
              if (loadFailed) reject(new Error('Diagram engine failed to load after retries'));
              else if (view.kind !== 'source') resolve(view);
            },
            () => {
              fallbacks++;
              return pele();
            }
          );
          controller.update({ code, active: true, interval: 0, dark: false, streaming: false });
        });
        if (view.kind === 'error') return { reason: view.reason, fallbacks };
        const svg = new DOMParser().parseFromString(view.svg, 'image/svg+xml').documentElement;
        return { tag: svg.localName, text: svg.textContent, palette: view.palette, type: view.chartType, fallbacks };
      } finally {
        controller?.dispose();
      }
    }
    return {
      pele: await render(pele, flow),
      ondine: await render(ondine, flow),
      sequence: await render(ondine, 'sequenceDiagram\n Alice->>Bob: Hello'),
      syntax: await render(ondine, 'flowchart LR\n A['),
      wasm: await render(corrupt, flow),
    };
  });
  for (const key of ['pele', 'ondine', 'sequence']) {
    const { text, ...actual } = result[key];
    const fallback = key === 'sequence';
    assert.deepEqual(actual, {
      tag: 'svg',
      palette: fallback ? 'pele' : key,
      type: fallback ? 'sequence' : 'flowchart',
      fallbacks: fallback ? 1 : 0,
    });
    for (const label of fallback ? ['Alice', 'Bob', 'Hello'] : ['Start', 'End']) assert.ok(text.includes(label), label);
  }
  for (const key of ['syntax', 'wasm']) assert.deepEqual(result[key], { reason: 'render', fallbacks: 0 });
  console.log('Pele and Ondine browser rendering, unsupported diagram fallback, syntax and WASM failures passed.');
} finally {
  await browser.close();
}
