import { inject, h, type FunctionalComponent } from 'vue';
import { catalogScheme } from '@ai-markdown/storybook-kit/vue/colorScheme';
import AIMarkdown, { AIMarkdownSmoothStream, type AIMarkdownProps, type SmoothStreamPacing } from '../../src';

export const ThemedMarkdown: FunctionalComponent<AIMarkdownProps> = (props, { slots }) => {
  const scheme = inject(catalogScheme);
  return h(AIMarkdown, { ...props, colorScheme: props.colorScheme ?? scheme?.() }, slots);
};
ThemedMarkdown.inheritAttrs = false;

export const ThemedSmoothStream: FunctionalComponent<
  AIMarkdownProps & { smoothPacing?: SmoothStreamPacing | undefined }
> = (props, { slots }) => {
  const scheme = inject(catalogScheme);
  return h(AIMarkdownSmoothStream, { ...props, colorScheme: props.colorScheme ?? scheme?.() }, slots);
};
ThemedSmoothStream.inheritAttrs = false;
