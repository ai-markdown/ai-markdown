/** React node caching for the framework-neutral runtime block plan.
 * Planning and fingerprints are shared; ReactNode ownership and JSX conversion
 * remain local to each renderer. See packages/core/README.md.
 */
import type { Element as HastElement } from 'hast';
import type { ReactNode } from 'react';
import type { Registry } from '@ai-markdown/engine';
import { renderHastSubtree, type Options } from './markdown';
import {
  isFootnoteSection,
  hasMdastSource,
  hastShape,
  computeBlockFingerprint,
  referenceCtx,
  type BlockInfo,
  type BuildBlocksResult,
  type RenderItem,
} from '@ai-markdown/core';
export {
  buildBlocks,
  isFootnoteSection,
  hasMdastSource,
  computeHtmlBlockDigest,
  computeHtmlBlockDigestWithExtent,
  computeBlockFingerprint,
} from '@ai-markdown/core';
export type { BlockInfo, RenderItem, BuildBlocksOptions, BuildBlocksResult } from '@ai-markdown/core';

/**
 * Subset of {@link Options} consumed by per-block rendering — i.e. everything
 * except the pipeline plugins (those have already run by the time we reach
 * `renderHastSubtree`). Marked Readonly to discourage callers from mutating
 * the captured options reference between frames.
 */
export interface PostOptions extends Readonly<Options> {
  /** Required for cross-chunk coordination. Provided by AIMarkdownContent
   *  when wrapped in <AIMarkdownDocuments>; undefined in standalone mode. */
  registry?: Registry | undefined;
  /** Required when registry is set. Per-chunk Symbol; used by fingerprint
   *  to encode canonical-vs-this comparison. */
  thisChunkSymbol?: symbol | undefined;
  /** Required when registry is set. From the document context; entered
   *  into fingerprint so id/href prefix changes invalidate the cache. */
  clobberPrefix?: string | undefined;
}

/** Cache entry for one rendered block. */
export interface BlockCacheEntry {
  node: ReactNode;
  /** The block's context key if it is tainted — the coordinated
   *  fingerprint, the cited definitions (standalone link/image-only
   *  blocks) or `globalCtx` — and '' otherwise. Sentinel collapses both
   *  code paths. */
  ctx: string;
  /** Immutable plan record. Its exact HAST shape is needed only if
   * another record might represent the same output. */
  info: BlockInfo;
  /** The block element's tag: the same source at the same position can
   *  parse into another block type when the block before it changes
   *  (`2. [y]` after a definition is a paragraph, after `-------` a list). */
  tagName?: string | undefined;
  /** Only a live document registry strips an embedded local footer.
   *  Key this decision explicitly, independently of the context fingerprint. */
  strippedFootnoteSection?: boolean | undefined;
}

/** Cache entry for the synthesized footnote section (one slot, keyed by globalCtx and section shape). */
export interface FootnoteSectionEntry {
  ctx: string;
  node: ReactNode;
}

/**
 * Per-instance memo state.
 *
 * ## Memory characteristics
 *
 * The cache holds one `ReactNode` reference per live block in the current
 * document plus an optional single slot for the synthesized footnote
 * section. Memory therefore scales linearly with document size, NOT with
 * session duration: every frame's render produces a fresh `next` Cache, and
 * the previous frame's Cache is atomically replaced (orphaned for GC).
 * Blocks that disappear between frames are dropped from the cache the same
 * frame they vanish from the document.
 *
 * Retained size depends on element density and custom renderers. Keeping
 * the plan record lets exact shapes stay lazy until a reparse. Unmounting
 * old documents releases their cached subtrees.
 */
export interface Cache {
  /** raw → bucket of entries indexed by occurrence within the document. */
  blocks: Map<string, BlockCacheEntry[]>;
  /** Synthesized footnote section, if the previous frame produced one. */
  footnoteSection?: FootnoteSectionEntry;
}

/** Build a fresh, empty Cache. */
export function createCache(): Cache {
  return { blocks: new Map() };
}

