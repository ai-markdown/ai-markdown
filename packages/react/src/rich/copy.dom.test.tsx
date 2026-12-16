// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach } from 'vitest';
import { AIMarkdown } from '@ai-markdown/react';
import { copyFeedbackTests } from '../../../../tests/rich/copyFeedback';
import { MarkdownCodeBlock } from './code-plain';
import { MarkdownTable } from './table';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const customComponents = { pre: MarkdownCodeBlock, table: MarkdownTable };
let cleanup: () => void;
afterEach(() => cleanup());

for (const kind of ['code', 'table'] as const) {
  copyFeedbackTests(kind, async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    cleanup = () => {
      act(() => root.unmount());
      container.remove();
    };
    return {
      container,
      async render(content, documentId = 'first') {
        await act(async () =>
          root.render(<AIMarkdown content={content} documentId={documentId} customComponents={customComponents} />)
        );
      },
      async flush(action) {
        await act(async () => action());
      },
    };
  });
}
