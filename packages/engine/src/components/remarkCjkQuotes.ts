/**
 * The first half of the `smartypants` plugin pairs straight quotes beside
 * CJK text within each paragraph, heading, table cell or definition term.
 * The block's text forms one string across inline markup. Breaks supply a
 * space and opaque nodes (code, HTML, math, images, footnotes and MDX code
 * or fragments) supply one ink character.
 *
 * Start, whitespace or an opening bracket before a quote makes it open.
 * Otherwise end, whitespace or closing punctuation after it, or a non-CJK
 * letter or number before it, makes it close. Between other characters the
 * single and double quotes each alternate. Definite directions also feed
 * the pair state for quotes that SmartyPants curls itself.
 *
 * A single quote after CJK and before a Latin letter or decade (two digits
 * and s, with no Latin letter or digit following), or before such a decade
 * followed by CJK, can be an apostrophe. It opens only if single quotes
 * are closed and a closer is available later in the block. Otherwise it
 * becomes ’ and preserves the pair state. A reverse scan counts definite
 * closers and lets definite openers consume one if available. Of the
 * ambiguous singles, it skips apostrophe candidates. Each other single
 * consumes an available closer or supplies one. The forward scan reads
 * this availability in constant time per candidate.
 *
 * Adjacent straight singles close and reopen an open single quotation.
 * Otherwise they close the double state and pass through to SmartyPants
 * for its TeX conversion. Paired backticks and literal curly double quotes
 * also feed the double state.
 *
 * Each substitution occupies one UTF-16 unit. The transform replaces only
 * changed text nodes at their original offsets so the incremental parser
 * can reuse nodes from earlier frames.
 *
 * @module components/remarkCjkQuotes
 */

import type { Parent, Root, Text } from 'mdast';
import { SKIP, visit } from 'unist-util-visit';

/** Han, kana, hangul, CJK symbols and punctuation, halfwidth and fullwidth forms. */
const CJK_RE = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\u3000-\u303f\uff00-\uffef]/u;
const OPENING_RE = /[\p{Ps}\p{Pi}]/u;
/** Closing brackets and final quotes plus the CJK clause terminators. */
const CLOSING_RE = /[\p{Pe}\p{Pf}，。、！？；：]/u;
const WORD_RE = /[\p{L}\p{N}]/u;
/** parse-latin's whitespace, as SmartyPants reads it: `\s` and U+0085. */
const SPACE_RE = /[\s\u0085]/u;
const LATIN_LETTER_RE = /(?=\p{L})\p{sc=Latin}/u;
const DECADE_RE = /\d\ds(?!(?=\p{L})\p{sc=Latin}|\p{Nd})/uy;

/** The blocks whose children are phrasing content. `defListTerm` is
 *  `remark-definition-list`'s term. */
const PHRASING_BLOCKS = new Set(['paragraph', 'heading', 'tableCell', 'defListTerm']);

/** Stands in for an opaque inline node (code, html, math, image, footnote
 *  reference) beside a quote: ink, but not whitespace, CJK, a letter or a
 *  bracket. micromark never emits U+0000 in text, so it cannot collide. */
const INK = '\u0000';

/** The code point ending at `index` (exclusive), or `undefined` at the start. */
function codePointBefore(value: string, index: number): string | undefined {
  if (index === 0) return undefined;
  const unit = value.charCodeAt(index - 1);
  if (unit >= 0xdc00 && unit <= 0xdfff && index >= 2) {
    const point = value.codePointAt(index - 2)!;
    if (point > 0xffff) return String.fromCodePoint(point);
  }
  return value[index - 1];
}

/** The code point starting at `index`, or `undefined` at the end. */
function codePointAt(value: string, index: number): string | undefined {
  if (index >= value.length) return undefined;
  return String.fromCodePoint(value.codePointAt(index)!);
}

function isCjk(char: string | undefined): boolean {
  return char !== undefined && CJK_RE.test(char);
}

function definiteDirection(prev: string | undefined, next: string | undefined): boolean | undefined {
  if (prev === undefined || SPACE_RE.test(prev) || OPENING_RE.test(prev)) return true;
  if (next === undefined || SPACE_RE.test(next) || CLOSING_RE.test(next)) return false;
  if (!isCjk(prev) && WORD_RE.test(prev)) return false;
  return undefined;
}

function apostropheKind(value: string, index: number, cjkBefore: boolean, next: string | undefined) {
  if (cjkBefore && next !== undefined && LATIN_LETTER_RE.test(next)) return 'candidate';
  DECADE_RE.lastIndex = index + 1;
  if (!DECADE_RE.test(value)) return undefined;
  return cjkBefore || isCjk(codePointAt(value, index + 4)) ? 'candidate' : 'decade';
}

