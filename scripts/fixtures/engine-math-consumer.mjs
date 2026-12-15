/* global process */
import assert from 'node:assert/strict';
import { Session } from 'node:inspector/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';

const require = createRequire(import.meta.url);
const esm = process.argv[2] === 'import';
// Resolve without loading the host ourselves. A renderer spy alone misses
// unused KaTeX imports from micromark-extension-math's HTML re-export.
const host = esm ? import.meta.resolve('katex') : pathToFileURL(require.resolve('katex')).href;
const loaded = [];
// Observe both module systems on Node 22.12 too, before module.registerHooks.
const session = new Session();
session.connect();
try {
  session.on('Debugger.scriptParsed', ({ params: { url } }) => {
    if (url.includes('/node_modules/katex/')) loaded.push(url);
  });
  await session.post('Debugger.enable');
  const engine = esm ? await import('@ai-markdown/engine') : require('@ai-markdown/engine');

  const processor = unified().use(remarkParse).use(engine.buildCoreRemarkPlugins([])).use(remarkStringify);
  const source = '$$x^2$$\n\n$$\ny\n$$\n';
  const tree = processor.parse(source);
  // Plain text could survive a round trip even with the syntax plugin missing.
  assert.equal(tree.children[0].children[0].type, 'inlineMath');
  assert.equal(tree.children[1].type, 'math');
  assert.equal(processor.stringify(tree), source);
  // Keep watching through rendering so a deferred second import also fails.
  const html = unified()
    .use(remarkRehype)
    .use(engine.buildCoreRehypePlugins(engine.sanitizeSchema, 'test-'))
    .runSync(tree);
  assert(html.children.some((node) => node.properties?.className?.includes('katex-display')));
  assert.deepEqual(loaded, [host], 'The engine must load only the host KaTeX entry for this module format');
} finally {
  session.disconnect();
}
