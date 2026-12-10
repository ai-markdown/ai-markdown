import { ThemedSmoothStream } from '../_shared/themed';
import { EMPHASIS, QUOTES } from '@ai-markdown/storybook-kit/common/corpus';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { h, ref } from 'vue';
import { AIMarkdownStreamingCursor, AIMarkdownDocuments } from '../../src';
import { PUBLIC_DOCS_EXPORT } from '@ai-markdown/storybook-kit/common/publicExport';
const meta: Meta = {
  title: 'Streaming/Turn Taking',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Smooth chunks inside AIMarkdownDocuments share documentId and take turns by registration order. A successor mounted empty waits for its predecessor to finish or unmount. documentIndex orders references, not smooth turns. Compare the React chapter of the same name.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;
export const CancelPredecessor: Story = {
  render: () => ({
    setup() {
      const started = ref(false);
      const predecessor = ref(true);
      const producing = ref(true);
      const source = ref('');
      return () =>
        h('section', [
          h(
            'button',
            {
              onClick: () => {
                source.value = QUOTES;
                started.value = true;
              },
            },
            'Queue successor'
          ),
          h(
            'button',
            {
              onClick: () => {
                predecessor.value = false;
              },
            },
            'Unmount predecessor'
          ),
          h(
            'button',
            {
              onClick: () => {
                producing.value = false;
              },
            },
            'Finish predecessor'
          ),
          h(AIMarkdownDocuments, null, {
            default: () => [
              predecessor.value
                ? h(ThemedSmoothStream, {
                    content: EMPHASIS,
                    streaming: producing.value,
                    streamingCursor: AIMarkdownStreamingCursor,
                    documentId: 'queue',
                    key: 'first',
                  })
                : null,
              h(ThemedSmoothStream, {
                content: source.value,
                streaming: !started.value,
                streamingCursor: AIMarkdownStreamingCursor,
                documentId: 'queue',
                key: 'second',
                'data-successor': '',
                smoothPacing: 'responsive',
              }),
            ],
          }),
        ]);
    },
  }),
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Queue successor' }));
    expect(canvasElement.querySelector('[data-successor].aimd-typography-root')).toBeEmptyDOMElement();
    await userEvent.click(canvas.getByRole('button', { name: 'Unmount predecessor' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-successor] blockquote')).not.toBeNull(), {
      timeout: 10000,
    });
  },
};
export const CompletePredecessor: Story = {
  ...(CancelPredecessor.render && { render: CancelPredecessor.render }),
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Queue successor' }));
    expect(canvasElement.querySelector('[data-successor].aimd-typography-root')).toBeEmptyDOMElement();
    await userEvent.click(canvas.getByRole('button', { name: 'Finish predecessor' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-successor] blockquote')).not.toBeNull(), {
      timeout: 10000,
    });
  },
};
