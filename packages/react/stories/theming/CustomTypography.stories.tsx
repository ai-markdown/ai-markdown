import React, { memo } from 'react';
import '@ai-markdown/styles/markdown.css';
import AIMarkdown, { type AIMarkdownExtraStylesComponent, type AIMarkdownTypographyProps } from '../../src/index';
import { ThemedAIMarkdown } from '../_shared/ThemedAIMarkdown';
import { SideBySide } from '@ai-markdown/storybook-kit/react/layouts';
import { baseReactMeta, type ReactMeta, type ReactStory } from '../_shared/meta';
import { docsLink } from '@ai-markdown/storybook-kit/common/docsLinks';
import { PROSE_SAMPLE } from '@ai-markdown/storybook-kit/common/fixtures';

/**
 * The two slots that let you replace the library's presentation without
 * touching its rendering.
 */
const meta: ReactMeta = {
  ...baseReactMeta,
  title: 'Customization/Theming/Custom Typography & ExtraStyles',
  tags: ['autodocs'],
  component: AIMarkdown,
  parameters: {
    a11y: { test: 'error' },
    controls: { include: ['content', 'fontSize'] },
    docs: {
      description: {
        component: [
          'Between the renderer and your markdown sit two component slots, and between',
          'them they own everything about how the output looks.',
          '',
          'The default `Typography` wrapper uses `aimd-typography-root` for element rules,',
          'and selects tokens with `data-aimd-variant` and `data-aimd-color-scheme`.',
          'A custom wrapper can use those attributes with its own prose rules. Built-in rich',
          'components read the theme from context and mark their own roots.',
          '',
          '`ExtraStyles` is the inner wrapper, and it is the additive one. The default is a',
          'pass-through; a replacement can inject a `<style>` element, add a class, or wrap',
          'the content, all without disturbing the token root above it.',
          '',
          '```tsx',
          '<AIMarkdown content={md} Typography={SerifTypography} ExtraStyles={FancyQuotes} />',
          '```',
          '',
          'Both props go through the stability firewall as **component identities**, which',
          'is the one rule worth remembering: define them at module scope. An arrow',
          'function written inline in JSX is a new component type on every render, so React',
          'unmounts and remounts the entire document each time — the block-memo cache is',
          'discarded, scroll position is lost, and any state inside your slot resets.',
          'Development builds warn when they catch it.',
          '',
          `See ${docsLink('custom-typography', 'custom typography')} for the full slot contract, and`,
          `${docsLink('design-tokens', 'design tokens')} for the override path that keeps the default root.`,
        ].join('\n'),
      },
    },
  },
};

export default meta;

/**
 * A replacement Typography: serif body, wider measure, no theme attributes.
 *
 * Module scope, `memo`'d, and it forwards `style` — the renderer writes
 * `--aimd-font-size-root` into that object, so dropping it silently breaks the
 * `fontSize` prop for anything downstream that reads the token.
 */
const SerifTypography = memo(({ children, fontSize, style }: AIMarkdownTypographyProps) => (
  <div
    style={{
      fontFamily: 'Iowan Old Style, Palatino, Georgia, serif',
      fontSize,
      lineHeight: 1.7,
      maxWidth: '38em',
      width: '100%',
      ...style,
    }}
  >
    {children}
  </div>
));
SerifTypography.displayName = 'SerifTypography';

/**
 * The same document through the default typography and through a replacement.
 *
 * SerifTypography supplies body styles. Its prose uses the browser defaults
 * for headings, paragraphs and tables because it omits the typography class.
 *
 * `fontSize` keeps working across the swap, because `SerifTypography` applies
 * the prop and spreads the `style` object the renderer hands it.
 */
export const CustomTypography: ReactStory = {
  args: { content: PROSE_SAMPLE },
  render: (args) => (
    <SideBySide
      leftLabel="Default typography"
      rightLabel="Custom serif typography"
      left={<ThemedAIMarkdown content={args.content ?? ''} fontSize={args.fontSize} />}
      right={<ThemedAIMarkdown content={args.content ?? ''} fontSize={args.fontSize} Typography={SerifTypography} />}
    />
  ),
};

/**
 * An additive ExtraStyles: a scoped `<style>` element plus a class on the
 * wrapper, so the selectors cannot leak into the rest of the page.
 *
 * Scoping is the whole design of this slot. The style element is rendered
 * inside the wrapper, but CSS has no notion of "inside" — every selector here
 * is prefixed with the wrapper's class, and that prefix is the only thing
 * keeping `blockquote` from restyling every blockquote in the application.
 */
const FANCY_QUOTE_CSS = `
.aimd-story-fancy blockquote {
  border-left: 3px solid var(--aimd-color-anchor, #4c6ef5);
  background: color-mix(in srgb, var(--aimd-color-anchor, #4c6ef5) 8%, transparent);
  border-radius: 0 6px 6px 0;
  font-style: italic;
  margin-inline: 0;
  padding: 8px 16px;
}
.aimd-story-fancy blockquote p:last-child {
  margin-bottom: 0;
}
`;

const FancyQuotes: AIMarkdownExtraStylesComponent = ({ children }) => (
  <div className="aimd-story-fancy">
    <style>{FANCY_QUOTE_CSS}</style>
    {children}
  </div>
);

/**
 * Additive, not replacing: the right panel keeps the default typography root
 * and everything the token variant gives it, and only the blockquote changes.
 *
 * Note what the injected CSS is allowed to do. `var(--aimd-color-anchor)` works
 * because the token root is still above this wrapper — the slot sits inside it,
 * so the tokens are in scope and the override tracks the color scheme for free.
 * Flip the toolbar and the quote's accent follows.
 *
 * This is the slot to reach for when you want to restyle a handful of elements.
 * It composes with token overrides rather than competing with them, and it
 * cannot accidentally strip a default the way replacing `Typography` does.
 */
export const ExtraStyles: ReactStory = {
  args: { content: PROSE_SAMPLE },
  render: (args) => (
    <SideBySide
      leftLabel="default ExtraStyles — pass-through"
      rightLabel="ExtraStyles={FancyQuotes} — scoped CSS, tokens intact"
      left={<ThemedAIMarkdown content={args.content ?? ''} fontSize={args.fontSize} />}
      right={<ThemedAIMarkdown content={args.content ?? ''} fontSize={args.fontSize} ExtraStyles={FancyQuotes} />}
    />
  ),
};
