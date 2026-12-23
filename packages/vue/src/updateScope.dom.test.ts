// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, onMounted, shallowRef } from 'vue';
import { updateScopeTests, type Chunk } from '../../../tests/blocks/updateScope';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownCustomComponents } from './index';

const counter = { renders: 0, mounts: 0 };
const Paragraph = defineComponent({
  setup(_props, { slots }) {
    onMounted(() => counter.mounts++);
    return () => {
      counter.renders++;
      return h('p', slots.default?.());
    };
  },
});
const components: AIMarkdownCustomComponents = { p: Paragraph };
const pick = (fresh?: boolean, define?: boolean) =>
  define ? { p: { ...Paragraph } } : fresh ? { ...components } : components;

updateScopeTests((documents) => {
  const container = document.body.appendChild(document.createElement('div'));
  const chunks = shallowRef<Chunk[]>([]);
  const draw = () =>
    chunks.value.map(({ freshComponents, freshDefinitions, ...props }) =>
      h(AIMarkdown, { customComponents: pick(freshComponents, freshDefinitions), ...props })
    );
  const app = createApp({ render: () => (documents ? h(AIMarkdownDocuments, null, { default: draw }) : draw()) });
  app.mount(container);
  return {
    container,
    async render(next) {
      chunks.value = next;
      // Publications travel through a microtask and one more flush.
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve));
      await nextTick();
    },
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}, counter);
