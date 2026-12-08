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

/**
 * The pill drawn for an image whose URL never finished: "Generating…" while
 * the message streams, the load failure once it has ended.
 *
 * @param status - From `unfinishedImageStatus(streaming)`.
 */
export function generatingImage(
  alt: string,
  status: 'generating' | 'error',
  labels: ImageLabels = defaultImageLabels,
  icon?: VNodeChild,
  /** Theme markers, when the chip is a themed root of its own. */
  attributes?: Record<string, unknown>
) {
  const label = imageStatusText(status, labels, alt);
  return h(
    'span',
    {
      class: 'aimd-image-generating',
      'data-status': status,
      // An image tail hides the streaming cursor; so does its placeholder.
      [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry,
      role: status === 'error' ? 'alert' : 'status',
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
          imageIconPaths[imageStatusIcon(status)].map((d) => h('path', { d }))
        ),
      label,
    ]
  );
}
