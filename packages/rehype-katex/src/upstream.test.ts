/**
 * Compatibility cases from remarkjs/remark-math, rehype-katex@7.0.1/test.js
 * (MIT, Junyoung Choi). The original plugin runs on the same KaTeX version.
 * Compare both serialized HTML and the HAST consumed by framework adapters.
 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import upstream from 'rehype-katex';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { expect, test } from 'vitest';
import rehypeKatex, { type Options } from './index';

function render(plugin: typeof rehypeKatex, input: Root, options?: Options) {
  const file = new VFile();
  const tree = unified().use(plugin, options).runSync(structuredClone(input), file) as Root;
  const messages = file.messages.map(({ cause, ancestors, fatal, place, reason, ruleId, source }) => ({
    cause: String(cause),
    ancestors: ancestors?.map((node) => node.type),
    fatal,
    place,
    reason,
    ruleId,
    source,
  }));
  return { html: toHtml(tree), hast: JSON.stringify(tree), messages };
}

const cases: [string, string, Options?][] = [
  [
    'inline and block',
    '<p>Inline <span class="math-inline">\\alpha</span>.</p>\n<div class="math-display">\\gamma</div>',
  ],
  ['display wins', '<code class="math-inline math-display">\\alpha</code>'],
  ['macros', '<span class="math-inline">\\RR</span>', { macros: { '\\RR': '\\mathbb{R}' } }],
  ['error color and location', '<span class="math-inline">\\alpa</span>', { errorColor: 'orange' }],
  ['strict mode', '<span class="math-inline">ê&amp;</span>', { strict: 'ignore', errorColor: 'orange' }],
  ['comments', '<div class="math-display">\\begin{split}\nf(-2)&= x % Test Comment\n\\end{split}</div>'],
  ['invalid environment', '<span class="math-display">\\begin{split}\n\\end{{split}}\n</span>'],
  ['non-parse failure', '<span class="math-display">\\begin{array}{{c}}\na\n\\end{array}</span>'],
];

test.each(cases)('7.0.1 HTML and messages — %s', (_, html, options) => {
  const tree = fromHtml(html, { fragment: true });
  const actual = render(rehypeKatex, tree, options);
  expect(actual).toEqual(render(upstream, tree, options));
  expect(actual.html).toContain('class="katex');
});

test.each(['```math\n\\gamma\n```', 'Inline $\\alpha$.\n\n$$\n\\gamma\n$$'])('7.0.1 Markdown — %s', (markdown) => {
  const parser = unified().use(remarkParse).use(remarkMath).use(remarkRehype);
  const tree = parser.runSync(parser.parse(markdown));
  const actual = render(rehypeKatex, tree);
  expect(actual).toEqual(render(upstream, tree));
  expect(actual.html).toContain('class="katex-display"');
});
