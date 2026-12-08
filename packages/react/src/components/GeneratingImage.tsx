import type { CSSProperties, ReactNode } from 'react';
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
export function GeneratingImage({
  alt,
  labels = defaultImageLabels,
  icon,
  ...attributes
}: {
  alt?: string | undefined;
  labels?: ImageLabels;
  icon?: ReactNode;
  /** Theme markers, when the chip is a themed root of its own. */
  style?: CSSProperties;
  [marker: `data-${string}`]: string;
}) {
  const label = imageStatusText('generating', labels, alt);
  return (
    // An image tail hides the streaming cursor; so does its placeholder.
    <span
      className="aimd-image-generating"
      data-status="generating"
      {...{ [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry }}
      role="status"
      title={alt || label}
      {...attributes}
    >
      {icon ?? (
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          {imageIconPaths[imageStatusIcon('generating')].map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      )}
      {label}
    </span>
  );
}
