import { defineComponent, h } from 'vue';
import { themeAttributes } from './themeAttributes';
import type { AIMarkdownTypographyProps } from './types';

export const DefaultTypography = defineComponent(
  (props: AIMarkdownTypographyProps, { slots }) =>
    () => {
      const attributes = themeAttributes(props);
      return h(
        'div',
        {
          class: 'aimd-typography-root',
          ...attributes,
          style: { width: '100%', fontSize: props.fontSize, ...attributes.style },
        },
        slots.default?.()
      );
    },
  { name: 'DefaultTypography', props: ['fontSize', 'variant', 'colorScheme'] }
);
