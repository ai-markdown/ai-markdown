import '@ai-markdown/styles/markdown.css';
import { MarkdownTable } from '../rich/table';
import { startVueStress } from './stress.fixture';
import { createApp, createSSRApp, defineComponent, h, KeepAlive, nextTick, reactive, Suspense } from 'vue';
import type { MarkdownElementContext } from '../types';
import {
  AIMarkdownStreamingCursor,
  AIMarkdown,
  AIMarkdownDocuments,
  AIMarkdownSmoothStream,
  extendSanitizeSchema,
} from '../index';

startVueStress();
const CursorTypography = defineComponent({
  props: { fontSize: String, variant: String, colorScheme: String },
  setup:
    (_, { slots }) =>
    () =>
      h('article', slots.default?.()),
});
const ForwardCell = defineComponent({
  inheritAttrs: false,
  setup:
    (_, { attrs, slots }) =>
    () =>
      h('th', attrs, slots.default?.()),
});
const forwardCell = ({ properties, children }: MarkdownElementContext) => h('td', properties, children);
declare const __HYDRATION_CONTENT__: string;
const sanitizeSchema = extendSanitizeSchema((draft) => {
  draft.attributes!.td = [...(draft.attributes!.td ?? []), 'style'];
});
const hydration = createSSRApp({ render: () => h(AIMarkdown, { content: __HYDRATION_CONTENT__, sanitizeSchema }) });
hydration.mount('#hydration');
const state = reactive({
  doc: 'doc',
  tableStreaming: true,
  cacheLast: false,
  reference: '[**label**][url] ![pic][url] note[^x]',
  definition: '[url]: https://example.com/one\n\n[^x]: footnote body',
  show: true,
  streaming: true,
  code: '```ts\nfirst\n```',
  smooth: 'seed',
  producing: true,
  first: '',
  second: '',
  firstDone: false,
  secondDone: false,
  cursor: 'cursor target',
  // Deep raw-HTML probe: the runner swaps in thousands of nested <div> tags
  // (stack exhaustion inside the engine's raw-HTML step) and then a healthy
  // frame, checking the plain-text degrade and the recovery in every browser.
  deep: 'shallow start',
});
const lifecycleChunk = (label: string) =>
  h(AIMarkdown, {
    documentId: 'lifecycle',
    id: 'chunk-' + label,
    content: `${label}[^${label}]\n\n[^${label}]: note ${label}`,
  });
