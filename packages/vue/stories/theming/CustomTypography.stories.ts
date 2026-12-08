import { ThemedMarkdown } from '../_shared/themed';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { defineComponent, h } from 'vue';
import { expect } from 'storybook/test';
import { PROSE_SAMPLE } from '@ai-markdown/storybook-kit/common/fixtures';
import { ComparisonPanel } from '@ai-markdown/storybook-kit/vue/layouts';
import AIMarkdown, { type AIMarkdownTypographyProps } from '../../src';

const Serif = defineComponent(
  (props: AIMarkdownTypographyProps, { slots }) =>
    () =>
      h(
        'article',
        { style: { fontFamily: 'Georgia, serif', fontSize: props.fontSize, lineHeight: 1.7, maxWidth: '38em' } },
        slots.default?.()
      ),
  { props: ['fontSize', 'variant', 'colorScheme'] }
);
const Quotes = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h('div', { class: 'story-quotes' }, [
        h(
          'style',
          '.story-quotes blockquote { font-style: italic; border-inline-start: 4px solid var(--aimd-color-anchor); }'
        ),
        slots.default?.(),
      ]),
});

export default {
  title: 'Customization/Theming/Custom Typography & ExtraStyles',
  component: AIMarkdown,
  tags: ['autodocs'],
  args: { content: PROSE_SAMPLE },
  parameters: {
    docs: {
      description: {
        component:
          'Replace the root with typography, or add a wrapper inside it with extraStyles. Both render the default slot.',
      },
    },
  },
} satisfies Meta<typeof AIMarkdown>;
type Story = StoryObj<typeof AIMarkdown>;
function comparison(extra: boolean): NonNullable<Story['render']> {
  return (args) => ({
    setup: () => () =>
      h(
        'div',
        { class: 'aimd-comparison' },
        [false, true].map((custom) =>
          h(
            ComparisonPanel,
            { label: custom ? (extra ? 'Styled quotes' : 'Custom serif typography') : 'Default typography' },
            {
              default: () =>
                h(ThemedMarkdown, {
                  ...args,
                  typography: custom && !extra ? Serif : undefined,
                  extraStyles: custom && extra ? Quotes : undefined,
                }),
            }
          )
        )
      ),
  });
}
export const CustomTypography: Story = {
  render: comparison(false),
  play: ({ canvasElement }) => {
    expect(canvasElement.querySelector('article')?.style.getPropertyValue('--aimd-font-size-root')).toBe('0.9375rem');
  },
};
export const ExtraStyles: Story = {
  render: comparison(true),
  play: ({ canvasElement }) => {
    expect(canvasElement.querySelector('.aimd-typography-root > .story-quotes blockquote')).not.toBeNull();
  },
};
