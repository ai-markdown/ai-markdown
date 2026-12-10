import { ThemedMarkdown } from '../_shared/themed';
import { h, defineComponent, onMounted, onUnmounted, ref } from 'vue';
import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, within } from 'storybook/test';
import { AIMarkdown, createRemendPreprocessor } from '@ai-markdown/vue';
import {
  COMPLETED_IMAGE,
  GENERATING_IMAGE,
  INLINE_GENERATING_IMAGE,
} from '@ai-markdown/storybook-kit/common/richComponents';
import {
  checkCompletedImage,
  checkGeneratingChip,
  checkImageReplay,
} from '@ai-markdown/storybook-kit/common/generatingImageChecks';

const preprocessors = [createRemendPreprocessor()];
const meta: Meta<typeof AIMarkdown> = {
  title: 'Streaming/Streaming Images',
  component: AIMarkdown,
  tags: ['autodocs'],
  args: { content: GENERATING_IMAGE, contentPreprocessors: preprocessors, streaming: true },
  render: (args) => ({ setup: () => () => h(ThemedMarkdown, args) }),
};
export default meta;
type Story = StoryObj<typeof AIMarkdown>;

export const DefaultChip: Story = {
  render: (args) => ({
    setup: () => () => [h(ThemedMarkdown, args), h(ThemedMarkdown, { ...args, content: INLINE_GENERATING_IMAGE })],
  }),
  play: ({ canvasElement }) => checkGeneratingChip(canvasElement, 'Generating…', 2),
};

export const StreamReplay: Story = {
  render: () => ({
    setup() {
      const content = ref(GENERATING_IMAGE);
      let timer: ReturnType<typeof setTimeout>;
      const replay = () => {
        clearTimeout(timer);
        content.value = GENERATING_IMAGE;
        timer = setTimeout(() => {
          content.value = COMPLETED_IMAGE;
        }, 1500);
      };
      onMounted(replay);
      onUnmounted(() => clearTimeout(timer));
      return () => [
        h('button', { onClick: replay }, 'Replay stream'),
        h(ThemedMarkdown, {
          content: content.value,
          streaming: content.value !== COMPLETED_IMAGE,
          contentPreprocessors: preprocessors,
        }),
      ];
    },
  }),
  parameters: { chromatic: { disableSnapshot: true } },
  play: checkImageReplay,
};

const Image = defineComponent({
  inheritAttrs: false,
  setup:
    (_, { attrs }) =>
    () =>
      attrs['data-status'] === 'generating'
        ? h(
            'span',
            {
              role: 'status',
              style: { display: 'inline-block', border: '1px dashed currentColor', padding: '0.4em 0.8em' },
            },
            'AI 正在画图'
          )
        : h('img', attrs),
});
export const CustomImage: Story = {
  args: { customComponents: { img: Image } },
  play: ({ canvasElement }) => {
    expect(within(canvasElement).getByRole('status')).toHaveTextContent('AI 正在画图');
    expect(canvasElement.querySelector('img')).toBeNull();
  },
};
export const CustomImageComplete: Story = {
  args: { customComponents: { img: Image }, content: COMPLETED_IMAGE, streaming: false },
  play: ({ canvasElement }) => checkCompletedImage(canvasElement),
};
