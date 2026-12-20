import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import { expect, waitFor } from 'storybook/test';
import AIMarkdown from '../../src/index';
import { WithScheme } from '@ai-markdown/storybook-kit/react/colorScheme';
import { baseReactMeta, type ReactMeta, type ReactStory } from '../_shared/meta';
import { docsLink } from '@ai-markdown/storybook-kit/common/docsLinks';
import { StreamingReplay, ThemedReplayButton } from '@ai-markdown/storybook-kit/react/streaming';
import { MATH_DOC, MATH_PREVIEW_DOC } from '@ai-markdown/storybook-kit/common/fixtures';
import { getStreamingTheme } from '@ai-markdown/storybook-kit/react/theme';

/**
 * TeX math, inline and in display blocks, typeset by KaTeX.
 */
const meta: ReactMeta = {
  ...baseReactMeta,
  title: 'Basics/Math',
  tags: ['autodocs'],
  component: AIMarkdown,
  parameters: {
    a11y: { test: 'error' },
    controls: { include: ['content', 'math'] },
    docs: {
      description: {
        component: [
          'Math and mhchem are enabled by default. Place each `$$` delimiter on its own line for a display block. `$…$`',
          'produces an inline formula; both are typeset by KaTeX, which emits MathML',
          'for assistive technology alongside the visual markup.',
          '',
          'One integration requirement: **your application must load the KaTeX',
          "stylesheet** (`import 'katex/dist/katex.min.css'`). Without it the formulas",
          'still render, but as a column of unpositioned glyphs. These stories import',
          'it at the top of the file, which is exactly what a consuming app does.',
          '',
          'The single-dollar form is worth a note. The parser is configured with',
          '`singleDollarTextMath: false`, so a lone `$` in prose stays a currency sign;',
          'a content preprocessor rewrites genuine `$…$` spans into the double-dollar',
          `form before parsing. See ${docsLink('content-preprocessors', 'content preprocessors')}`,
          'for how that stage works and how to add your own.',
        ].join('\n'),
      },
    },
  },
};

export default meta;

/**
 * Inline formulas flowing with the prose, then display blocks: a definite
 * integral, an `aligned` environment, a matrix, and an infinite sum. The
 * display forms are where a missing KaTeX stylesheet shows up first — if the
 * matrix looks like a vertical list of numbers, the CSS never loaded.
 */
export const InlineAndBlock: ReactStory = {
  args: {
    content: MATH_DOC,
  },
};

/**
 * Stream the document character by character. A fraction can show the
 * numerator while the denominator is still arriving. The real closing
 * delimiter restores the final presentation and MathML. Press **Restart**
 * to repeat the same delivery pattern.
 */
export const StreamingMath: ReactStory = {
  args: {
    content: MATH_DOC,
  },
  parameters: {
    a11y: { test: 'error' },
    controls: { include: ['content', 'math'] },
  },
  render: (args) => (
    <WithScheme>
      {(colorScheme) => (
        <StreamingReplay
          text={args.content ?? ''}
          style={{ color: getStreamingTheme(colorScheme).text }}
          renderButton={(streaming, restart) => <ThemedReplayButton streaming={streaming} onRestart={restart} />}
        >
          {(content, streaming) => (
            <AIMarkdown {...args} content={content} streaming={streaming} colorScheme={colorScheme} />
          )}
        </StreamingReplay>
      )}
    </WithScheme>
  ),
};

/** Five complete formulas and a fraction paused mid-stream. Toggle
 * `math` to compare the same input under ordinary Markdown rules. */
export const MathAndChemistry: ReactStory = {
  args: { content: MATH_PREVIEW_DOC, math: true, streaming: true },
  play: async ({ canvasElement, args }) => {
    if (args.content !== MATH_PREVIEW_DOC) return;
    await waitFor(() => {
      expect(canvasElement.querySelectorAll('.katex-html')).toHaveLength(args.math ? (args.streaming ? 6 : 5) : 0);
      expect(canvasElement.querySelectorAll('.katex-mathml')).toHaveLength(args.math ? 5 : 0);
    });
  },
};
