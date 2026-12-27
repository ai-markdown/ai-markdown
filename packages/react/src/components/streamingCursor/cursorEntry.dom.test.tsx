// @vitest-environment jsdom
//
// `data-aimd-cursor` through a real render. An image at the tail of the stream
// hides the cursor in both of its phases: while its URL is unfinished (the
// "Generating…" pill, a `span` with text) and once it is an `img`. The cursor
// comes back when prose follows. Content cannot set the attribute itself.
import { expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createRemendPreprocessor } from '@ai-markdown/engine';
import { AIMarkdown, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import { MarkdownImage, createMarkdownImage } from '@ai-markdown/react/components/image';
import { detectAnchorTextNode } from '@ai-markdown/core';

const preprocessors = [createRemendPreprocessor()];

function anchor(content: string, img: typeof MarkdownImage | undefined): string | null {
  document.body.innerHTML = renderToString(
    <AIMarkdown
      content={content}
      streaming
      streamingCursor={AIMarkdownStreamingCursor}
      contentPreprocessors={preprocessors}
      {...(img ? { customComponents: { img } } : {})}
    />
  );
  const shell = document.querySelector('[data-aimd-streaming-cursor]')!;
  return detectAnchorTextNode(shell.parentElement!, shell)?.data ?? null;
}

test.each([
  ['the default image renderer', undefined],
  ['MarkdownImage', MarkdownImage],
  ['MarkdownImage without a preview', createMarkdownImage({ preview: false })],
])('%s: an image tail hides the cursor while it is generating and once it is done', (_name, rich) => {
  for (const lead of ['Here is the chart:\n\n', 'Here is the chart: ']) {
    const generating = `${lead}![sales chart](https://example.com/chart.p`;
    expect(document.body.innerHTML, 'the page starts empty').toBe('');
    expect(anchor(generating, rich)).toBeNull();
    expect(document.querySelector('.aimd-image-generating')?.getAttribute('data-aimd-cursor')).toBe('deny');

    const finished = `${lead}![sales chart](https://example.com/chart.png)`;
    expect(anchor(finished, rich)).toBeNull();
    expect(document.querySelector('.aimd-image-generating')).toBeNull();
    // The rich wrapper shows loading and error text once mounted; it stays out too.
    if (rich) expect(document.querySelector('.aimd-image')?.getAttribute('data-aimd-cursor')).toBe('deny');
    expect(document.querySelector('img')?.getAttribute('src')).toBe('https://example.com/chart.png');

    expect(anchor(`${finished}\n\nSales rose.`, rich)).toBe('Sales rose.');
    document.body.innerHTML = '';
  }
});

test('Markdown content cannot declare: the default sanitizer drops the attribute from raw HTML', () => {
  document.body.innerHTML = renderToString(
    <AIMarkdown content={'before <span data-aimd-cursor="deny">label</span>'} streaming />
  );
  expect(document.body.textContent).toContain('label');
  expect(document.querySelector('[data-aimd-cursor]')).toBeNull();
  document.body.innerHTML = '';
});
