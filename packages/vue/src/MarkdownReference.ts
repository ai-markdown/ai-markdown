import { defineComponent, nextTick, shallowRef, watch, type PropType, type VNodeChild } from 'vue';
import type { Registry } from '@ai-markdown/engine';
import { onActiveMount } from './activeMount';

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
    /** What the output takes from the registry. A label also reports changes
     * this mark does not show, such as one more citation after it. */
    facts: { type: Function as PropType<() => string>, required: true },
    draw: { type: Function as PropType<() => VNodeChild>, required: true },
  },
  setup(props) {
    const published = shallowRef(0);
    let drawn: string;
    const check = () => {
      if (props.facts() !== drawn) published.value++;
    };
    let stop: (() => void) | undefined;
    onActiveMount(
      () => {
        // The check on subscribing covers what was published before that, as
        // while the view was hidden. It waits a tick: a mounting chunk is about
        // to publish, and that update redraws the mark anyway.
        stop ??= watch(
          [() => props.registry, () => props.kind, () => props.label],
          ([registry, kind, label], _old, cleanup) => {
            cleanup(registry.subscribeLabel(kind, label, check));
            void nextTick(check);
          },
          { immediate: true, flush: 'post' }
        );
      },
      () => {
        stop?.();
        stop = undefined;
      }
    );
    return () => {
      void published.value;
      drawn = props.facts();
      return props.draw();
    };
  },
});
