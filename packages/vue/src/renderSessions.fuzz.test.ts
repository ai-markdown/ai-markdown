// @vitest-environment jsdom
/** The `vue` soak leg. The sessions and checks are shared with React's; see
 * tests/sessions/renderSessions.ts. Slots, which React has no counterpart
 * for, stand in for one of its sets of components.
 * Scale with FUZZ_RUNS / FUZZ_SEED. */
import {
  createApp,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  onMounted,
  onUpdated,
  shallowRef,
  type PropType,
} from 'vue';
import type { Element } from 'hast';
import {
  COUNTED_TAGS,
  drawn,
  LABELS,
  METADATA,
  positionOf,
  PREPROCESSORS,
  renderSessionTests,
  runFrames,
  SCHEMAS,
  type PageState,
  URL_TRANSFORMS,
} from '../../../tests/sessions/renderSessions';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownCustomComponents, type MarkdownElementSlot } from './index';
import { definitionList, highlight, pangu, removeComments, smartypants } from './plugins';

// Every planner lookup reserializes and throws if a carried block changed in place.
(globalThis as { __AIM_VERIFY_BLOCK_SHAPES__?: boolean }).__AIM_VERIFY_BLOCK_SHAPES__ = true;

/** What a component can declare that changes without its text. */
const LIVE_PROPS = { streaming: Boolean, metadata: Object as PropType<{ value: number }> };

/** An element that reports every time Vue draws it. */
const counted = (tag: string, live = false) =>
  defineComponent({
    props: {
      node: Object as PropType<Element>,
      ...((live ? LIVE_PROPS : {}) as typeof LIVE_PROPS),
    },
    setup(props, { slots }) {
      let element: globalThis.Element | null = null;
      const report = () => {
        if (element) drawn.add(element);
      };
      onMounted(report);
      onUpdated(report);
      return () =>
        h(
          tag,
          {
            'data-at': positionOf(props.node),
            ...(live && { 'data-live': String(props.streaming), 'data-meta': String(props.metadata?.value) }),
            ref: (el: unknown) => (element = el as globalThis.Element | null),
          },
          slots.default?.()
        );
    },
  });
const map = (tags: readonly string[], live?: boolean) =>
  Object.fromEntries(tags.map((tag) => [tag, counted(tag, live)])) as AIMarkdownCustomComponents;
const COMPONENTS = [map(COUNTED_TAGS.slice(0, 5)), map(COUNTED_TAGS, true), {}];
const SLOTTED = map(COUNTED_TAGS) as Record<string, ReturnType<typeof counted>>;
const SLOTS: Record<string, MarkdownElementSlot> = Object.fromEntries(
  COUNTED_TAGS.map((tag) => [
    tag,
    ({ node, properties, children, streaming, metadata }) =>
      h(
        SLOTTED[tag],
        { ...properties, node, 'data-live': String(streaming), 'data-meta': String(metadata?.value) },
        () => children
      ),
  ])
);
const PLUGINS = { highlight, definitionList, removeComments, smartypants, pangu };

renderSessionTests(({ documents, reference }) => {
  const container = document.body.appendChild(document.createElement('main'));
  const state = shallowRef<PageState>({ chunks: [], preserveOrphans: true });
  const draw = () =>
    state.value.chunks.map(({ key, hidden, plugins, look, incrementalParse, ...props }) => {
      const chunk = () =>
        h(
          AIMarkdown,
          {
            ...props,
            enginePlugins: plugins.map((name) => PLUGINS[name]),
            incrementalParse: reference ? false : incrementalParse,
            blockMemo: !reference || documents,
            customComponents: { ...COMPONENTS[look.components] },
            urlTransform: URL_TRANSFORMS[look.urlTransform],
            metadata: METADATA[look.metadata],
            accessibilityLabels: look.labels ? LABELS : undefined,
            sanitizeSchema: SCHEMAS[Number(look.strict)],
            contentPreprocessors: PREPROCESSORS[Number(look.preprocessed)],
          },
          look.components === 2 ? SLOTS : {}
        );
      return h(KeepAlive, { key }, () => (hidden ? undefined : chunk()));
    });
  const app = createApp({
    render: () =>
      documents
        ? h(AIMarkdownDocuments, { preserveOrphanReferences: state.value.preserveOrphans }, { default: draw })
        : draw(),
  });
  let mounted = false;
  return {
    container,
    async render(next) {
      state.value = next;
      // Not before: a fresh page has the props of its state from the start.
      if (!mounted) app.mount(container);
      mounted = true;
      // Publications travel through a microtask and one more flush.
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve));
      await nextTick();
      if (runFrames()) await nextTick();
    },
    unmount() {
      app.unmount();
      container.remove();
    },
  };
});
