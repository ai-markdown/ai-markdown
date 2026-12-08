import type { AIMarkdownThemeInfo } from '../types';

export function themeAttributes({ colorScheme, variant, fontSize }: AIMarkdownThemeInfo) {
  return {
    'data-aimd-color-scheme': colorScheme,
    'data-aimd-variant': variant,
    style: { '--aimd-font-size-root': fontSize },
  };
}
