import { defineComponent, h } from 'vue';
import type { AIMarkdownTypographyProps } from './types';

export const DefaultTypography = defineComponent(
  (props: AIMarkdownTypographyProps, { slots }) =>
    () =>
      h(
        'div',
        {
          class: 'aimd-typography-root',
          'data-aimd-variant': props.variant,
          'data-aimd-color-scheme': props.colorScheme,
          style: { width: '100%', fontSize: props.fontSize },
        },
        slots.default?.()
      ),
  { name: 'DefaultTypography', props: ['fontSize', 'variant', 'colorScheme'] }
);
