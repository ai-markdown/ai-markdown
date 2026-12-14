/**
 * Adapted from rehype-katex 7.0.1 (MIT), copyright Junyoung Choi.
 * https://github.com/remarkjs/remark-math/blob/rehype-katex@7.0.1/packages/rehype-katex/lib/index.js
 * See LICENSE for the original notice.
 */
import type { ElementContent, Root } from 'hast';
import { fromHtmlIsomorphic } from 'hast-util-from-html-isomorphic';
import { toText } from 'hast-util-to-text';
import katex, { type KatexOptions } from 'katex';
import { SKIP, visitParents } from 'unist-util-visit-parents';
import type { VFile } from 'vfile';

/** KaTeX settings. The plugin controls display mode and error recovery. */
export type Options = Omit<KatexOptions, 'displayMode' | 'throwOnError'>;

/**
 * Render math markers from remark-math and fenced math blocks in a HAST tree.
 * A failed formula produces a nonfatal VFile message and visible fallback.
 */
export function rehypeKatex(options?: Readonly<Options> | null) {
  const settings = options ?? {};

  return function transform(tree: Root, file: VFile): undefined {
    visitParents(tree, 'element', (element, parents) => {
      const classes = element.properties.className;
      if (!Array.isArray(classes)) return;
      const languageMath = classes.includes('language-math');
      let displayMode = classes.includes('math-display');
      if (!languageMath && !displayMode && !classes.includes('math-inline')) return;

      let parent = parents.at(-1);
      let scope = element;
      // Replace the enclosing pre as well as the code marker for math fences.
      if (languageMath && element.tagName === 'code' && parent?.type === 'element' && parent.tagName === 'pre') {
        scope = parent;
        parent = parents.at(-2);
        displayMode = true;
      }
      if (!parent) return;

      // visitParents can still encounter more code children of a pre
      // we replaced. Splicing at -1 would overwrite an unrelated sibling.
      const index = parent.children.indexOf(scope);
      if (index < 0) return SKIP;

      const value = toText(scope, { whitespace: 'pre' });
      let result: string | ElementContent[];
      try {
        result = katex.renderToString(value, { ...settings, displayMode, throwOnError: true });
      } catch (error) {
        // User-provided KaTeX callbacks can throw arbitrary values.
        const cause = error instanceof Error ? error : new Error(String(error));
        file.message('Could not render math with KaTeX', {
          ancestors: [...parents, element],
          cause,
          place: element.position,
          ruleId: cause.name.toLowerCase(),
          source: 'rehype-katex',
        });

        try {
          result = katex.renderToString(value, { ...settings, displayMode, strict: 'ignore', throwOnError: false });
        } catch {
          // Non-parse errors can survive the retry. Keep untrusted TeX as text.
          result = [
            {
              type: 'element',
              tagName: 'span',
              properties: {
                className: ['katex-error'],
                style: 'color:' + (settings.errorColor || '#cc0000'),
                title: String(error),
              },
              children: [{ type: 'text', value }],
            },
          ];
        }
      }

      if (typeof result === 'string') {
        // A KaTeX fragment contains no document type.
        result = fromHtmlIsomorphic(result, { fragment: true }).children as ElementContent[];
      }
      parent.children.splice(index, 1, ...result);
      return SKIP;
    });
  };
}

export default rehypeKatex;
