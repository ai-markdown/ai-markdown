// @vitest-environment jsdom
import { createApp, createSSRApp, h, nextTick, shallowRef, type App } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { expect, vi } from 'vitest';
import { mathPreviewContract, type Input } from '../../../tooling/math-preview/dom-contract';
import { AIMarkdown } from './index';

mathPreviewContract((host) => {
  let app: App | undefined;
  const current = shallowRef<Input>();
  const other = shallowRef(false);
  const view = {
    render: () =>
      h('div', [
        h(AIMarkdown, { ...current.value! }),
        other.value ? h('aside', [h(AIMarkdown, { ...current.value!, math: false })]) : null,
      ]),
  };
  return {
    async render(input, hydrate, sibling) {
      current.value = input;
      other.value = !!sibling;
      if (hydrate) {
        host.innerHTML = await renderToString(createSSRApp(view));
        expect(host.querySelector('.katex, .katex-error')).toBeNull();
        const first = host.firstChild;
        app = createSSRApp(view);
        app.mount(host);
        expect(host.firstChild === first).toBe(true);
      } else if (!app) {
        app = createApp(view);
        app.mount(host);
      }
      await nextTick();
    },
    async tick() {
      vi.advanceTimersToNextFrame();
      await nextTick();
    },
    async unmount() {
      app?.unmount();
    },
  };
});
