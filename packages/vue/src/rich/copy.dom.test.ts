// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue';
import { afterEach } from 'vitest';
import { copyFeedbackTests } from '../../../../tests/rich/copyFeedback';
import { AIMarkdown } from '../AIMarkdown';
import { MarkdownCodeBlock } from './code-plain';
import { MarkdownTable } from './table';

const customComponents = { pre: MarkdownCodeBlock, table: MarkdownTable };
let cleanup: () => void;
afterEach(() => cleanup());

for (const kind of ['code', 'table'] as const) {
  copyFeedbackTests(kind, async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const props = ref({ content: '', documentId: 'first' });
    const app = createApp({
      render: () => h(AIMarkdown, { ...props.value, customComponents }),
    });
    app.mount(container);
    cleanup = () => {
      app.unmount();
      container.remove();
    };
    return {
      container,
      async render(content, documentId = 'first') {
        props.value = { content, documentId };
        await nextTick();
      },
      async flush(action) {
        action();
        await Promise.resolve();
        await nextTick();
      },
    };
  });
}
