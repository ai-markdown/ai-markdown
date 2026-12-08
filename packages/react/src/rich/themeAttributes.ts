import type { CSSProperties } from 'react';
import type { AIMarkdownThemeInfo } from '@ai-markdown/react';

export function themeAttributes({ colorScheme, variant, fontSize }: AIMarkdownThemeInfo) {
  return {
    'data-aimd-color-scheme': colorScheme,
    'data-aimd-variant': variant,
    style: { '--aimd-font-size-root': fontSize } as CSSProperties,
  };
}
