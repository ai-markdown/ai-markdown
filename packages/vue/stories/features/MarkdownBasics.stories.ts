import { ThemedMarkdown } from '../_shared/themed';
import { GFM_BASICS, TABLES_DOC, TASK_LIST_DOC } from '@ai-markdown/storybook-kit/common/fixtures';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, waitFor } from 'storybook/test';
import { h } from 'vue';
import AIMarkdown from '../../src';
const meta: Meta = {
  title: 'Basics/Markdown Basics',
  tags: ['autodocs'],
  component: AIMarkdown,
  render: (args) => ({ setup: () => () => h(ThemedMarkdown, { ...args, content: args.content ?? '' }) }),
  argTypes: { content: { control: 'text' } },
  parameters: {
    docs: {
      description: {
        component:
          'Headings, emphasis, tables, task lists and quotes use the same corpus excerpts as React. Edit the complete Markdown source in Controls. Code fences are plain pre/code elements; syntax highlighting requires an application integration.',
      },
    },
  },
};
export default meta;
type Story = StoryObj<typeof AIMarkdown>;
export const GFM: Story = {
  args: { content: GFM_BASICS },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('table')).not.toBeNull());
    expect(canvasElement.querySelector('input[type="checkbox"][disabled]')).not.toBeNull();
  },
};

export const Tables: Story = {
  args: { content: TABLES_DOC },
  parameters: {
    docs: {
      description: {
        story:
          'The same corpus table as React: left, center, right and default alignment, uneven widths and empty cells. Edit content in Controls; alignment belongs to individual cells rather than the surrounding container.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('th')).toHaveLength(4));
    expect(Array.from(canvasElement.querySelectorAll('th')).map((cell) => cell.getAttribute('align'))).toEqual([
      'left',
      'center',
      'right',
      null,
    ]);
    expect(canvasElement.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(canvasElement.querySelector('tbody tr:last-child td')?.textContent).toBe('');
  },
};
export const TaskLists: Story = {
  args: { content: TASK_LIST_DOC },
  parameters: {
    docs: {
      description: {
        story:
          'Corpus task items render as disabled checkboxes, not editable form controls. Checked and unchecked items preserve their authored state. The application should edit Markdown source to change a task.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('input[type="checkbox"]')).not.toBeNull());
    const boxes = Array.from(canvasElement.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(boxes.some((box) => box.checked)).toBe(true);
    expect(boxes.some((box) => !box.checked)).toBe(true);
    for (const box of boxes) expect(box).toBeDisabled();
  },
};

const HOST_WHITESPACE_DOC = [
  'A chat bubble that sets `white-space: pre-wrap` and `word-break: break-all` for plain-text messages.',
  '',
  'The newlines between rendered blocks must not become blank lines.',
  '',
  // No hyphens or slashes after the host: nothing but overflow-wrap can break it.
  'https://example.com/' + 'unbrokenpathsegment'.repeat(12),
].join('\n');

async function expectHostWhitespaceIgnored(canvasElement: HTMLElement) {
  const root = await waitFor(() => {
    const element = canvasElement.querySelector<HTMLElement>('.aimd-typography-root');
    expect(element?.querySelectorAll('p')).toHaveLength(3);
    return element!;
  });
  const style = getComputedStyle(root);
  expect([style.whiteSpace, style.wordBreak, style.overflowWrap]).toEqual(['normal', 'normal', 'anywhere']);
  const [first, second] = Array.from(root.querySelectorAll('p'));
  // Collapsed margins only: an inherited pre-wrap would add a line box for the newline between them.
  const gap = second.getBoundingClientRect().top - first.getBoundingClientRect().bottom;
  const margin = Math.max(
    parseFloat(getComputedStyle(first).marginBottom),
    parseFloat(getComputedStyle(second).marginTop)
  );
  expect(Math.abs(gap - margin)).toBeLessThan(1);
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
}

export const InsidePreWrapHost: Story = {
  args: { content: HOST_WHITESPACE_DOC },
  decorators: [
    () => ({
      template:
        '<div style="white-space: pre-wrap; word-break: break-all; overflow-wrap: anywhere; width: 320px; padding: 12px; border: 1px solid #8884; border-radius: 12px"><story /></div>',
    }),
  ],
  parameters: {
    docs: {
      description: {
        story:
          'A host that sets white-space: pre-wrap and word-break: break-all, as chat bubbles often do. The default typography resets both and wraps only overflowing words on its root, so neither leaks into the rendered Markdown.',
      },
    },
  },
  play: ({ canvasElement }) => expectHostWhitespaceIgnored(canvasElement),
};

const FLEX_BUBBLE_DOC = [
  'A bubble that is a `flex: 1` item without `min-width: 0`, as many chat rows are.',
  '',
  'https://example.com/' + 'unbrokenpathsegment'.repeat(12),
  '',
  'Inline `' + 'very_long_identifier_name_'.repeat(4) + '` code.',
].join('\n');

async function expectFlexBubbleContained(canvasElement: HTMLElement) {
  const row = canvasElement.querySelector<HTMLElement>('[data-chat-row]')!;
  await waitFor(() => expect(row.querySelectorAll('.aimd-typography-root p')).toHaveLength(3));
  // overflow-wrap: anywhere lowers min-content width, so no single token can widen the row.
  expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
}

export const InsideFlexBubble: Story = {
  args: { content: FLEX_BUBBLE_DOC },
  decorators: [
    () => ({
      template:
        '<div data-chat-row style="display: flex; gap: 8px; width: 320px"><div style="flex: none; width: 32px; height: 32px; border-radius: 16px; background: #8884"></div><div style="flex: 1; padding: 12px; border: 1px solid #8884; border-radius: 12px"><story /></div></div>',
    }),
  ],
  parameters: {
    docs: {
      description: {
        story:
          'A chat row of avatar and bubble, where the bubble is a flex: 1 item without min-width: 0. A long URL or inline-code identifier still wraps inside the bubble instead of stretching the whole row.',
      },
    },
  },
  play: ({ canvasElement }) => expectFlexBubbleContained(canvasElement),
};
