import type { ReactNode } from 'react';
import { GENERATING_IMAGE_STATUS } from '@ai-markdown/engine';
import {
  CURSOR_ENTRY_ATTRIBUTE,
  defaultImageLabels,
  imageIconPaths,
  imageStatusIcon,
  imageStatusText,
  type CursorEntry,
} from '@ai-markdown/core/components';

export function GeneratingImage({
  alt,
  label = imageStatusText(GENERATING_IMAGE_STATUS, defaultImageLabels),
  icon,
}: {
  alt?: string | undefined;
  label?: string;
  icon?: ReactNode;
}) {
  return (
    // An image tail hides the streaming cursor; so does its placeholder.
    <span
      className="aimd-image-generating"
      data-status={GENERATING_IMAGE_STATUS}
      {...{ [CURSOR_ENTRY_ATTRIBUTE]: 'deny' satisfies CursorEntry }}
      role="status"
      title={alt || label}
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
          {imageIconPaths[imageStatusIcon(GENERATING_IMAGE_STATUS)].map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
      )}
      {label}
    </span>
  );
}
