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
export type Options = {
  [K in Exclude<keyof KatexOptions, 'displayMode' | 'throwOnError'>]?: KatexOptions[K] | undefined;
} & {
  /** Copy a supplied macro map for each document (default), or let KaTeX update the caller's map across documents. */
  macroScope?: 'document' | 'shared' | undefined;
};

// Callbacks can throw any value. Even reading its name or converting it
// to a string can throw. Both the diagnostic and fallback use this snapshot.
function describeFailure(error: unknown) {
  try {
    const title = String(error);
    const cause = error instanceof Error ? error : new Error(title);
    const name = cause.name;
    return { cause, title, ruleId: typeof name === 'string' && name ? name.toLowerCase() : 'error' };
  } catch {
    const title = 'Unknown KaTeX error';
    return { cause: new Error(title), title, ruleId: 'error' };
  }
}

/**
 * Render math markers from remark-math and fenced math blocks in a HAST tree.
 * A failed formula produces a nonfatal VFile message and visible fallback.
 */
export function rehypeKatex(options?: Readonly<Options> | null) {
  const macroScope = options?.macroScope;
  // Older hosts and current KaTeX declarations differ on explicit undefined.
  // Normalize once, leaving the engine's no-options path allocation-light.
  const defaults: KatexOptions = options
    ? Object.fromEntries(Object.entries(options).filter(([key, value]) => key !== 'macroScope' && value !== undefined))
    : {};

  return function transform(tree: Root, file: VFile): undefined {
    // KaTeX writes global definitions into the supplied map. Without a map
    // each formula stays independent, including in incremental engine parses.
    const settings =
      defaults.macros && macroScope !== 'shared' ? { ...defaults, macros: { ...defaults.macros } } : defaults;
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

      const value = toText(scope, { whitespace: 'pre' });
      let result: string | ElementContent[];
      try {
        result = katex.renderToString(value, { ...settings, displayMode, throwOnError: true });
      } catch (error) {
        const { cause, title, ruleId } = describeFailure(error);
        file.message('Could not render math with KaTeX', {
          ancestors: [...parents, element],
          cause,
          place: element.position,
          ruleId,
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
                title,
              },
              children: [{ type: 'text', value }],
            },
          ];
        }
      }

      if (typeof result === 'string') {
        // A KaTeX fragment contains no document type. Within an operator (‼),
        // HTML reads <mspace/> as a start tag that takes in all that follows.
        result = result.replace(/<mspace([^<>]*)\/>/g, '<mspace$1></mspace>');
        result = fromHtmlIsomorphic(result, { fragment: true }).children as ElementContent[];
      }
      // A callback may have removed the original marker during rendering.
      const index = parent.children.indexOf(scope);
      if (index >= 0) parent.children.splice(index, 1, ...result);
      // For a fence the visitor is still inside the old pre. Advance past
      // all its remaining children before resuming at the next sibling.
      return scope === element ? SKIP : [SKIP, scope.children.length];
    });
  };
}

export default rehypeKatex;
