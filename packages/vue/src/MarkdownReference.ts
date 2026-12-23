import { defineComponent, shallowRef, watch, type PropType, type VNodeChild } from 'vue';
import type { Registry } from '@ai-markdown/engine';

/** A footnote mark or reference that follows its own label in the document,
 * like React's placeholders. A block's fingerprint holds the footnote number
 * but not the occurrence, so another chunk citing the same footnote first
 * changes this mark without replacing its block. */
export const MarkdownReference = defineComponent({
  name: 'MarkdownReference',
  props: {
    registry: { type: Object as PropType<Registry>, required: true },
    kind: { type: String as PropType<'footnote' | 'link'>, required: true },
    label: { type: String, required: true },
    draw: { type: Function as PropType<() => VNodeChild>, required: true },
  },
  setup(props) {
    const published = shallowRef(0);
    watch(
      [() => props.registry, () => props.kind, () => props.label],
      ([registry, kind, label], _old, cleanup) =>
        cleanup(registry.subscribeLabel(kind, label, () => published.value++)),
      { immediate: true }
    );
    return () => {
      void published.value;
      return props.draw();
    };
  },
});
