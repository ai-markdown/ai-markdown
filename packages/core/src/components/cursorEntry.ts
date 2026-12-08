/**
 * Whether the streaming cursor's walk may enter an element.
 *
 * The cursor sits after the last rendered character. To find it, an adapter
 * walks the rendered DOM from the end and, at each element, asks this
 * question. A tag-name allowlist answers it for the elements Markdown
 * rendering produces. A component that renders something else says so itself
 * with {@link CURSOR_ENTRY_ATTRIBUTE}:
 *
 * - `allow`: the element holds prose, whatever its tag (`section`, a custom
 *   element).
 * - `deny`: the element is not prose, although its tag is on the allowlist
 *   (a `span` that draws a status pill).
 *
 * A valid value on the element decides. Without one, the allowlist does, and
 * KaTeX output, which is made of `span`s and cannot carry the attribute, is
 * not entered. The answer is for this element only: the walk asks again for
 * each descendant it reaches, and never reaches the descendants of an
 * element it did not enter.
 *
 * @module components/cursorEntry
 */

/** The attribute a rendered element declares its answer with. */
export const CURSOR_ENTRY_ATTRIBUTE = 'data-aimd-cursor';

/** The values of {@link CURSOR_ENTRY_ATTRIBUTE}. Any other value is ignored. */
export type CursorEntry = 'allow' | 'deny';

/** The part of a DOM element the decision reads. */
export interface CursorEntryElement {
  tagName: string;
  getAttribute(name: string): string | null;
  classList: { contains(name: string): boolean };
}

/**
 * The elements the cursor enters when they declare nothing, as upper-case tag
 * names: the containers Markdown prose is rendered into. The built-in React
 * and Vue cursors use this list.
 */
export const CURSOR_SAFE_TAGS: ReadonlySet<string> = new Set([
  // Block containers
  'P',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'DL',
  'DT',
  'DD',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'TD',
  'TH',
  'BLOCKQUOTE',
  // Inline containers
  'A',
  'EM',
  'STRONG',
  'B',
  'I',
  'S',
  'U',
  'DEL',
  'INS',
  'MARK',
  'SUB',
  'SUP',
  'SMALL',
  'SPAN',
]);

/**
 * @param element - The element the walk has reached.
 * @param safeTags - The elements entered without a declaration. An adapter
 *   for another renderer may pass its own.
 */
export function cursorMayEnter(element: CursorEntryElement, safeTags: ReadonlySet<string> = CURSOR_SAFE_TAGS): boolean {
  const declared = element.getAttribute(CURSOR_ENTRY_ATTRIBUTE);
  if (declared === 'allow') return true;
  if (declared === 'deny') return false;
  return (
    safeTags.has(element.tagName) &&
    !element.classList.contains('katex') &&
    !element.classList.contains('katex-display')
  );
}
