import { ThemedMarkdown } from '../_shared/themed';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { h } from 'vue';
import { expect } from 'storybook/test';
import { PROSE_SAMPLE } from '@ai-markdown/storybook-kit/common/fixtures';
import { ComparisonPanel } from '@ai-markdown/storybook-kit/vue/layouts';
import AIMarkdown from '../../src';

export default {
  title: 'Customization/Theming/Font Size & Color Scheme',
  component: AIMarkdown,
  tags: ['autodocs'],
  args: { content: PROSE_SAMPLE },
  parameters: {
    docs: {
      description: {
        component:
          'Compare the same Markdown at different font sizes and color schemes. The application supplies the background for each scheme.',
      },
    },
  },
} satisfies Meta<typeof AIMarkdown>;
type Story = StoryObj<typeof AIMarkdown>;

export const FontSizes: Story = {
  render: (args) => ({
    setup: () => () =>
      h(
        'div',
        [14, undefined, '1.125rem'].map((fontSize) =>
          h(
            ComparisonPanel,
            { label: fontSize === undefined ? 'Default (0.9375rem)' : String(fontSize) },
            {
              default: () => h(ThemedMarkdown, { content: args.content, fontSize }),
            }
          )
        )
      ),
  }),
  play: ({ canvasElement }) => {
    expect(
      Array.from(canvasElement.querySelectorAll<HTMLElement>('.aimd-typography-root'), (el) => el.style.fontSize)
    ).toEqual(['14px', '0.9375rem', '1.125rem']);
  },
};

export const ColorSchemes: Story = {
  render: (args) => ({
    setup: () => () =>
      h(
        'div',
        { class: 'aimd-comparison' },
        ['light', 'dark'].map((colorScheme) =>
          h(
            ComparisonPanel,
            { label: colorScheme },
            {
              default: () =>
                h(ThemedMarkdown, {
                  content: args.content,
                  colorScheme,
                  style: {
                    padding: '1rem',
                    background: colorScheme === 'dark' ? '#161b22' : 'white',
                    color: colorScheme === 'dark' ? '#c9d1d9' : '#1f2328',
                  },
                }),
            }
          )
        )
      ),
  }),
};

export const Variant: Story = {
  args: { variant: 'default' },
  argTypes: {
    variant: { control: 'text', description: 'Select tokens with the matching data-aimd-variant attribute.' },
  },
  render: (args) => ({ setup: () => () => h(ThemedMarkdown, { ...args }) }),
};

export const NestedColorSchemes: Story = {
  args: { content: 'Outer `dark code`.\n\n> Inner card' },
  render: (args) => ({
    setup: () => () =>
      h(
        ThemedMarkdown,
        { content: args.content, colorScheme: 'dark', style: { background: '#161b22', padding: '1rem' } },
        {
          blockquote: () =>
            h(ThemedMarkdown, {
              content: 'Body inside the **light** card.',
              colorScheme: 'light',
              style: { background: 'white', color: '#1f2328', padding: '1rem' },
            }),
        }
      ),
  }),
};
