/**
 * `@ai-markdown/remark-mark-highlight` — remark plugin for `==mark==`
 * highlight syntax. First-party continuation of the unmaintained
 * `remark-mark-highlight`. The parity corpus pins 0.1.1 parsing and
 * HTML output. Markdown serialization can choose different emphasis
 * delimiters to preserve nested highlights.
 *
 * ```ts
 * import { remarkMarkHighlight } from '@ai-markdown/remark-mark-highlight';
 *
 * unified().use(remarkParse).use(remarkMarkHighlight)
 * // ==text== → mdast `mark` node → <mark>text</mark>
 * ```
 *
 * @module @ai-markdown/remark-mark-highlight
 */

import type { Root } from 'mdast';
import type { Processor } from 'unified';
import { markHighlight } from './syntax.js';
import { createMarkWriter, markHighlightFromMarkdown, parseMark } from './mdast.js';

/** remark plugin enabling `==mark==` highlight syntax. */
export function remarkMarkHighlight(this: Processor): undefined {
  const data = this.data() as Record<string, unknown[] | undefined>;

  add('micromarkExtensions', markHighlight());
  add('fromMarkdownExtensions', markHighlightFromMarkdown);
  // Container hooks are defaults. Keep explicit handlers installed by
  // other plugins, regardless of registration order. Resolve the parser
  // at stringify time so remark-parse can also be installed later.
  (data.toMarkdownExtensions ??= []).unshift(
    createMarkWriter((source) => (this.parser ? (this.parse(source) as Root) : parseMark(source)))
  );

  function add(field: string, value: unknown): void {
    (data[field] ??= []).push(value);
  }
}

/** Drop-in alias matching the upstream `remark-mark-highlight` export name. */
export { remarkMarkHighlight as remarkMark };

export { markHighlight } from './syntax.js';
export { markHighlightFromMarkdown, markHighlightToMarkdown, type Mark } from './mdast.js';
