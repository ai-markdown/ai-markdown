/**
 * Default typography wrapper component.
 *
 * Renders a `<div>` container that sets theme attributes for the active
 * variant and color scheme, and sets the root font-size as an inline style.
 * The corresponding CSS custom properties are defined in
 * `@ai-markdown/styles/tokens.css`.
 *
 * Consumers can replace this with a custom {@link AIMarkdownTypographyComponent}
 * via the `Typography` prop on `<AIMarkdown>`.
 *
 * @module components/typography/Default
 */

import { memo, useMemo } from 'react';
import { useAIMarkdownTheme } from '../../context';
import type { AIMarkdownTypographyProps } from '../../defs';

const DefaultTypography = memo(({ children, style }: AIMarkdownTypographyProps) => {
  const { fontSize, variant, colorScheme } = useAIMarkdownTheme();
  const mergedStyle = useMemo(() => ({ width: '100%' as const, fontSize, ...style }), [fontSize, style]);
  return (
    <div
      className="aimd-typography-root"
      data-aimd-variant={variant}
      data-aimd-color-scheme={colorScheme}
      style={mergedStyle}
    >
      {children}
    </div>
  );
});

DefaultTypography.displayName = 'DefaultTypography';

export default DefaultTypography;
