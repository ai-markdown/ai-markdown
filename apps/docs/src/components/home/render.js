import React from 'react';
import { createRoot } from 'react-dom/client';
import { createApp, h, shallowRef } from 'vue';
import ReactMarkdown, { createRemendPreprocessor, defaultUrlTransform } from '@ai-markdown/react';
import VueMarkdown from '@ai-markdown/vue';
import { createMarkdownCodeBlock as reactCode } from '@ai-markdown/react/components/code';
import { createMarkdownCodeBlock as vueCode } from '@ai-markdown/vue/components/code';
import hl from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import { zh } from './ui.js';
import moon from './moon.svg?url';
import spiral from './spiral.svg?url';

hl.registerLanguage('js', javascript);
const mark = (s) => hl.highlight(s, { language: 'js', ignoreIllegals: true }).value;
const options = { mermaidTheme: 'neutral', mermaidIntervalMs: 225, autoDetectUnknownLanguage: false };
const makeReactCode = (labels) => ({
  pre: reactCode({
    ...options,
    labels,
    highlight: (s, l) =>
      /^(js|javascript)$/.test(l) ? React.createElement('span', { dangerouslySetInnerHTML: { __html: mark(s) } }) : s,
  }),
});
const makeVueCode = (labels) => ({
  pre: vueCode({
    ...options,
    labels,
    highlight: (s, l) => (/^(js|javascript)$/.test(l) ? h('span', { innerHTML: mark(s) }) : s),
  }),
});
const chineseCode = {
  copy: '复制代码',
  copied: '已复制',
  showSource: '查看源码',
  showPreview: '查看预览',
  collapse: '折叠',
  expand: '展开',
};
const labels = zh ? chineseCode : undefined;
const code = [makeReactCode(labels), makeVueCode(labels)];
const chooseCode = (v) => code[v ? 1 : 0];
const images = { 'moon.svg': moon, 'spiral.svg': spiral };
const contentPreprocessors = [createRemendPreprocessor()];

const urlTransform = (url, key, node) => (key === 'src' ? images[url] || null : defaultUrlTransform(url, key, node));
// A host is owned by exactly one adapter until dispose. The cover passes a
// multi-block view, the editor and the report each render one Markdown tree.
export function createRenderer(target, framework, view = markdown, onError) {
  target.dataset.framework = framework;
  if (framework === 'React') {
    const root = createRoot(target, onError ? { onUncaughtError: onError } : undefined);
    return {
      framework,
      render: (p) => root.render(view(false, p)),
      dispose: () => root.unmount(),
    };
  }
  const data = shallowRef(null);
  const app = createApp({ setup: () => () => (data.value ? view(true, data.value) : null) });
  // Each pane is a separate Vue app. Its useId counter starts at zero.
  app.config.idPrefix = target.id || target.className;
  if (onError) app.config.errorHandler = onError;
  app.mount(target);
  return {
    framework,
    render: (p) => {
      data.value = p;
    },
    dispose: () => app.unmount(),
  };
}

function markdown(vue, props) {
  return vue ? h(VueMarkdown, props) : React.createElement(ReactMarkdown, props);
}

export { contentPreprocessors, images, urlTransform, chooseCode };
