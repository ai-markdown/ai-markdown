/** Which top-level blocks can keep their rendered output.
 *
 * Every adapter shares this decision. What a rendered block is belongs to the
 * adapter: React caches a `ReactNode`, Vue a record its block component draws.
 */
import type { Element as HastElement, Root as HastRoot, RootContent } from 'hast';
import { isFootnoteSection, type Registry } from '@ai-markdown/engine';
import {
  computeBlockFingerprint,
  hasMdastSource,
  hastShape,
  referenceCtx,
  type BlockInfo,
  type BuildBlocksResult,
  type RenderItem,
} from './blockPlan';

/** Cache entry for one rendered block. */
interface BlockCacheEntry<T> {
  node: T;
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

/**
 * Per-instance memo state.
 *
 * ## Memory characteristics
 *
 * The cache holds one rendered value per live block in the current
 * document plus an optional single slot for the synthesized footnote
 * section. Memory therefore scales linearly with document size, NOT with
 * session duration: every frame produces a new cache and the previous one is
 * dropped. Blocks that disappear between frames leave the cache the same
 * frame they vanish from the document.
 *
 * Retained size depends on element density and custom renderers. Keeping
 * the plan record lets exact shapes stay lazy until a reparse. Unmounting
 * old documents releases their cached subtrees.
 */
export interface BlockCache<T> {
  /** raw → bucket of entries indexed by occurrence within the document. */
  blocks: Map<string, BlockCacheEntry<T>[]>;
  /** Synthesized footnote section, if the previous frame produced one.
   *  One slot, keyed by globalCtx and section shape. */
  footnoteSection?: { ctx: string; node: T };
}

/** Build a fresh, empty cache. */
export function createBlockCache<T>(): BlockCache<T> {
  return { blocks: new Map() };
}

/** A single rendered output item with its stable key. */
export interface RenderedBlock<T> {
  node: T;
  key: string;
}

/** The live document a chunk belongs to. Omit it for standalone rendering,
 *  the server and the first hydration render. */
export interface BlockDocument {
  registry: Registry;
  /** Null until the chunk has registered. */
  sym: symbol | null;
  clobberPrefix: string;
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
    // urlTransform convergent across re-renders. With a plain `{...node}` the
    // `data ??= {}` lands on the throwaway clone, the stash dies with it, and
    // the next frame reads the ALREADY-transformed value as the original — a non-idempotent
    // transform compounds (`/x` → `/x?t` → `/x?t?t`). Oracle review of 2.5.0.
    return changed ? { ...node, data: (node.data ??= {}), children: next } : node;
  };
  return prune(el);
}

/**
 * Walk the document plan, reuse every block whose output cannot have changed
 * and call `render` for the rest.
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
 * Returning a whole new cache ensures stale slots cannot leak across frames:
 * when synthetic disappears in frame T2,
 * `next.footnoteSection` is left undefined and the old node is orphaned with
 * the rest of the previous cache for GC.
 *
 * Adapters start from an empty cache when an input this function cannot see
 * changes: the plugin chain, the registry, the chunk's symbol or the orphan
 * policy, and any render option their own `render` does not follow by itself.
 *
 * `inline` items (top-level whitespace text, sanitized comments, etc.) are
 * rendered every frame without caching — they are typically a single
 * character and would not benefit from memoization.
 *
 * @soak-entry block-reuse
 */
