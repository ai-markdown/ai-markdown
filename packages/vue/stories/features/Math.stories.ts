import { ThemedMarkdown } from '../_shared/themed';
import { sampleReplay } from '../_shared/sampleReplay';
import { MATH_DOC, MATH_PREVIEW_DOC } from '@ai-markdown/storybook-kit/common/fixtures';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, waitFor, userEvent, within } from 'storybook/test';
import { h } from 'vue';
import AIMarkdown from '../../src';
import { PUBLIC_DOCS_EXPORT } from '@ai-markdown/storybook-kit/common/publicExport';
const meta: Meta = {
  title: 'Basics/Math',
  tags: ['autodocs'],
  component: AIMarkdown,
  render: (args) => ({ setup: () => () => h(ThemedMarkdown, { ...args, content: args.content ?? '' }) }),
  argTypes: { content: { control: 'text' }, math: { control: 'boolean' }, streaming: { control: 'boolean' } },
  parameters: {
    docs: {
      description: {
        component:
          'Corpus math is rendered with KaTeX. Inline and display formulas share the engine pipeline with React. The catalog imports KaTeX CSS; applications must import it too. Edit source to inspect formula changes.',
      },
    },
  },
};
export default meta;
type Story = StoryObj<typeof AIMarkdown>;
export const Math: Story = {
  args: { content: MATH_DOC },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.katex')).not.toBeNull());
  },
};

export const StreamingMath: Story = {
  argTypes: {
    content: { table: { disable: true } },
    math: { table: { disable: true } },
    streaming: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        story:
          'Replay the same source used by the static example as accumulated snapshots. Complete sample delivers the remaining source and ends streaming. This checks the completed output and supports restarting a new replay; the helper cancels its timer on unmount.',
      },
    },
  },
  render: () => sampleReplay(MATH_DOC),
  play: async ({ canvasElement }) => {
    if (PUBLIC_DOCS_EXPORT) return;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Replay sample' }));
    await waitFor(() =>
      expect(canvasElement.querySelector('.aimd-typography-root')?.textContent?.length).toBeGreaterThan(0)
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Complete sample' }));
    await waitFor(() => expect(canvasElement.querySelector('.katex')).not.toBeNull());
    await waitFor(() => expect(canvasElement.querySelector('[data-aimd-streaming-cursor]')).toBeNull());
    expect(Array.from(canvasElement.querySelectorAll('.katex annotation')).at(-1)?.textContent?.trim()).toBe(
      MATH_DOC.split('$$').at(-2)?.trim()
    );
  },
};

/** Five complete formulas and a fraction paused mid-stream. Toggle
 * `math` to compare the same input under ordinary Markdown rules. */
export const MathAndChemistry: Story = {
  args: { content: MATH_PREVIEW_DOC, math: true, streaming: true },
  play: async ({ canvasElement, args }) => {
    if (args.content !== MATH_PREVIEW_DOC) return;
    await waitFor(() => {
      expect(canvasElement.querySelectorAll('.katex-html')).toHaveLength(args.math ? (args.streaming ? 6 : 5) : 0);
      expect(canvasElement.querySelectorAll('.katex-mathml')).toHaveLength(args.math ? 5 : 0);
    });
  },
};
