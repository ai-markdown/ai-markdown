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

import { memo } from 'react';
import { themeAttributes } from '../../themeAttributes';
import type { AIMarkdownTypographyProps } from '../../defs';

const DefaultTypography = memo(({ children, ref, style, ...theme }: AIMarkdownTypographyProps) => {
  const attributes = themeAttributes(theme);
  return (
    <div
      ref={ref}
      className="aimd-typography-root"
      {...attributes}
      style={{ width: '100%', fontSize: theme.fontSize, ...attributes.style, ...style }}
    >
      {children}
    </div>
  );
});

DefaultTypography.displayName = 'DefaultTypography';

export default DefaultTypography;