/** Only the availability of a closer matters to the forward scan. */
function availableClosers(value: string): Uint8Array {
  const available = new Uint8Array(value.length);
  let count = 0;
  for (let i = value.length - 1; i >= 0; i--) {
    if (value[i] !== "'") continue;
    const last = i;
    while (value[i - 1] === "'") i--;
    // Each pair is a TeX closer or a close/open pair. An odd run ends in a single.
    if ((last - i + 1) % 2 === 0) continue;
    available[last] = Number(count > 0);
    const prev = codePointBefore(value, last);
    const next = codePointAt(value, last + 1);
    const opens = definiteDirection(prev, next);
    if (opens === false) count++;
    else if (opens === true) count = Math.max(0, count - 1);
    else if (apostropheKind(value, last, isCjk(prev), next) !== 'candidate') count = count > 0 ? count - 1 : 1;
  }
  return available;
}

/** Curl one flat block. All offsets, including the result's, are UTF-16. */
export function curlCjkQuotes(value: string): string | null {
  if (!/["']/.test(value) || !CJK_RE.test(value)) return null;
  let available: Uint8Array | undefined;
  let single = false;
  let double = false;
  let out: string[] | undefined;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '“' || char === '”') double = char === '“';
    if (char === '`' && value[i + 1] === '`') {
      double = true;
      i++;
    }
    if (char !== '"' && char !== "'") continue;
    if (char === "'" && value[i + 1] === "'") {
      if (single) {
        out ??= value.split('');
        out[i] = '’';
        out[i + 1] = '‘';
      } else double = false;
      i++;
      continue;
    }

    const prev = codePointBefore(value, i);
    const next = codePointAt(value, i + 1);
    const cjkBefore = isCjk(prev);
    const owned = cjkBefore || isCjk(next);
    let opening = definiteDirection(prev, next);
    if (char === "'") {
      const kind = apostropheKind(value, i, cjkBefore, next);
      if (kind === 'candidate') {
        available ??= availableClosers(value);
        const canOpen = !single && available[i] > 0;
        out ??= value.split('');
        out[i] = canOpen ? '‘' : '’';
        if (canOpen) single = true;
        continue;
      } else if (kind === 'decade') opening = false;
    }
    if (owned) {
      opening ??= !(char === '"' ? double : single);
      out ??= value.split('');
      out[i] = char === '"' ? (opening ? '“' : '”') : opening ? '‘' : '’';
    }
    if (opening !== undefined) {
      if (char === '"') double = opening;
      else single = opening;
    }
  }
  return out?.join('') ?? null;
}

/** A block's inline content flattened to what the pairing needs: its text
 *  nodes (with their slot, so they can be replaced) and, between them, the
 *  breaks and opaque nodes that separate them. */
type Leaf = { kind: 'text'; node: Text; index: number; parent: Parent } | { kind: 'space' } | { kind: 'ink' };

/** An MDX element whose text is code, or a fragment: SmartyPants leaves
 *  its text alone, and so does this pass. */
function holdsCode(node: Parent): boolean {
  if (node.type !== ('mdxJsxTextElement' as never)) return false;
  const name = (node as Parent & { name?: unknown }).name;
  return typeof name !== 'string' || name === 'script' || name === 'style';
}

function collectLeaves(parent: Parent, out: Leaf[]): void {
  parent.children.forEach((child, index) => {
    if ('children' in child && holdsCode(child as Parent)) {
      out.push({ kind: 'ink' });
    } else if (child.type === 'text') {
      if (child.value.length > 0) out.push({ kind: 'text', node: child, index, parent });
    } else if (child.type === 'break') {
      out.push({ kind: 'space' });
    } else if ('children' in child) {
      collectLeaves(child, out);
    } else {
      out.push({ kind: 'ink' });
    }
  });
}

function leafValue(leaf: Leaf): string {
  if (leaf.kind === 'text') return leaf.node.value;
  return leaf.kind === 'space' ? ' ' : INK;
}

export default function remarkCjkQuotes() {
  return (tree: Root): void => {
    visit(
      tree,
      (node) => PHRASING_BLOCKS.has(node.type),
      (node) => {
        const leaves: Leaf[] = [];
        collectLeaves(node as Parent, leaves);
        const curled = curlCjkQuotes(leaves.map(leafValue).join(''));
        if (curled !== null) {
          let start = 0;
          for (const leaf of leaves) {
            const end = start + leafValue(leaf).length;
            if (leaf.kind === 'text') {
              const value = curled.slice(start, end);
              if (value !== leaf.node.value) leaf.parent.children[leaf.index] = { ...leaf.node, value };
            }
            start = end;
          }
        }
        return SKIP;
      }
    );
  };
}
