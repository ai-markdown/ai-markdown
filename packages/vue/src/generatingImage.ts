import { h, type VNodeChild } from 'vue';
import {
  CURSOR_ENTRY_ATTRIBUTE,
  defaultImageLabels,
  imageIconPaths,
  imageStatusIcon,
  imageStatusText,
  type CursorEntry,
  type ImageLabels,
} from '@ai-markdown/core/components';

/** The pill drawn, while its message streams, for an image whose URL has not finished. */
export function generatingImage(
  alt: string,
  labels: ImageLabels = defaultImageLabels,
  icon?: VNodeChild,
  /** Theme markers, when the chip is a themed root of its own. */
  attributes?: Record<string, unknown>
) {
  const label = imageStatusText('generating', labels, alt);
  return h(
    'span',
    {
      class: 'aimd-image-generating',
      'data-status': 'generating',
      // An image tail hides the streaming cursor; so does its placeholder.
      [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry,
      role: 'status',
      title: alt || label,
      ...attributes,
    },
    [
      icon ??
        h(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: 16,
            height: 16,
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'aria-hidden': 'true',
            focusable: 'false',
          },
          imageIconPaths[imageStatusIcon('generating')].map((d) => h('path', { d }))
        ),
      label,
    ]
  );
}
