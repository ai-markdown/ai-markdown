import { h, type VNodeChild } from 'vue';
import { GENERATING_IMAGE_STATUS } from '@ai-markdown/engine';
import { defaultImageLabels, imageIconPaths, imageStatusIcon, imageStatusText } from '@ai-markdown/core/components';

export function generatingImage(
  alt: string,
  label = imageStatusText(GENERATING_IMAGE_STATUS, defaultImageLabels),
  icon?: VNodeChild
) {
  return h(
    'span',
    { class: 'aimd-image-generating', 'data-status': GENERATING_IMAGE_STATUS, role: 'status', title: alt || label },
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
          imageIconPaths[imageStatusIcon(GENERATING_IMAGE_STATUS)].map((d) => h('path', { d }))
        ),
      label,
    ]
  );
}
