/** React node caching for the framework-neutral runtime block plan.
 * Planning, fingerprints and the reuse decision are shared; ReactNode ownership
 * and JSX conversion remain local to each renderer. See packages/core/README.md.
 */
import type { ReactNode } from 'react';
import type { Registry } from '@ai-markdown/engine';
import { renderHastSubtree, type Options } from './markdown';
import {
  createBlockCache,
  reuseBlocks,
  type BlockCache,
  type BuildBlocksResult,
  type RenderedBlock,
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

/** Per-instance memo state: one `ReactNode` per live block. */
export type Cache = BlockCache<ReactNode>;

/** Build a fresh, empty Cache. */
export const createCache = createBlockCache<ReactNode>;

/** A single rendered output item with its stable React key. */
export type RenderedItem = RenderedBlock<ReactNode>;

/**
 * Render the document plan with cache lookup + atomic Cache replacement. Which
 * blocks are reused is core's decision ({@link reuseBlocks}); this only turns
 * the others into React nodes.
 */
export function renderBlocksWithCache(
  cacheRef: { current: Cache },
  plan: RenderItem[],
  globalCtx: string,
  postOptions: PostOptions,
  /** The plan's `linkDefinitions`, see {@link reuseBlocks}. */
  linkDefinitions?: BuildBlocksResult['linkDefinitions']
): RenderedItem[] {
  const { registry, thisChunkSymbol, clobberPrefix } = postOptions;
  const { cache, rendered } = reuseBlocks<ReactNode>(
    cacheRef.current,
    { plan, globalCtx, linkDefinitions },
    registry
      ? {
          registry,
          sym: (clobberPrefix !== undefined && thisChunkSymbol) || null,
          clobberPrefix: clobberPrefix ?? '',
        }
      : null,
    (node) => (node.type === 'text' ? node.value : renderHastSubtree(node, postOptions))
  );
  cacheRef.current = cache;
  return rendered;
}