/** A single rendered output item with its stable React key. */
export interface RenderedItem {
  node: ReactNode;
  key: string;
}

/** A shallow-cloned copy of `el` with any `<section data-footnotes>` in its
 *  subtree removed (see {@link BlockInfo.containsFootnoteSection}). Only the
 *  spine down to each removed node is cloned; every other child keeps its
 *  identity so untouched subtrees stay reference-equal. */
function withoutFootnoteSection(el: HastElement): HastElement {
  const prune = (node: HastElement): HastElement => {
    const kids = node.children;
    let changed = false;
    const next: typeof kids = [];
    for (const child of kids) {
      if (child.type === 'element') {
        if (isFootnoteSection(child)) {
          changed = true;
          continue;
        }
        const pruned = prune(child);
        if (pruned !== child) changed = true;
        next.push(pruned);
        continue;
      }
      next.push(child);
    }
    // `data` must be SHARED with the original, not left undefined on the
    // clone: `buildTransform` stashes the pre-transform URL on
    // `element.data.originalUrls` and recomputes from it, which is what makes
    // urlTransform convergent across re-renders (see the contract note in
    // markdown/Markdown.tsx). With a plain `{...node}` the `data ??= {}` lands
    // on the throwaway clone, the stash dies with it, and the next frame reads
    // the ALREADY-transformed value as the original — a non-idempotent
    // transform compounds (`/x` → `/x?t` → `/x?t?t`). Oracle review of 2.5.0.
    return changed ? { ...node, data: (node.data ??= {}), children: next } : node;
  };
  return prune(el);
}

/**
 * Render the document plan with cache lookup + atomic Cache replacement.
 *
 * Cache identity for a `block` item is `(raw, occurrence index within bucket,
 * ctx, position triple, hastDigest, swallowedSource, tag, output shape,
 * footer visibility)`. For tainted blocks ctx
 * is the coordinated fingerprint, or in standalone mode the cited
 * definitions and preceding footnotes of a block whose only dependencies
 * are references ({@link referenceCtx}) and `globalCtx` for any other;
 * '' otherwise (sentinel collapses both paths into one validation). hastDigest
 * is undefined for markdown-native blocks (undefined === undefined passes)
 * and a subtree digest for raw-HTML blocks, so containers that swallowed
 * following siblings mid-stream re-render when the swallowed extent changes.
 * Exact swallowedSource equality prevents a digest collision from reusing
 * stale content; it is checked only after the digest matches.
 *
 * The synthesized footer has one slot keyed by globalCtx and its exact shape.
 * Atomic Cache replacement (`cacheRef.current = next`) ensures stale slots
 * cannot leak across frames: when synthetic disappears in frame T2,
 * `next.footnoteSection` is left undefined and the old node is orphaned with
 * the rest of the previous Cache for GC.
 *
 * `inline` items (top-level whitespace text, sanitized comments, etc.) are
 * rendered every frame without caching — they are typically a single
 * character and would not benefit from memoization.
 */
