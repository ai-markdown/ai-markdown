import '@ai-markdown/styles/markdown.css';
import AIMarkdown from '../../src/index';
import { baseReactMeta, type ReactMeta, type ReactStory } from '../_shared/meta';
import { docsLink } from '@ai-markdown/storybook-kit/common/docsLinks';
import { GFM_BASICS, TABLES_DOC, TASK_LIST_DOC } from '@ai-markdown/storybook-kit/common/fixtures';
import { checkTableAlignment } from '@ai-markdown/storybook-kit/common/tableChecks';
import { expect, waitFor } from 'storybook/test';

/**
 * The GFM baseline every other feature builds on.
 */
const meta: ReactMeta = {
  ...baseReactMeta,
  title: 'Basics/Markdown Basics',
  tags: ['autodocs'],
  component: AIMarkdown,
  parameters: {
    a11y: { test: 'error' },
    controls: { include: ['content'] },
    docs: {
      description: {
        component: [
          'Everything GitHub Flavored Markdown covers, rendered with no configuration:',
          'headings, emphasis, ordered and unordered lists, task items, tables with',
          'per-column alignment, blockquotes, autolinks, strikethrough, inline code,',
          'fenced code, and thematic breaks.',
          '',
          'Code fences are emitted as `<pre><code class="language-…">` and left',
          'unhighlighted — the React renderer ships no tokenizer, so the class name is',
          'the hook your own highlighter (or the Mantine package, which substitutes a',
          'highlighting code block) attaches to. See',
          `${docsLink('architecture', 'the architecture guide')} for the full pipeline.`,
        ].join('\n'),
      },
    },
  },
};

export default meta;

/**
 * One short document touching every syntax a reader expects to work before
 * they look at anything else. Paste your own markdown into the `content`
 * control to render it here.
 */
export const Overview: ReactStory = {
  args: {
    content: GFM_BASICS,
  },
};

/**
 * The delimiter row under the header decides each column's alignment: a
 * leading colon means left, colons on both ends mean center, a trailing colon
 * means right, and a bare run of dashes leaves the column at its default. The
 * alignment lands as an inline `text-align` on every cell of the column, so it
 * survives whatever stylesheet the host application applies.
 *
 * Cells carry inline formatting, but not block content — a fenced code block
 * cannot live inside a table cell.
 */
export const Tables: ReactStory = {
  args: {
    content: TABLES_DOC,
  },
  play: ({ canvasElement }) => checkTableAlignment(canvasElement),
};

/**
 * Task list items render as checkboxes, checked from the `[x]` in the source
 * and always `disabled`: the markdown is describing state, not offering an
 * input. Task items nest, and they mix freely with ordinary list items in the
 * same list.
 *
 * Each checkbox takes its accessible name from its own item text, excluding
 * nested task items.
 */
export const TaskLists: ReactStory = {
  args: {
    content: TASK_LIST_DOC,
  },
};

const HOST_WHITESPACE_DOC = [
  'A chat bubble that sets `white-space: pre-wrap` and `word-break: break-all` for plain-text messages.',
  '',
  'The newlines between rendered blocks must not become blank lines.',
  '',
  // No hyphens or slashes after the host: nothing but overflow-wrap can break it.
  'https://example.com/' + 'unbrokenpathsegment'.repeat(12),
].join('\n');

async function expectHostWhitespaceIgnored(canvasElement: HTMLElement) {
  const root = await waitFor(() => {
    const element = canvasElement.querySelector<HTMLElement>('.aimd-typography-root');
    expect(element?.querySelectorAll('p')).toHaveLength(3);
    return element!;
  });
  const style = getComputedStyle(root);
  expect([style.whiteSpace, style.wordBreak, style.overflowWrap]).toEqual(['normal', 'normal', 'anywhere']);
  const [first, second] = Array.from(root.querySelectorAll('p'));
  // Collapsed margins only: an inherited pre-wrap would add a line box for the newline between them.
  const gap = second.getBoundingClientRect().top - first.getBoundingClientRect().bottom;
  const margin = Math.max(
    parseFloat(getComputedStyle(first).marginBottom),
    parseFloat(getComputedStyle(second).marginTop)
  );
  expect(Math.abs(gap - margin)).toBeLessThan(1);
  expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth);
}

/**
 * Hosts often render plain-text messages with `white-space: pre-wrap` and
 * `word-break: break-all`. The default typography resets both on its root and
 * wraps only words that overflow, so neither leaks into the rendered markdown.
 */
export const InsidePreWrapHost: ReactStory = {
  args: { content: HOST_WHITESPACE_DOC },
  decorators: [
    (Story) => (
      <div
        style={{
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          overflowWrap: 'anywhere',
          width: 320,
          padding: 12,
          border: '1px solid #8884',
          borderRadius: 12,
        }}
      >
        <Story />
      </div>
    ),
  ],
  play: ({ canvasElement }) => expectHostWhitespaceIgnored(canvasElement),
};

const FLEX_BUBBLE_DOC = [
  'A bubble that is a `flex: 1` item without `min-width: 0`, as many chat rows are.',
  '',
  'https://example.com/' + 'unbrokenpathsegment'.repeat(12),
  '',
  'Inline `' + 'very_long_identifier_name_'.repeat(4) + '` code.',
].join('\n');

async function expectFlexBubbleContained(canvasElement: HTMLElement) {
  const row = canvasElement.querySelector<HTMLElement>('[data-chat-row]')!;
  await waitFor(() => expect(row.querySelectorAll('.aimd-typography-root p')).toHaveLength(3));
  // overflow-wrap: anywhere lowers min-content width, so no single token can widen the row.
  expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
}

/**
 * A chat row of avatar and bubble, where the bubble is a `flex: 1` item the
 * host forgot to give `min-width: 0`. A long URL or inline-code identifier
 * still wraps inside the bubble instead of stretching the whole row.
 */
export const InsideFlexBubble: ReactStory = {
  args: { content: FLEX_BUBBLE_DOC },
  decorators: [
    (Story) => (
      <div data-chat-row style={{ display: 'flex', gap: 8, width: 320 }}>
        <div style={{ flex: 'none', width: 32, height: 32, borderRadius: 16, background: '#8884' }} />
        <div style={{ flex: 1, padding: 12, border: '1px solid #8884', borderRadius: 12 }}>
          <Story />
        </div>
      </div>
    ),
  ],
  play: ({ canvasElement }) => expectFlexBubbleContained(canvasElement),
};
