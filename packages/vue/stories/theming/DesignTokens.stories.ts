import { ThemedMarkdown } from '../_shared/themed';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import { h, ref, inject, watchPostEffect } from 'vue';
import { catalogScheme } from '@ai-markdown/storybook-kit/vue/colorScheme';
import { ComparisonPanel } from '@ai-markdown/storybook-kit/vue/layouts';
import { brandDeclarations, HEADLINE_TOKENS, type BrandArgs } from '@ai-markdown/storybook-kit/common/designTokens';

import { GFM_BASICS } from '@ai-markdown/storybook-kit/common/fixtures';
import AIMarkdown from '../../src';

export default {
  title: 'Customization/Theming/Design Tokens',
  component: AIMarkdown,
  tags: ['autodocs'],
  args: { content: GFM_BASICS },
  parameters: {
    docs: {
      description: {
        component:
          'Override the shared CSS variables on a themed root. The default variant derives its heading and spacing scale from the instance font size.',
      },
    },
  },
} satisfies Meta<typeof AIMarkdown>;
type Story = StoryObj<typeof AIMarkdown>;

export const Defaults: Story = {
  render: (args) => ({
    setup() {
      const sample = ref<HTMLElement>();
      const values = ref<string[]>([]);
      const scheme = inject(catalogScheme);
      watchPostEffect(() => {
        // Read after Vue applies a toolbar or font-size change to the root.
        scheme?.();
        void args.fontSize;
        const root = sample.value?.firstElementChild;
        if (root) {
          const style = getComputedStyle(root);
          values.value = HEADLINE_TOKENS.map((name) => style.getPropertyValue(name).trim());
        }
      });
      return () =>
        h('div', [
          h('div', { ref: sample }, [h(ThemedMarkdown, { content: args.content, fontSize: args.fontSize })]),
          h(
            'dl',
            HEADLINE_TOKENS.flatMap((name, i) => [h('dt', name), h('dd', values.value[i])])
          ),
        ]);
    },
  }),
  parameters: { controls: { include: ['content', 'fontSize'] } },
  play: ({ canvasElement }) => {
    const root = canvasElement.querySelector('.aimd-typography-root')!;
    expect(canvasElement.querySelector('dd')).toHaveTextContent(
      getComputedStyle(root).getPropertyValue('--aimd-font-size-root').trim()
    );
  },
};

export const BrandOverride: StoryObj<BrandArgs & { content: string }> = {
  args: {
    content: GFM_BASICS,
    anchorColor: '#c2255c',
    borderColor: '#f3a8c4',
    codeBackground: '#fff0f6',
    blockquoteBackground: '#fff0f6',
    headingScale: 'calc(var(--aimd-font-size-root) * 2.75)',
    cornerRadius: '0.5rem',
  },
  argTypes: {
    anchorColor: { control: 'color' },
    borderColor: { control: 'color' },
    codeBackground: { control: 'color' },
    blockquoteBackground: { control: 'color' },
    headingScale: { control: 'text' },
    cornerRadius: { control: 'text' },
  },
  render: (args) => ({
    setup: () => () =>
      h('div', { class: 'aimd-comparison' }, [
        h('style', `.brand-example[data-aimd-variant="default"] { ${brandDeclarations(args)} }`),
        h(
          ComparisonPanel,
          { label: 'Default tokens' },
          { default: () => h(ThemedMarkdown, { content: args.content }) }
        ),
        h(
          ComparisonPanel,
          { label: 'Six tokens overridden' },
          { default: () => h(ThemedMarkdown, { content: args.content, class: 'brand-example' }) }
        ),
      ]),
  }),
  play: ({ canvasElement, args }) => {
    expect(
      getComputedStyle(canvasElement.querySelector('.brand-example')!).getPropertyValue('--aimd-radius-sm').trim()
    ).toBe(args.cornerRadius);
  },
};
