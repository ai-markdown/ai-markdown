/* global process */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { unified } from 'unified';
import { VFile } from 'vfile';

const require = createRequire(import.meta.url);
const pluginName = '@ai-markdown/rehype-katex';
const marker = (value, className) => ({
  type: 'element',
  tagName: 'code',
  properties: { className: [className] },
  children: [{ type: 'text', value }],
});
let baseline;
for (const mode of ['import', 'require']) {
  const katex = mode === 'import' ? (await import('katex')).default : require('katex');
  assert.equal(katex.version, process.argv[2]);
  const original = katex.renderToString;
  const calls = [];
  katex.renderToString = (value, options) => {
    calls.push([value, options.displayMode, options.throwOnError]);
    return original(value, options);
  };
  try {
    const plugin = mode === 'import' ? await import(pluginName) : require(pluginName);
    assert.equal(plugin.default, plugin.rehypeKatex);
    const file = new VFile();
    const tree = unified()
      .use(plugin.default, { macros: { '\\RR': '\\mathbb{R}' } })
      .runSync(
        {
          type: 'root',
          children: [marker('\\RR', 'math-inline'), marker('x^{', 'math-inline'), marker('x^2', 'math-display')],
        },
        file
      );
    assert.deepEqual(calls, [
      ['\\RR', false, true],
      ['x^{', false, true],
      ['x^{', false, false],
      ['x^2', true, true],
    ]);
    assert.deepEqual(
      tree.children.map((node) => node.properties.className[0]),
      ['katex', 'katex-error', 'katex-display']
    );
    assert.deepEqual(
      file.messages.map((message) => message.ruleId),
      ['parseerror']
    );
    // A reused processor may share definitions within a run, never across
    // documents unless the caller explicitly shares the mutable table.
    const macros = {};
    const processor = unified().use(plugin.default, { macros });
    const doc = (...values) => ({ type: 'root', children: values.map((value) => marker(value, 'math-inline')) });
    const first = new VFile();
    processor.runSync(doc('\\gdef\\docname{A}', '\\docname'), first);
    assert.equal(first.messages.length, 0);
    assert.deepEqual(macros, {});
    const second = new VFile();
    processor.runSync(doc('\\docname'), second);
    assert.deepEqual(
      second.messages.map((message) => message.ruleId),
      ['parseerror']
    );
    if (mode === 'import') baseline = JSON.stringify(tree);
    else assert.equal(JSON.stringify(tree), baseline);
  } finally {
    katex.renderToString = original;
  }
}