let resolveMiddle!: () => void;
const middleReady = new Promise<void>((resolve) => {
  resolveMiddle = resolve;
});
const Middle = defineComponent({
  async setup() {
    await middleReady;
    return () => lifecycleChunk('b');
  },
});
const Last = { render: () => lifecycleChunk('c') };
const lifecycle = createSSRApp({
  render: () =>
    h(AIMarkdownDocuments, null, () => [
      lifecycleChunk('a'),
      h(Suspense, null, () => h(Middle)),
      h(KeepAlive, null, () => (state.cacheLast ? null : h(Last))),
    ]),
});
lifecycle.mount('#lifecycle');
const Code = defineComponent({
  props: ['streaming'],
  setup:
    (props, { slots }) =>
    () =>
      h('output', { 'data-streaming': String(props.streaming) }, slots.default?.()),
});
const app = createApp({
  render: () =>
    h('main', [
      h(AIMarkdownDocuments, null, {
        default: () => [
          h(
            AIMarkdown,
            {
              content: state.reference,
              documentId: state.doc,
              documentIndex: 0,
              id: 'reference',
              urlTransform: (url: string) => (url.startsWith('#') ? '/reader' + url : url),
              customComponents: {
                sup: defineComponent({
                  setup:
                    (_props, { slots }) =>
                    () =>
                      h('sup', { 'data-custom': 'yes' }, slots.default?.()),
                }),
              },
            },
            {
              a: ({ properties, children }: MarkdownElementContext) =>
                h('a', { ...properties, 'data-slot': 'yes' }, children),
            }
          ),
          state.show
            ? h(AIMarkdown, { content: state.definition, documentId: state.doc, documentIndex: 1, id: 'definition' })
            : null,
          h(AIMarkdown, { content: '[label][url]', documentId: 'isolated', id: 'isolated' }),
        ],
      }),
      h(AIMarkdown, {
        content: state.code,
        streaming: state.streaming,
        streamingCursor: AIMarkdownStreamingCursor,
        customComponents: { code: Code },
        id: 'custom',
      }),
      h(AIMarkdown, {
        content: state.cursor,
        streaming: true,
        streamingCursor: AIMarkdownStreamingCursor,
        id: 'cursor-probe',
      }),
      ...(['ltr', 'rtl', 'scaled'] as const).map((mode) =>
        h(AIMarkdown, {
          content: mode === 'rtl' ? 'مرحبا بالعالم' : 'border cursor target',
          streaming: true,
          streamingCursor: AIMarkdownStreamingCursor,
          Typography: CursorTypography,
          id: `cursor-border-${mode}`,
          style: {
            width: '280px',
            padding: '12px',
            border: '7px solid black',
            borderLeftWidth: '11px',
            borderTopWidth: '9px',
            direction: mode === 'rtl' ? 'rtl' : 'ltr',
            transform: mode === 'scaled' ? 'scale(0.75)' : undefined,
            transformOrigin: 'top left',
          },
        })
      ),
      ...(
        [
          ['math-link', '$$\nx\n$$\n[x]: https://example.com/math', '[link][x]'],
          ['math-ghost', '$$\n\n[^a]: note\n\n$$', 'body[^a]'],
        ] as const
      ).map(([id, definition, reference]) =>
        h(AIMarkdownDocuments, null, {
          default: () => [
            h(AIMarkdown, { documentId: id, content: definition }),
            h(AIMarkdown, { documentId: id, content: reference, id }),
          ],
        })
      ),
      h(
        'section',
        { id: 'cell-alignment' },
        [false, true].flatMap((rich) =>
          [false, true].map((forward) =>
            h(
              AIMarkdown,
              {
                content: '| L | C | R | U |\n| :--- | :---: | ---: | --- |\n| l | c | r | u |',
                streaming: state.tableStreaming,
                Typography: forward ? CursorTypography : undefined,
                customComponents: { table: rich ? MarkdownTable : undefined, th: forward ? ForwardCell : undefined },
              },
              forward ? { td: forwardCell } : {}
            )
          )
        )
      ),
      h(AIMarkdown, { content: state.deep, id: 'deep' }),
      h(AIMarkdownDocuments, null, {
        default: () => [
          h(AIMarkdownSmoothStream, {
            content: state.first,
            streaming: !state.firstDone,
            streamingCursor: AIMarkdownStreamingCursor,
            documentId: 'queue',
            id: 'queue-first',
          }),
          h(AIMarkdownSmoothStream, {
            content: state.second,
            streaming: !state.secondDone,
            streamingCursor: AIMarkdownStreamingCursor,
            documentId: 'queue',
            id: 'queue-second',
          }),
        ],
      }),
      h(AIMarkdownSmoothStream, {
        content: state.smooth,
        streaming: state.producing,
        streamingCursor: AIMarkdownStreamingCursor,
        smoothPacing: 'responsive',
        id: 'smooth',
      }),
    ]),
});
app.mount('#app');
declare global {
  interface Window {
    vueProbe: {
      resolveMiddle: () => void;
      update: (patch: Partial<typeof state>) => Promise<void>;
      unmount: () => void;
    };
  }
}
window.vueProbe = {
  resolveMiddle,
  update: async (patch) => {
    Object.assign(state, patch);
    await nextTick();
  },
  unmount: () => {
    app.unmount();
    hydration.unmount();
    lifecycle.unmount();
  },
};
