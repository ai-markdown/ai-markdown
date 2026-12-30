/**
 * Synchronous Markdown component. Ported from react-markdown v10
 * (`Markdown` named/default export) and refactored to expose the pipeline as
 * three independently callable stages so callers can interpose between them
 * (notably the block-memo cache in `MarkdownContent`).
 *
 * Public stages:
 * - {@link parseStage}        — `createProcessor` → `parse` → raw mdast
 * - {@link transformStage}    — `runSync` → final hast root
 * - {@link renderHastSubtree} — visit transform + `toJsxRuntime` on a hast tree or block
 *
 * The legacy synchronous {@link Markdown} export is preserved and now delegates
 * to those three stages so behavior matches react-markdown 1:1.
 *
 * @module components/markdown/Markdown
 */

import { toJsxRuntime, type Jsx, type Props } from 'hast-util-to-jsx-runtime';
import type { Element, Root as HastRoot, RootContent } from 'hast';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';
import { buildTransform, defaultUrlTransform, parseStage, transformStage, visitTree } from '@ai-markdown/engine';
import { cloneHastForRender } from '../cloneHastForRender';
import type { Options } from './types';

// KaTeX can emit negative heights and rule widths. CSS ignores those
// assignments on a reused span, so omit them to clear the old size.
// Keep the HAST and any cached style object intact.
function omitNegativeSizes(props: Props) {
  const style = props.style as Record<string, string>;
  let next: Record<string, string> | undefined;
  for (const key of ['height', 'borderRightWidth', 'borderTopWidth']) {
    const value = style[key];
    if (typeof value === 'string' && /^-\d+(?:\.\d+)?em$/.test(value) && parseFloat(value) < 0) {
      next ??= { ...style };
      delete next[key];
    }
  }
  if (!next) return;
  if (Object.keys(next).length) props.style = next;
  else delete props.style;
}

// passNode only includes the source element for component mappings. Resolve
// this marker before React sees it, keeping the original component and key.
const spanMarker = () => null;
const withMathSizes =
  (create: Jsx, span: unknown): Jsx =>
  (type, props, key) => {
    if (type === spanMarker) {
      if (props.style && !props.node?.position) omitNegativeSizes(props);
      if (typeof span === 'string' || span === Fragment) delete props.node;
      type = span;
    }
    return create(type, props, key);
  };

/**
 * Stage 3: apply the hast visit transform (urlTransform, allow/disallow
 * filters, raw HTML handling) and render via `hast-util-to-jsx-runtime`.
 *
 * Accepts either the full hast Root or a single top-level child (typed as
 * `RootContent` to match hast's union of element/text/comment/etc.). When
 * given a single child, the child is wrapped in a synthetic Root so the
 * splice-based filters (`unwrapDisallowed`) have a parent context to work
 * against.
 *
 * Note: the visit transform mutates the tree it walks in place, and callers
 * MAY pass a tree that outlives the call — the block-memo flow re-enters the
 * same memoized hast whenever a render happens without a re-parse (G3 cache
 * flush, registry version bump, urlTransform prop swap). Re-entry is safe
 * because every mutation class is handled:
 *
 * - `urlTransform` overwrites are applied CONVERGENTLY — recomputed from an
 *   original value stashed on `element.data.originalUrls` (see
 *   `buildTransform`), so a non-idempotent transform never compounds and a
 *   swapped transform never sees its predecessor's output. No clone needed.
 * - The raw→text rewrite is value-preserving and self-exhausting (no raw
 *   nodes remain after the first pass). No clone needed.
 * - The element filters (`allowedElements` / `disallowedElements` /
 *   `allowElement`) and `skipHtml` splice children DESTRUCTIVELY — removed
 *   nodes are unrecoverable, so when any of them is set the visit runs on a
 *   private structural clone. `<AIMarkdown>` never sets them (hardcoded
 *   `undefined` in `MarkdownContent`), so its flows never pay the clone.
 *   A caller that OWNS the tree — fresh-parsed, discarded when the call
 *   returns, never re-entered (the legacy `Markdown()` path) — passes
 *   `ownsTree: true` to skip the clone: there is nothing to protect, and
 *   for a react-markdown-compat caller with a filter set the clone would
 *   otherwise cost O(nodes) per render (per token when streaming).
 *
 * Known accepted edge: flipping a filter/skipHtml ON between renders of the
 * SAME shared tree cannot retroactively restore nodes an earlier unfiltered
 * pass already rendered — unreachable from `<AIMarkdown>`, and a content
 * re-parse heals it on the next token in any streaming flow.
 */
export function renderHastSubtree(
  tree: HastRoot | RootContent,
  options: Readonly<Options>,
  opts?: { ownsTree?: boolean }
): ReactNode {
  const needsClone =
    !opts?.ownsTree &&
    Boolean(options.allowedElements || options.disallowedElements || options.allowElement || options.skipHtml);
  const input: HastRoot | RootContent = needsClone ? cloneHastForRender(tree) : tree;
  const root: HastRoot = input.type === 'root' ? input : { type: 'root', children: [input] };

  visitTree(
    root,
    buildTransform({
      allowedElements: options.allowedElements,
      allowElement: options.allowElement,
      disallowedElements: options.disallowedElements,
      skipHtml: options.skipHtml,
      unwrapDisallowed: options.unwrapDisallowed,
      urlTransform: options.urlTransform || defaultUrlTransform,
    })
  );

  const span = options.components?.span ?? 'span';
  return toJsxRuntime(root, {
    Fragment,
    components: { ...options.components, span: spanMarker },
    ignoreInvalidStyle: true,
    jsx: withMathSizes(jsx, span),
    jsxs: withMathSizes(jsxs, span),
    passKeys: true,
    passNode: true,
  });
}

/**
 * Render a markdown string to React elements.
 *
 * Mirrors `react-markdown`'s synchronous `<Markdown>` exactly: same prop
 * shape, same plugin pipeline (remark-parse → remarkPlugins → remark-rehype →
 * rehypePlugins → toJsxRuntime), same deprecation errors. Use this directly
 * via the local barrel; outside callers should keep using `<AIMarkdown>`.
 */
export function Markdown(options: Readonly<Options>): ReactElement {
  const parsed = parseStage(options);
  const tree = transformStage(parsed);
  // The tree is a local, parsed fresh on every call and dead after it —
  // no shared-tree re-entry exists here, so the destructive filters may
  // splice it in place instead of paying the defensive clone.
  return renderHastSubtree(tree, options, { ownsTree: true }) as ReactElement;
}

export default Markdown;

// Re-export for typing convenience at call sites that hold onto a single
// top-level hast block.
export type { Element as HastElement, HastRoot, RootContent as HastChild };