export function renderBlocksWithCache(
  cacheRef: { current: Cache },
  plan: RenderItem[],
  globalCtx: string,
  postOptions: PostOptions,
  /** The plan's `linkDefinitions`. With it, a standalone block whose only
   *  dependencies are references is keyed by the definitions it cites and
   *  the footnotes before it ({@link referenceCtx}); without it,
   *  by `globalCtx`. */
  linkDefinitions?: BuildBlocksResult['linkDefinitions']
): RenderedItem[] {
  const prev = cacheRef.current;
  const next: Cache = { blocks: new Map() };
  const rendered: RenderedItem[] = [];

  if (process.env.NODE_ENV !== 'production') {
    for (const item of plan) {
      if (item.kind === 'block' && !hasMdastSource(item.el)) {
        throw new Error(
          'block-memo: block hast child has no position. Did a rehype plugin strip it? ' +
            '(Run positionPropagation.test.ts to verify.)'
        );
      }
    }
  }

  for (const item of plan) {
    if (item.kind === 'inline') {
      // HTML repair can wrap the local footer in a positionless formatting
      // element. Those wrappers bypass the block cache and its strip flag.
      const el = postOptions.registry && item.el.type === 'element' ? withoutFootnoteSection(item.el) : item.el;
      rendered.push({
        node: el.type === 'text' ? el.value : renderHastSubtree(el, postOptions),
        key: item.key,
      });
      continue;
    }

    if (item.kind === 'synthetic') {
      // Cross-chunk coordination: with a live client registry, the per-chunk local `<section data-footnotes>` is
      // replaced by `<AggregateFootnotesIfLast>` mounted at the end of each
      // document's last chunk. Skip the local synthetic to avoid duplicate
      // footers across chunks.
      //
      // The renderer withholds the registry for the server snapshot,
      // including the first hydration render. Falling back to the local
      // footnote section keeps each chunk's defs visible in the static
      // output — and the placeholders fall back to the same standalone facts
      // (local footnote number, own link def) in exactly this state, so the
      // static output matches standalone except for the temporary per-chunk
      // footnote prefix (pinned in `byteEquivalence.test.tsx`).
      if (postOptions.registry) {
        continue;
      }
      // Standalone mode (or the server snapshot): cache the local section by
      // globalCtx and its whole shape, positions included (the nodes a custom
      // component receives carry them) — parse5 can reconstruct a formatting
      // element left open in the body into it (`A <a href="/a">x` puts copies
      // of the `<a>` around the footer's contents until `</a>` arrives). Urls
      // are read as they were before the url transform rewrote this carried
      // tree in place on an earlier render.
      const sectionCtx = `${globalCtx}\n${hastShape(item.el)}`;
      const cached = prev.footnoteSection;
      let node: ReactNode;
      if (cached && cached.ctx === sectionCtx) {
        node = cached.node;
      } else {
        node = renderHastSubtree(item.el, postOptions);
      }
      next.footnoteSection = { ctx: sectionCtx, node };
      rendered.push({ node, key: item.key });
      continue;
    }

    // kind === 'block'
    const block = item.info;
    let bucket = next.blocks.get(block.raw);
    if (!bucket) {
      bucket = [];
      next.blocks.set(block.raw, bucket);
    }
    const occ = bucket.length;

    // Embedded and top-level footers use the same registry guard.
    const stripSection = Boolean(block.containsFootnoteSection && postOptions.registry);

    let blockCtx = '';
    if (block.hasReference) {
      const useFingerprint =
        postOptions.registry &&
        block.taintLabels &&
        postOptions.thisChunkSymbol &&
        postOptions.clobberPrefix !== undefined;
      blockCtx = useFingerprint
        ? computeBlockFingerprint(
            block.taintLabels!,
            postOptions.registry!,
            postOptions.thisChunkSymbol!,
            postOptions.clobberPrefix!
          )
        : ((linkDefinitions && referenceCtx(block, linkDefinitions)) ?? globalCtx);
    }

    const entry = prev.blocks.get(block.raw)?.[occ];
    // A retained plan record already proves shape and position equality.
    // Reparsed records still need an exact comparison, even for plain prose.
    const valid =
      entry !== undefined &&
      entry.ctx === blockCtx &&
      entry.tagName === item.el.tagName &&
      Boolean(entry.strippedFootnoteSection) === stripSection &&
      (entry.info === block ||
        (entry.info.startOffset === block.startOffset &&
          entry.info.startLine === block.startLine &&
          entry.info.startColumn === block.startColumn &&
          entry.info.hastDigest === block.hastDigest &&
          entry.info.swallowedSource === block.swallowedSource &&
          entry.info.foreignCtx === block.foreignCtx));
    // In coordinated mode only the aggregate may render the footer, even
    // when an unclosed HTML container swallowed the local one.
    const node = valid
      ? entry.node
      : renderHastSubtree(stripSection ? withoutFootnoteSection(item.el) : item.el, postOptions);
    bucket.push({ node, ctx: blockCtx, info: block, tagName: item.el.tagName, strippedFootnoteSection: stripSection });
    rendered.push({ node, key: item.key });
  }

  cacheRef.current = next;
  return rendered;
}
