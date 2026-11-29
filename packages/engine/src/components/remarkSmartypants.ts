/**
 * SmartyPants for mdast, the second half of the `smartypants` engine
 * plugin (after `remarkCjkQuotes`). Curls straight quotes, and turns `--`
 * into an em dash, `...` and `. . .` into an ellipsis and ` `` ` / `''` into
 * double quotes, with `retext-smartypants` doing the typography.
 *
 * Quotes are decided per phrasing block: paragraph, heading, table cell and
 * definition term. A block's text nodes are joined, with inline code
 * standing in as letters, behind one space, so a quote at the start of the
 * block opens and a quote split from its word by inline markup (`"*word*"`)
 * still pairs. SmartyPants decides a quote from the tokens next to it, and
 * at a block's edge an absent token and the separating whitespace decide
 * alike, so a block's output depends only on that block and the splice
 * path can reuse a settled prefix. Dashes, ellipses and backticks are then
 * replaced per text node, since they change the text's length.
 *
 * Text without one of the characters a pass can change skips that pass:
 * most blocks never reach retext.
 *
 * Nodes are replaced, not mutated in place, for the same reason as
 * `remarkCjkQuotes`: the splice path keeps references into an earlier
 * frame's tree.
 *
 * @module components/remarkSmartypants
 */

import type { InlineCode, Parent, Root, Text } from 'mdast';
import { retext } from 'retext';
import retextSmartypants from 'retext-smartypants';
import { SKIP, visit } from 'unist-util-visit';

/** The blocks whose children are phrasing content. `defListTerm` is
 *  `remark-definition-list`'s term. */
const PHRASING_BLOCKS = new Set(['paragraph', 'heading', 'tableCell', 'defListTerm']);

const quotePass = retext().use(retextSmartypants, { ellipses: false, dashes: false, backticks: false }).freeze();
const punctuationPass = retext().use(retextSmartypants, { quotes: false }).freeze();

/** What the quote pass can change. */
const QUOTE_RE = /["']/;
/** What the punctuation pass can change: an ellipsis needs two dots with at
 *  most whitespace between, a dash `--`, a backtick quote ` `` ` or `''`.
 *  Whitespace is parse-latin's class, which unlike `\s` includes U+0085. */
const PUNCTUATION_RE = /\.[\t-\r \u0085\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]*\.|--|``|''/;

interface Leaf {
  node: Text | InlineCode;
  parent: Parent;
  index: number;
}

/** MDX elements whose text is code, which the package also leaves alone. */
const IGNORED_MDX_ELEMENTS = new Set(['script', 'style']);

function holdsCode(parent: Parent): boolean {
  const element = parent as Parent & { name?: unknown };
  return (
    element.type === ('mdxJsxTextElement' as never) &&
    typeof element.name === 'string' &&
    IGNORED_MDX_ELEMENTS.has(element.name)
  );
}

function collectLeaves(parent: Parent, leaves: Leaf[]): void {
  const code = holdsCode(parent);
  parent.children.forEach((node, index) => {
    if (node.type === 'text' || node.type === 'inlineCode') {
      if (!code) leaves.push({ node, parent, index });
    } else if ('children' in node) collectLeaves(node as Parent, leaves);
  });
}

function smartenBlock(leaves: readonly Leaf[]): void {
  let joined = ' ';
  for (const { node } of leaves) joined += node.type === 'text' ? node.value : 'A'.repeat(node.value.length);
  if (QUOTE_RE.test(joined)) joined = quotePass.processSync(joined).toString();
  let start = 1;
  for (const { node, parent, index } of leaves) {
    const end = start + node.value.length;
    if (node.type === 'text') {
      let value = joined.slice(start, end);
      if (PUNCTUATION_RE.test(value)) value = punctuationPass.processSync(value).toString();
      if (value !== node.value) parent.children[index] = { ...node, value };
    }
    start = end;
  }
}

export default function remarkSmartypants() {
  return (tree: Root): void => {
    visit(tree, (node, index, parent) => {
      if (PHRASING_BLOCKS.has(node.type)) {
        const leaves: Leaf[] = [];
        collectLeaves(node as Parent, leaves);
        smartenBlock(leaves);
        return SKIP;
      }
      // Text outside the blocks above (none in the shipped chain) is a
      // block of its own.
      if (node.type === 'text' && parent && index !== undefined) smartenBlock([{ node, parent, index }]);
      return undefined;
    });
  };
}
