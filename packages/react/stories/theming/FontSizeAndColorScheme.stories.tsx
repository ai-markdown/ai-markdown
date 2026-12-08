import { expect, within } from 'storybook/test';
import '@ai-markdown/styles/markdown.css';
import AIMarkdown from '../../src/index';
import { PAGE_PALETTE } from '@ai-markdown/storybook-kit/react/colorScheme';
import { ThemedAIMarkdown } from '../_shared/ThemedAIMarkdown';
import { Labeled, SideBySide } from '@ai-markdown/storybook-kit/react/layouts';
import { baseReactMeta, type ReactMeta, type ReactStory } from '../_shared/meta';
import { docsLink } from '@ai-markdown/storybook-kit/common/docsLinks';
import { PROSE_SAMPLE } from '@ai-markdown/storybook-kit/common/fixtures';

/**
 * The two props that retheme the component without a stylesheet, and the
 * variant slot beside them.
 */
const meta: ReactMeta = {
  ...baseReactMeta,
  title: 'Customization/Theming/Font Size & Color Scheme',
  tags: ['autodocs'],
  component: AIMarkdown,
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component: [
          '`fontSize` accepts any CSS length (a bare number is read as pixels) and is',
          'written straight onto the typography root as `--aimd-font-size-root`. Because',
          'the shared scale defines every spacing, heading, and body size as a',
          'multiple of that anchor, one prop rescales the entire document rather than',
          'just its body text.',
          '',
          '`colorScheme` accepts a scheme name. The package includes light and dark.',
          'For a custom scheme, declare its colors on the matching `data-aimd-color-scheme` attribute.',
          '',
          `Related: ${docsLink('design-tokens', 'design tokens')} for the properties both`,
          `props drive, and ${docsLink('custom-typography', 'custom typography')} for`,
          'replacing the wrapper outright.',
        ].join('\n'),
      },
    },
  },
};

export default meta;

/**
 * The same document at three sizes. Only `fontSize` differs between the
 * panels — the heading scale, the vertical rhythm, the code-span size, and
 * the blockquote inset all follow from it, because the shared scale holds
 * no absolute lengths.
 *
 * The middle panel passes nothing, so it shows the built-in default of
 * `0.9375rem`.
 */
export const FontSizes: ReactStory = {
  parameters: {
    controls: { include: ['content'] },
  },
  args: {
    content: PROSE_SAMPLE,
  },
  render: (args) => (
    <div style={{ display: 'grid', gap: 32 }}>
      <Labeled label='fontSize="14px"'>
        <ThemedAIMarkdown content={args.content ?? ''} fontSize="14px" />
      </Labeled>
      <Labeled label="fontSize not passed — the 0.9375rem default">
        <ThemedAIMarkdown content={args.content ?? ''} />
      </Labeled>
      <Labeled label='fontSize="1.125rem"'>
        <ThemedAIMarkdown content={args.content ?? ''} fontSize="1.125rem" />
      </Labeled>
    </div>
  ),
};

/**
 * Both schemes at once, each panel painted with the page background its scheme
 * expects. Like NestedColorSchemes below, this story deliberately ignores the
 * theme toolbar: the panels pass `colorScheme` as a literal, so switching the
 * toolbar changes the chrome around them and leaves the two renders alone.
 *
 * That difference is the thing worth understanding. Most other stories wire
 * the prop to the toolbar through a React context, which is how a real
 * application behaves — the app owns the decision (from a user setting, from
 * `prefers-color-scheme`, from whatever else) and passes the answer down. The
 * component itself never reads the media query, so nothing here changes on its
 * own.
 *
 * Note also that the scheme controls colours only. The two panels use
 * identical spacing and identical type sizes.
 */
export const ColorSchemes: ReactStory = {
  parameters: {
    controls: { include: ['content'] },
  },
  args: {
    content: PROSE_SAMPLE,
  },
  render: (args) => {
    const panel = { borderRadius: 6, padding: 16 };
    return (
      <SideBySide
        leftLabel='colorScheme="light"'
        rightLabel='colorScheme="dark"'
        left={
          <div style={{ ...panel, background: '#ffffff', color: PAGE_PALETTE.light.text }}>
            <AIMarkdown content={args.content ?? ''} colorScheme="light" />
          </div>
        }
        right={
          <div style={{ ...panel, background: PAGE_PALETTE.dark.background, color: PAGE_PALETTE.dark.text }}>
            <AIMarkdown content={args.content ?? ''} colorScheme="dark" />
          </div>
        }
      />
    );
  },
};

/**
 * `variant` names the typography variant. The control lists exactly one
 * option, because `default` is the only variant the package ships — the
 * select is here so the prop is visible, not to suggest there is a second
 * theme to switch to.
 *
 * The renderer writes the value to `data-aimd-variant` on each themed root.
 * Override individual size tokens under `[data-aimd-variant="mine"]` for `variant="mine"`.
 *
 * Replacing the wrapper element rather than its tokens is a different job —
 * that is the `Typography` prop, covered in the custom typography guide.
 */
export const Variant: ReactStory = {
  args: {
    content: PROSE_SAMPLE,
    variant: 'default',
  },
  argTypes: {
    variant: {
      control: 'select',
      options: ['default'],
      description:
        'Typography variant name. Every name gets the shared size scale; `@ai-markdown/styles` defines no other variant.',
    },
  },
  parameters: {
    controls: { include: ['content', 'variant'] },
  },
};

const LightCard = () => (
  <div style={{ color: 'black', background: 'white' }}>
    <AIMarkdown colorScheme="light" content="Body inside the light card." />
  </div>
);
export const NestedColorSchemes: ReactStory = {
  render: () => (
    <div style={{ color: 'white', background: '#161b22' }}>
      <AIMarkdown colorScheme="dark" content={'> Card'} customComponents={{ blockquote: LightCard }} />
      <AIMarkdown colorScheme="light" content="Inline `code on a dark host`." />
    </div>
  ),
  play: ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const darkRoot = canvasElement.querySelector('[data-aimd-color-scheme="dark"]')!;
    expect(getComputedStyle(darkRoot).color).toBe('rgb(201, 209, 217)');
    expect(getComputedStyle(canvas.getByText('Body inside the light card.')).color).toBe('rgb(0, 0, 0)');
    const code = canvas.getByText('code on a dark host');
    expect(getComputedStyle(code.parentElement!).color).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(code).color).toBe('rgb(31, 35, 40)');
  },
};
