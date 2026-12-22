import type { Meta, StoryObj } from '@storybook/react-vite';
import { AIMarkdown } from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code';
import { MERMAID_GALLERY, MERMAID_GALLERY_COUNT } from '@ai-markdown/storybook-kit/common/corpus';
import { expect, waitFor } from 'storybook/test';
import '@ai-markdown/styles/components.css';

const pre = createMarkdownCodeBlock({});

/**
 * Every Mermaid case in the corpus, drawn by the real engine: each diagram type
 * a document can name (including Mermaid 12's agentflow, usecase and the
 * railroad EBNF, ABNF and PEG front ends), plus the CJK group. The corpus gate
 * only parses these; this page proves each one also draws.
 */
function Gallery({ dark }: { dark: boolean }) {
  return (
    <div
      style={{
        maxWidth: 760,
        padding: 20,
        colorScheme: dark ? 'dark' : 'light',
        background: dark ? '#202020' : '#fff',
        color: dark ? '#eee' : '#111',
      }}
    >
      <AIMarkdown content={MERMAID_GALLERY} colorScheme={dark ? 'dark' : 'light'} customComponents={{ pre }} />
    </div>
  );
}

export default {
  title: 'Customization/Mermaid Diagram Types',
  component: Gallery,
  args: { dark: false },
} satisfies Meta<typeof Gallery>;
type Story = StoryObj<typeof Gallery>;

const drawsEveryDiagram: Story['play'] = async ({ canvasElement }) => {
  await waitFor(
    () => {
      expect(canvasElement.querySelector('[role="alert"]')).toBeNull();
      expect(canvasElement.querySelectorAll('.aimd-diagram-viewport:has(svg)')).toHaveLength(MERMAID_GALLERY_COUNT);
    },
    { timeout: 60000 }
  );
};

export const Light: Story = { play: drawsEveryDiagram };
export const Dark: Story = { args: { dark: true }, play: drawsEveryDiagram };
