import { defineComponent, type PropType } from 'vue';
import type { RootContent } from 'hast';
import { renderBlock, type RenderOptions } from './render';

/** What one top-level block shows. Core returns the same record for as long
 * as the block's output is the same, and Vue then skips the block. */
export interface BlockRecord {
  readonly node: RootContent;
}

/** Converts its block inside its own render effect. Whatever a slot, a URL
 * transform or the component map reads is tracked for this block alone, so
 * reactive changes reach the blocks that use them and no others. */
export const MarkdownBlock = defineComponent({
  name: 'MarkdownBlock',
  props: {
    block: { type: Object as PropType<BlockRecord>, required: true },
    /** One object per renderer. Its getters read the renderer's current inputs. */
    options: { type: Object as PropType<RenderOptions>, required: true },
  },
  setup: (props) => () => renderBlock(props.block.node, props.options),
});
