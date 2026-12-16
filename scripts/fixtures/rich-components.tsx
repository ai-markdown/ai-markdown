import React, { StrictMode, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { createSSRApp, defineComponent, h, ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import { MantineProvider } from '@mantine/core';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage as MantineImage } from '@ai-markdown/react-mantine/components';
import '@mantine/core/styles.css';
import { AIMarkdown as VueMarkdown, AIMarkdownStreamingCursor as VueCursor } from '@ai-markdown/vue';
import {
  MarkdownCodeBlock,
  MarkdownImage,
  MarkdownTable,
  createMarkdownCodeBlock,
  createMarkdownImage,
} from '@ai-markdown/react/components';
import {
  MarkdownTable as VueTable,
  MarkdownCodeBlock as VueCode,
  MarkdownImage as VueImage,
  createMarkdownCodeBlock as createVueCode,
  createMarkdownImage as createVueImage,
} from '@ai-markdown/vue/components';
import '@ai-markdown/styles/components.css';
declare const VUE_COMPONENTS_PROP: 'customComponents' | 'components';

const sample: string = window.initialSource;
const custom = createMarkdownCodeBlock({
  renderers: {
    ' Mermaid ': ({ code, streaming, active }) => (
      <output data-custom data-streaming={String(streaming)} data-active={String(active)}>
        {code}
      </output>
    ),
  },
});
const vScheme = ref('light');
const vCustom = createVueCode({
  renderers: {
    mermaid: defineComponent({
      props: ['code', 'streaming', 'active'],
      setup: (props) => () =>
        h(
          'output',
          { 'data-custom': '', 'data-streaming': String(props.streaming), 'data-active': String(props.active) },
          props.code
        ),
    }),
  },
});
const disabled = createMarkdownCodeBlock({ renderers: { mermaid: false } });
const vDisabled = createVueCode({ renderers: { mermaid: false } });
const customImage = createMarkdownImage({
  icons: {
    placeholder: <span data-custom-icon="loading">Pending</span>,
    error: () => <span data-custom-icon="error">Unavailable</span>,
    preview: () => <span data-custom-icon="preview">View</span>,
    gallery: <span data-custom-icon="gallery">Album</span>,
  },
});
const customVueImage = createVueImage({
  icons: {
    placeholder: h('span', { 'data-custom-icon': 'loading' }, 'Pending'),
    error: () => h('span', { 'data-custom-icon': 'error' }, 'Unavailable'),
    preview: () => h('span', { 'data-custom-icon': 'preview' }, 'View'),
    gallery: h('span', { 'data-custom-icon': 'gallery' }, 'Album'),
  },
});
const rComponents = {
  pre: MarkdownCodeBlock,
  img: MarkdownImage,
  table: MarkdownTable,
  td: ({ node: _node, children, ...props }) => (
    <td {...props}>
      {children}
      <span data-ui>UI-only</span>
    </td>
  ),
};
const vComponents = {
  pre: VueCode,
  img: VueImage,
  table: VueTable,
  td: defineComponent({
    setup:
      (_, { attrs, slots }) =>
      () =>
        h('td', attrs, [slots.default?.(), h('span', { 'data-ui': '' }, 'UI-only')]),
  }),
};
function ReactFixture() {
  const [content, setContent] = useState(sample),
    [streaming, setStreaming] = useState(false);
  const [mode, setMode] = useState('default');
  const [colorScheme, setColorScheme] = useState<'light' | 'dark'>('light');
  Object.assign(window, {
    updateReact: (next: string, stream = false) => {
      setContent(next);
      setStreaming(stream);
    },
    modeReact: setMode,
    themeReact: setColorScheme,
  });
  return (
    <StrictMode>
      <AIMarkdown
        content={content}
        enginePlugins={mode === 'no-plugins' ? [] : undefined}
        colorScheme={colorScheme}
        streaming={streaming}
        streamingCursor={AIMarkdownStreamingCursor}
        documentId="react-rich"
        customComponents={{
          ...rComponents,
          pre: mode === 'custom' ? custom : mode === 'disabled' ? disabled : MarkdownCodeBlock,
          img: mode === 'icons' ? customImage : MarkdownImage,
        }}
      />
    </StrictMode>
  );
}
const vContent = ref(sample),
  vStreaming = ref(false),
  vMode = ref('default');
Object.assign(window, {
  themeVue: (scheme: string) => {
    vScheme.value = scheme;
  },
  updateVue: (next: string, stream = false) => {
    vContent.value = next;
    vStreaming.value = stream;
  },
  modeVue: (mode: string) => {
    vMode.value = mode;
  },
  sample,
});
hydrateRoot(document.querySelector('#react')!, <ReactFixture />);
createSSRApp({
  setup: () => () =>
    h(VueMarkdown, {
      content: vContent.value,
      enginePlugins: vMode.value === 'no-plugins' ? [] : undefined,
      colorScheme: vScheme.value,
      streaming: vStreaming.value,
      streamingCursor: VueCursor,
      documentId: 'vue-rich',
      [VUE_COMPONENTS_PROP]: {
        ...vComponents,
        pre: vMode.value === 'custom' ? vCustom : vMode.value === 'disabled' ? vDisabled : VueCode,
        img: vMode.value === 'icons' ? customVueImage : VueImage,
      },
    }),
}).mount('#vue');

createRoot(document.querySelector('#mantine')!).render(
  <MantineProvider>
    <MantineAIMarkdown content="Inline ![mantine](/image.svg) image." customComponents={{ img: MantineImage }} />
  </MantineProvider>
);
