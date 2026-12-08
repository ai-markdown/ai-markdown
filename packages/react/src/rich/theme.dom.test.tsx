// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AIMarkdown } from '@ai-markdown/react';
import { MarkdownCodeBlock } from './code-plain';
import { MarkdownImage } from './image';
import { MarkdownTable } from './table';
import { createDiagramRenderer } from './diagramRenderer';

const Diagram = createDiagramRenderer({
  mermaidEngine: async () => ({
    kind: 'svg',
    render: async () => ({ svg: '<svg/>' }),
  }),
});
const StandaloneDiagram = () => (
  <Diagram code="A" language="mermaid" streaming={false} colorScheme="light" active resetKey="one" />
);
const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable, blockquote: StandaloneDiagram };
const content = [
  '~~~js',
  'x',
  '~~~',
  '',
  '![photo](/photo.png)',
  '',
  '| column |',
  '| --- |',
  '| cell |',
  '',
  '> diagram',
].join('\n');

test.each([
  ['default', 'light'],
  ['default', 'dark'],
  ['compact', 'sepia'],
])('the %s/%s theme marks each component and the default shell', (variant, colorScheme) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <AIMarkdown
      content={content}
      fontSize={18}
      variant={variant}
      colorScheme={colorScheme}
      customComponents={components}
    />
  );
  expect(host.querySelector('.aimd-typography-root')?.className).toBe('aimd-typography-root');
  for (const name of ['typography-root', 'code', 'table', 'image', 'diagram']) {
    const root = host.querySelector<HTMLElement>(`.aimd-${name}`)!;
    expect(root.dataset.aimdVariant).toBe(variant);
    expect(root.dataset.aimdColorScheme).toBe(colorScheme);
    expect(root.style.getPropertyValue('--aimd-font-size-root')).toBe('18px');
  }
});
