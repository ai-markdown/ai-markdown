import { ThemedMarkdown } from './_shared/themed';
import { h } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, waitFor } from 'storybook/test';
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownProps } from '../src';
import { SHOWCASE } from '@ai-markdown/storybook-kit/common/corpus';

type PlaygroundArgs = Omit<AIMarkdownProps, 'streamingCursor'> & { showCursor: boolean };
const meta: Meta<PlaygroundArgs> = {
  title: 'Playground',
  component: AIMarkdown,
  tags: ['autodocs'],
  args: { content: SHOWCASE, streaming: false, incrementalParse: true, showCursor: true },
  argTypes: {
    content: { control: 'text', description: 'Complete accumulated Markdown. Sample: corpus/documents excerpts.' },
    math: { control: 'boolean' },
    streaming: { control: 'boolean' },
    incrementalParse: { control: 'select', options: [true, 'conservative', false] },
    showCursor: { control: 'boolean', description: 'Pass AIMarkdownStreamingCursor while streaming.' },
    preserveOrphanReferences: { control: 'boolean' },
    enginePlugins: { table: { disable: true } },
    customComponents: { table: { disable: true } },
    contentPreprocessors: { table: { disable: true } },
    urlTransform: { table: { disable: true } },
  },
  render: (args) => ({
    setup: () => () => {
      const { showCursor, ...props } = args;
      return h(ThemedMarkdown, { ...props, streamingCursor: showCursor ? AIMarkdownStreamingCursor : undefined });
    },
  }),
  parameters: {
    docs: {
      description: {
        component:
          'Edit content and flags in Controls. Vue 3.5+ renders VNodes through the shared core and engine. Styles and KaTeX CSS are installed by this catalog preview.',
      },
    },
  },
};
export default meta;
type Story = StoryObj<PlaygroundArgs>;
export const Interactive: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      expect(canvasElement.querySelector('table')).not.toBeNull();
      expect(canvasElement.querySelector('pre code')).not.toBeNull();
      expect(canvasElement.querySelector('.katex')).not.toBeNull();
    });
  },
};