export function reuseBlocks<T>(
  prev: BlockCache<T>,
  /** From the planner. With `linkDefinitions`, a standalone block whose only
   *  dependencies are references is keyed by the definitions it cites and
   *  the footnotes before it ({@link referenceCtx}); without it, by
   *  `globalCtx`. */
  {
    plan,
    globalCtx,
    linkDefinitions,
  }: Pick<BuildBlocksResult, 'plan' | 'globalCtx'> & {
    linkDefinitions?: BuildBlocksResult['linkDefinitions'] | undefined;
  },
  document: BlockDocument | null,
  render: (node: RootContent) => T
): { cache: BlockCache<T>; rendered: RenderedBlock<T>[] } {
  const next: BlockCache<T> = { blocks: new Map() };
  const rendered: RenderedBlock<T>[] = [];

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
      const el = document && item.el.type === 'element' ? withoutFootnoteSection(item.el) : item.el;
      rendered.push({ node: render(el), key: item.key });
      continue;
    }

    if (item.kind === 'synthetic') {
      // Cross-chunk coordination: with a live client registry, the per-chunk
      // local `<section data-footnotes>` is replaced by the aggregate footer
      // at the end of each document's last chunk. Skip the local synthetic to
      // avoid duplicate footers across chunks.
      //
      // The renderer withholds the registry for the server snapshot,
      // including the first hydration render. Falling back to the local
      // footnote section keeps each chunk's defs visible in the static
      // output — and the placeholders fall back to the same standalone facts
      // (local footnote number, own link def) in exactly this state, so the
      // static output matches standalone except for the temporary per-chunk
      // footnote prefix.
      if (document) continue;
      // Standalone mode (or the server snapshot): cache the local section by
      // globalCtx and its whole shape, positions included (the nodes a custom
      // component receives carry them) — parse5 can reconstruct a formatting
      // element left open in the body into it (`A <a href="/a">x` puts copies
      // of the `<a>` around the footer's contents until `</a>` arrives). Urls
      // are read as they were before the url transform rewrote this carried
      // tree in place on an earlier render.
      const sectionCtx = `${globalCtx}\n${hastShape(item.el)}`;
      const cached = prev.footnoteSection;
      let node: T;
      if (cached && cached.ctx === sectionCtx) {
        node = cached.node;
      } else {
        node = render(item.el);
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
    const stripSection = Boolean(block.containsFootnoteSection && document);

    let blockCtx = '';
    if (block.hasReference) {
      blockCtx =
        document?.sym && block.taintLabels
          ? computeBlockFingerprint(block.taintLabels, document.registry, document.sym, document.clobberPrefix)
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
    const node = valid ? entry.node : render(stripSection ? withoutFootnoteSection(item.el) : item.el);
    bucket.push({ node, ctx: blockCtx, info: block, tagName: item.el.tagName, strippedFootnoteSection: stripSection });
    rendered.push({ node, key: item.key });
  }

  return { cache: next, rendered };
}

/**
 * The plan for the tree that is actually shown. A math preview replaces some
 * formal blocks. Those transient blocks are uncached, including an inserted
 * block whose formal text is still truncated. Reuse the planner's actual
 * records everywhere else, including a footer shifted by the temporary block.
 */
export function displayPlan(plan: RenderItem[], formal: HastRoot, display: HastRoot): RenderItem[] {
  if (display === formal) return plan;
  return display.children.map((el, i): RenderItem => {
    const item = plan[i];
    if (item?.el === el) return item;
    const last = plan.at(-1);
    if (last?.kind === 'synthetic' && last.el === el) return last;
    const key = item && item.kind !== 'synthetic' ? item.key : 'math-preview-' + i;
    return { kind: 'inline', el, key };
  });
}

/**
 * The formal tree with each block's locally scoped form, for the planner.
 * `scoped` is `display` after `scopeLocalFootnotes`, child for child. Where
 * the display kept a formal block, planning its scoped form lets the block
 * cache and the footer slot keep their identity. A block the preview replaced
 * is never drawn from here.
 */
export function scopedFormalTree(formal: HastRoot, display: HastRoot, scoped: HastRoot | null): HastRoot {
  if (!scoped) return formal;
  if (display === formal) return scoped;
  const kept = new Map(display.children.map((node, i) => [node, scoped.children[i]]));
  return { ...formal, children: formal.children.map((node) => kept.get(node) ?? node) };
}
