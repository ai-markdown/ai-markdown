import { computed, type ComputedRef, type Ref } from 'vue';
import type { Root } from 'hast';
import type { RegistryController } from '@ai-markdown/engine';
import {
  createBlockCache,
  createBlockPlanner,
  displayPlan,
  reuseBlocks,
  scopedFormalTree,
  type RenderedBlock,
} from '@ai-markdown/core';
import type { BlockRecord } from './MarkdownBlock';
import type { useMarkdownChunk } from './useMarkdownChunk';

/** A block to draw, or the text between two blocks. */
type Item = RenderedBlock<BlockRecord | string>;

/** The chunk's top-level blocks. Core plans them and decides which ones keep
 * their record; this only binds that to Vue's inputs.
 *
 * @soak-entry vue-updates */
export function useMarkdownBlocks(
  chunk: ReturnType<typeof useMarkdownChunk>,
  display: Readonly<Ref<Root>>,
  /** The display with its footnotes scoped to this chunk, while it has no document. */
  scoped: Readonly<Ref<Root | null>>,
  registry: Readonly<Ref<RegistryController | null>>,
  sym: Readonly<Ref<symbol | null>>
): ComputedRef<readonly Item[]> {
  const plan = createBlockPlanner();
  const built = computed(() => {
    const { trees, targets, frameOptions } = chunk.prepared.value;
    const formal = scopedFormalTree(trees.hast, display.value, scoped.value);
    const result = plan(trees.mdast, formal, frameOptions.content ?? '', {
      // The footnote rank in a block's key models `state.footnoteOrder`,
      // which phantom labels never enter.
      phantomFootnoteLabels: targets.missingFootnotes,
    });
    return { ...result, plan: displayPlan(result.plan, formal, scoped.value ?? display.value) };
  });
  let cache = createBlockCache<BlockRecord | string>();
  let inputs: readonly unknown[] = [];
  const formalItems = computed((): readonly Item[] => {
    // Publications change what references resolve to, not this chunk's parse.
    void chunk.version.value;
    const { frameOptions, clobberPrefix } = chunk.prepared.value;
    // What the reuse decision cannot see. Components, slots and the URL
    // transform are absent: each block tracks those by itself.
    const current = [
      frameOptions.remarkPlugins,
      frameOptions.rehypePlugins,
      frameOptions.remarkRehypeOptions,
      frameOptions.preserveForBodyHarvest,
      registry.value,
      sym.value,
    ];
    if (current.some((value, i) => value !== inputs[i])) cache = createBlockCache();
    inputs = current;
    const next = reuseBlocks<BlockRecord | string>(
      cache,
      built.value,
      registry.value && { registry: registry.value, sym: sym.value, clobberPrefix },
      (node) => (node.type === 'text' ? node.value : { node })
    );
    cache = next.cache;
    return next.rendered;
  });
  const prefix = computed(() => chunk.prepared.value.clobberPrefix);
  const footer = computed((): Item | null => {
    const node = chunk.aggregate.value;
    // The local section, or another document's, holds other footnotes.
    return node && { key: `footnotes-${prefix.value}`, node: { node } };
  });
  let last: readonly Item[] = [];
  return computed(() => {
    const items = footer.value ? [...formalItems.value, footer.value] : formalItems.value;
    // Every publication in the document asks again. Keep the list when nothing
    // changed, so chunks without news do not render.
    const same =
      items.length === last.length && items.every((item, i) => item.key === last[i].key && item.node === last[i].node);
    if (!same) last = items;
    return last;
  });
}
