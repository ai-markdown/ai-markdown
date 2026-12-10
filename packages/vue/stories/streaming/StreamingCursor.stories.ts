import { ThemedMarkdown } from '../_shared/themed';
import { CODE, EMPHASIS, MATH } from '@ai-markdown/storybook-kit/common/corpus';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { defineComponent, h, ref } from 'vue';
import { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '../../src';
import { PUBLIC_DOCS_EXPORT } from '@ai-markdown/storybook-kit/common/publicExport';
const meta: Meta = {
  title: 'Streaming/Streaming Cursor',
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'React and Vue both opt in by passing AIMarkdownStreamingCursor to streamingCursor. The dot becomes a ring after five seconds without content changes. Both are visible without CSS. Import `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css` to animate them.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;
export const DefaultIndicator: Story = {
  render: () => ({
    setup: () => () =>
      h(ThemedMarkdown, { content: EMPHASIS, streaming: true, streamingCursor: AIMarkdownStreamingCursor }),
  }),
  play: async ({ canvasElement }) => {
    const dot = await waitFor(() => {
      const element = canvasElement.querySelector('.aimd-cursor-dot');
      expect(element).toBeVisible();
      return element!;
    });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    expect(getComputedStyle(dot).animationName).toBe(reduced ? 'none' : 'aimd-cursor-blink');
    await waitFor(
      () => {
        const accent = canvasElement.querySelector('[data-aimd-streaming-indicator="stalled"] .aimd-cursor-accent');
        expect(accent).toBeVisible();
        expect(getComputedStyle(accent!).animationName).toBe(reduced ? 'none' : 'aimd-cursor-spin');
      },
      { timeout: 10_000 }
    );
  },
};
const Bar = defineComponent(
  (props: AIMarkdownStreamingIndicatorProps) => () =>
    h('span', {
      'data-custom-cursor': '',
      style: { display: 'block', width: '3px', height: `${props.height}px`, backgroundColor: 'currentColor' },
    }),
  { props: ['height', 'width', 'lastMutationAt'] }
);
const BarCursor = defineComponent({ setup: () => () => h(AIMarkdownStreamingCursor, { indicator: Bar }) });

export const CursorTailKinds: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'Pass a shell bound to a custom indicator through streamingCursor to show a bar at the measured character. Text tails show a marker; code and math tails hide it rather than pointing at an earlier paragraph. Finishing removes the cursor. The buttons switch between unmodified corpus excerpts.',
      },
    },
  },
  render: () => ({
    setup() {
      const source = ref(EMPHASIS);
      const streaming = ref(true);
      return () =>
        h('section', [
          ...(
            [
              ['Text tail', EMPHASIS],
              ['Code tail', CODE],
              ['Math tail', MATH],
            ] as const
          ).map(([label, content]) =>
            h(
              'button',
              {
                onClick: () => {
                  source.value = content;
                  streaming.value = true;
                },
              },
              label
            )
          ),
          h(
            'button',
            {
              onClick: () => {
                streaming.value = false;
              },
            },
            'Finish'
          ),
          h(ThemedMarkdown, { content: source.value, streaming: streaming.value, streamingCursor: BarCursor }),
        ]);
    },
  }),
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    const cursor = () => canvasElement.querySelector('[data-aimd-streaming-cursor]');
    // The indicator is mounted only while the cursor has a place to show.
    const indicator = () => canvasElement.querySelector('[data-custom-cursor]');
    await waitFor(() => expect(indicator()).toBeVisible());
    for (const [name, selector] of [
      ['Code tail', 'pre code'],
      ['Math tail', '.katex'],
    ] as const) {
      await userEvent.click(canvas.getByRole('button', { name }));
      await waitFor(() => {
        expect(canvasElement.querySelector(selector)).not.toBeNull();
        expect(cursor()).not.toBeNull();
        expect(indicator()).toBeNull();
      });
    }
    await userEvent.click(canvas.getByRole('button', { name: 'Text tail' }));
    await waitFor(() => expect(indicator()).toBeVisible());
    await userEvent.click(canvas.getByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(cursor()).toBeNull());
  },
};
