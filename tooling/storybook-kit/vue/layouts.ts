import { defineComponent, h } from 'vue';

/** The same responsive comparison frame used by the React catalog. */
export const ComparisonPanel = defineComponent({
  props: { label: { type: String, required: true } },
  setup:
    (props, { slots }) =>
    () =>
      h('section', { class: 'aimd-comparison-panel' }, [
        h('p', { class: 'aimd-panel-label' }, props.label),
        h('div', { class: 'aimd-panel-content' }, slots.default?.()),
      ]),
});
