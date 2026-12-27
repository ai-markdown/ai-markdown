/**
 * LaTeX preprocessing pipeline.
 *
 * Normalizes raw markdown so that LaTeX expressions survive the remark/rehype
 * rendering pipeline intact. The main entry point is {@link preprocessLaTeX},
 * which splits content into protected regions (code blocks, inline code, HTML
 * tags) and applies a sequence of transformations to the unprotected text:
 *
 * 1. Escape currency dollar signs (e.g. `$100`, `$1,000.50`)
 * 2. Convert bracket delimiters (`\[...\]`, `\(...\)`) to dollar delimiters
 * 3. Escape pipes inside closed LaTeX blocks to prevent GFM table interference
 * 4. Escape pipes inside unclosed LaTeX blocks (streaming partial content)
 * 5. Escape underscores inside `\text{...}` commands
 * 6. Convert single-dollar delimiters to double-dollar delimiters
 * 7. Truncate trailing unclosed LaTeX blocks (streaming protection)
 *
 * Thanks to the implementations from the following repositories:
 * - https://github.com/lobehub/lobe-ui/blob/master/src/hooks/useMarkdown/latex.ts
 * - https://github.com/danny-avila/LibreChat/blob/main/client/src/utils/latex.ts
 *
 * @module preprocessors/latex
 */

import { htmlBlockNames, htmlRawNames } from 'micromark-util-html-tag-name';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';
import {
  createIndentCache,
  indentedCodeRanges,
  containerFence,
  confirmedTableDivider,
  destinationRanges,
  possibleDestination,
  needsIndentScan,
  throughLastIndent,
  type IndentCache,
} from './indentedCode';

/**
 * One lexed region of a slice. `text` segments are the analysed text; the
 * others are PROTECTED — their bytes are never rewritten — and differ in
 * whether they also DELIMIT the analysed text (end a run):
 *
 * - `code` (fenced or indented block, inline span) and `literal` (`<code>…</code>` and
 *   the other LITERAL_CONTENT_TAGS regions): hard boundaries. Treating code
 *   as a maskable atom was measured wrong twice; it stays a boundary.
 * - `multilineTag`: a whitelisted tag whose own bytes span a line ending
 *   (HTML_TAG_REGEX admits line endings between attributes and inside
 *   quoted values, though never a blank line). A hard boundary,
 *   because replacing it by one mask would delete line endings from the
 *   analysed text and break every per-line rule in `processSlice`.
 * - `tag`: a single-line whitelisted tag — a SOFT atom: masked, not a
 *   boundary, so `$x <br> y$` is one formula and not two unclosed halves.
 * - `verb`: a complete, line-local TeX verbatim command. The delimiter
 *   and payload are literal, even when they look like math or markup.
 *
 * A discriminated union on purpose: one field, nothing to drift.
 */
export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'literal'; text: string }
  | { kind: 'multilineTag'; text: string }
  | { kind: 'verb'; text: string }
  | { kind: 'tag'; text: string };

type ProtectedKind = Exclude<Segment['kind'], 'text'>;

/** Hard boundaries end the analysed text; soft atoms do not. */
export function isHardBoundary(kind: Segment['kind']): boolean {
  return kind === 'code' || kind === 'literal' || kind === 'multilineTag';
}

function hasLineEnding(text: string): boolean {
  return text.includes('\n') || text.includes('\r');
}

type FenceMarker = '`' | '~';

function getRepeatedMarkerLength(content: string, start: number, marker: FenceMarker): number {
  let end = start;
  while (end < content.length && content[end] === marker) {
    end += 1;
  }
  return end - start;
}

const INDENTED_DOLLARS = /^[ \t]+\$\$[ \t]*$/;

const HTML_TAG_NAMES =
  'span|div|p|br|hr|img|a|em|strong|b|i|u|s|sub|sup|code|pre|table|tr|td|th|thead|tbody|tfoot|ul|ol|li|dl|dt|dd|h[1-6]|blockquote|details|summary|figure|figcaption|section|article|aside|nav|header|footer|main|mark|del|ins|small|abbr|cite|dfn|kbd|samp|var|ruby|rt|rp|bdo|wbr|input|button|select|textarea|label|fieldset|legend|output|iframe|video|audio|source|canvas|svg|math|time';

// KaTeX accepts both \verb and \verb*. In the unstarred form a letter
// would continue the control word instead of opening the verbatim text.
export const VERB_RE = /\\verb(?:\*([^\r\n]).*?\1|([^*a-zA-Z\r\n]).*?\2)/y;

/** Commands whose last argument KaTeX reads in text mode or as chemistry,
 *  where a `$…$` is math nested in the formula. So is `\(…\)` in text. Group 1
 *  marks chemistry, which has no `\(` and holds no prices. */
const NESTING_COMMAND = String.raw`\\(?:(ce|pu)|text(?:rm|sf|tt|normal|bf|md|it|up)?|emph|[hf]box|[lrc]lap|angl|underbar|tag\*?|(?:(?:color|raise)box|fcolorbox[ \t]*\{[^{}\r\n$]*\})[ \t]*\{[^{}\r\n$]*\})[ \t]*\{`;
const NESTING_COMMAND_RE = new RegExp(NESTING_COMMAND, 'y');
const AMOUNT = String.raw`\$\d+(?:,\d{3})*(?:\.\d+)?[KMBkmb]?(?![a-zA-Z\d])`;
const AMOUNT_RE = new RegExp(AMOUNT, 'y');

/** Letters of a script without word spaces are prose (`数量为$n$`). */
const OPERAND_END =
  /(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])[\p{L}\p{N})\]}!']$|[\\^_].$/u;

/**
 * After an amount, whether the next sign, between `before` and `after`, opens
 * something of its own: a second price (`$5元和$10元`), or a formula, which has
 * no operand before its sign and something to start with after it (`$5 and $x$`,
 * but `$2 + 3 $` and `$50\%$`).
 */
function opensAnother(before: string, after: string): boolean {
  if (/^\d/.test(after)) return true;
  return /^(?:[\w\\([{|+-]|\p{Script=Greek})/u.test(after) && !OPERAND_END.test(before);
}

/** The argument of a text or chemistry command. */
interface NestingArgument {
  start: number;
  /** Past its closing brace, or where its line or the text ends. */
  end: number;
  closed: boolean;
  /** How far its closing brace was looked for. */
  reach: number;
  /** The outermost `$…$` and `\(…\)` in it, and the signs of the prices beside
   *  them. `undefined` when the signs do not pair up inside, which leaves them
   *  to the ordinary rules. */
  spans: (readonly [start: number, end: number])[] | undefined;
  /** The signs of prices (`\text{costs $5 and $10}`), at any depth. */
  prices: number[];
}

/** Arguments nested deeper than this are read as plain groups. */
const NESTING_DEPTH_CAP = 32;

/** The argument of the nesting command at `at`, or `undefined` when there is
 *  none. One that ends with the text is still being typed when `typing`, and
 *  so may its last span be. */
function nestingArgumentAt(
  text: string,
  at: number,
  typing: boolean,
  oneLine: boolean,
  level = 0
): NestingArgument | undefined {
  NESTING_COMMAND_RE.lastIndex = at;
  const command = level < NESTING_DEPTH_CAP && NESTING_COMMAND_RE.exec(text);
  if (!command) return;
  const spans: (readonly [number, number])[] = [];
  const prices: number[] = [];
  let paired = true;
  let open = -1;
  let closer = '';
  let price = false;
  const settlePrice = () => {
    if (!price) return;
    spans.push([open, open + 1]);
    prices.push(open);
    open = -1;
    price = false;
  };
  const start = (at: number, by: string) => {
    settlePrice();
    open = at;
    closer = by;
    AMOUNT_RE.lastIndex = at;
    price = by === '$' && !command[1] && AMOUNT_RE.test(text);
  };
  const finish = (end: number) => {
    spans.push([open, end]);
    open = -1;
    price = false;
  };
  let depth = 1;
  let i = NESTING_COMMAND_RE.lastIndex;
  for (; i < text.length && depth; i++) {
    const c = text[i];
    if ((c === '\n' || c === '\r') && (oneLine || isBlankLineAt(text, i))) break;
    if (c === '\\') {
      const next = text[i + 1];
      if (next === '\n' || next === '\r') continue;
      const inner = nestingArgumentAt(text, i, typing, oneLine, level + 1);
      if (inner) {
        paired &&= !!inner.spans;
        if (inner.spans?.length) settlePrice();
        if (open < 0) for (const span of inner.spans ?? []) spans.push(span);
        for (const sign of inner.prices) prices.push(sign);
        i = inner.end - 1;
        continue;
      }
      if (next === '(' && (open < 0 || price) && !command[1]) start(i, ')');
      else if (next === ')' && open >= 0 && closer === ')') finish(i + 2);
      i++;
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '`') paired = false;
    else if (c === '$') {
      if (text[i + 1] === '$') {
        paired = false;
        i++;
      } else if (open < 0 || (price && opensAnother(text.slice(open, i), text.slice(i + 1, i + 2)))) start(i, '$');
      else if (closer === '$') finish(i + 1);
    }
  }
  const end = Math.min(i, text.length);
  if (depth && !(typing && end === text.length)) paired = false;
  // Until a second sign arrives, a plain amount is a price.
  settlePrice();
  if (open >= 0) {
    if (!depth) paired = false;
    spans.push([open, end]);
  }
  return { start: at, end, closed: !depth, reach: end, spans: paired ? spans : undefined, prices };
}

/** The outermost arguments of the nesting commands in `text`. */
export function nestingArguments(text: string, typing: boolean): NestingArgument[] {
  const found: NestingArgument[] = [];
  const token = /\\[^]/g;
  // An argument can span the lines of its paragraph. Once one does not close
  // there, it and those after it in the paragraph are read line by line.
  let reach = 0;
  for (let m; (m = token.exec(text));) {
    let argument = nestingArgumentAt(text, m.index, typing, m.index < reach);
    if (!argument) continue;
    if (!argument.closed && m.index >= reach) {
      reach = argument.end;
      argument = { ...nestingArgumentAt(text, m.index, typing, true)!, reach };
    }
    found.push(argument);
    token.lastIndex = argument.end;
  }
  return found;
}

const FORMULA_CLOSER: Readonly<Record<string, string>> = { $: '$', '\\(': '\\)' };

/**
 * One CommonMark attribute (spec 6.6, "open tag"): whitespace, a name, and
 * optionally `=` with an unquoted, single-quoted or double-quoted value.
 * Whitespace and quoted values may hold line endings — an inline tag can
 * span lines of its paragraph — but never a blank line; that bound is not
 * expressible here and is checked on the match (`crossesBlankLine`).
 *
 * Only the normalizer excludes `>` in quoted values. Display protection
 * accepts it as CommonMark does, so these tags stay hidden. No
 * part of a normalizer match may hold a `>`, so the tag ends at the FIRST
 * `>` after its `<` — which is what lets the incremental wrapper's cut rule
 * treat a `>` as settling a latent `<` for good (`findRawSafeCut`). Admitting
 * `>` in quotes broke that: `<span title="multi\n<b>$$x</b>\nline $5">` froze
 * its first lines as text and then re-read them as one tag once the closing
 * quote arrived. The old `[^>]*` form never admitted one either.
 */
export function htmlAttributePattern(allowQuotedGreaterThan: boolean) {
  const stop = allowQuotedGreaterThan ? '' : '>';
  return (
    String.raw`\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>` +
    '`' +
    String.raw`]+|'[^'${stop}]*'|"[^"${stop}]*"))?`
  );
}

/**
 * Sticky regex for matching known HTML tags at a specific position.
 * The `y` (sticky) flag anchors the match at `lastIndex`, avoiding the need
 * to create a substring for each `<` character encountered during scanning.
 *
 * The attributes must parse as attributes. The old form, `(?:\s[^>]*)?`,
 * took ANYTHING up to the next `>`: `a<b we have $x^2$ and c>d` was one tag
 * and its formula was never converted, and a document holding many `<b`
 * with no `>` re-scanned to its end for each one (2000/4000/8000 lines of
 * `a <b x $1`: 31/114/405 ms — quadratic). A `$1` is not an attribute, so
 * the match now fails on the spot. Closing tags are matched by the same
 * form, as before (CommonMark allows only whitespace in them; being more
 * permissive there costs nothing).
 */
const HTML_TAG_REGEX = new RegExp(String.raw`<\/?(${HTML_TAG_NAMES})(?:${htmlAttributePattern(false)})*\s*\/?>`, 'iy');

/** Does `text[from, to)` contain a blank line — a line ending, optional
 *  spaces/tabs, and another line ending? A tag cannot cross one: the
 *  paragraph it would be inline HTML of ends there. Same rule as
 *  `isBlankLineAt`, whose end-of-input caveat does not arise here (the
 *  range ends at the tag's `>`). */
function crossesBlankLine(text: string, from: number, to: number): boolean {
  let i = from;
  while (i < to) {
    const c = text[i];
    if (c !== '\n' && c !== '\r') {
      i += 1;
      continue;
    }
    let j = i + 1;
    if (c === '\r' && text[j] === '\n') j += 1;
    while (j < to && (text[j] === ' ' || text[j] === '\t')) j += 1;
    if (j < to && (text[j] === '\n' || text[j] === '\r')) return true;
    i = j;
  }
  return false;
}

function htmlTagAt(content: string, i: number): RegExpExecArray | null {
  HTML_TAG_REGEX.lastIndex = i;
  const match = HTML_TAG_REGEX.exec(content);
  return match && !crossesBlankLine(content, i, HTML_TAG_REGEX.lastIndex) ? match : null;
}

function opensLiteralTag(match: RegExpExecArray): boolean {
  return match[0][1] !== '/' && !match[0].endsWith('/>') && LITERAL_CONTENT_TAGS.has(match[1].toLowerCase());
}

function hasDisplayBoundary(content: string, start: number, end: number): boolean {
  for (let i = start; i < end; i++) {
    if (content[i] === '`' || content.startsWith('~~~', i)) return true;
    if (content[i] === '<') {
      // Single-line inline tags stay in this run, including the <b> in a<b>c.
      const tag = htmlTagAt(content, i);
      if (tag && (opensLiteralTag(tag) || hasLineEnding(tag[0]))) return true;
    }
  }
  return false;
}

/**
 * Tags whose inner text must be treated as literal (never processed as LaTeX).
 * For these, an opening tag triggers protection of the entire paired region
 * `<tag>...</tag>` rather than just the tag itself, so dollar signs and other
 * LaTeX-looking characters inside (e.g. `<code>$x^2$</code>`) survive untouched.
 *
 * An opening tag whose closer has not arrived protects everything to the
 * end of the input. That is the streaming contract, not a defect: the
 * closer may still be on its way, and converting `$` inside the region
 * before it lands would rewrite bytes that later turn out to be code. It
 * also means a bare `<code>` mentioned in prose (`Use the <code> tag. Then
 * $x^2$`) switches math off for the rest of the document. Write such a tag
 * as inline code (`` `<code>` ``) or escape it (`&lt;code&gt;`) so it does
 * not open a region. Documented for users in
 * apps/docs/content/guides/content-preprocessors.md.
 */
const LITERAL_CONTENT_TAGS = new Set(['code', 'pre', 'kbd', 'samp', 'math', 'svg']);
const LITERAL_CONTENT_CLOSE_REGEX: Record<string, RegExp> = {
  code: /<\/code\s*>/gi,
  pre: /<\/pre\s*>/gi,
  kbd: /<\/kbd\s*>/gi,
  samp: /<\/samp\s*>/gi,
  math: /<\/math\s*>/gi,
  svg: /<\/svg\s*>/gi,
};

/** True when only spaces/tabs follow `pos` up to the
 *  next line ending or EOF — CommonMark's closing-fence rule. Without it
 *  ` ``` not-a-closer ` closed the fence and inverted the open/close phase
 *  for the rest of the document (v2.4.1 review P2). */
function restOfLineIsBlank(content: string, pos: number): boolean {
  for (let i = pos; i < content.length; i++) {
    const c = content[i];
    if (c === '\n' || c === '\r') return true;
    if (c !== ' ' && c !== '\t') return false;
  }
  return true;
}

// Only sentence punctuation may follow a display closer. Never split prose
// or a third dollar off an inline pair. Keep the punctuation in the output.
const DISPLAY_PUNCTUATION = /[.,;:!?。，、；：！？…]+[ \t]*(?=\r|\n|$)/y;
function hasDisplayPunctuation(text: string, pos: number): boolean {
  DISPLAY_PUNCTUATION.lastIndex = pos;
  return DISPLAY_PUNCTUATION.test(text);
}

/** A backtick fence's info string may not contain a backtick — such a line
 *  is a paragraph (possibly holding code spans), not an opener. */
function lineHasBacktick(content: string, pos: number): boolean {
  for (let i = pos; i < content.length && content[i] !== '\n' && content[i] !== '\r'; i++) {
    if (content[i] === '`') return true;
  }
  return false;
}

/**
 * Return the physical indentation if the run is first on its line.
 * This fallback scanner accepts deep indentation because a list can
 * contribute several columns. Container-aware ranges take precedence.
 */
function lineIndentBefore(content: string, pos: number): number {
  let i = pos - 1;
  let indent = 0;
  while (i >= 0 && (content[i] === ' ' || content[i] === '\t')) {
    indent += content[i] === '\t' ? 4 : 1;
    i--;
  }
  return i < 0 || content[i] === '\n' || content[i] === '\r' ? indent : -1;
}

/**
 * Find the next run of *exactly* `n` consecutive backticks at or after
 * `start`. Runs of any other length are skipped over. Returns the start
 * index of the matching run, or `-1` if no such run exists.
 *
 * Used to locate the closing delimiter of a CommonMark inline code span:
 * the closer must be a backtick run of the *same* length as the opener.
 */
function findClosingBacktickRun(content: string, start: number, n: number): number {
  let i = start;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '`') {
      const runLen = getRepeatedMarkerLength(content, i, '`');
      if (runLen === n) return i;
      i += runLen;
    } else if (ch === '\n' || ch === '\r') {
      // A code span cannot cross a blank line (it ends the paragraph): two
      // lone backticks in different paragraphs are literal, and pairing
      // them would shield every `$…$` in between from conversion
      // (2026-08-19 review P2-2 — inline sibling of the v2.4.1 fence fix).
      // Line endings are `\n`, `\r\n` and a lone `\r` (r2 P3): a blank line
      // is an ending, optional spaces/tabs, then another ending (or EOF).
      let j = i + 1;
      if (ch === '\r' && content[j] === '\n') j += 1;
      while (j < content.length && (content[j] === ' ' || content[j] === '\t')) j += 1;
      if (j >= content.length || content[j] === '\n' || content[j] === '\r') return -1;
      i += 1;
    } else {
      i += 1;
    }
  }
  return -1;
}

// CommonMark consumes the line following a block of raw HTML until a
// blank line. A complete single-line element followed by a math opener
// needs that separation both in the block tokenizer and in remark.
const HTML_BEFORE_DISPLAY = new RegExp(
  '^( {0,3}<(' + htmlBlockNames.join('|') + ')\\b[^\\r\\n]*</\\2>[ \\t]*)(\\r\\n?|\\n)(?= {0,3}\\$\\$[ \\t]*$)',
  'gim'
);

function separateHtmlDisplays(text: string, projectedMarkers?: () => string): string {
  if (!text.includes('</')) return text;
  let openers: Set<number> | undefined;
  return text.replace(HTML_BEFORE_DISPLAY, (match, element: string, _name: string, nl: string, offset: number) => {
    if (!openers) {
      const blocks: FlowBlockEnd[] = [];
      // Restoring a verbatim command or a tag must not turn dollars in
      // its payload into a fence. Keep positions relative to the HTML.
      const markers =
        projectedMarkers?.() ??
        splitRegions(text)
          .map(({ kind, text }) => (kind === 'text' ? text : 'x'.repeat(text.length)))
          .join('');
      findUnclosedDelimiter(markers, 'double-only', true, [], blocks);
      openers = new Set(blocks.map((block) => block.start));
    }
    let marker = offset + match.length;
    while (text[marker] === ' ') marker++;
    if (!openers.has(marker)) return match;
    // A blank placeholder with four or more spaces can extend the preceding
    // indented block. An ordinary paragraph ends it and allows math to interrupt.
    return projectedMarkers ? 'x'.repeat(element.length) + nl : match + nl;
  });
}

// Keep literal code out of the preliminary fence scan. A four-column
// line can continue a paragraph or expression. Only mask a run starting
// at the document start or after a blank, carrying that decision across
// frozen cuts. The block tokenizer still sees the unmasked source.
function maskIndentedCode(content: string, canIndent: boolean) {
  let last = 0;
  let text = '';
  for (const { 0: line, 1: row, index } of content.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    if (!line) break;
    if (/^[ \t]*$/.test(row)) {
      canIndent = true;
      continue;
    }
    canIndent = canIndent && lineIndent(row) >= 4;
    if (canIndent && /[$<`~\\]/.test(row)) {
      // Literal tags and fence markers can change segmentation before
      // the dollar scan runs. Preserve columns and source positions.
      const body = row.search(/[^ \t]/);
      text += content.slice(last, index + body) + 'x'.repeat(row.length - body);
      last = index + row.length;
    }
  }
  return { markers: last ? text + content.slice(last) : content, canIndent };
}

// The block tokenizer must see the same closing lines as the math scan.
// A misplaced closer otherwise reverses the meaning of every later fence:
// an indented equation becomes code, and actual code becomes math. Project
// the repairs onto the original columns, without changing any source offsets.
function indentView(content: string, preceding: string, afterBlank: boolean, checkpoint = false) {
  // A following display may still interrupt a final raw HTML line.
  let settled = !/>[ \t]*(?:\r\n?|\n)?$/.test(content);
  let tailSensitive = false;
  const { markers, canIndent } = maskIndentedCode(content, afterBlank);
  // The projection has its own protected regions. A line that Markdown
  // treats as indented code can still open a fence, span or literal tag
  // here. Check its restart point even when the first $$ is still to come.
  const probe = checkpoint && /[`~<]/.test(markers) ? splitRegions(content, undefined, markers) : undefined;
  if (probe && findRawSafeCut(content, probe) !== content.length) settled = false;
  if (!markers.includes('$$')) return { text: content, settled, canIndent, tailSensitive };
  let text = '';
  let offset = 0;
  let run = '';
  function flush() {
    const start = offset - run.length;
    const raw = content.slice(start, offset);
    if (!run.includes('$$')) {
      text += raw;
      return;
    }
    const atLineStart = !start || /[\r\n]/.test(content[start - 1]);
    const before = [preceding, content.slice(0, start)];
    const recovery = scanDisplayFences(run, atLineStart, before, []);
    if (offset === content.length) {
      tailSensitive = recovery.tailSensitive;
      if (recovery.pending || tailSensitive) settled = false;
    }

    // Apply the same offsets to the tokenizer input and, only for HTML
    // boundaries, to the already masked run. Never reclassify literal code.
    function project(source: string) {
      if (!recovery.repairs.length) return source;
      let view = '';
      let last = 0;
      for (const repair of recovery.repairs) {
        if (repair.edge === 'opening') continue;
        if (repair.edge === 'punctuation') {
          DISPLAY_PUNCTUATION.lastIndex = repair.end;
          const width = DISPLAY_PUNCTUATION.exec(run)![0].length;
          view += source.slice(last, repair.end) + ' '.repeat(width);
          last = repair.end + width;
          continue;
        }
        let line = repair.end;
        while (line && run[line - 1] !== '\n' && run[line - 1] !== '\r') line--;
        const indent = repair.replacement.match(/ *$/)![0];
        const width = repair.end - line;
        if (width < indent.length) continue;
        view += source.slice(last, line) + indent + '$$' + ' '.repeat(width - indent.length);
        last = repair.end + 2;
      }
      return view + source.slice(last);
    }
    text += separateHtmlDisplays(project(raw), () => project(run));
  }
  // Ignore dollars in literal atoms without moving any line boundaries.
  for (const { kind, text: part } of probe ?? splitRegions(content, undefined, markers)) {
    if (isHardBoundary(kind)) {
      flush();
      run = '';
      text += content.slice(offset, offset + part.length);
    } else {
      run += kind === 'text' ? part : 'x'.repeat(part.length);
    }
    offset += part.length;
  }
  flush();
  return { text, settled, canIndent, tailSensitive };
}

function destinationView(source: string): string {
  // Column-zero fences on otherwise empty lines already agree with
  // Markdown. Only mixed lines and adjacent raw HTML need projection.
  if (!source.includes('$$') || (!source.includes('</') && !/[^\r\n]\$\$|\$\$[^\r\n]/.test(source))) return source;
  return indentView(source, '', true).text;
}

function codeOutsideDisplays(content: string, preceding: string, fences: boolean, cache?: IndentCache) {
  // A frozen output prefix can still end inside a raw display (e.g. an
  // indented literal $$). Only reuse it once both scans are settled.
  const previous = cache?.view;
  const prefix = previous?.frozen ?? '';
  const gap = preceding.slice(prefix.length);
  const afterBlank = previous?.canIndent ?? true;
  const frozen = gap ? indentView(gap, preceding.slice(0, prefix.length), afterBlank, true) : undefined;
  const stable = frozen?.settled ? frozen.text : '';
  const canIndent = frozen?.settled ? frozen.canIndent : afterBlank;
  const rest = indentView(
    gap.slice(stable.length) + content,
    preceding.slice(0, prefix.length + stable.length),
    canIndent
  );
  const slice = stable + rest.text;
  const visible = slice.slice(gap.length);
  const needed = !fences && cache && content.includes('<') ? throughLastIndent(visible) : visible;
  if (cache) {
    // A later genuine closer can revoke a tentative repair. A shorter
    // freeze probe, however, need not rewind an identical projection.
    const checked = slice.slice(0, gap.length + needed.length);
    const longer = previous && previous.slice.startsWith(checked) ? previous.slice : checked;
    if (previous && !longer.startsWith(previous.slice)) delete cache.parsed;
    cache.view = { frozen: prefix + stable, slice: longer.slice(stable.length), canIndent };
  }
  const ranges = indentedCodeRanges(needed, prefix + slice.slice(0, gap.length), cache, fences);
  return { ranges, tailSensitive: rest.tailSensitive };
}

/**
 * Split content into alternating text and protected segments.
 * Protected segments are excluded from LaTeX processing:
 * - fenced code blocks, including open fences nested in lists and quotes.
 * - link and image destinations, definitions and autolinks.
 * - indented code blocks, identified with their Markdown container context.
 * - inline code spans: a run of N backticks closed by another run of exactly
 *   N backticks. May span newlines. Multi-backtick forms (e.g. `` `` `x` ``)
 *   are supported so literal backtick characters can appear inside.
 * - HTML tags (e.g. `<span>$</span>` where `$` should not be treated as LaTeX).
 */
export function splitByProtectedRegions(content: string, precedingText = '', cache?: IndentCache): Segment[] {
  const fences = containerFence.test(content);
  const indented =
    fences || needsIndentScan(content, precedingText.length, cache)
      ? codeOutsideDisplays(content, precedingText, fences, cache)
      : undefined;
  const literals = destinationRanges(content, precedingText, destinationView, cache);
  if (cache) {
    cache.expensiveRegions = fences || literals.length > 0;
    cache.tentativeIndent = indented?.tailSensitive ?? false;
  }
  if (indented?.ranges) literals.push(...indented.ranges);
  return splitRegions(content, literals.length ? literals.sort((a, b) => a.start - b.start) : undefined);
}

// The preliminary pass may hide potential code from opener detection.
// Always read the source when matching an already open fence, tag or span:
// a closer after a blank line may itself be indented.
function splitRegions(content: string, indented?: ReturnType<typeof indentedCodeRanges>, markers = content): Segment[] {
  let blockIndex = 0;
  let squareScannedTo = 0;
  let expectDedentedCloser = false;
  const segments: Segment[] = [];
  let lastIndex = 0;
  let fence: { start: number; marker: FenceMarker; length: number; indent: number } | undefined;

  function pushProtected(start: number, end: number, kind: ProtectedKind) {
    if (isHardBoundary(kind)) expectDedentedCloser = false;
    if (start > lastIndex) {
      segments.push({ kind: 'text', text: markers.substring(lastIndex, start) });
    }
    segments.push({ kind, text: content.substring(start, end) });
    lastIndex = end;
  }

  let i = 0;
  while (i < content.length) {
    const char = fence ? content[i] : markers[i];

    // A permissive fence opener in a paragraph may never have opened a
    // Markdown fence. A real indented block takes priority, even if its
    // first line would look like that fence's closer. A tag or code span
    // may also have advanced i past the start of the block.
    if (indented) {
      while (blockIndex < indented.length && indented[blockIndex].end <= i) blockIndex++;
      const block = indented[blockIndex];
      if (block && i >= block.start) {
        if (fence) pushProtected(fence.start, i, 'code');
        pushProtected(i, block.end, 'code');
        // A one-line indented $$ is literal code. Historically an
        // immediately following paragraph could still end with its
        // dedented closer. Keep only that forward-looking concession:
        // code can never close a formula in the preceding paragraph.
        expectDedentedCloser = i === block.start && INDENTED_DOLLARS.test(content.slice(i, block.end));
        fence = undefined;
        i = block.end;
        blockIndex++;
        continue;
      }
    }

    if (fence) {
      if (char !== fence.marker) {
        // Only the same marker can close a fence. Stop at a real
        // indented block first if our permissive opener was prose.
        const marker = content.indexOf(fence.marker, i + 1);
        const boundary = indented?.[blockIndex]?.start ?? content.length;
        i = marker === -1 ? boundary : Math.min(marker, boundary);
        continue;
      }
      const runLen = getRepeatedMarkerLength(content, i, fence.marker);
      // A closer may be indented at most three columns more than its
      // opener. A deeper run is literal content inside the fence.
      const closerIndent = lineIndentBefore(content, i);
      if (
        runLen >= fence.length &&
        closerIndent !== -1 &&
        closerIndent <= fence.indent + 3 &&
        restOfLineIsBlank(content, i + runLen)
      ) {
        pushProtected(fence.start, i + runLen, 'code');
        fence = undefined;
      }
      i += runLen;
      continue;
    }

    if (expectDedentedCloser) {
      if ((char === '\r' || char === '\n') && isBlankLineAt(content, i)) expectDedentedCloser = false;
      if (char === '$' && content[i + 1] === '$' && !isEscapedByBackslashRun(content, i)) {
        expectDedentedCloser = false;
        // With no intervening paragraph this is a new display opener.
        if (
          flowIndent(content, i, true) !== -1 &&
          restOfLineIsBlank(content, i + 2) &&
          content.slice(lastIndex, i).trim()
        ) {
          pushProtected(i, i + 2, 'code');
          i += 2;
          continue;
        }
      }
    }

    // Outside code: check fence opener, inline code span, then HTML tag.
    if (char === '`' || char === '~') {
      const runLen = getRepeatedMarkerLength(content, i, char);

      // Fenced code block opener: ≥3 markers and at a valid line start.
      const openerIndent = lineIndentBefore(content, i);
      if (runLen >= 3 && openerIndent !== -1 && !(char === '`' && lineHasBacktick(content, i + runLen))) {
        fence = { start: i, marker: char, length: runLen, indent: openerIndent };
        i += runLen;
        continue;
      }

      // Inline code span: only backticks (tildes are never inline delimiters).
      if (char === '`') {
        const closeIdx = findClosingBacktickRun(content, i + runLen, runLen);
        if (closeIdx !== -1) {
          pushProtected(i, closeIdx + runLen, 'code');
          i = closeIdx + runLen;
          continue;
        }
      }

      // Unmatched run — skip the whole run so we don't re-interpret its
      // individual backticks on subsequent iterations.
      i += runLen;
      continue;
    }

    // micromark sees raw \[ as paragraph text until our later delimiter
    // conversion. A complete standalone display owns its indented body.
    // Never look through another code fence, code span or literal tag.
    if (
      indented?.[blockIndex] &&
      i >= squareScannedTo &&
      char === '\\' &&
      content[i + 1] === '[' &&
      flowIndent(content, i, true) !== -1 &&
      restOfLineIsBlank(content, i + 2)
    ) {
      const close = findSquareCloser(content, i + 2);
      squareScannedTo = close < 0 ? content.length : close + 2;
      if (
        close > indented[blockIndex].start &&
        flowIndent(content, close, true) !== -1 &&
        restOfLineIsBlank(content, close + 2) &&
        !hasDisplayBoundary(content, i, close)
      ) {
        while (indented[blockIndex]?.end <= close) blockIndex++;
      }
    }

    if (char === '\\' && content.startsWith('\\verb', i) && !isEscapedByBackslashRun(content, i)) {
      VERB_RE.lastIndex = i;
      if (VERB_RE.test(content)) {
        pushProtected(i, VERB_RE.lastIndex, 'verb');
        i = VERB_RE.lastIndex;
        continue;
      }
    }

    if (char === '<') {
      // Only match known HTML tags to avoid false positives with angle brackets
      // in markdown links (<Slides Demo>), math comparisons ($a < b$), etc.
      // Use sticky regex to match at position i without creating a substring.
      const tagMatch = htmlTagAt(content, i);
      if (tagMatch) {
        let endIndex = i + tagMatch[0].length;
        // For literal-content tags (code/pre/math/...), protect the paired
        // <tag>...</tag> region so inner `$` never enters LaTeX processing.
        const tagName = tagMatch[1].toLowerCase();
        const isOpeningPairedTag = opensLiteralTag(tagMatch);
        if (isOpeningPairedTag) {
          const closeRegex = LITERAL_CONTENT_CLOSE_REGEX[tagName];
          closeRegex.lastIndex = endIndex;
          const closeMatch = closeRegex.exec(content);
          if (closeMatch) {
            endIndex = closeMatch.index + closeMatch[0].length;
          } else {
            // Streaming: closing tag hasn't arrived yet. Protect everything
            // to the end of input so inner `$` etc. aren't mutated before
            // the closer shows up in a later chunk. A tag that never closes
            // (prose mentioning `<code>`) keeps the rest of the document out
            // of math conversion; see the LITERAL_CONTENT_TAGS doc comment.
            endIndex = content.length;
          }
        }
        // Paired literal regions delimit; a tag spanning a line ending must
        // delimit too (one mask would swallow the line ending); every other
        // tag is a soft atom of the run it sits in.
        pushProtected(
          i,
          endIndex,
          isOpeningPairedTag ? 'literal' : hasLineEnding(content.substring(i, endIndex)) ? 'multilineTag' : 'tag'
        );
        i = endIndex;
        continue;
      }
    }

    i += 1;
  }

  if (fence) pushProtected(fence.start, content.length, 'code');

  // Push remaining text
  if (lastIndex < content.length) {
    segments.push({ kind: 'text', text: markers.substring(lastIndex) });
  }

  return segments;
}

/** A `$` that reads as currency from what FOLLOWS it: `$5`, `$1,000.50`,
 *  `$4.2M`. Decided by the rest of its line (see escapeCurrencyDollarSigns). */
const CURRENCY_REGEX = /(?<![\\$])\$(?!\$)(?=\d+(?:,\d{3})*(?:\.\d+)?(?:[KMBkmb])?(?:\s|$|[^a-zA-Z\d]))/g;
/** A `$` that reads as currency from what PRECEDES it:
 *  - right after a number: `5$`, `1,000.50$`;
 *  - right after a one-to-three-letter uppercase currency code that starts
 *    a word: `US$`, `CA$`, `A$`, `HK$`, `NZ$`, `S$` (`xUS$` is not one).
 *  Both take the trailing rule of CURRENCY_REGEX (whitespace, end
 *  or a non-alphanumeric next), so `US$5` and `5$6` stay CURRENCY_REGEX's
 *  and `5$x` is nobody's. Without this rule these `$` opened inline math:
 *  `costs 5$ and 10$` became `costs 5$$ and 10$$`, an inlineMath " and 10".
 *  Decided by the line BEFORE it: a `$` that closes an open inline span
 *  (`$x = 5$`, `$A$`) is a delimiter, not currency. */
const CURRENCY_SUFFIX_REGEX = /(?:(?<=\d)|(?<=(?:^|[^A-Za-z\d])[A-Z]{1,3}))\$(?!\$)(?=\s|$|[^A-Za-z\d])/g;

/** The trailing form with a space before the sign, as French writes it:
 *  `10,50 $` with a no-break space (U+00A0 or U+202F) or a plain one.
 *  A space before a `$` also ends many formulas and precedes many openers
 *  (`Exercice 2 $ xy - z $ puis $a=4$`). `trailsAmount` reads the pair the
 *  `$` would open, up to the next delimiter on its line, and what a
 *  following `$` touches.
 *  - Nothing a formula starts with follows the sign: the end of the line,
 *    punctuation with or without a space before it (`$.`, `$ ;`, `$ :`,
 *    `$ »`), a mark of emphasis (`**10 $**`, `$ **TTC**`), an operator set
 *    off from what follows or the bar that ends a table cell (`$ + 2 $`,
 *    `$ | 12 $ |`). A formula starts with an operand, a bracket, a command
 *    or a sign that touches its operand (`$ x`, `$ (`, `$ -x`, `$.5`).
 *    A closed expression can also separate a sign from its operand.
 *  - The text reads as prose: a word no formula is written with, in
 *    letters outside ASCII and Greek however few (`à`, `unité`, `以及`),
 *    two words in a row (`hors taxes`), a word before a number (`plus 2`)
 *    or before the punctuation of a clause (`environ,`, `pour ;`).
 *    Marks of emphasis and brackets around words do not part them
 *    (`hors **taxes**`, `(voir [ici](/doc))`).
 *  - The text holds one word and nothing of a formula, and the next `$`
 *    does not close (`dollarAfter`): there is none, or it opens a formula
 *    of its own, touching an operand (`$ et $r$`) or set off from text
 *    that reads as one (`$ et $ x + y $`). A `$` that closes has
 *    punctuation, prose or the end of the line after it (`$ xy $ et`,
 *    `$ AB $.`).
 *  TeX (`\ ^ _ = { } < >`), an operator between operands (`xy - z`,
 *  `AB / CD`) or a product of letters (`a b`) is evidence of a formula.
 *  In the plain-space form that already reads as a price (`5 $ now`),
 *  a closed pair needs TeX, an operator or a term set off by spaces
 *  with evidence that the next dollar closes it.
 *  Like the other trailing forms it is currency only when no inline span is
 *  open before it on the line (`$x = 2 $ et` closes). */
// A computed amount may end with a delimiter in place of a digit.
// Stop at the next delimiter so unclosed openers cost one scan.
const CURRENCY_SPACED_SUFFIX_REGEX =
  /(?:\d|(?<![\\$])\$|\\\((?:[^$\\\r\n]|\\(?![()]))*\\\))[ \u00a0\u202f](?=\$(?!\$))/g;
/** Look past a detached sign only within a span ending at a dollar. */
function startsFormula(span: string, start: number, bounded = false): boolean | 'term' | 'expression' | 'cells' {
  const c = span[start];
  const next = span[start + 1] ?? '';
  if (/[\p{L}\p{N}\\([{]/u.test(c)) return true;
  // A decimal written without its zero.
  if (c === '.' || c === ',') return /\d/.test(next);
  if (/[-+|\u2212\u00b1\u2213]/.test(c)) {
    if (/\S/.test(next) && (c !== '|' || !bounded)) return true;
    if (!bounded || span.includes('](')) return false;
    let body = span.slice(start + 1);
    let cells = false;
    if (c === '|') {
      // Group the operands and keep their connecting operators. This
      // reads |x| + |y| as a sum while rejecting empty or unmatched bars.
      const parts = body.split('|');
      if (parts.length % 2 || body.includes('\\|')) return false;
      for (let i = 0; i < parts.length; i += 2) {
        if (!parts[i].trim() || (i && !SPAN_OPERATOR.test(parts[i - 1]) && !SPAN_TEX.test(parts[i - 1]))) return false;
      }
      const tail = parts[parts.length - 1].trimStart();
      if (/^\d/.test(tail)) return false;
      if (!tail && parts.length === 2 && /\S/.test(next)) return true;
      cells = /^[-+\u2212]\s*\d[\d.,\s]*$/.test(tail);
      body = parts.join(' ');
    } else if (!/\p{L}/u.test(body)) {
      // A charge or discount can include a total (10 $ + 2 = 12 $).
      // A numeric expression with a relation is stronger evidence.
      if (!SPAN_TEX.test(body) || /^[\d.,\s]+=[\d.,\s]+$/.test(body)) return false;
    }
    if (body.includes('|')) return false;
    if (/^\s*\p{L}\s*$/u.test(body) && !PROSE_LETTER.test(body.trim())) return 'term';
    const kind = spanKind(body, true);
    if (kind !== 'tex' && kind !== 'algebra') return false;
    return cells ? 'cells' : 'expression';
  }
  return /(?![=<>~])\p{Sm}/u.test(c) && next !== '' && /\S/.test(next);
}
/** A complete operation starting with an absolute value. A single
 *  term alone might just be the cell between two formulas.
 *  @internal Shared with the preview tail. */
export function barExpression(body: string): boolean {
  const start = body.search(/\S/);
  if (body[start] !== '|') return false;
  const kind = startsFormula(body, start, true);
  return kind === 'expression' || kind === 'cells';
}
const SPAN_TOKEN = /[\p{L}\p{M}]+|\d+(?:[.,]\d+)*|\S/gu;
const SPAN_TEX = /[\\^={}<>]|[\p{L}\p{N})\]]_[\p{L}\p{N}{(\\]/u;
const SPAN_OPERATOR = /[-+/|\u2212\u00b1\u2213\u00d7\u00f7\u00b7]|\p{Sm}/u;
const PROSE_LETTER = /(?!\p{Script=Greek})\P{ASCII}/u;
type SpanKind = 'tex' | 'prose' | 'algebra' | 'call' | 'word' | undefined;
/** How the text between two `$` reads, by its strongest evidence. */
function spanKind(span: string, priced = false): SpanKind {
  const tex = SPAN_TEX.exec(span);
  if (tex && !priced) return 'tex';
  // A price may have prose before a script or command. Read up to it
  // in the operand pass. A relation like '=' still needs both operands.
  const script = tex && !SPAN_OPERATOR.test(tex[0]) ? tex.index : -1;
  const first = span.search(/\S/);
  let algebra = false;
  let numericCall = false;
  let word = false;
  // The last operand, while only spaces, brackets and marks of emphasis
  // have followed it.
  let previous: { letters: boolean; length: number; end: number } | undefined;
  // An operator stands after an operand and waits for the next one.
  let operator = false;
  let markEnd = 0;
  let emphasis = false;
  const blank = (at: number) => at < 0 || at >= span.length || !/\S/.test(span[at]);
  for (const m of span.matchAll(SPAN_TOKEN)) {
    const token = m[0];
    const at = m.index;
    if (script >= 0 && at >= script && !blank(script + 1)) return numericCall ? 'prose' : 'tex';
    const end = at + token.length;
    const letters = /[\p{L}\p{M}]/u.test(token[0]);
    if (letters || /\d/.test(token[0])) {
      // A letter outside ASCII and Greek, or a mark on one, writes a word
      // however short (à, 的), never a variable.
      if (letters && PROSE_LETTER.test(token)) return 'prose';
      // An attached call can stand for an operand. Only inspect its
      // own arguments (stop at either parenthesis), never the rest of
      // the line. A word or a percentage in parentheses can be a price.
      if (letters && span[end] === '(' && (operator || at === first)) {
        const call = /^\(([^()]+)\)\s*(\S|$)/u.exec(span.slice(end));
        if (call && !/[^\p{L}\d.,+*/\s\u2212-]|\p{L}{2}/u.test(call[1])) {
          const [, args, next] = call;
          // A number or list distinguishes sin(2x) and f(x, y) from
          // the lone term sin(x), which waits for its right delimiter.
          if (!operator && !next && /[\d,]/.test(args)) return 'call';
          // A numeric call can name a charge (fee(2) + tax(5) = 20).
          // Defer that reading until every call has supplied its own
          // argument evidence, in either order.
          const variable = /\p{L}/u.test(args);
          if (operator) {
            if (variable) numericCall = false;
            continue;
          }
          if (priced && !next && variable) continue;
          if (SPAN_OPERATOR.test(next) && (tex || /^\s*\p{L}+\(/u.test(span.slice(end + call[0].length)))) {
            numericCall = !variable && token.length > 1;
            continue;
          }
        }
      }
      const length = letters ? token.length : 0;
      // When the sign already reads as currency, a word before an
      // operator can still be prose (5 $ now + 10 $, 5 $ each = 10 $).
      // Even a short code may quote a second price (5 $ US / 8 $).
      if (priced && (length >= 3 || (word && !letters))) return 'prose';
      if (length >= 2) word = true;
      if (operator) algebra = true;
      else if (previous) {
        if (previous.letters && previous.length >= 2) {
          // Two words in a row, not a product of two pairs (dx dy), or a
          // word before a number.
          if (!letters || (length >= 2 && Math.max(previous.length, length) >= 3)) return 'prose';
        } else if (!priced && previous.letters && letters && length < 2) {
          // Two letters alone can be a product outside a price.
          algebra = true;
        }
      }
      previous = { letters, length, end };
      operator = false;
      continue;
    }
    if (/[()[\]"\u00ab\u00bb\u201c\u201d\u2018~]/.test(token)) {
      // A bracket or a quotation mark that closes a word is part of it
      // for the punctuation after it ((TTC).).
      if (previous?.end === at) previous.end = end;
      continue;
    }
    if (token === '*' || token === '_') {
      // Check the whitespace around each run of identical marks once.
      // Outside emphasis each star still updates the pending operator.
      if (at >= markEnd) {
        markEnd = end;
        while (span[markEnd] === token) markEnd++;
        emphasis = blank(at - 1) !== blank(markEnd);
      }
      if (emphasis) {
        if (priced) return 'prose';
        continue;
      }
      if (token === '_') {
        previous = undefined;
        continue;
      }
    } else if ((token === '-' || token === '/') && previous?.letters && previous.length >= 2 && previous.end === at) {
      // A compound word (peut-être, and/or), or a product of two pairs
      // written without spaces: one word either way.
      if (/^[\p{L}\p{M}]{2}/u.test(span.slice(end, end + 4))) {
        previous = undefined;
        continue;
      }
    } else if (/[,.;!?\uff0c\u3002\uff1b\uff01\uff1f\u3001]/.test(token)) {
      // A word ends a clause; a space may stand before the mark, and
      // follows it unless the mark is a wide one.
      if (
        previous?.letters &&
        previous.length >= 2 &&
        !/\S/.test(span.slice(previous.end, at)) &&
        (blank(end) || token > '\u00ff')
      )
        return 'prose';
      previous = undefined;
      operator = false;
      continue;
    } else if (!SPAN_OPERATOR.test(token)) {
      previous = undefined;
      operator = false;
      continue;
    }
    operator = !!previous;
    previous = undefined;
  }
  if (numericCall) return 'prose';
  return algebra ? 'algebra' : word ? 'word' : undefined;
}

// An identifier with a multi-letter prefix, never a-b, x-1 or x_i-1.
const DISPLAY_LABEL = /^[A-Za-z]{2,}\d*(?:[-:][A-Za-z0-9]+)+$/;
const DISPLAY_ATTRIBUTE =
  /(?:#[\p{L}\p{N}_.:-]+|\.[\p{L}_][\p{L}\p{N}_-]*|([A-Za-z_][\w:.-]*)\s*=\s*(?:"[^"]*"|'[^']*'|([\w:.-]+%?)))(?:\s+|$)/uy;

function attributeWord(value: string): boolean {
  return /^[a-z]{3,}$/.test(value) || DISPLAY_LABEL.test(value);
}

function displayMetadata(line: string): boolean {
  const text = line.trim();
  // A standalone label needs a number or a word, so ab-c stays algebra.
  if (DISPLAY_LABEL.test(text) && /\d|[A-Za-z]{3}/.test(text)) return true;
  if (/^\\label\{[^{}]+\}$/.test(text)) return true;
  const attrs = text.startsWith('{') && text.endsWith('}') ? text.slice(1, -1).trim() : text;
  // Read complete tokens from left to right. Only a token starting with
  // a dot can mark a class, never the decimal point in {x=1.5}.
  let marked = false;
  for (let at = 0; at < attrs.length;) {
    DISPLAY_ATTRIBUTE.lastIndex = at;
    const token = DISPLAY_ATTRIBUTE.exec(attrs);
    if (!token) return false;
    const [, key, bare] = token;
    // An id, class or quoted assignment is explicit. For bare assignments
    // require a word-like key (width=50%) or a short key with a named
    // value (id=eq-1), so a=b, xy=1 and x_i=2 remain equations.
    if (!bare) marked = true;
    else if (!SPAN_TEX.test(bare)) marked ||= attributeWord(key) || (/^[a-z]{2}$/.test(key) && attributeWord(bare));
    at = DISPLAY_ATTRIBUTE.lastIndex;
  }
  return marked;
}

/** Whether the text after a line-start `$$` on its own line is part of the
 *  formula rather than remark-math metadata: it reads as TeX (`\frac{a}{b}`,
 *  `E = mc^2`, `\begin{aligned}`) or as algebra (`a + b`). Words, attribute
 *  blocks and labels stay metadata (`$$ label`, `$$ {#eq:1}`, `$$ eq-1`).
 *  @internal Shared with the preview tail and the parser, so all read the
 *  line alike. */
export function displayOpenerIsFormula(line: string): boolean {
  if (displayMetadata(line)) return false;
  const kind = spanKind(line);
  return kind === 'tex' || kind === 'algebra';
}
/** A following explicit formula has its own TeX. As in the preview, even
 *  an unclosed opener starts it. For `\[`, rule out images and check
 *  for a link only once, bounded by the same dollar or line ending.
 *  `closer` is the next dollar only when it can delimit a formula. */
function dollarSpan(text: string, at: number): { end: number; closer: number; dollar: boolean; explicit?: boolean } {
  let end = at + 1;
  let square = -1;
  for (; end < text.length; end++) {
    const c = text.charCodeAt(end);
    if (c === 36 /* $ */ || c === 10 || c === 13) break;
    if (c !== 92 /* \ */) continue;
    // A lone backslash after a space is not yet evidence of a command.
    const next = text[end + 1];
    if (!next && /\s/.test(text[end - 1])) break;
    if (next === '(' && !isEscapedByBackslashRun(text, end)) break;
    if (square < 0 && next === '[' && text[end - 1] !== '!' && !isEscapedByBackslashRun(text, end)) square = end;
  }
  if (square >= 0) {
    const span = text.slice(square, end);
    if (!span.includes('\\]') || findSquareCloser(span, 2) !== -1) end = square;
  }
  if (text[end] === '\\') return { end, closer: -1, dollar: false, explicit: end + 1 < text.length };
  if (text.charCodeAt(end) !== 36) return { end, closer: -1, dollar: false };
  if (text.charCodeAt(end - 1) === 92 /* \ */) return { end: end - 1, closer: -1, dollar: true };
  return { end, closer: text.charCodeAt(end + 1) === 36 ? -1 : end, dollar: true };
}
const LINK_DESTINATION = /\]\([^()\s]*\)/g;
const unlinked = (text: string) => (text.includes('](') ? text.replace(LINK_DESTINATION, ']') : text);
/** What the text after the `$` at `at` says up to the next delimiter or line
 *  ending. It opens a formula of its own when it touches an operand
 *  (`$r`) or is set off from text that reads as a
 *  formula (`$ x + y $`, `$ x $`); it closed one when punctuation, an
 *  operator or prose follows (`$.`, `$ + `, `$ et`). `undefined` when the
 *  line has not said yet: nothing after it, or letters and numbers that no
 *  `$` has ended.
 *  @internal exported for the preview tail (module path only). */
export function dollarAfter(
  text: string,
  at: number,
  context?: 'price' | 'term' | 'following'
): 'opens' | 'closes' | undefined {
  const priced = context === 'price';
  const amount = priced || context === 'term';
  const first = text[at + 1] ?? '';
  if (/[\p{L}\p{N}\\({[]/u.test(first)) return amount && PROSE_LETTER.test(first) ? 'closes' : 'opens';
  const { end, closer, dollar, explicit } = dollarSpan(text, at);
  const rest = text.slice(at + 1, end);
  const start = rest.search(/\S/);
  if (start < 0) return closer < 0 && !explicit ? undefined : 'closes';
  // The preview may have escaped the last dollar to compare readings.
  const opening = startsFormula(rest, start, dollar);
  if (!opening) return 'closes';
  if (opening === 'expression' || opening === 'cells') return 'opens';
  // A plain-space price needs more than another lone word: the next
  // span may still grow into an expression (10 $ et $ xy + z $).
  // A link destination, even while being typed, belongs to prose.
  if (amount && rest.includes('](')) return 'closes';
  // A display opener, including the preview's marker pair, is an
  // independent delimiter too. A backslash-escaped dollar is not.
  if (priced && !explicit && closer < 0) return text[end] === '$' ? 'closes' : undefined;
  // A further short pair might be the connector after a price and a
  // formula (10 $ et $ xy $ a $x_i$). Only a real close with punctuation
  // settles a tie between two such readings.
  if (context === 'following' && dollar && spacedTerm(rest)) {
    const after = closer < 0 ? '' : (text[closer + 1] ?? '');
    return /\S/.test(after) && !startsFormula(text, closer + 1) ? 'opens' : undefined;
  }
  const kind = spanKind(unlinked(rest));
  if (priced && !explicit && (kind === 'word' || !kind)) {
    // Only a possible price looks one delimiter further. The following
    // span never starts another lookahead.
    if (spanKind(rest, true) === 'prose' || dollarAfter(text, closer, 'following') === 'opens') return 'closes';
    return undefined;
  }
  if (kind === 'prose' || kind === 'word') return 'closes';
  return kind || dollar ? 'opens' : undefined;
}
/** One word alone between the dollars at `opener` and `closer`: the pair
 *  `dollarAfter` settles (`10 $ pour $x$` against `Soit 2 $ xy $ et`). */
export function wordBetween(text: string, opener: number, closer: number): boolean {
  return spanKind(unlinked(text.slice(opener + 1, closer))) === 'word';
}
/** A single term with spaces at both ends. Never join prose across a
 *  price (5 $ a b et $y_i$).
 *  @internal Shared with the preview tail. */
export function spacedTerm(body: string, kind = spanKind(body, true)) {
  if ((!kind || kind === 'word') && /^ [A-Za-z]\S*\s+$/.test(body)) return kind ?? 'term';
}
function trailsAmount(text: string, at: number, priceCells: (at: number, span: string) => boolean): boolean {
  const { end, closer } = dollarSpan(text, at);
  const rest = text.slice(at + 1, end);
  const start = rest.search(/\S/);
  // An empty interval cannot supply a formula (10 $ $x$).
  if (start < 0) return true;
  // A formula does not establish a price. Keep a possible next formula
  // even when it starts with a loose operator or contains only a term.
  const afterFormula = !/\d/.test(text[at - 2]);
  // A bar touching its operand can preview before the closer. A
  // protected dollar, including the preview's held price, cannot close it.
  if (rest[start] === '|' && text[end] === '\\' && text[end + 1] === '$') return true;
  const opening = startsFormula(rest, start, closer >= 0);
  if (opening === 'cells') return priceCells(at, rest);
  if (opening === 'expression') return false;
  if (!opening && !(afterFormula && rest[start] !== '|' && SPAN_OPERATOR.test(rest[start]))) return true;
  // Keep the old plain-space price as a fallback. A closed formula
  // (`2 $ x_i=5 $`) can displace it. A prefix or a link cannot.
  const priced = !afterFormula && text[at - 1] === ' ' && /^ [A-Za-z]/.test(rest);
  if (priced && closer < 0) return true;
  const body = unlinked(rest);
  if (body !== rest && (priced || (afterFormula && (closer < 0 || spanKind(rest) === 'prose')))) return true;
  // Matching no-break spaces bind both signs to numbers. A unit code
  // on each side of the slash distinguishes two prices from an exercise.
  // Keep the formula reading until the second code starts.
  if (
    !afterFormula &&
    closer >= 0 &&
    rest.at(-1) === text[at - 1] &&
    /^[ \t]+[A-Z]{2,3}[ \t]+\/[ \t]+\d+(?:[.,]\d+)?[\u00a0\u202f]$/.test(rest) &&
    /^[ \t]+[A-Z]{1,3}(?![\p{L}\p{M}\p{N}_])/u.test(text.slice(closer + 1))
  )
    return true;
  const kind = spanKind(body, priced);
  if (kind === 'tex' || kind === 'algebra') return false;
  // A short operand can also be a price label or a table cell.
  // Keep the next opener in 10 $ fee(2) $x$, 10 $ [a](/doc) $x$
  // or 10 $ | A | $x$.
  const term = kind === 'call' || opening === 'term' || body !== rest;
  if (!term && priced) return !spacedTerm(body, kind) || dollarAfter(text, closer, 'price') !== 'closes';
  if (kind === 'prose') return true;
  if (!term && kind !== 'word') return false;
  if (closer < 0) return true;
  if (term && !start) return false;
  if (afterFormula) {
    // A word touching its delimiter stays paired. Even a loose one can
    // precede prose without a space, as in `$ xy $成立`.
    if (!start || !/\s$/.test(rest)) return false;
    const following = dollarSpan(text, closer);
    if (!following.dollar) return false;
    const next = unlinked(text.slice(closer + 1, following.end)).trim();
    const right = spanKind(next);
    if (right === 'prose' || (right === 'word' && /\s/.test(next))) return false;
  }
  return dollarAfter(text, closer, term ? 'term' : undefined) === 'opens';
}

interface CurrencyCandidate {
  index: number;
  /** CURRENCY_REGEX form (`$5`): decided by the rest of its line. Otherwise
   *  a trailing form, decided by the line before it. */
  leading: boolean;
  /** Leading form only: where its rest-of-line count stops — the next
   *  leading candidate, or the end of the text. */
  restEnd: number;
}
// `convertLatexDelimiters` matches \[...\] and \(...\) as LaTeX delimiters,
// but excludes:
// - !\[...\] (markdown image)
// - \[...\]( (markdown link)
// It used to be this regex, which is still its specification (and the oracle
// of its differential test):
//   /(?<!!)\\\[([\S\s]*?[^\\])\\](?!\()|\\\((.*?)\\\)/g
// The lazy bodies made it quadratic: every unclosed `\(` rescanned to the
// end of its line and every unclosed `\[` to the end of the text, so 20k
// bare `\(` took 158 ms and 20k bare `\[` 310 ms, 4x that at 40k. The
// hand-written scan below finds closers with `indexOf` and remembers
// where a search failed: a later opener of the same kind searches a suffix
// of the failed range, so it fails too and is skipped.
const ARRAY_COL_SPEC_OR_PIPE_REGEX = /(\\begin\{(?:array|tabular[x*]?)\}\{[^}]*\})|(?<!\\)\|/g;
// Display $$ allows multiline (the blank-line bound on a mid-line opener is
// applied by the exec loop in escapeLatexPipes, not here); inline $ forbids
// newlines (consistent with SINGLE_DOLLAR_REGEX).
// Both display delimiters use EXACTLY the delimiter lexicon of
// findUnclosedDelimiter / isEscapedByBackslashRun: a `$$` preceded by
// an EVEN run of backslashes (zero included) is a delimiter, an odd run
// escapes it — nothing else matters, in particular not a preceding `$`
// (`$$$$` is an empty display, `\$$$x$$` opens at the second `$`). The
// incremental wrapper freezes on that lexicon's verdict, so any other rule
// here diverges from it: the old escape-blind opener let `Cost \$$x$ … |
// table |` pair with a `$$` far below and rewrite the table's pipes
// (2026-08-19 review r2 P1-1), and a `(?<![\\$])` guard disagreed on `$$$$`
// / `\$$$` (oracle re-check). Inline stays as it was (line-local; the cut is
// a line start, so it cannot pair across a freeze).
const EVEN_BACKSLASHES = String.raw`(?<=(?:^|[^\\])(?:\\\\)*)`;
const LATEX_BLOCK_REGEX = new RegExp(
  String.raw`${EVEN_BACKSLASHES}\$\$([\S\s]*?)${EVEN_BACKSLASHES}\$\$|(?<![\\$])\$(?!\$)((?:[^$\n]|\\\$)*?)(?<![\\` +
    '`' +
    String.raw`])\$(?!\$)`,
  'g'
);
const TEXT_COMMAND = '\\text{';
const SINGLE_DOLLAR_REGEX = /(?<![\\$])\$(?!\$)((?:[^$\n]|\\[$])+?)(?<!\\)(?<!`)\$(?!\$)/g;

/** Bare `$` count in `str[from, to)`: a `$` not preceded by `\\` or `$` and
 *  not followed by `$` (the old NO_ESCAPED_DOLLAR_REGEX rule), with the
 *  characters just outside the range supplied so a range can be counted in
 *  isolation and summed with its neighbours: `prev` stands in for
 *  `str[from - 1]`, `next` for `str[to]`. */
function countBareDollars(str: string, from: number, to: number, prev: string, next: string): number {
  let n = 0;
  for (let j = from; j < to; j++) {
    if (str.charCodeAt(j) !== 36 /* $ */) continue;
    const before = j > from ? str[j - 1] : prev;
    const after = j + 1 < to ? str[j + 1] : next;
    if (before !== '\\' && before !== '$' && after !== '$') n += 1;
  }
  return n;
}

// Don't let a price borrow TeX from a separate formula before the next
// dollar. Unlike a preview, releasing a pair of dollars needs a real
// closer in that interval. The body here already starts after the dollar.
function beforeExplicitFormula(body: string): string {
  if (!body.includes('\\')) return body;
  const { end, explicit } = dollarSpan(body, -1);
  if (!explicit) return body;
  const close = body[end + 1] === '[' ? findSquareCloser(body, end + 2) : body.indexOf('\\)', end + 2);
  return close < 0 || isEscapedByBackslashRun(body, close) ? body : body.slice(0, end);
}

// When the count would pair a leading price with a later dollar, the
// words after the price must read as prose even without the next number:
// "5 [en ligne](/web) ou 7" does, "2 sin 3" does not. Leave arithmetic and
// TeX alone. A trailing price outside any formula must still be found.
function priceBeforeProse(line: string, body: string, trailing: boolean): boolean {
  const text = unlinked(body);
  if (SPAN_TEX.test(text) || SPAN_OPERATOR.test(text)) return false;
  const words = /^\d[\d.,]*[KMBkmb]?\s+\D+/.exec(text);
  if (!words) return false;
  const prefix = spanKind(words[0]);
  if (trailing) return prefix === 'prose';
  // One word alone also suffices before an independent formula
  // ($5 pour \(2x\) ou 7 $), never before a number ($2 sin 3$).
  if (prefix !== 'prose' && !(prefix === 'word' && words[0] === text)) return false;
  if (line[body.length] === '\\') return true;
  // A unit can read as prose too ($10 个 $). Only release its closer
  // when it starts a separate formula, never the prose between two.
  if (!/\s$/.test(body)) return false;
  const { closer } = dollarSpan(line, body.length);
  if (closer < 0) return false;
  const next = line.slice(body.length + 1, closer);
  const kind = spanKind(next);
  return kind === 'tex' || kind === 'algebra' || (kind !== 'prose' && /^\d*[\p{L}\p{M}]+$/u.test(next));
}

/**
 * Escape currency dollar signs (e.g. $100, $1,000.50) so they are not
 * misinterpreted as LaTeX delimiters.
 *
 * The tricky part: a `$` followed by digits might still be inside a LaTeX
 * expression (e.g. `$8.29 \text{ B} \times 4$`). We detect this by checking
 * whether there is an odd number of unescaped `$` on the same line after the
 * current match — if so, the current `$` is a LaTeX opener, not currency.
 *
 * The trailing forms (`5$`, `US$`, `5 $ now`) use
 * the mirror check: an odd number of bare `$` on the processed line BEFORE
 * them means an inline span is open and this `$` closes it. The leading
 * form's rest-of-line count stops at the next LEADING candidate, as it
 * always did — a trailing candidate in that stretch is still a bare `$` to
 * it, so `$8.29 \times 4$` keeps its opener unescaped and its `4$` reads
 * as the closer.
 */
function escapeCurrencyDollarSigns(text: string, tableContext?: () => TableState): string {
  const parts: string[] = [];
  let lastIndex = 0;
  const leading = Array.from(text.matchAll(CURRENCY_REGEX), (m) => m.index);
  const trailing = Array.from(text.matchAll(CURRENCY_SUFFIX_REGEX), (m) => m.index);
  // A pair of bars and a signed number can also be two cell boundaries.
  // In a table try that reading first, then check the whole row with the
  // other amounts and formulas already paired.
  let possible: Set<number> | undefined;
  let table: TableState | undefined;
  let scanned = 0;
  const priceCells = (at: number, span: string) => {
    table ??= tableContext?.() ?? { columns: 0, atLineStart: true };
    const before = text.slice(scanned, at);
    scanTableLines(before, table);
    scanned = at;
    const start = Math.max(before.lastIndexOf('|'), before.lastIndexOf('\r'), before.lastIndexOf('\n'));
    if (!table.columns && before[start] !== '|') return false;
    const cell = before.slice(start + 1).trim();
    const right = span.slice(span.lastIndexOf('|') + 1).trimStart();
    // A tight sign or matching no-break spaces can mark labelled prices.
    const amount = /^[-+\u2212]?[\d.,\s]+$/.test(cell) || (/\d/.test(cell) && /^(?:\$|\\\()/.test(cell));
    if (!amount && !/\d/.test(right[1]) && !(text[at - 1] !== ' ' && text[at - 1] === span.at(-1))) return false;
    if (table.columns) (possible ??= new Set()).add(at);
    return true;
  };
  // The spaced forms are disjoint from the others by what stands around the
  // `$`. Most texts have none: the list above is then already in order.
  let spaced = 0;
  for (const m of text.matchAll(CURRENCY_SPACED_SUFFIX_REGEX)) {
    const at = m.index + m[0].length;
    if (trailsAmount(text, at, priceCells)) spaced = trailing.push(at);
  }
  if (spaced) trailing.sort((a, b) => a - b);
  // Both lists in text order, merged. The two regexes are disjoint by
  // their lookarounds; should a `$` ever satisfy both, the leading form
  // decides it.
  const candidates: CurrencyCandidate[] = [];
  let t = 0;
  for (let l = 0; l < leading.length; l++) {
    const index = leading[l];
    while (t < trailing.length && trailing[t] < index) {
      candidates.push({ index: trailing[t], leading: false, restEnd: 0 });
      t += 1;
    }
    if (t < trailing.length && trailing[t] === index) t += 1;
    candidates.push({ index, leading: true, restEnd: l + 1 < leading.length ? leading[l + 1] : text.length });
  }
  for (; t < trailing.length; t++) candidates.push({ index: trailing[t], leading: false, restEnd: 0 });
  // The trailing candidates, for the leading form's second count below.
  let trailingSet: Set<number> | undefined;

  // Track the processed content of the current line incrementally, as its
  // bare-`$` COUNT plus its last two characters: the parity check below used
  // to re-scan the whole processed line on every match, O(line²) for a line
  // with many currency hits (12 KB table row: 59 ms per frame; 8 KB: 243 ms
  // — 2026-08-19 review r2 P2-1). Appending a piece adds its own count plus
  // a seam correction (the previous last `$` loses its "not followed by `$`"
  // when the piece starts with `$`).
  //
  // The line's text itself is NOT kept. It was, as `currentLineProcessed +=
  // piece`, and only ever read for its last two characters — but reading
  // one character of a string V8 has just concatenated flattens the rope,
  // O(line) per match, so a 240 KB line holding 32k `$` spent 2.5 of its
  // 3.0 s here. The two characters are all the seam corrections need; `''`
  // stands for "no such character", as before.
  let lineLast = '';
  let lineBeforeLast = '';
  let currentLineDollars = 0;
  const appendToLine = (piece: string): void => {
    if (piece.length === 0) return;
    const prevLastCounted = lineLast === '$' && lineBeforeLast !== '\\' && lineBeforeLast !== '$';
    if (prevLastCounted && piece[0] === '$') currentLineDollars -= 1;
    currentLineDollars += countBareDollars(piece, 0, piece.length, lineLast, '');
    if (piece.length >= 2) {
      lineBeforeLast = piece[piece.length - 2];
      lineLast = piece[piece.length - 1];
    } else {
      lineBeforeLast = lineLast;
      lineLast = piece;
    }
  };
  const resetLine = (rest: string): void => {
    lineLast = '';
    lineBeforeLast = '';
    currentLineDollars = 0;
    appendToLine(rest);
  };

  // An escaped price (5$) is not a closing delimiter in either pass.
  const followsPrice = (at: number, price: number) => price >= 0 && at === price + 2 && /\s/.test(text[at - 1]);
  const pairs: { at: number; part: number }[] = [];
  let inserted = 0;
  let escaped = -1;
  for (const candidate of candidates) {
    const segment = text.substring(lastIndex, candidate.index);
    parts.push(segment);

    // Update the line state: keep only content after the last newline.
    const newlineIdx = Math.max(segment.lastIndexOf('\n'), segment.lastIndexOf('\r'));
    if (newlineIdx !== -1) {
      resetLine(segment.substring(newlineIdx + 1));
    } else {
      appendToLine(segment);
    }

    let needEscape = true;
    // Only the FIRST line after this match matters below; bound the slice
    // by the next line ending instead of splitting the whole remainder into
    // a line array on every match — O(remainder) per frame on the hot path
    // for the last match (2026-08-19 review).
    const restStart = candidate.index + 1;
    // A trailing form has no rest to count; its verdict comes from the
    // line before it, below.
    const restEnd = candidate.leading ? candidate.restEnd : restStart;
    let firstLineBeforeNextMatch = '';
    if (restEnd - restStart > 0) {
      let eol = restEnd;
      for (let k = restStart; k < restEnd; k++) {
        const c = text.charCodeAt(k);
        if (c === 10 /* \n */ || c === 13 /* \r */) {
          eol = k;
          break;
        }
      }
      firstLineBeforeNextMatch = text.substring(restStart, eol);
    }
    const restDollars = countBareDollars(firstLineBeforeNextMatch, 0, firstLineBeforeNextMatch.length, '', '');
    const odd = restDollars % 2 !== 0;
    if (odd) {
      // Parity of `processed line + firstLineBeforeNextMatch` (the current
      // `$` itself excluded), summed from the two counts with the seam
      // corrected both ways.
      const lLastCounted = lineLast === '$' && lineBeforeLast !== '\\' && lineBeforeLast !== '$';
      const f0 = firstLineBeforeNextMatch[0];
      let whole = currentLineDollars + restDollars;
      // The line's last `$` is now followed by F's first char.
      if (lLastCounted && f0 === '$') whole -= 1;
      // F's first `$` was counted with an empty predecessor; the line
      // supplies one.
      if (f0 === '$' && (lineLast === '\\' || lineLast === '$') && firstLineBeforeNextMatch[1] !== '$') whole -= 1;
      if (whole % 2 !== 0) needEscape = false;
    }
    if (candidate.leading && trailing.length > 0 && restDollars > 0 && currentLineDollars % 2 === 0) {
      // An odd count can include a trailing price ($5 online or 7 $).
      // Only leave the leading price literal when prose follows it and all
      // the other dollars pair after excluding trailing prices. Start the
      // same pairing check outside a formula for a price, inside for math.
      // An even count: the `$` after this one pair among themselves, or this
      // one opens a formula and a trailing amount stands after its closer
      // (`Pour $5 + x$ articles, le prix est de 10 $.`). It is the second
      // when the text up to the next `$` is a formula on its own evidence
      // (TeX, arithmetic or a number), that `$` opens nothing and touches
      // the end of it (prose can touch it on the right), or follows a space after
      // TeX and has a space or punctuation of either width after it (`$2 = 2 $ puis`; a
      // sum before a space may be a price and its surcharge, `$5 + 2 $ de
      // frais`, and a sign before an operand opens, `$10 + S\&H $-2$`),
      // and the `$` after it pair once each trailing amount that stands
      // outside a formula is left out. A trailing `$` that closes (`$2 = 2
      // $ et $a=4$`) is counted as before: the count was odd.
      const line = firstLineBeforeNextMatch;
      const closer = line.indexOf('$');
      const body = closer > 0 && line[closer - 1] !== '\\' ? beforeExplicitFormula(line.slice(0, closer)) : '';
      const paired = !odd && body.length === closer;
      const kind = paired ? spanKind(body) : undefined;
      const after = line[closer + 1] ?? '';
      trailingSet ??= new Set(trailing);
      const price = odd && after !== '$' && priceBeforeProse(line, body, trailingSet.has(restStart + body.length));
      const opens = /[\p{N}\\({[$]/u.test(after) || (/\p{L}/u.test(after) && !PROSE_LETTER.test(after));
      const formula = /\S/.test(line[closer - 1] ?? '')
        ? !opens && (kind === 'tex' || kind === 'algebra' || (paired && /^\d+(?:[.,]\d+)?$/.test(body)))
        : kind === 'tex' && /^[\s,.;:!?)\u3001\u3002\uff0c\uff01\uff1f\uff1b\uff1a\uff09]?$/.test(after);
      if (price || formula) {
        let open = formula;
        let skipped = -1;
        for (let k = 0; k < line.length; k++) {
          if (line.charCodeAt(k) !== 36 /* $ */) continue;
          const before = k > 0 ? line[k - 1] : '';
          if (before === '\\' || before === '$' || line[k + 1] === '$') continue;
          const at = restStart + k;
          if (!open && trailingSet.has(at) && !followsPrice(at, skipped)) {
            skipped = at;
            continue;
          }
          open = !open;
        }
        if (!open) needEscape = price;
      }
    }
    // Trailing form: currency unless the processed line has an inline span
    // open (odd bare-`$` count before this one), which this `$` closes.
    if (!candidate.leading) needEscape = currentLineDollars % 2 === 0 && !followsPrice(candidate.index, escaped);
    if (needEscape) {
      escaped = candidate.index;
      if (possible?.has(escaped)) pairs.push({ at: escaped + inserted, part: parts.length });
      inserted++;
    }

    const replacement = needEscape ? '\\$' : '$';
    parts.push(replacement);
    // Append to the line state so subsequent parity checks on the same line
    // see the correct count of unescaped `$` (e.g. a left-as-`$` opener that
    // the next match's check must count).
    appendToLine(replacement);
    lastIndex = candidate.index + 1;
  }
  parts.push(text.substring(lastIndex));
  const escapedText = parts.join('');
  if (!tableContext || (!pairs.length && !DOLLAR_BEFORE_BAR.test(escapedText))) return escapedText;

  // A price pair occupies consecutive dollar slots. Releasing both
  // leaves every subsequent dollar's parity unchanged. Fit the whole
  // row before committing, including the cells either side of the pair.
  const state = tableContext();
  let next = 0;
  // Record both kinds of edit against the same offsets in escapedText.
  const edits = new Map<number, string>();
  scanTableLines(escapedText, state, (line, index) => {
    const end = index + line.length;
    const from = next;
    while (next < pairs.length && pairs[next].at < end) next++;
    if (!state.columns || (from === next && !DOLLAR_BEFORE_BAR.test(line))) return;
    const other = state.outside?.(index === 0, end === escapedText.length);
    const { cells, optional, standalone } = rowColumns(line);
    let excess = cells + (other?.columns ?? 0) - state.columns;
    // With several possible readings, protect a following link first.
    // Otherwise keep earlier amounts stable as the row grows.
    for (const linked of [true, false]) {
      // A following link can settle a pair. Otherwise neither an open
      // expression nor a later pair across code can force its release.
      const reserve = linked && !standalone ? 0 : optional + (other?.later ?? 0);
      for (let i = next - 1; i >= from && excess > reserve; i--) {
        const { at, part } = pairs[i];
        if (parts[part + 2] !== '\\$' || parts[part + 1].includes('$')) continue;
        const close = at + 2 + parts[part + 1].length;
        if (edits.has(at) || edits.has(close)) continue;
        if (NEXT_CELL_LINK.test(parts[part + 3]) !== linked) continue;
        edits.set(at, '$');
        edits.set(close, '$');
        excess -= parts[part + 1].split('|').length - 1;
      }
    }
    // GFM drops excess cells. Keep the bars as literal text when the
    // open expression owns them, including a preview's guarded dollar.
    const last = line.lastIndexOf('$');
    if ((standalone && line[last - 1] !== '\\') || (optional && excess > 0)) {
      for (let i = last + 1; i < line.length; i++) {
        if (line[i] === '|') edits.set(index + i, '\\|');
      }
    }
  });
  return edits.size ? escapedText.replace(/\\\$|\|/g, (token, at) => edits.get(at) ?? token) : escapedText;
}

/** The line terminators a regex `.` does not match. */
const isLineTerminator = (c: number): boolean => c === 0x0a || c === 0x0d || c === 0x2028 || c === 0x2029;

/** The closer of a `\[` whose body starts at `bodyStart`: the first `\]` at
 *  or after `bodyStart + 1` (the body is at least one character) whose
 *  preceding character is not a backslash and which is not followed by `(`
 *  — the lazy `([\S\s]*?[^\\])\\](?!\()` of the specification. `-1` when
 *  there is none. */
function findSquareCloser(text: string, bodyStart: number): number {
  let from = bodyStart + 1;
  for (;;) {
    const e = text.indexOf('\\]', from);
    if (e === -1) return -1;
    if (text.charCodeAt(e - 1) !== 0x5c /* \ */ && text.charCodeAt(e + 2) !== 0x28 /* ( */) return e;
    from = e + 1;
  }
}

/**
 * Convert LaTeX bracket delimiters to dollar sign delimiters.
 * Converts \[...\] to $$...$$ and \(...\) to $...$
 *
 * Matches are found left to right and never overlap, exactly as the
 * specification regex quoted above ARRAY_COL_SPEC_OR_PIPE_REGEX would find
 * them. `\[` bodies may span lines; `\(` bodies may not. An
 * opener with no closer stays literal. Linear: a failed `\[` search marks
 * every later `\[` as failed (its range is a suffix of the failed one); a
 * failed `\(` search records the line terminator that stopped it, so every
 * `\(` up to that terminator is skipped, and the `\)` it found is reused
 * for the openers after the terminator.
 *
 * @param text Input string containing LaTeX expressions
 * @param flow Preserve explicit delimiter direction for the Markdown flow scan.
 * @returns String with LaTeX bracket delimiters converted to dollar sign delimiters
 * @modified from https://github.com/lobehub/lobe-ui/blob/master/src/hooks/useMarkdown/latex.ts
 * @internal exported for tests only (module path — not on the package barrel).
 */
export function convertLatexDelimiters(
  text: string,
  flow?: { brackets: Map<number, 'open' | 'close'>; runStartsAtLineStart: boolean }
): string {
  const n = text.length;
  let out = '';
  let last = 0;
  // No `\[` at or after this point closes.
  let squareDead = false;
  // The first `\)` at or after some earlier point: -2 before the first
  // search, -1 when there is none (then there is none later either), else
  // its index, reusable by any opener whose body starts at or before it.
  let roundCloser = -2;
  // A line terminator that stopped a `\(` search: openers whose body starts
  // at or before it see the same terminator before the same `\)`.
  let roundDeadUntil = -1;
  let i = text.indexOf('\\');
  while (i !== -1 && i + 1 < n) {
    const next = text.charCodeAt(i + 1);
    if (next === 0x5b /* [ */) {
      // `![` is an image, not a delimiter.
      if (!squareDead && text.charCodeAt(i - 1) !== 0x21 /* ! */) {
        const e = findSquareCloser(text, i + 2);
        if (e === -1) {
          squareDead = true;
        } else {
          let body = text.slice(i + 2, e);
          if (flow) {
            flow.brackets.set(out.length + i - last, 'open');
            // remark-math reads text on the opening fence as metadata.
            // Only a line-start multiline display needs its own body line.
            const nl = /\r\n?|\n/.exec(body);
            if (
              nl &&
              !restOfLineIsBlank(body, 0) &&
              (restOfLineIsBlank(text, e + 2) || hasDisplayPunctuation(text, e + 2))
            ) {
              const indent = flowIndent(text, i, flow.runStartsAtLineStart);
              if (indent >= 0) body = nl[0] + ' '.repeat(indent) + body;
            }
          }
          out += `${text.slice(last, i)}$$${body}$$`;
          flow?.brackets.set(out.length - 2, 'close');
          last = e + 2;
          i = text.indexOf('\\', e + 2);
          continue;
        }
      }
      // The `[` cannot start a delimiter; resume after it.
      i = text.indexOf('\\', i + 2);
      continue;
    }
    if (next === 0x28 /* ( */) {
      const bodyStart = i + 2;
      if (bodyStart > roundDeadUntil && roundCloser !== -1) {
        if (roundCloser < bodyStart) roundCloser = text.indexOf('\\)', bodyStart);
        if (roundCloser !== -1) {
          let terminator = -1;
          for (let k = bodyStart; k < roundCloser; k++) {
            if (isLineTerminator(text.charCodeAt(k))) {
              terminator = k;
              break;
            }
          }
          if (terminator === -1) {
            out += `${text.slice(last, i)}$${text.slice(bodyStart, roundCloser)}$`;
            last = roundCloser + 2;
            i = text.indexOf('\\', roundCloser + 2);
            continue;
          }
          roundDeadUntil = terminator;
        }
      }
      i = text.indexOf('\\', i + 2);
      continue;
    }
    // Any other `\` pair: the next character may itself start `\[` / `\(`.
    i = text.indexOf('\\', i + 1);
  }
  if (last === 0) return text;
  return out + text.slice(last);
}

/** Ranges of `formula` that KaTeX reads as text, the arguments of the text
 *  commands less the math nested in them, and the ones it shows verbatim.
 *  `closed` says that every group and nested formula ends. */
function textRanges(formula: string) {
  const ranges: { start: number; end: number; verbatim?: true }[] = [];
  const token = new RegExp(String.raw`${VERB_RE.source}|${NESTING_COMMAND}|\\[^]|%[^\r\n]*|[{}$]`, 'g');
  /** What closes each open group, and whether it holds text. */
  const stack = [{ close: '', text: false }];
  let from = 0;
  for (let m; (m = token.exec(formula));) {
    const [found, starred, plain, chemistry] = m;
    const { close, text } = stack.at(-1)!;
    const verbatim = starred ?? plain;
    if (found === close) stack.pop();
    else if (!verbatim && found.length > 2 && found[0] === '\\') stack.push({ close: '}', text: !chemistry });
    else if (found === '{') stack.push({ close: '}', text });
    else if (text && FORMULA_CLOSER[found]) stack.push({ close: FORMULA_CLOSER[found], text: false });
    const now = !verbatim && stack.at(-1)!.text;
    if (text && !now) ranges.push({ start: from, end: m.index });
    if (verbatim) ranges.push({ start: m.index, end: token.lastIndex, verbatim: true });
    if (verbatim || (!text && now)) from = token.lastIndex;
  }
  if (stack.at(-1)!.text) ranges.push({ start: from, end: formula.length });
  return { ranges, closed: stack.length === 1 };
}

/** What sets a script on the token before it: `^2`, `_i`, a prime, `²`. */
const SCRIPT_RE = /\s*['^_²³¹\u2070-\u209F]/y;

/**
 * Replace unescaped pipes in a formula, which would part table cells.
 * `\vert` exists in math only and `\textbar` in text only. The `{}` ends the
 * control sequence before the next token, except before a script, which it
 * would take from the bar (`\right|^2`). The `|` of a column specifier
 * (`\begin{array}{c|c}`) and of `\verb` stays.
 * @from https://github.com/lobehub/lobe-ui/blob/master/src/hooks/useMarkdown/latex.ts
 */
export const replaceUnescapedPipes = (formula: string): string => {
  if (!formula.includes('|')) return formula;
  const { ranges } = textRanges(formula);
  let next = 0;
  return formula.replaceAll(ARRAY_COL_SPEC_OR_PIPE_REGEX, (match, colSpec: string | undefined, at: number) => {
    if (colSpec !== undefined) return match;
    while (next < ranges.length && ranges[next].end <= at) next++;
    if (next === ranges.length || at < ranges[next].start) {
      SCRIPT_RE.lastIndex = at + 1;
      return SCRIPT_RE.test(formula) ? '\\vert' : '\\vert{}';
    }
    return ranges[next].verbatim ? match : '\\textbar{}';
  });
};

/**
 * Is the line ending at `pos` (`\n`, `\r`, or the `\r` of a CRLF) followed by
 * a blank line — optional spaces/tabs and then another line ending? The end
 * of input does NOT complete a blank line: the next line has not arrived,
 * and a verdict that settled on EOF would settle differently once it did
 * (the incremental wrapper freezes on these verdicts).
 */
function isBlankLineAt(text: string, pos: number): boolean {
  let j = pos + 1;
  if (text[pos] === '\r' && text[j] === '\n') j += 1;
  while (j < text.length && (text[j] === ' ' || text[j] === '\t')) j += 1;
  return j < text.length && (text[j] === '\n' || text[j] === '\r');
}

/** Does `text[from, to)` contain a line ending that starts a blank line? */
function hasBlankLineBetween(text: string, from: number, to: number): boolean {
  for (let i = from; i < to; i++) {
    const c = text[i];
    if ((c === '\n' || c === '\r') && isBlankLineAt(text, i)) return true;
  }
  return false;
}

/**
 * Escape pipes in LaTeX expressions to prevent them from being interpreted as
 * column separators in markdown tables.
 *
 * MATH-FLOW blocks (`opensMathFlow`: a `$$` at a line start, at most three
 * columns in) come from the unclosed scan, `findUnclosedDelimiter`, which
 * is the one walk that knows where a block ends: at a `$$` with no partner
 * on its line (a `$$…$$` line inside the block is content), at the end of
 * the list item holding it (`dedentEnds`), or nowhere yet. Everything in a
 * block is math and is escaped whole. The lazy pair regex used to be the
 * only entry into a block, and inside one it is out of phase with
 * remark-math: it paired the opener of `$$\n$$\int$$\n\n$$\n| a | b |` with
 * the first token of line 2, refused the next pair across the blank line
 * and took the real closer on line 4 as an opener, escaping the prose
 * pipes — stateless only, because the incremental path had frozen the
 * settled block and saw line 4 as a lone opener (release soak, latex leg,
 * seed 202719523). A dedent-ended block was entered only once some later
 * `$$` made a pair, so a block frozen on an earlier frame changed bytes
 * when the pair arrived. Both are gone with the scan as the sole source.
 *
 * Between blocks the pairs are lazy (`escapeLatexPairs`): inline `$…$`,
 * and mid-line `$$…$$`, which remark-math pairs inside its paragraph
 * alone. A paragraph ends at a blank line, so a mid-line `$$` whose
 * nearest `$$` lies past a blank line is literal text; the scan resumes
 * right after it so that `$$` can open the next pair — which it really is.
 * The price in `It costs $$100 …` used to pair with the opener of the
 * display block below it, and the block's own closer then read as an
 * unclosed opener. Same rule as `findUnclosedDelimiter`'s inline reset.
 *
 * @param text Input string containing LaTeX expressions
 * @param runStartsAtLineStart Virtual predecessor for `opensMathFlow` when
 *   an opener sits at offset 0 (see `transformRun`).
 * @param blocks Display boundaries from the same scan used for recovery.
 * @returns String with pipes escaped in LaTeX expressions
 * @modified from https://github.com/lobehub/lobe-ui/blob/master/src/hooks/useMarkdown/latex.ts
 */
function escapeLatexPipes(text: string, runStartsAtLineStart: boolean, blocks: readonly FlowBlockEnd[]): string {
  // The flow blocks as the unclosed scan sees them, in text order (blocks
  // neither nest nor overlap, and the scan records each as it ends).
  // Every block is escaped whole, from the scan's verdict alone — never
  // from a regex pair, which would only exist once some later `$$` had
  // arrived and so could change a block frozen on an earlier frame.
  let out = '';
  let pos = 0;
  for (const block of blocks) {
    out += escapeLatexPairs(text, pos, block.start, runStartsAtLineStart);
    if (block.by === 'open') {
      // A still-open block runs to the end of the run and is the tail
      // pass's (`escapeLatexPipesInUnclosed`).
      return out + text.slice(block.start);
    }
    const body = text.slice(block.start + 2, block.by === 'closer' ? block.end - 2 : block.end);
    out += `$$${replaceUnescapedPipes(body)}` + (block.by === 'closer' ? '$$' : '');
    pos = block.end;
  }
  return out + escapeLatexPairs(text, pos, text.length, runStartsAtLineStart);
}

/** The lazy-pair pass over `text[from, to)` — the gap between two flow
 *  blocks: inline `$…$` pairs and mid-line `$$…$$` pairs. */
function* latexPairs(text: string, from: number, to: number, runStartsAtLineStart: boolean) {
  if (from >= to) return;
  LATEX_BLOCK_REGEX.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = LATEX_BLOCK_REGEX.exec(text)) !== null && m.index < to) {
    const width = m[1] === undefined ? 1 : 2;
    const end = m.index + m[0].length;
    if (end > to) {
      // A stray opener can pair across a blank line with the next flow
      // fence. Resume inside that match so intervening math still gets
      // its pipes escaped, just as it does before the fence arrives.
      LATEX_BLOCK_REGEX.lastIndex = m.index + width;
      continue;
    }
    if (
      width === 2 &&
      flowIndent(text, m.index, runStartsAtLineStart) === -1 &&
      hasBlankLineBetween(text, m.index + 2, end - 2)
    ) {
      // Mid-line opener across a blank line: literal here, and the
      // closer may be the real opener of the next pair.
      LATEX_BLOCK_REGEX.lastIndex = m.index + 2;
      continue;
    }
    yield { start: m.index, end, width };
    LATEX_BLOCK_REGEX.lastIndex = end;
  }
}

function escapeLatexPairs(text: string, from: number, to: number, runStartsAtLineStart: boolean): string {
  let out = '';
  let last = from;
  for (const { start, end, width } of latexPairs(text, from, to, runStartsAtLineStart)) {
    const body = replaceUnescapedPipes(text.slice(start + width, end - width));
    out += text.slice(last, start + width) + body + text.slice(end - width, end);
    last = end;
  }
  return out + text.slice(last, to);
}

/**
 * Whether the character at position `pos` is escaped by the immediately
 * preceding backslash run. An even-count run (including zero) means the
 * `$` is unescaped; an odd count means it is escaped. Example: `\\$` has
 * two preceding backslashes — the `\` escapes the `\`, leaving `$` real.
 */
function isEscapedByBackslashRun(text: string, pos: number): boolean {
  let count = 0;
  let j = pos - 1;
  while (j >= 0 && text[j] === '\\') {
    count++;
    j--;
  }
  return count % 2 === 1;
}

/** The kind of an unclosed delimiter, as {@link findUnclosedDelimiter}
 *  reports it: a `$$` that opens a math FLOW (the block the truncation
 *  exists for), a `$$` that is inline math TEXT, or a single `$`. */
type UnclosedKind = 'flow' | 'inline' | 'single';

/** Where a flow block ends, as `findUnclosedDelimiter` reports it. */
interface FlowBlockEnd {
  /** Index of the opener's first `$`. */
  start: number;
  /** Index just past the closing `$$`, the line ending at which a list
   *  item ended the block, or the text length while the block is open. */
  end: number;
  /** What ended it: a closing `$$` (the body then stops before it), a
   *  list item's end (`dedent`), or nothing yet (`open`). */
  by: 'closer' | 'dedent' | 'open';
}

interface UnclosedDelimiter {
  /** Index of the opener's first `$`. */
  start: number;
  kind: UnclosedKind;
  /** For a flow opener inside a list item, the item's content indent
   *  (`listContentIndent`): a later line indented less ends the block. 0
   *  for a top-level flow opener and for the other kinds. */
  indent: number;
  /** A rejected fence that could still be the intended end of this display. */
  fallback?: FenceRepair;
}

interface FenceRepair {
  start: number;
  end: number;
  replacement: string;
  // An insertion beside a fence does not move the marker itself.
  edge?: 'opening' | 'punctuation';
}

interface FenceRecovery {
  repairs: FenceRepair[];
  brackets?: ReadonlyMap<number, 'open' | 'close'> | undefined;
  alternate?: { index: number; marker: number; repair: FenceRepair; adjacent: boolean; comment: boolean };
  /** One alternative scan takes misplaced closers as soon as it sees them. */
  replayFrom?: number;
}

function commentRepair(text: string, start: number, end: number, open: UnclosedDelimiter): FenceRepair {
  const body = text.slice(start, end);
  const percent = /\d/.test(text[start - 1]) ? '\\' + body.trimEnd() : body;
  return { start, end, replacement: percent + closingLine(text, open) };
}

// Brackets have an explicit direction. For bare dollars, a continuing
// formula followed by a paragraph break is stronger evidence of a real
// closer than an unmatched display later in the stream. Keep looking for
// separate displays when the earlier marker already ended a paragraph.
function rememberPossibleOpener(text: string, marker: number, repair: FenceRepair, recovery: FenceRecovery): void {
  if (recovery.alternate || recovery.replayFrom !== undefined) return;
  const bracket = recovery.brackets?.get(marker);
  if (bracket === 'close') return;
  const gap = text.slice(repair.end + 2, marker);
  const adjacent = !bracket && /^[ \t]*(?:\r\n?|\n)[ \t]*$/.test(gap);
  const comment = text[repair.start] === '%' && !/\d/.test(text[repair.start - 1]);
  if (!bracket && (comment || !adjacent) && !crossesBlankLine(gap, 0, gap.length)) {
    const next = text.indexOf('$$', marker + 2);
    if (crossesBlankLine(text, marker + 2, next === -1 ? text.length : next)) return;
  }
  recovery.alternate = { index: recovery.repairs.length, marker, repair, adjacent, comment };
}

// remark-math requires a closing flow fence on its own line. Use the
// opener's line ending even if the response ends directly after the $$.
function closingLine(text: string, open: UnclosedDelimiter): string {
  const nl = /\r\n?|\n/g;
  nl.lastIndex = open.start;
  return nl.exec(text)![0] + ' '.repeat(open.indent);
}

// Later indented openers must see the newly inserted top-level closing
// line during this scan too. Otherwise an expression like "+ 2 $$" looks
// like a list marker until the repair is applied and the text is rescanned.
function recordClosingLine(text: string, pos: number, containers: Map<number, ContainerVerdicts>): void {
  while (pos > 0 && text[pos - 1] !== '\r' && text[pos - 1] !== '\n') pos--;
  containers.set(pos, [0, 0, 0]);
}

function repairDisplayEdges(
  text: string,
  open: UnclosedDelimiter,
  marker: number,
  indent: number,
  recovery: FenceRecovery,
  containers: Map<number, ContainerVerdicts>
): void {
  const first = open.start + 2;
  const end = marker + 2;
  const punctuation = !restOfLineIsBlank(text, end);
  // remark-math reads text on the opening fence as metadata. Move it onto
  // its own body line when it reads as part of the formula, so the closed
  // display keeps what the streaming preview already showed. Preserve
  // authored metadata and inline pairs.
  const line = /[^\r\n]*/y;
  line.lastIndex = first;
  const formula = displayOpenerIsFormula(line.exec(text)![0]);
  if (!punctuation && indent !== -1) {
    // Preserve the ordinary pairing unless a suffix replay shows a better one.
    if (open.fallback) rememberPossibleOpener(text, marker, open.fallback, recovery);
    if (!formula) return;
  }
  if (punctuation && !hasDisplayPunctuation(text, end)) return;

  if (formula) {
    recovery.repairs.push({ start: first, end: first, replacement: closingLine(text, open), edge: 'opening' });
  } else if (!restOfLineIsBlank(text, first)) return;

  if (indent === -1) {
    let start = marker;
    while (text[start - 1] === ' ' || text[start - 1] === '\t') start--;
    recovery.repairs.push({ start, end: marker, replacement: closingLine(text, open) });
    if (open.indent === 0) recordClosingLine(text, marker, containers);
  }
  if (punctuation)
    recovery.repairs.push({ start: end, end, replacement: closingLine(text, open), edge: 'punctuation' });
}

/** Index of the next unescaped `$$` token on the same line at or after
 *  `from`, or -1 at a TeX comment or the end of the line. */
function nextDoubleDollarOnLine(text: string, from: number): number {
  for (let j = from; j + 1 < text.length; j++) {
    const c = text[j];
    if (c === '\n' || c === '\r' || (c === '%' && !isEscapedByBackslashRun(text, j))) return -1;
    if (c === '$' && text[j + 1] === '$' && !isEscapedByBackslashRun(text, j)) return j;
  }
  return -1;
}

/**
 * Find the trailing unclosed delimiter — the last opener that was never
 * closed — or `null` when every delimiter is paired.
 *
 * The scan is KIND-AWARE, because the delimiters do not all pair the same
 * way and a plain open/close toggle over the whole `$` stream — which is
 * what this scan used to be — could not hold the rules below at once:
 *
 * - A `$$` opener is a FLOW opener (`opensMathFlow`: it starts its line, at
 *   most three columns in) or INLINE math text. A single `$` opener is
 *   inline too, and opens only in `'both'` mode. remark-math also refuses a
 *   flow fence whose info string holds a `$`; that refinement is NOT
 *   modelled, on purpose: a streaming `$$x^2$` (half its closer arrived)
 *   would read as inline for one frame and surface as literal text instead
 *   of staying truncated until the closer lands.
 * - A single `$` is LINE-LOCAL: inline math never spans a line ending
 *   anywhere in this file (both closed-pair regexes forbid `\n`, the
 *   currency parity is per line), so a `$` still open when its line ends is
 *   a stray character, not an opener, and the scan forgets it. It used to
 *   stay open: one `US$` in a sentence made every `|` of a table three
 *   paragraphs later a `\vert{}`. Only a `$` on the LAST line (no line
 *   ending after it — the streaming tail) is reported unclosed.
 * - An INLINE `$$` opener is PARAGRAPH-LOCAL: remark-math pairs it inside
 *   its paragraph only, so one still open at a blank line is literal and
 *   the scan forgets it — the `$$` after the blank is then the opener it
 *   really is. A FLOW opener runs on across blank lines to its closer, or
 *   to the end of input: that is the genuinely open trailing block the
 *   truncation exists for. (The end of input does not complete a blank
 *   line — see `isBlankLineAt`.)
 * - An INDENTED flow opener is CONTAINER-LOCAL: it sits inside a list item
 *   whenever there is one, and the item ends at the first non-blank line
 *   indented less than the opener, so such a line ends the block and the
 *   scan forgets it (`dedentEnds`; the container comes from the lines
 *   before the opener, see `flowIndent` and `listContentIndent`).
 *   `- Item\n\n  $$\n  x\n\nAfter the list.` used to be truncated to
 *   `- Item`. Each such line ending is pushed to `closures` when given, so
 *   `escapeLatexPipes` can refuse a pair crossing it.
 * - Inside an open `$$` a single `$` is content — the closed-pair regexes
 *   agree: a display pair is `$$…$$` whatever `$` it holds, and an inline
 *   `$…$` cannot hold a bare `$`. Conversely a `$$` arriving while a single
 *   `$` is open means the single was a stray; the `$$` opens.
 * - Inside an open FLOW block, `$$` tokens on the lines AFTER the opener's
 *   pair up per line and only a token with no partner on its line closes
 *   the block. This is what keeps the truncation scan right after
 *   `convertSingleToDoubleDollar`, which turns every `$x$` in the block
 *   into a `$$x$$` pair: the toggle used to "close" the block on the first
 *   of those and re-open a mid-line opener on the second, so an unclosed
 *   streaming block holding one `$x$` was never truncated. On the opener's
 *   OWN line the next `$$` closes, whatever follows it: `$$|a|$$ then …` is
 *   inline math that happens to start a line, and remark-math agrees (a
 *   fence's info string cannot hold a `$`). A mid-line `E = mc^2 $$`
 *   still closes the block. Ignore TeX comments and a line-start `$$`
 *   indented four or more columns beyond its container.
 *
 * @param text  Input string to scan.
 * @param mode  `'both'` tracks `$$` and `$`; `'double-only'` tracks only `$$`.
 * @param runStartsAtLineStart  Virtual predecessor for `opensMathFlow` when
 *   an opener sits at offset 0 (see `transformRun`).
 * @param preceding  The text before the run, for `listContentIndent`.
 * @param blocks  When given, receives every FLOW block in text order:
 *   its opener's index, where it ends (just past its closing `$$`, at the line ending
 *   where a list item ended it, or `text.length` while still open) and
 *   whether a closing `$$` ended it. `escapeLatexPipes` escapes such a
 *   block whole, so the two passes agree on the block's extent.
 */
function findUnclosedDelimiter(
  text: string,
  mode: 'both' | 'double-only',
  runStartsAtLineStart: boolean,
  preceding: readonly string[],
  blocks?: FlowBlockEnd[],
  recovery?: FenceRecovery
): UnclosedDelimiter | null {
  let open: UnclosedDelimiter | null = null;
  // Whether the scan has left the open FLOW opener's own line.
  let pastOpenerLine = false;
  // Container verdicts by opener line start, so the walks of one scan
  // share their work (see `listContentIndent`).
  const containers = new Map<number, ContainerVerdicts>();
  let i = recovery?.replayFrom ?? 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '$' && i + 1 < text.length && text[i + 1] === '$' && !isEscapedByBackslashRun(text, i)) {
      if (open === null || open.kind === 'single') {
        const indent = flowIndent(text, i, runStartsAtLineStart);
        // An indented opener may be list item content; the lines above
        // say whether it is, and at what content indent (0 = it is not).
        const container = indent > 0 ? listContentIndent(text, i - indent, preceding, indent, containers) : 0;
        open = indent === -1 ? { start: i, kind: 'inline', indent: 0 } : { start: i, kind: 'flow', indent: container };
        pastOpenerLine = false;
        i += 2;
      } else if (open.kind === 'flow' && pastOpenerLine) {
        const partner = nextDoubleDollarOnLine(text, i + 2);
        // Four columns past the container belong to the body. A mid-line
        // closer such as "x = y $$" still works (indent is -1).
        if (partner === -1) {
          const indent = lineIndentBefore(text, i);
          if (indent <= open.indent + 3) {
            if (recovery) repairDisplayEdges(text, open, i, indent, recovery, containers);
            blocks?.push({ start: open.start, end: i + 2, by: 'closer' });
            open = null;
          } else if (recovery && !open.fallback && restOfLineIsBlank(text, i + 2)) {
            let start = i;
            while (start > 0 && (text[start - 1] === ' ' || text[start - 1] === '\t')) start--;
            open.fallback = { start, end: i, replacement: ' '.repeat(open.indent) };
          }
        }
        i = partner === -1 ? i + 2 : partner + 2;
      } else {
        if (open.kind === 'flow') blocks?.push({ start: open.start, end: i + 2, by: 'closer' });
        open = null;
        i += 2;
      }
    } else if (c === '%' && open?.kind === 'flow' && pastOpenerLine && !isEscapedByBackslashRun(text, i)) {
      const comment = i;
      while (i < text.length && text[i] !== '\r' && text[i] !== '\n') i++;
      if (recovery) {
        let end = i;
        while (text[end - 1] === ' ' || text[end - 1] === '\t') end--;
        const marker = end - 2;
        if (marker > comment && text.startsWith('$$', marker) && !isEscapedByBackslashRun(text, marker)) {
          // An explicit \] closes its own display. Bare dollars in a
          // comment are tentative, and a quoted pair is just comment text.
          const explicit = recovery.brackets?.get(marker) === 'close';
          const body = text.slice(comment, marker);
          if (explicit || (!open.fallback && !body.includes('$$'))) {
            open.fallback = commentRepair(text, comment, marker, open);
          }
        }
      }
    } else if (
      mode === 'both' &&
      c === '$' &&
      !isEscapedByBackslashRun(text, i) &&
      (i + 1 >= text.length || text[i + 1] !== '$')
    ) {
      if (open === null) open = { start: i, kind: 'single', indent: 0 };
      else if (open.kind === 'single') open = null;
      i += 1;
    } else {
      if ((c === '\n' || c === '\r') && open !== null) {
        if (open.kind === 'single' || (open.kind === 'inline' && isBlankLineAt(text, i))) open = null;
        else if (open.kind === 'flow' && open.indent > 0 && dedentEnds(text, i, open.indent)) {
          // A later marker outside the list cannot supersede this closer.
          if (open.fallback) recovery?.repairs.push(open.fallback);
          blocks?.push({ start: open.start, end: i, by: 'dedent' });
          open = null;
        } else pastOpenerLine = true;
      }
      i += 1;
    }
    if (
      open?.fallback &&
      recovery &&
      (recovery.replayFrom !== undefined || recovery.brackets?.get(open.fallback.end) === 'close')
    ) {
      recovery.repairs.push(open.fallback);
      if (open.indent === 0) recordClosingLine(text, open.fallback.end, containers);
      blocks?.push({ start: open.start, end: open.fallback.end + 2, by: 'closer' });
      open = null;
    }
  }
  if (open !== null && open.kind === 'flow') blocks?.push({ start: open.start, end: text.length, by: 'open' });
  return open;
}

function scanDisplayFences(
  text: string,
  runStartsAtLineStart: boolean,
  preceding: readonly string[],
  blocks: FlowBlockEnd[],
  brackets?: FenceRecovery['brackets']
) {
  const recovery: FenceRecovery = { repairs: [], brackets };
  const pending = findUnclosedDelimiter(text, 'double-only', runStartsAtLineStart, preceding, blocks, recovery);
  if (pending?.fallback) recovery.repairs.push(pending.fallback);
  if (recovery.alternate) {
    reconsiderFencePairing(text, runStartsAtLineStart, preceding, recovery.repairs, recovery.alternate, pending);
  }
  return { repairs: recovery.repairs, pending, tailSensitive: !!(recovery.alternate || pending?.fallback) };
}

// Compare the ordinary pairing with one alternate reading of the suffix.
// The same scanner recognizes blank lines and successive misplaced fences.
// Keep a real closer unless the ordinary reading leaves an unmatched flow
// or the second display has a misplaced closer of its own.
function reconsiderFencePairing(
  text: string,
  runStartsAtLineStart: boolean,
  preceding: readonly string[],
  repairs: FenceRepair[],
  alternate: NonNullable<FenceRecovery['alternate']>,
  pending: UnclosedDelimiter | null
): void {
  const { index, marker, repair } = alternate;
  const replay: FenceRecovery = { repairs: [], replayFrom: marker };
  const suffix: FlowBlockEnd[] = [];
  const tail = findUnclosedDelimiter(text, 'double-only', runStartsAtLineStart, preceding, suffix, replay);
  const first = suffix[0];
  if (first?.by !== 'closer' || tail?.kind === 'flow') return;
  const corrected = replay.repairs.some((edit) => edit.end === first.end - 2 && !edit.edge);
  if (!corrected && (pending?.kind !== 'flow' || pending.fallback)) return;
  const body = text.slice(marker + 2, first.end - 2);
  if (!body.trim()) return;
  // Do not turn prose into math merely because a new display started
  // after a paragraph. Keep adjacent malformed formulas recoverable.
  if (
    alternate.adjacent &&
    pending?.start === first.end - 2 &&
    (alternate.comment || crossesBlankLine(body, body.trimEnd().length, body.length))
  )
    return;

  repairs.length = index;
  repairs.push(repair);
  for (const edit of replay.repairs) repairs.push(edit);
}

function escapeLatexPipesInUnclosed(text: string, unclosed: UnclosedDelimiter): string {
  // Escape pipes only in the unclosed tail
  const before = text.substring(0, unclosed.start);
  const delimLen = unclosed.kind === 'single' ? 1 : 2;
  const delim = text.substring(unclosed.start, unclosed.start + delimLen);
  const tail = text.substring(unclosed.start + delimLen);
  return before + delim + replaceUnescapedPipes(tail);
}

/**
 * Truncate trailing unclosed `$$` blocks (streaming protection).
 *
 * During streaming, an unclosed `$$` at the start of a line triggers
 * remarkMath's `mathFlow` tokenizer, which treats all subsequent content
 * as part of a display math block until a closing `$$` fence is found.
 * Since the closing fence hasn't arrived yet, the entire remainder of the
 * document is swallowed into one giant math node — producing a wall of
 * red KaTeX error text.
 *
 * This function detects the trailing unclosed `$$` and removes it
 * (including any preceding whitespace/newlines) so that remarkMath never
 * sees the incomplete delimiter.  Once the closing delimiter arrives in
 * a later streaming chunk, the complete block will render normally.
 *
 * Only tracks `$$` — single `$` does not trigger mathFlow and is harmless
 * when `singleDollarTextMath` is `false`.
 *
 * AND ONLY WHEN THE OPENER COULD ACTUALLY OPEN A MATH FLOW. The first
 * sentence above says "at the start of a line" and the implementation used to
 * ignore it, truncating on any unpaired `$$` anywhere. mathFlow is a LEAF
 * BLOCK construct: it only fires on a line whose first non-space character
 * starts the run, indented at most three spaces. An unpaired `$$` mid-line
 * swallows nothing, so removing the rest of the document to protect against
 * it removes content for no reason at all.
 *
 * Measured against remark-math 2026-09-01, with a heading and a paragraph
 * following each shape:
 *
 *   `The server costs $$100 per month.`   parses fine — nothing swallowed
 *   `Partial result: $$ P(A`              parses fine — nothing swallowed
 *   `$$\n\frac{a}{b}` at 0-3 spaces       swallowed to EOF
 *   the same at 4 spaces, or after a tab  becomes an indented code block
 *
 * The visible symptom was a finished, non-streaming document losing
 * everything after a price written `$$100`: the currency rule only escapes a
 * single `$`, so the doubled one read as an opener and the rest of the page
 * disappeared. Nothing errored, because a truncated document is perfectly
 * valid markdown — just not the one anyone wrote.
 *
 * The pairing that decides "unclosed" is paragraph-aware as well
 * (`findUnclosedDelimiter`): a mid-line `$$` still open at a blank line is
 * literal, so `It costs $$100 per month.` followed by a real display block
 * no longer "closes" at that block's opener and leaves its closer looking
 * like an unclosed opener — which truncated the block and every line after
 * it, in a finished document.
 *
 * The predicate is positional: a `$$` opening a line inside a list item
 * counts as a flow opener, and one after a blockquote's `>` does not. One
 * container fact IS modelled, because it decided whether a finished
 * document lost content: a flow opener inside a LIST ITEM is scoped to the
 * item, which ends at the first non-blank line indented less than the
 * item's content, blank line before it or not — remark-math agrees for
 * `- Item\n\n  $$\n  x\nAfter` and for the blank-line form. Such a line ends
 * the block for the unclosed scan (`dedentEnds` in `findUnclosedDelimiter`),
 * and the pair pass refuses a pair crossing that point (`escapeLatexPipes`).
 * Without this, `- Item\n\n  $$\n  x\n\nAfter the list.` truncated to
 * `- Item`: the item's math never swallows past the item, and the
 * paragraph after the list was lost.
 *
 * Whether the opener IS in a list item, and at what content indent, comes
 * from the lines before it (`listContentIndent`), never from the opener's
 * own indent: remark-math allows up to three spaces of optional indent on
 * a top-level fence whose body and closer sit at column 0, so an
 * indent-only rule ended `  $$\nx+y\n$$\n\nAfter` at `x+y`, read the real
 * closer as a new unclosed opener and truncated `After`. The walk back
 * needs the text before the run; the incremental wrapper passes the frozen
 * source prefix so both entry points read the same lines. Blockquotes stay
 * out of the model: `> $$` is not a flow opener here, so nothing after it
 * is ever truncated. A fence indented four or more columns (a nested
 * item's block) is not a flow opener either — the residual that remains.
 *
 * The function is `flowIndent`: the indent (0-3 spaces) of a `$$` at `pos`
 * that opens a math flow, or -1 when it does not open one. The comments
 * that call the predicate `opensMathFlow` mean `flowIndent(...) !== -1`.
 */
function flowIndent(text: string, pos: number, runStartsAtLineStart: boolean): number {
  // Walk back over the current line. A line ending settles it (`\n`, or `\r`
  // — CRLF is met at its `\n`; a lone `\r` is a line ending here exactly as
  // it is for the lexer's blank-line rule and the currency counter). Reaching
  // offset 0 without one means the line began BEFORE this run: the caller
  // knows whether that origin was a line start (a virtual predecessor, not a
  // run-wide veto — later lines of the run answer for themselves).
  let i = pos;
  let spaces = 0;
  while (i > 0) {
    const prev = text[i - 1];
    if (prev === '\n' || prev === '\r') return spaces;
    i -= 1;
    // A tab counts as four columns, which is already an indented code block,
    // and any other character means the run does not begin the line.
    if (text[i] !== ' ') return -1;
    spaces += 1;
    if (spaces > 3) return -1;
  }
  return runStartsAtLineStart ? spaces : -1;
}

/** A CommonMark list marker line: up to three spaces, `-`/`*`/`+` or up to
 *  nine digits with `.`/`)`, then the spaces before the content (or
 *  nothing more on the line). */
const LIST_MARKER_RE = /^( {0,3})([-*+]|\d{1,9}[.)])( *)/;

/** Leading columns of a line; a tab is four, so it is never a dedent. */
function lineIndent(line: string): number {
  let n = 0;
  while (n < line.length && line[n] === ' ') n += 1;
  return n < line.length && line[n] === '\t' ? 4 : n;
}

/**
 * The content indent of the innermost list item whose content holds the
 * line starting at `lineStart` of `text`, or 0 when that line is not list
 * item content. `preceding` is the text before `text` (the slice before
 * the run, and the wrapper's frozen prefix before that), read only here
 * and only backwards: the walk stops at the first line at column 0 — a
 * marker line whose content indent fits (`<= indent`) means the line is
 * inside that item; anything else at column 0 means it is not. Indented
 * non-marker lines are item content or paragraph continuation and the
 * walk goes on past them; an indented marker line whose content indent is
 * deeper than `indent` is a nested item the line is not in, and the walk
 * goes on to the enclosing one. Blank lines are skipped.
 *
 * `cache` bounds the walk within one scan. Each walk settles the verdict
 * for every opener indent at once (1, 2 and 3 — the only indents that
 * open a flow) and records the triple under its own line start, and a
 * later walk that reaches a recorded line start takes over its verdicts:
 * the lines above it are the same lines. Without this, one list item
 * holding many `$$` lines made every opener re-read every line above it
 * (2000/4000/8000 openers in one item: 494 / 1972 / 7914 ms).
 */
export function listContentIndent(
  text: string,
  lineStart: number,
  preceding: readonly string[],
  indent: number,
  cache: Map<number, ContainerVerdicts>
): number {
  const cached = cache.get(lineStart);
  if (cached !== undefined) return cached[indent - 1];
  const verdicts = walkToContainer(text, lineStart, preceding, cache);
  cache.set(lineStart, verdicts);
  return verdicts[indent - 1];
}

/** Content indent verdicts for an opener indented 1, 2 and 3 spaces; -1
 *  while a walk has not settled one yet. */
type ContainerVerdicts = [number, number, number];

function walkToContainer(
  text: string,
  lineStart: number,
  preceding: readonly string[] | null,
  cache?: Map<number, ContainerVerdicts>
): ContainerVerdicts {
  const verdicts: ContainerVerdicts = [-1, -1, -1];
  const settle = (from: ContainerVerdicts): void => {
    for (let t = 0; t < 3; t++) if (verdicts[t] === -1) verdicts[t] = from[t];
  };
  const settled = (): boolean => verdicts[0] !== -1 && verdicts[1] !== -1 && verdicts[2] !== -1;
  const chunks = preceding?.length ? [...preceding, text] : [text];
  const last = chunks.length - 1;
  let ci = last;
  let pos = lineStart;
  let line = '';
  for (;;) {
    if (pos === 0) {
      if (ci === 0) break;
      ci -= 1;
      pos = chunks[ci].length;
      continue;
    }
    const chunk = chunks[ci];
    let j = pos - 1;
    while (j >= 0 && chunk[j] !== '\n' && chunk[j] !== '\r') j -= 1;
    line = chunk.slice(j + 1, pos) + line;
    if (j < 0) {
      pos = 0;
      continue;
    }
    const known = ci === last ? cache?.get(j + 1) : undefined;
    if (known !== undefined) {
      // The walk already covered this opener or reached a repaired
      // top-level closing line that rules out any earlier list marker.
      settle(known);
      return verdicts;
    }
    if (classifyLine(line, verdicts)) return verdicts;
    if (settled()) return verdicts;
    line = '';
    pos = chunk[j] === '\n' && j > 0 && chunk[j - 1] === '\r' ? j - 1 : j;
  }
  if (line !== '') classifyLine(line, verdicts);
  // A null prefix means the caller is comparing two cuts in isolation.
  // Leave unknowns unresolved so the verdict holds for any earlier list.
  if (preceding !== null) settle([0, 0, 0]);
  return verdicts;
}

// A repair can turn a list-looking final line ("+ 2 $$") into a formula
// followed by a closing fence. The tail reads the raw frozen prefix, while
// the full scan sees the repaired lines. Freeze only when they agree for
// every possible indent of the next opener. Never rescan the frozen text.
function preservesListContext(source: string, out: string): boolean {
  if (source === out || (!source.includes('$$') && !source.includes('\\['))) return true;
  const raw = walkToContainer(source, source.length, null);
  const repaired = walkToContainer(out, out.length, null);
  return raw.every((indent, index) => indent === repaired[index]);
}

/** Apply one line above the opener to the pending `verdicts`; `true` when
 *  the walk is over (a line at column 0 settles everything). */
function classifyLine(line: string, verdicts: ContainerVerdicts): boolean {
  if (line.trim() === '') return false;
  const marker = LIST_MARKER_RE.exec(line);
  if (marker !== null && !(marker[3].length === 0 && marker[0].length < line.length)) {
    // (`-x` / `1.x` are not markers and fall through to the indent test.)
    const spaces = marker[3].length;
    const afterSpaces = marker[0].length;
    // Content starts after one to four spaces; five or more, or nothing
    // more on the line, means the content begins one column past the
    // marker (CommonMark 5.2).
    const content =
      spaces >= 1 && spaces <= 4 && afterSpaces < line.length ? afterSpaces : marker[1].length + marker[2].length + 1;
    for (let t = 0; t < 3; t++) if (verdicts[t] === -1 && content <= t + 1) verdicts[t] = content;
    if (marker[1].length > 0) return false;
    // A column-0 marker is top-level: an opener its content does not
    // reach is in no list item at all.
    for (let t = 0; t < 3; t++) if (verdicts[t] === -1) verdicts[t] = 0;
    return true;
  }
  if (lineIndent(line) !== 0) return false;
  for (let t = 0; t < 3; t++) if (verdicts[t] === -1) verdicts[t] = 0;
  return true;
}

/**
 * Does the line after the line ending at `pos` end a container whose
 * content is indented `indent` columns — is it non-blank and indented less?
 * A blank line, or a line that has not finished arriving and holds only
 * spaces so far, is no verdict (the incremental wrapper freezes on these
 * verdicts, and a non-blank line's indent cannot change once its first ink
 * character is in); a tab is four columns, never a dedent.
 */
export function dedentEnds(text: string, pos: number, indent: number): boolean {
  let j = pos + 1;
  if (text[pos] === '\r' && text[j] === '\n') j += 1;
  let spaces = 0;
  while (j < text.length && text[j] === ' ' && spaces < indent) {
    spaces += 1;
    j += 1;
  }
  if (spaces >= indent || j >= text.length) return false;
  const c = text[j];
  return c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r';
}

function truncateUnclosedLatexBlock(
  text: string,
  runStartsAtLineStart: boolean,
  preceding: readonly string[],
  unclosed = findUnclosedDelimiter(text, 'double-only', runStartsAtLineStart, preceding)
): string {
  // Only a FLOW opener swallows anything (the scan classified it with
  // `opensMathFlow`); an inline `$$` still open at the end is literal text.
  if (unclosed === null || unclosed.kind !== 'flow') return text;

  // Strip the unclosed $$ block and any trailing whitespace before it.
  return text.substring(0, unclosed.start).trimEnd();
}

/** A closed `\text{…}` with the underscores of its text escaped. Where a math
 *  sign in it has no partner, all of it is text. */
function escapeUnderscores(command: string): string {
  if (!command.includes('_')) return command;
  const { ranges, closed } = textRanges(command);
  let out = '';
  let from = 0;
  for (const { start, end, verbatim } of closed ? ranges : [{ start: 0, end: command.length, verbatim: false }]) {
    if (verbatim) continue;
    out += command.slice(from, start) + command.slice(start, end).replaceAll(/(?<!\\)_/g, '\\_');
    from = end;
  }
  return out + command.slice(from);
}

/**
 * Escape unescaped underscores within `\text{...}` commands in LaTeX expressions.
 * For example, `\text{node_domain}` becomes `\text{node\_domain}`, but
 * `\text{node\_domain}` stays unchanged.
 *
 * The body scan is brace-aware: nested groups `\text{outer {inner}_x}`
 * are matched via a depth counter that respects `\{` / `\}` escapes and
 * the escape for `\\` itself, so the entire body (depth ≥ 0) is scanned
 * before we escape its underscores.  An unclosed `\text{` body (missing
 * closing brace, e.g. during streaming) is left untouched. Math nested in the
 * body (`\text{if $x_i$}`, `\text{if \(x_i\)}`) keeps its subscripts, and
 * `\verb` its text.
 *
 * @param text Input string that may contain LaTeX expressions
 * @returns String with unescaped underscores escaped within `\text{...}` commands
 */
export function escapeTextUnderscores(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf(TEXT_COMMAND, i);
    if (start === -1) {
      out += text.substring(i);
      return out;
    }

    out += text.substring(i, start);
    const bodyStart = start + TEXT_COMMAND.length;
    let depth = 1;
    let j = bodyStart;
    while (j < text.length && depth > 0) {
      const c = text[j];
      if (c === '\\' && j + 1 < text.length) {
        // Skip the escaped character so `\{`, `\}`, `\\` don't affect depth.
        j += 2;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) break;
      }
      j++;
    }

    if (depth !== 0) {
      // Unclosed \text{ — leave the remainder as-is so a later streaming
      // chunk can complete it.
      out += text.substring(start);
      return out;
    }

    out += escapeUnderscores(text.substring(start, j + 1));
    i = j + 1; // past closing `}`
  }
  return out;
}

/**
 * Convert single dollar delimiters to double dollar delimiters.
 * e.g. $x^2$ → $$x^2$$
 */
function convertSingleToDoubleDollar(text: string): string {
  return text.replaceAll(SINGLE_DOLLAR_REGEX, (_match, content: string) => `$$${content}$$`);
}

/**
 * Main LaTeX preprocessor entry point.
 *
 * Splits the input into protected regions (code blocks, inline code, HTML tags)
 * and applies the full normalization pipeline to unprotected text segments.
 * Returns the input unchanged when no math delimiter (`$`, `\[`, `\(`) is
 * present anywhere in it — see {@link hasLatexTrigger} for what that means
 * for `\text{...}` in a document without math.
 *
 * An opening `<code>`, `<pre>`, `<kbd>`, `<samp>`, `<math>` or `<svg>` tag
 * with no closer protects the rest of the input from math conversion; see
 * {@link LITERAL_CONTENT_TAGS}.
 *
 * @param str - Raw markdown string.
 * @param options - Match block syntax to the renderer's engine plugins (defaults to the built-in selection).
 * @returns The preprocessed string with normalized LaTeX delimiters.
 */
export function preprocessLaTeX(
  str: string,
  options?: { enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined }
): string;
// Preserve the unary callback signature for existing preprocessors and Array.map.
export function preprocessLaTeX(str: string): string;
export function preprocessLaTeX(
  str: string,
  options?: { enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined }
): string {
  // Return early if no LaTeX patterns are found.
  if (!hasLatexTrigger(str)) return str;
  // The transform chain itself lives in `processSlice` — the incremental
  // preprocessor needs the same chain with quiescence probes, and until
  // 2.5.2 the two were written out separately and kept byte-equal BY HAND.
  // Byte-equality is a hard contract (the incremental wrapper freezes a
  // prefix of this function's output), so a chain that can drift is a defect
  // waiting to happen rather than a duplication to tolerate. The only thing
  // that was ever genuinely different is the whole-string early-exit above,
  // which a slice must not re-decide — see `processSlice`.
  // The whole-string identity return above comes FIRST: the legacy arm is
  // not identity-preserving for trigger-free input (`\text{a_b}` still
  // transforms there), so mask exhaustion must never be consulted before it.
  const mask = selectMask(str);
  const indentCache = createIndentCache(options?.enginePlugins);
  return processSlice(
    str,
    mask === null ? { legacy: true, probe: false, indentCache } : { probe: false, mask, indentCache }
  ).out;
}

// ─── Incremental (append-aware) wrapper ─────────────────────────────────────
//
// `preprocessLaTeX` is O(n) per call and runs on every revealed frame during
// smooth streaming. The wrapper below freezes the transformed output of the
// settled prefix and re-processes only the active tail, byte-identical to
// `preprocessLaTeX(full)` at every step — INCLUDING the whole-string
// early-exit's quirks (that equivalence, not idealized semantics, is the
// contract; pinned by the replay/property suites in latex.incremental.test.ts).
//
// Safe-cut rules (oracle-amended design, 2026-08-05 review):
// - a cut sits at a LINE START (preceding char strictly `\n`; lone-`\r`
//   documents never cut and gracefully degrade to full reprocessing),
// - inside a TEXT segment with the same protected regions before it in
//   both the active region and the candidate prefix,
// - with no dangling backtick run between the last blank line and it (an
//   unmatched run can pair with a run arriving later and re-segment the
//   past — but a code span cannot cross a blank line, so a blank settles
//   every run before it),
// - with no LATENT html tag before it — a viable `<`+letter start whose `>`
//   has not arrived: HTML_TAG_REGEX admits line endings in attributes, so
//   the match window spans lines and only a `>` after the `<` settles it
//   (B1 counterexample) — or a blank line, which no tag can cross,
// - and, decided on the TRANSFORMED slice (raw-text checks are unsound both
//   ways because currency escaping rewrites the `$` token stream — B5):
//   quiescence — no tail-sensitive transform engaged at slice end.

/**
 * The whole-string early-exit predicate, shared verbatim by the stateless
 * entry and the incremental wrapper's monotone gate.
 *
 * Only the three math delimiters count. `\text{`, `\frac{` and other LaTeX
 * commands do not: outside a delimited formula they are prose, and a
 * document with no delimiter has no formula for them to belong to. The
 * visible consequence is that `\text{a_b}` has its underscore escaped only
 * once a `$`, `\[` or `\(` exists somewhere in the document — before that
 * the whole input is returned unchanged, and the incremental wrapper
 * transforms the prefix retroactively when the first delimiter arrives
 * (pinned by the B4 late-trigger test in latex.incremental.test.ts). This
 * is deliberate and kept as is: widening the trigger would rewrite prose
 * bytes in documents that contain no math, and the byte-equivalence
 * contract between the two entries is pinned on this exact predicate.
 * Documented for users in apps/docs/content/guides/content-preprocessors.md.
 */
function hasLatexTrigger(str: string): boolean {
  return str.includes('$') || str.includes('\\[') || str.includes('\\(');
}

/** Does `text` contain an unclosed `\text{` body? Mirrors the escape-aware
 *  brace walk of `escapeTextUnderscores`'s unclosed branch. */
function hasUnclosedTextCommand(text: string): boolean {
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf(TEXT_COMMAND, i);
    if (start === -1) return false;
    let depth = 1;
    let j = start + TEXT_COMMAND.length;
    while (j < text.length && depth > 0) {
      const c = text[j];
      if (c === '\\' && j + 1 < text.length) {
        j += 2;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      j++;
    }
    if (depth !== 0) return true;
    i = j;
  }
  return false;
}

/** A convertible (non-image) `\[` still present after delimiter conversion —
 *  its `\]` has not arrived, so a later append changes this segment. */
const RESIDUAL_OPEN_BRACKET_RE = /(?<!!)\\\[/;

/** Run (or legacy segment) whose first non-whitespace bytes are a `$$` —
 *  the only shape whose B3 seam flag can be set (see transformRun). */
const LEADING_DOUBLE_DOLLAR_RE = /^\s*\$\$/;

/** Why a slice fell back to the legacy path. `null` = it did not.
 *  `mask-exhausted` is a whole-call decision the CALLER records (every
 *  private-use code point occurs in the complete input); `restore-invariant`
 *  is an engine defect found while restoring atoms. Output is identical for
 *  both; only the diagnostic differs. */
export type DegradedReason = 'mask-exhausted' | 'restore-invariant' | null;

export interface SliceResult {
  out: string;
  /** No tail-sensitive transform engaged: safe to freeze this output. */
  quiescent: boolean;
  /** `truncateUnclosedLatexBlock` fired in the slice's FIRST run (a run that
   *  starts at slice offset 0, i.e. `segments[0]` is not a hard boundary)
   *  with only whitespace before the `$$` opener — the original's `trimEnd`
   *  would cross the seam into the frozen output (B3). */
  truncatedAtSeamStart: boolean;
  /** End of the last hard boundary in the transformed freeze candidate.
   * A later unclosed formula may trim prose but never the code before it. */
  lastHardEnd?: number;
  /** `degraded ≡ degradedReason !== null`; there is no separate boolean. */
  degradedReason: DegradedReason;
}

/**
 * The legacy arm ignores masks entirely and never re-enters selection or
 * fallback; the default arm requires a mask the caller selected from the
 * COMPLETE input of the public call (see {@link selectMask}). "Default
 * processing without a mask" is unrepresentable on purpose.
 */
export type ProcessSliceOptions = (
  { legacy: true; probe: boolean } | { legacy?: false; probe: boolean; mask: string }
) & {
  /** The source before `slice` — the incremental wrapper's frozen prefix.
   *  Retains the Markdown container context for indented code and for
   *  deciding when a list item containing a `$$` opener ends. */
  precedingText?: string;
  /** Width of the table at the end of the transformed frozen prefix. */
  tableColumns?: number;
  indentCache?: IndentCache;
};

// ─── Mask selection ─────────────────────────────────────────────────────────
//
// A soft atom is replaced in the analysed text by ONE private-use code unit.
// The mask must be absent from the input, and — this is the part that bit
// the first design — absent from the input of the whole PUBLIC call, not of
// the slice at hand: the incremental wrapper processes a freeze candidate
// and a tail as separate slices while the stateless path sees the document
// whole. If the alphabet were exhausted only across the union of the slices,
// each slice would still find a mask and produce soft-atom output while the
// stateless path had gone legacy — a byte divergence no per-slice check can
// see. So the public entries select, `processSlice` only consumes.

const PUA_START = 0xe000;
const PUA_END = 0xf8ff;
const PUA_SIZE = PUA_END - PUA_START + 1; // 6400

/** First private-use code point absent from `source`, or `null` when all
 *  6400 occur (then the call takes the legacy arm). Spelled as a code, never
 *  as a literal private-use character: it is invisible and formatters drop
 *  it. */
export function selectMask(source: string): string | null {
  const first = String.fromCharCode(PUA_START);
  if (source.indexOf(first) === -1) return first;
  const seen = new Uint8Array(PUA_SIZE);
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    if (c >= PUA_START && c <= PUA_END) seen[c - PUA_START] = 1;
  }
  for (let k = 0; k < PUA_SIZE; k++) if (seen[k] === 0) return String.fromCharCode(PUA_START + k);
  return null;
}

/** The incremental wrapper's lineage-level presence set: which private-use
 *  code points the complete current source contains. Fed from appended
 *  bytes only, rebuilt on a non-append reset — no O(n) rescan per frame.
 *  The distinct count moves only on a 0 → 1 bit transition, so ten thousand
 *  repeats of one code point count once. */
class PuaPresence {
  private readonly bits = new Uint8Array(PUA_SIZE);
  private distinct = 0;

  reset(): void {
    this.bits.fill(0);
    this.distinct = 0;
  }

  add(text: string, from: number): void {
    for (let i = from; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c >= PUA_START && c <= PUA_END) {
        const k = c - PUA_START;
        if (this.bits[k] === 0) {
          this.bits[k] = 1;
          this.distinct += 1;
        }
      }
    }
  }

  select(): string | null {
    if (this.distinct === 0) return String.fromCharCode(PUA_START);
    if (this.distinct >= PUA_SIZE) return null;
    for (let k = 0; k < PUA_SIZE; k++) if (this.bits[k] === 0) return String.fromCharCode(PUA_START + k);
    return null;
  }
}

// ─── The transform chain, per run ───────────────────────────────────────────

interface RunTransform {
  out: string;
  /** A tail-sensitive transform engaged (today's `quiescent === false`). */
  tailSensitive: boolean;
  truncatedAtSeamStart: boolean;
  /** An open display was cut off the end. */
  truncated: boolean;
}

type TransformContext = [
  probe: boolean,
  runStartsAtLineStart: boolean,
  seamEligible: boolean,
  preceding: readonly string[],
  tableContext?: () => TableState,
];

/**
 * The eight steps, applied to one analysed text. `probe` adds the
 * quiescence flags and never touches `out`, so the two entry points cannot
 * diverge on output. `runStartsAtLineStart` is the virtual predecessor
 * `opensMathFlow` consults when its backward scan reaches offset 0;
 * `seamEligible` is whether this text is the slice's first run (only that
 * one can set the B3 seam flag, and only that one needs the fast-path scan
 * on the tail pass).
 */
function transformRun(
  input: string,
  ...[probe, runStartsAtLineStart, seamEligible, preceding, tableContext]: TransformContext
): RunTransform {
  let text = input;
  let tailSensitive = false;
  let truncatedAtSeamStart = false;
  text = escapeCurrencyDollarSigns(text, tableContext);
  const flow = text.includes('\\[')
    ? { brackets: new Map<number, 'open' | 'close'>(), runStartsAtLineStart }
    : undefined;
  text = convertLatexDelimiters(text, flow);
  if (probe && RESIDUAL_OPEN_BRACKET_RE.test(text)) tailSensitive = true;
  const blocks: FlowBlockEnd[] = [];
  if (text.includes('$$')) {
    const recovery = scanDisplayFences(text, runStartsAtLineStart, preceding, blocks, flow?.brackets);
    if (recovery.tailSensitive) tailSensitive = true;
    if (recovery.repairs.length) {
      // Apply in source order before escaping pipes. Otherwise the next
      // table could still be treated as part of the preceding formula.
      let repaired = '';
      let last = 0;
      for (const { start, end, replacement } of recovery.repairs) {
        repaired += text.slice(last, start) + replacement;
        last = end;
      }
      text = repaired + text.slice(last);
      blocks.length = 0;
      findUnclosedDelimiter(text, 'double-only', runStartsAtLineStart, preceding, blocks);
    }
  }
  const hasPipes = text.includes('|');
  if (hasPipes) text = escapeLatexPipes(text, runStartsAtLineStart, blocks);
  if (probe || hasPipes) {
    const unclosed = findUnclosedDelimiter(text, 'both', runStartsAtLineStart, preceding);
    if (unclosed) {
      if (probe) tailSensitive = true;
      if (hasPipes) text = escapeLatexPipesInUnclosed(text, unclosed);
    }
  }
  if (probe && hasUnclosedTextCommand(text)) tailSensitive = true;
  text = escapeTextUnderscores(text);
  text = convertSingleToDoubleDollar(text);
  // The tail pass (`probe: false`) only needs the FIRST run's flag, and that
  // flag needs the run's first non-blank bytes to be a `$$` opener — cheap
  // to rule out before the O(run) unclosed scan (plain prose is one run;
  // this scan was the last ~20% over stateless). The scan result feeds
  // truncateUnclosedLatexBlock too — one O(run) pass, not two (r2 P2-2).
  let unclosedDouble: UnclosedDelimiter | null | undefined;
  if (probe || (seamEligible && LEADING_DOUBLE_DOLLAR_RE.test(text))) {
    unclosedDouble = findUnclosedDelimiter(text, 'double-only', runStartsAtLineStart, preceding);
    if (unclosedDouble !== null) {
      tailSensitive = true;
      // The flag must track what truncation ACTUALLY does, not what an
      // unclosed `$$` used to imply: `truncateUnclosedLatexBlock` declines
      // on a delimiter that cannot open a math flow (indented four spaces,
      // after a tab, or mid-line), and a flag raised anyway made the
      // wrapper trim a newline the stateless path keeps (2026-09-02).
      if (seamEligible && unclosedDouble.kind === 'flow' && text.slice(0, unclosedDouble.start).trim() === '') {
        truncatedAtSeamStart = true;
      }
    }
  }
  const out = truncateUnclosedLatexBlock(text, runStartsAtLineStart, preceding, unclosedDouble);
  return { out, tailSensitive, truncatedAtSeamStart, truncated: out !== text };
}

// ─── Math nested in text arguments ──────────────────────────────────────────

/** `run` with the spans of `args` masked too, as atoms of their own. `owners`
 *  names the argument of each atom, or -1. */
function maskNested(run: EmittedRun, args: readonly NestingArgument[], mask: string) {
  const atoms: string[] = [];
  const owners: number[] = [];
  let text = '';
  let from = 0;
  let k = 0;
  const copy = (to: number) => {
    const part = run.text.slice(from, to);
    for (let i = part.indexOf(mask); i !== -1; i = part.indexOf(mask, i + 1)) {
      atoms.push(run.atoms[k++]);
      owners.push(-1);
    }
    text += part;
    from = to;
  };
  args.forEach(({ spans, prices }, owner) => {
    let p = 0;
    for (const [start, end] of spans ?? []) {
      copy(start);
      // The math still sits in the same table row and may hold text of its own.
      let span = '';
      let last = start;
      for (; p < prices.length && prices[p] < end; p++) {
        span += run.text.slice(last, prices[p]) + '\\';
        last = prices[p];
      }
      const atom = escapeTextUnderscores(replaceUnescapedPipes(span + run.text.slice(last, end)));
      atoms.push(atom.replaceAll(mask, () => run.atoms[k++]));
      owners.push(owner);
      text += mask;
      from = end;
    }
  });
  copy(run.text.length);
  return { text, atoms, owners };
}

/** The formulas of a transformed run, in order. */
function formulaRanges(text: string, blocks: readonly FlowBlockEnd[], runStartsAtLineStart: boolean) {
  const ranges: (readonly [start: number, end: number])[] = [];
  let from = 0;
  for (const block of [...blocks, undefined]) {
    for (const { start, end } of latexPairs(text, from, block?.start ?? text.length, runStartsAtLineStart))
      ranges.push([start, end]);
    if (!block) break;
    ranges.push([block.start, block.end]);
    from = block.end;
  }
  return ranges;
}

/** Where the first `\(` of the last line or `\[` of the last paragraph stands
 *  that is still open. Closed ones are dollars by now. One followed by a bracket
 *  that closes nothing after it is an escaped bracket of Markdown
 *  (`\[draft] and`). Either kind closes the other, as in `[0, 1)`. */
function openBracket(text: string) {
  const line = Math.max(text.lastIndexOf('\n'), text.lastIndexOf('\r')) + 1;
  let paragraph = 0;
  for (const { index } of text.matchAll(/\r\n?|\n/g)) if (isBlankLineAt(text, index)) paragraph = index;
  let first = text.length;
  // Below zero while what follows closes more than it opens.
  let depth = 0;
  for (const { 0: token, index } of [...text.slice(paragraph).matchAll(/!\\\[|\\[^]|[()[\]]/g)].reverse()) {
    const at = paragraph + index;
    if (token.length === 1) depth = Math.min(0, depth + (token === '(' || token === '[' ? 1 : -1));
    else if (!depth && (token === '\\[' || (token === '\\(' && at >= line))) first = at;
  }
  return first;
}

/** `\text` is math's own. The commands that set a font stand in prose too. */
const PROSE_COMMAND = String.raw`\\(?:text(?:rm|sf|tt|normal|bf|md|it|up)|emph)`;
export const PROSE_COMMAND_RE = new RegExp(PROSE_COMMAND, 'y');
const PROSE_PRICE_RE = new RegExp(String.raw`${AMOUNT}[ \t]*${PROSE_COMMAND}`, 'y');
const FORMULA_AMOUNT_RE = new RegExp(String.raw`${AMOUNT}[ \t]*(?!${PROSE_COMMAND})\\[a-zA-Z]`, 'y');

/** Whether a single `$` with no closer yet, at `at`, may open a formula. The
 *  sign that follows an amount and ends its cell (`5 $|`) does not. */
export function mayOpenFormula(text: string, at: number): boolean {
  PROSE_PRICE_RE.lastIndex = at;
  return (
    /\S/.test(text[at + 1] ?? '') &&
    !(/^(?:\||\\vert\{\})/.test(text.slice(at + 1, at + 8)) && /\d[ \t]?$/.test(text.slice(Math.max(0, at - 2), at))) &&
    !PROSE_PRICE_RE.test(text)
  );
}

/** Where the formula being typed at the end of `text` starts, if one is. */
function openFormula(text: string, open: UnclosedDelimiter | null, last: readonly [number, number] | undefined) {
  if (open?.kind === 'single' && mayOpenFormula(text, open.start) && !hasLineEnding(text.slice(open.start)))
    return open.start;
  if (open?.kind === 'inline' && !hasBlankLineBetween(text, open.start, text.length)) return open.start;
  if (last) {
    // Until its closer arrives, an opener pairs with a price before it
    // (`$5; use $\text{if`).
    const [start, end] = last;
    AMOUNT_RE.lastIndex = start + 1;
    if (
      AMOUNT_RE.test(text) &&
      /^[^\r\n]+$/.test(text.slice(end)) &&
      opensAnother(text.slice(start, end - 2), text.slice(end, end + 1))
    )
      return end - 2;
  }
  return openBracket(text);
}

/** Where a formula that opens on an amount (`$0 \text{ when`) starts in the last
 *  line of the input. Until its closer arrives, the chain reads a price. */
function openAmount(input: string) {
  for (let at = input.length - 1; at >= 0 && input[at] !== '\n' && input[at] !== '\r'; at--) {
    if (input[at] !== '$' || isEscapedByBackslashRun(input, at)) continue;
    FORMULA_AMOUNT_RE.lastIndex = at;
    return FORMULA_AMOUNT_RE.test(input) ? at : input.length;
  }
  return input.length;
}

/**
 * {@link transformRun} for a run whose formulas may hold text with formulas of
 * its own (`$\text{if $x$}$`, `$\ce{$n$ H2O}$`). Those dollars must not pair
 * with the outer ones, but the same command in prose (`\textbf{Let $x$ be}`)
 * holds an ordinary formula. Only the chain can tell which is which, so it
 * runs with all of them masked, and once more without the masks that ended up
 * outside a formula. `typing` says that the run ends where the input does.
 */
function transformNesting(
  run: EmittedRun,
  mask: string,
  typing: boolean,
  ...[probe, atLineStart, seamEligible, preceding, tableContext]: TransformContext
): RunTransform & { atoms: readonly string[] } {
  const found = nestingArguments(run.text, typing);
  // What arrives next can still belong to an argument that is open.
  const open = found.some(({ closed, reach }) => !closed && reach === run.text.length);
  const chain = (text: string) => {
    const result = transformRun(text, probe, atLineStart, seamEligible, preceding, tableContext);
    return { ...result, tailSensitive: result.tailSensitive || open };
  };
  const args = found.filter(({ spans }) => spans?.length);
  if (!args.length) return { ...chain(run.text), atoms: run.atoms };
  const all = maskNested(run, args, mask);
  const first = chain(all.text);
  // Masks keep their order. One missing from the output was cut off with
  // the display it stands in.
  const released = new Set<number>();
  const blocks: FlowBlockEnd[] = [];
  const unclosed = findUnclosedDelimiter(first.out, 'both', atLineStart, preceding, blocks);
  const ranges = formulaRanges(first.out, blocks, atLineStart);
  let pending = first.out.length;
  let amount = all.text.length;
  if (typing && !first.truncated) {
    pending = openFormula(first.out, unclosed, ranges.at(-1));
    amount = openAmount(all.text);
  }
  let source = all.text.indexOf(mask);
  let r = 0;
  let k = 0;
  for (
    let at = first.out.indexOf(mask);
    at !== -1 && at < pending && source < amount;
    at = first.out.indexOf(mask, at + 1)
  ) {
    while (r < ranges.length && ranges[r][1] <= at) r++;
    if (r === ranges.length || at < ranges[r][0]) released.add(all.owners[k]);
    k++;
    source = all.text.indexOf(mask, source + 1);
  }
  const kept = args.filter((_, owner) => !released.has(owner));
  if (kept.length === args.length) return { ...first, atoms: all.atoms };
  const rest = maskNested(run, kept, mask);
  const second = chain(rest.text);
  return { ...second, tailSensitive: first.tailSensitive || second.tailSensitive, atoms: rest.atoms };
}

// ─── Legacy arm: every protected segment a hard boundary ────────────────────

/** Today's per-segment loop, kept verbatim in behaviour: the reference the
 *  differential gate and the evidence harness compare against, and the
 *  fallback when the default arm cannot stand behind its output. A segment
 *  starts its own analysed text, so its start IS a line start for
 *  `opensMathFlow` — exactly what the old scan did by stopping at offset 0. */
function processSliceLegacy(slice: string, probe: boolean, precedingText: string, segments: Segment[]): SliceResult {
  const parts: string[] = [];
  let quiescent = true;
  let truncatedAtSeamStart = false;
  let offset = 0;
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    const segmentStart = offset;
    offset += segment.text.length;
    if (segment.kind !== 'text') {
      parts.push(segment.text);
      continue;
    }
    const r = transformRun(segment.text, probe, true, index === 0, [precedingText, slice.slice(0, segmentStart)]);
    if (r.tailSensitive) quiescent = false;
    if (r.truncatedAtSeamStart) truncatedAtSeamStart = true;
    parts.push(r.out);
  }
  return { out: parts.join(''), quiescent, truncatedAtSeamStart, degradedReason: null };
}

// ─── Default arm: soft atoms and element scopes ─────────────────────────────
//
// Three concepts, from separating MASKING (these bytes must not be
// rewritten) from DELIMITING (these bytes end the analysed text):
//
//   hard boundary  code / literal / multilineTag — ends a run (unchanged)
//   soft atom      any other tag — one mask code unit in the run's text,
//                  restored in order after the chain ran
//   element scope  a soft opener and its closer on the same line of the
//                  same run — the inner text is its own run, processed
//                  recursively; the finished element is one atom outside
//
// Scopes are intervals of a tree, so pairing is top-of-stack only: a closer
// that does not match the top of the stack is an atom and searches nothing
// (`<b><i></b></i>` is not repaired); openers still open at the end of the
// line become atoms; past depth 8 an opener is pushed SUPPRESSED so its own
// closer is still consumed structurally and cannot steal an outer level's.
// Every rule is a function of the line's bytes alone, so both entry points
// compute the same structure for the same line — cuts sit at line starts,
// and a frozen line is complete.

type RunNode =
  | { type: 'text'; text: string }
  | { type: 'atom'; text: string }
  | { type: 'scope'; open: string; close: string; children: RunNode[] };

interface ScopeFrame {
  name: string;
  open: string;
  suppressed: boolean;
  children: RunNode[];
}

const SCOPE_DEPTH_CAP = 8;
const VOID_TAGS = new Set(['br', 'hr', 'img', 'wbr', 'input', 'source']);
const TAG_NAME_RE = /^<(\/?)([A-Za-z][A-Za-z0-9]*)/;

function tagInfo(tag: string): { name: string; closing: boolean; opensScope: boolean } {
  const m = TAG_NAME_RE.exec(tag);
  const closing = m?.[1] === '/';
  const name = (m?.[2] ?? '').toLowerCase();
  const opensScope = !closing && !tag.endsWith('/>') && !VOID_TAGS.has(name);
  return { name, closing, opensScope };
}

/** Structure pass: the run's segments → a tree of text, atoms and
 *  same-line scopes. Line endings (`\n`, `\r\n`, lone `\r`) close every
 *  open frame and are emitted as text at the root. */
function buildRunTree(segments: readonly Segment[]): RunNode[] {
  const root: RunNode[] = [];
  const stack: ScopeFrame[] = [];
  const current = (): RunNode[] => (stack.length > 0 ? stack[stack.length - 1].children : root);
  const unwind = (): void => {
    while (stack.length > 0) {
      const frame = stack.pop() as ScopeFrame;
      current().push({ type: 'atom', text: frame.open }, ...frame.children);
    }
  };
  for (const segment of segments) {
    if (segment.kind === 'verb') {
      current().push({ type: 'atom', text: segment.text });
      continue;
    }
    if (segment.kind === 'tag') {
      const info = tagInfo(segment.text);
      if (info.closing) {
        const top = stack[stack.length - 1];
        if (top !== undefined && top.name === info.name) {
          stack.pop();
          const parent = current();
          if (top.suppressed) {
            parent.push({ type: 'atom', text: top.open }, ...top.children, { type: 'atom', text: segment.text });
          } else {
            parent.push({ type: 'scope', open: top.open, close: segment.text, children: top.children });
          }
        } else {
          current().push({ type: 'atom', text: segment.text });
        }
      } else if (info.opensScope) {
        stack.push({ name: info.name, open: segment.text, suppressed: stack.length >= SCOPE_DEPTH_CAP, children: [] });
      } else {
        current().push({ type: 'atom', text: segment.text });
      }
      continue;
    }
    // Text: split at line endings; each ending closes the line's frames.
    const t = segment.text;
    let start = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t.charCodeAt(i);
      if (c !== 10 && c !== 13) continue;
      if (i > start) current().push({ type: 'text', text: t.slice(start, i) });
      const end = c === 13 && t.charCodeAt(i + 1) === 10 ? i + 2 : i + 1;
      unwind();
      root.push({ type: 'text', text: t.slice(i, end) });
      start = end;
      i = end - 1;
    }
    if (start < t.length) current().push({ type: 'text', text: t.slice(start) });
  }
  unwind();
  return root;
}

/** Test hook: make restoration report a violation for a run whose atoms
 *  satisfy the predicate. The only way to reach the restore-invariant path
 *  from a test; production never sets it. @internal */
let restoreFailureInjector: ((atoms: readonly string[]) => boolean) | null = null;
/** @internal */
export function __setRestoreFailureInjector(fn: ((atoms: readonly string[]) => boolean) | null): void {
  restoreFailureInjector = fn;
}

// GFM splits a table row before it parses inline math. A backslash in
// \verb is literal, so escaping its pipes with \| changes the output.
// Use equivalent verbatim runs with a pipe-free delimiter and spell a
// literal bar in the same monospace font.
function tableVerb(atom: string): string {
  const verb = atom.startsWith('\\verb*') ? '\\verb*' : '\\verb';
  const delimiter = atom[verb.length];
  const body = atom.slice(verb.length + 1, -1);
  if (delimiter === '|') {
    for (const marker of ['!', '+', '/', ';', ':', '@']) {
      if (!body.includes(marker)) return verb + marker + body + marker;
    }
  }
  // Splitting must preserve a single TeX atom for a following script.
  const marker = delimiter === '|' ? '!' : delimiter;
  const split = delimiter === '|' ? '!' : '|';
  const runs = body
    .split(split)
    .map((part) => part && verb + marker + part + marker)
    .join(split === '!' ? '\\verb+!+' : '\\texttt{\\textbar}');
  return '{' + runs + '}';
}

const DOLLAR_BEFORE_BAR = /\$[ \t]*\|/;
const NEXT_CELL_LINK = /^[ \t]*\|[ \t]*\[/;

// A prefix of | x | + | y |. A link or a separate cell after an
// operand is already evidence of a boundary.
function isBarPrefix(tail: string): boolean {
  if (!/^\s*\|/.test(tail) || NEXT_CELL_LINK.test(tail) || tail.includes('](') || tail.includes('\\|')) return false;
  const parts = tail.split('|');
  for (let i = 2; i < parts.length; i += 2) {
    const next = parts[i].trimStart();
    if (!parts[i - 1].trim() || (!next && i + 1 < parts.length)) return false;
    if (next && !SPAN_OPERATOR.test(next[0]) && !SPAN_TEX.test(next[0])) return false;
  }
  return true;
}

// Count only separators GFM will see. Closed formulas own their pipes,
// a backslash can quote a literal pipe, and either edge can be omitted.
function rowColumns(line: string, raw = false) {
  let optional = 0;
  const source = convertLatexDelimiters(line);
  const last = source.lastIndexOf('$');
  let pending = last >= 0 && source[last - 1] !== '$';
  const row = source
    .replace(LATEX_BLOCK_REGEX, (match, _display, inline: string | undefined, offset: number) => {
      if (offset + match.length > last) pending = false;
      // Outside this run prices have not yet been escaped. A pair
      // spanning cells can only reserve them if it reads as prices.
      if (raw && inline?.includes('|') && /\d[ \u00a0\u202f]$/.test(source.slice(Math.max(0, offset - 2), offset))) {
        const kind = startsFormula(inline, inline.search(/\S/), true);
        if (!kind) return match;
        if (kind === 'cells' && !NEXT_CELL_LINK.test(source.slice(offset + match.length))) {
          optional += inline.split('|').length - 1;
          return match;
        }
      }
      return 'x';
    })
    .trim();
  // Do not reuse the closer of a price pair. An isolated dollar can
  // also be guarded by the preview. A dollar after a value, including
  // a computed one, can end a cell, so count its first separator.
  let firstBar = row.length;
  let standalone = false;
  if (pending && isBarPrefix(source.slice(last + 1))) {
    const prev = source.lastIndexOf('$', last - 1);
    const escaped = source[last - 1] === '\\';
    if (!escaped || prev < 0 || !barExpression(source.slice(prev + 1, last - 1))) {
      const open = row.lastIndexOf('$');
      standalone = escaped
        ? /(?:^|\|)[ \t]*\\$/.test(row.slice(0, open))
        : !/\d[ \u00a0\u202f]$/.test(row.slice(0, open));
      firstBar = standalone ? open : row.indexOf('|', open + 1);
    }
  }
  let cells = 1;
  for (let i = 1; i < row.length - 1; i++) {
    if (row[i] !== '|' || isEscapedByBackslashRun(row, i)) continue;
    cells++;
    if (i > firstBar) optional++;
  }
  return { cells, optional, standalone };
}

// GFM permits omitted edge pipes (and missing trailing cells). The only
// pipes in a body row may be inside a masked verb. Track the delimiter
// row across incremental cuts, stopping at the next blank line.
function dividerColumns(line: string): number {
  if (!line.includes('|') || !line.includes('-')) return 0;
  const cells = line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|');
  return cells.every((cell) => /^:?-+:?$/.test(cell.trim())) ? cells.length : 0;
}

interface TableState {
  columns: number;
  outside?: (first: boolean, last: boolean) => { columns: number; later: number } | undefined;
  atLineStart: boolean;
}

// Read transformed lines on both sides of an incremental cut. A divider
// inside a formula has already had its pipes escaped. Reading raw source
// before the cut would incorrectly turn the next paragraph into a table.
function scanTableLines(text: string, state: TableState, visit?: (line: string, index: number) => void): void {
  for (const row of text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)) {
    if (!row[0]) break;
    const line = row[1];
    if (state.atLineStart) state.columns = line.trim() ? dividerColumns(line) || state.columns : 0;
    if (visit && (state.columns || line.includes('|'))) visit(line, row.index);
    state.atLineStart = !!row[2];
  }
}

function tableMathMasks(out: string, mask: string, state = { columns: 0, atLineStart: true }): Set<number> {
  const positions = new Set<number>();
  scanTableLines(out, state, (line, index) => {
    if (!line.includes(mask)) return;
    for (const match of line.matchAll(new RegExp(LATEX_BLOCK_REGEX))) {
      for (let i = match[0].indexOf(mask); i >= 0; i = match[0].indexOf(mask, i + 1))
        positions.add(index + match.index + i);
    }
  });
  return positions;
}

/**
 * Put the atoms back. Masks in the output are a prefix-ordered subsequence
 * of the atoms (six transforms only insert; `truncateUnclosedLatexBlock`
 * only deletes a suffix; nothing reorders or duplicates), so the k-th mask
 * is the k-th atom and a missing tail of atoms was truncated. More masks
 * than atoms is a violation: `null`.
 */
function restore(out: string, atoms: readonly string[], mask: string, tableContext?: () => TableState): string | null {
  if (restoreFailureInjector !== null && restoreFailureInjector(atoms)) return null;
  let result = '';
  let k = 0;
  let last = 0;
  let tableMasks: Set<number> | undefined;
  for (;;) {
    const idx = out.indexOf(mask, last);
    if (idx === -1) break;
    if (k >= atoms.length) return null;
    let atom = atoms[k];
    if (atom.startsWith('\\verb') && atom.includes('|')) {
      tableMasks ??= tableMathMasks(out, mask, tableContext?.());
      if (tableMasks.has(idx)) atom = tableVerb(atom);
    }
    result += out.slice(last, idx) + atom;
    k += 1;
    last = idx + 1;
  }
  return result + out.slice(last);
}

interface EmittedRun {
  text: string;
  atoms: string[];
}

/** Emit pass: the tree → the masked analysed text plus its atoms in order.
 *  A scope's inner text is its own run: chain with probes off (its closer is
 *  present, so later appends cannot change its bytes), mid-line origin,
 *  restored, and wrapped by its tags into ONE atom of the enclosing run. */
function emitRun(nodes: readonly RunNode[], mask: string, deferred?: string[]): EmittedRun | null {
  let text = '';
  const atoms: string[] = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      text += node.text;
    } else if (node.type === 'atom') {
      deferred?.push(node.text);
      atoms.push(deferred ? mask : node.text);
      text += mask;
    } else {
      deferred?.push(node.open);
      const inner = emitRun(node.children, mask, deferred);
      if (inner === null) return null;
      const transformed = transformNesting(inner, mask, false, false, false, false, []);
      const restored = restore(transformed.out, transformed.atoms, mask);
      if (restored === null) return null;
      deferred?.push(node.close);
      atoms.push(deferred ? mask + restored + mask : node.open + restored + node.close);
      text += mask;
    }
  }
  return { text, atoms };
}

function reportRestoreViolation(): void {
  if (process.env.NODE_ENV !== 'production') {
    console.error(
      '[ai-markdown] LaTeX preprocessor: atom restoration violated its invariant (more masks in the output than atoms); the slice was re-processed on the legacy path. This is an engine defect — please report it.'
    );
  }
}

function processSliceDefault(
  slice: string,
  probe: boolean,
  mask: string,
  precedingText: string,
  columns: number,
  segments: Segment[]
): SliceResult {
  const parts: string[] = [];
  let quiescent = true;
  let truncatedAtSeamStart = false;
  let offset = 0;
  let outLength = 0;
  let lastHardEnd = 0;
  // A code span can split a row into several runs. Read each prior run
  // at most once, and only if a pipe needs the context.
  const table = { columns, atLineStart: true };
  let scanned = 0;
  let runStart = 0;
  // Code can split one row into many runs. For an affected edge row,
  // subtract the raw pipes in this run from the full raw row once.
  // Runs arrive in order, so only the last row's width needs caching.
  let rowEnd = -1;
  let width = { cells: 0, optional: 0 };
  // The chain may read a run twice, and every reading must see the same row.
  let rows = new Map<string, ReturnType<typeof readOutside>>();
  function outside(first: boolean, last: boolean) {
    const key = `${first} ${last}`;
    if (!rows.has(key)) rows.set(key, readOutside(first, last));
    return rows.get(key);
  }
  function readOutside(first: boolean, last: boolean) {
    const left = first && runStart > 0;
    const right = last && offset < slice.length;
    if (!left && !right) return;
    const at = left ? runStart : offset;
    if (at > rowEnd) {
      let start = at;
      while (start > 0 && !/[\r\n]/.test(slice[start - 1])) start--;
      rowEnd = at;
      while (rowEnd < slice.length && !/[\r\n]/.test(slice[rowEnd])) rowEnd++;
      width = rowColumns(slice.slice(start, rowEnd), true);
    }
    let start = runStart;
    if (!left) {
      start = offset;
      while (start > runStart && !/[\r\n]/.test(slice[start - 1])) start--;
    }
    const here = rowColumns(slice.slice(start, Math.min(offset, rowEnd)), true);
    // Only the later runs can still release unlinked pairs before us.
    width.optional = Math.max(0, width.optional - here.optional);
    return { columns: width.cells - here.cells, later: right ? width.optional : 0 };
  }
  function tableContext() {
    while (scanned < parts.length) scanTableLines(parts[scanned++], table);
    return { ...table, outside };
  }
  let i = 0;
  while (i < segments.length) {
    const segment = segments[i];
    if (isHardBoundary(segment.kind)) {
      parts.push(segment.text);
      outLength += segment.text.length;
      lastHardEnd = outLength;
      offset += segment.text.length;
      i += 1;
      continue;
    }
    runStart = offset;
    rows = new Map();
    const runSegments: Segment[] = [];
    while (i < segments.length && !isHardBoundary(segments[i].kind)) {
      runSegments.push(segments[i]);
      offset += segments[i].text.length;
      i += 1;
    }
    const before = runStart === 0 ? -1 : slice.charCodeAt(runStart - 1);
    const runStartsAtLineStart = before === -1 || before === 10 || before === 13;
    // Only a run that starts at offset 0 can raise the seam flag (a slice
    // starting with a hard boundary never could, and still cannot).
    const seamEligible = runStart === 0;
    // A paired HTML scope is processed in isolation. When a verbatim
    // pipe is present, keep leaf masks in source order until the scopes
    // are reassembled and the whole table row is visible. Tags themselves
    // stay masked so dollars in attributes never participate in pairing.
    const deferred: string[] | undefined = runSegments.some((s) => s.kind === 'verb' && s.text.includes('|'))
      ? []
      : undefined;
    const emitted = emitRun(buildRunTree(runSegments), mask, deferred);
    if (emitted === null) {
      reportRestoreViolation();
      return { ...processSliceLegacy(slice, probe, precedingText, segments), degradedReason: 'restore-invariant' };
    }
    const r = transformNesting(
      emitted,
      mask,
      offset === slice.length,
      probe,
      runStartsAtLineStart,
      seamEligible,
      [precedingText, slice.slice(0, runStart)],
      tableContext
    );
    let restored = restore(r.out, r.atoms, mask);
    if (deferred && restored !== null) restored = restore(restored, deferred, mask, tableContext);
    if (restored === null) {
      reportRestoreViolation();
      return { ...processSliceLegacy(slice, probe, precedingText, segments), degradedReason: 'restore-invariant' };
    }
    if (r.tailSensitive) quiescent = false;
    if (r.truncatedAtSeamStart) truncatedAtSeamStart = true;
    restored = separateHtmlDisplays(restored);
    parts.push(restored);
    outLength += restored.length;
  }
  return { out: parts.join(''), quiescent, truncatedAtSeamStart, lastHardEnd, degradedReason: null };
}

/**
 * THE LaTeX transform chain over one slice — the single definition of it.
 * Both entry points come through here: {@link preprocessLaTeX} with
 * `probe: false`, the incremental preprocessor with probes on for the freeze
 * candidate. The whole-string early-exit stays OUT of here on purpose: a
 * slice must not re-decide it, because `\text{a_b}` in a trigger-free slice
 * still transforms when the FULL string carries a `$` elsewhere.
 *
 * The default arm falls back to the legacy arm, in the same call, when
 * restoration finds its invariant violated — the returned result then
 * carries `degradedReason: 'restore-invariant'` so the incremental wrapper
 * can poison its lineage. Exported for the differential gate and the
 * evidence harness only; not re-exported from the package root.
 *
 * @internal
 */
export function processSlice(slice: string, options: ProcessSliceOptions, scanned?: Segment[]): SliceResult {
  const precedingText = options.precedingText ?? '';
  const segments = scanned ?? splitByProtectedRegions(slice, precedingText, options.indentCache);
  if (options.legacy === true) return processSliceLegacy(slice, options.probe, precedingText, segments);
  return processSliceDefault(slice, options.probe, options.mask, precedingText, options.tableColumns ?? 0, segments);
}

/** A raw line holding only spaces / tabs / CR — a CommonMark blank line. */
function isBlankRawLine(text: string, from: number, to: number): boolean {
  for (let i = from; i < to; i++) {
    const c = text.charCodeAt(i);
    if (c !== 32 && c !== 9 && c !== 13) return false;
  }
  return true;
}

/**
 * Last raw-safe cut in `active`, or -1. Raw conditions only (line start
 * inside a text segment, no dangling backtick run and no latent `<` since
 * the last blank line); the transformed-output quiescence check happens on
 * the candidate slice afterwards.
 */
function findRawSafeCut(active: string, segments: readonly Segment[]): number {
  let offset = 0;
  let lastCut = -1;
  // Only an unfinished label/resource can acquire a destination on
  // a later line. A simple pair with both delimiters on this line is
  // settled. Keep escapes, nesting, tags and code spans conservative.
  // Inspect raw bytes because a protected URL splits the text segment.
  const settledLink = /\[[^\\[\]`<>\r\n]*\]\([^\\[\]()`<>\r\n]*\)/y;
  let paragraphHazard = false;
  let latentLt = false;
  let blockTagEnd = -1;
  for (const segment of segments) {
    if (segment.kind !== 'text') {
      // Protected regions contain no cuts; a matched tag/span/fence carries
      // no cross-append state. `>` inside one still discharges a latent `<`
      // (HTML_TAG_REGEX scans raw text, blind to our segmentation).
      // A possible dedented closer needs the indented marker in the
      // same slice until the paragraph ends.
      // A partial quote/list prefix on the following line may still
      // continue the fenced block. Wait for that line to settle.
      if (segment.kind === 'code' && (INDENTED_DOLLARS.test(segment.text) || /^(?:`{3}|~{3})/.test(segment.text)))
        paragraphHazard = true;
      if (segment.text.includes('>')) latentLt = false;
      offset += segment.text.length;
      if (
        segment.kind === 'tag' &&
        segment.text.startsWith('</') &&
        htmlBlockNames.includes(segment.text.slice(2, -1).toLowerCase())
      )
        blockTagEnd = offset;
      continue;
    }
    const text = segment.text;
    // Whether the segment's first (possibly partial) line starts at a real
    // line start — only then may it count as a blank line below.
    let atLineStart = offset === 0 || active.charCodeAt(offset - 1) === 10;
    let lineStart = 0;
    while (lineStart <= text.length) {
      const nl = text.indexOf('\n', lineStart);
      const lineEnd = nl === -1 ? text.length : nl;
      // A dangling backtick run can only be re-segmented by a run arriving
      // later that PAIRS with it, and a code span cannot cross a blank line
      // (findClosingBacktickRun stops there; a mid-line run cannot become a
      // fence, which needs a line-start run of 3+). So a blank line settles
      // every backtick before it: the hazard latch releases and lines
      // after the blank are candidates again — instead of a lone backtick
      // freezing nothing for the rest of the stream (2026-08-19 review
      // P2-3; oracle-checked: the span search is the only segmentation
      // decision that looks past a finished line). The blank must be a
      // WHOLE raw line, exactly what findClosingBacktickRun stops at:
      // terminated by `\n` inside this segment, only spaces/tabs/CR, and
      // starting at a real line start — a segment's first partial line sits
      // after a protected span on the same line, and the remainder after
      // its last `\n` is the START of a line that continues in the next
      // segment (property-suite counterexample: an empty remainder released
      // the latch and a cut landed past a still-unpaired backtick).
      // The same blank line settles a latent `<`: a tag cannot cross it
      // (`crossesBlankLine` rejects the match), so no `>` arriving later
      // can complete one that opened before it.
      if (atLineStart && nl !== -1 && isBlankRawLine(text, lineStart, lineEnd)) {
        paragraphHazard = false;
        latentLt = false;
      }
      for (let i = lineStart; i < lineEnd; i++) {
        const ch = text[i];
        if (ch === '`') paragraphHazard = true;
        else if (ch === '[' && !paragraphHazard) {
          settledLink.lastIndex = offset + i;
          paragraphHazard = !settledLink.test(active);
        } else if (ch === '>') latentLt = false;
        else if (ch === '<') {
          const next = text[i + 1];
          if (next !== undefined && (next === '/' || /[A-Za-z]/.test(next))) latentLt = true;
        }
      }
      if (nl === -1) break;
      // A $$ on the next line may require a blank after this HTML element.
      const afterTag = lineStart === 0 && offset === blockTagEnd && isBlankRawLine(text, lineStart, lineEnd);
      if (!paragraphHazard && !latentLt && !afterTag) lastCut = offset + nl + 1;
      lineStart = nl + 1;
      atLineStart = true;
    }
    offset += text.length;
  }
  return lastCut;
}

// One inline construct as the Markdown tokenizer reads it, after an escape: a
// an autolink, a link resource, a run of dollars or backticks, or raw HTML (a tag, a comment, an instruction, a
// declaration, CDATA). The last group is raw HTML that has not ended yet.
const SPACE = '[ \\t\\r\\n]';
const TAG = '<[A-Za-z][A-Za-z0-9-]*';
const ATTRIBUTE = `${SPACE}+[A-Za-z_:][\\w.:-]*`;
// micromark ends an unquoted value at a slash.
const VALUE = `${SPACE}*=${SPACE}*(?:"[^"]*"|'[^']*'|[^ \\t\\r\\n"'=<>\`][^ \\t\\r\\n"'=<>\`/]*)`;
const OPEN_TAG = `${TAG}(?:${ATTRIBUTE}(?:${VALUE})?)*`;
const TEXT_CONSTRUCT = new RegExp(
  [
    '\\\\[^]',
    '<[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\\s<>]*>',
    `\\]\\([^\\s()<>]*(?:${SPACE}+(?:"[^"]*"|'[^']*'))?${SPACE}*\\)`,
    '(\\$+|`+)',
    `${OPEN_TAG}${SPACE}*/?>`,
    `</[A-Za-z][A-Za-z0-9-]*${SPACE}*>`,
    '<!--(?:-?>|[^]*?-->)',
    '<\\?[^]*?\\?>',
    '<![A-Za-z][^>]*>',
    '<!\\[CDATA\\[[^]*?\\]\\]>',
    `(${OPEN_TAG}(?:${ATTRIBUTE}${SPACE}*=${SPACE}*(?:"[^"]*|'[^']*)?|${SPACE}*)$|<!--[^]*$|<\\?[^]*$|<![A-Za-z][^>]*$|<!\\[CDATA\\[[^]*$)`,
  ].join('|'),
  'g'
);

// The LaTeX transform has its own idea of what a run leaves open: it masks
// the dollars of a paired tag (`<b>$$x</b>`, `<code>$$x</code>`) and lets any
// `>` end a tag. The
// tokenizer that finds link destinations does neither, so text it may still
// read in two ways must stay out of the frozen prefix:
// - a construct its paragraph has not closed can swallow every link after it.
//   A closer decides it, or the blank line that ends the paragraph;
// - a construct that closed on a later line and holds a link hides that link
//   only while the lines are one paragraph. A description line (`: text`)
//   right after it, or after one blank line, makes each line a term.
// Constructs before `segments` were settled when they were frozen.
function textCheckpoint(
  segments: readonly Segment[],
  afterTableRow: boolean,
  hasContainer: boolean,
  isDivider: (end: number) => boolean
) {
  const raw = segments.map(({ text }) => text).join('');
  // Only code blocks are settled: the transform pairs backticks its own way.
  const isBlock = (text: string, before: string | undefined): boolean =>
    text[0] !== '`' || (/^`{3,}[^`\r\n]*[\r\n]/.test(text) && /(?:^|[\r\n])[ \t]*$/.test(before ?? ''));
  const source = segments
    .map(({ kind, text }, i) =>
      kind === 'code' && isBlock(text, segments[i - 1]?.text) ? text.replace(/[^\r\n]/g, 'x') : text
    )
    .join('');
  // Paragraphs a coming description line can still reach, then the last one.
  let paragraphs: { start: number; end: number }[] = [];
  const otherText = /[ \t]*[^ \t\r\n:]/y;
  let start = 0;
  let inTable = false;
  const settle = (from: number, to: number): void => {
    const lines = settledLinesEnd(source.slice(from, to), from === 0 && afterTableRow, from, isDivider);
    inTable = lines.inTable;
    const end = lines.end;
    if (end === 0) return;
    paragraphs = [];
    start = from + end;
  };
  for (const { 0: blank, index } of source.matchAll(/(?:\r\n|\n|\r(?!\n))[ \t]*(?:\r\n?|\n)/g)) {
    const next = index + blank.length;
    settle(start, index);
    paragraphs.push({ start, end: index });
    otherText.lastIndex = next;
    if (otherText.test(source)) paragraphs = [];
    start = next;
  }
  settle(start, source.length);
  if (
    paragraphs.some(({ start, end }) => hidesLink(source.slice(start, end), raw.slice(start, end), false)) ||
    hidesLink(source.slice(start), raw.slice(start), true, hasContainer)
  )
    return;
  return { inTable };
}

// Where the last heading or table row of a block without blank lines ends. Such
// a line is a block of its own: no construct reaches into it or out of it. Text
// above it that could be raw HTML or display math makes it no heading at all.
function settledLinesEnd(block: string, inTable: boolean, offset: number, isDivider: (end: number) => boolean) {
  let end = 0;
  let previous = 0;
  for (const { 0: line, index } of block.matchAll(/[^\r\n]*(?:\r\n?|\n)/g)) {
    const text = line.trim();
    // A list or quote can interrupt even an established table. In "- | -"
    // the bullet takes precedence over a divider, and a $$ in the item's
    // lazy continuation can still pair across a link on a later line.
    const isRow = text.includes('|') && !/^(?:>|\[\^|(?:[-+*:]|\d{1,9}[.)]|#{1,6})[ \t])/.test(text);
    // Even a well-formed divider following the right number of cells can
    // be lazy paragraph text inside a list. Ask the destination grammar.
    const isTable = !inTable && isRow && dividerColumns(text) > 0 && isDivider(offset + index + line.search(/[\r\n]/));
    const above = isTable ? previous : index;
    if (isTable || (inTable && isRow) || /^ {0,3}(?:#{1,6}[ \t\r\n]|(?:=+|-+)[ \t]*[\r\n])/.test(line)) {
      if (!inTable && /<|^\W*\$\$/m.test(block.slice(end, above))) break;
      end = index + line.length;
      inTable = isTable || (inTable && isRow);
    } else inTable = false;
    previous = index;
  }
  return { end, inTable };
}

// A line that may end the paragraph above it: a list item, a quote, a thematic
// break, a definition of a footnote or term, or an html block.
const MAY_INTERRUPT = new RegExp(
  `[\\r\\n][ \\t]*(?:[-+*>_]|\\d{1,9}[.)]|\\[\\^|:(?=\\s)|<[!?]|</?(?:${[...htmlBlockNames, ...htmlRawNames].join('|')})(?![\\w-]))`,
  'i'
);

// An indented line can continue a list even across a blank line or a cut.
const CONTAINER_LINE = /^\uFEFF?[ \t]*(?:[-+*>]|\d{1,9}[.)]|\[\^|:(?=\s))/m;

function hidesLink(paragraph: string, raw: string, unfinished: boolean, hasContainer = false): boolean {
  TEXT_CONSTRUCT.lastIndex = 0;
  for (let match = TEXT_CONSTRUCT.exec(paragraph); match; match = TEXT_CONSTRUCT.exec(paragraph)) {
    if (match[2] !== undefined) return unfinished;
    if (match[1] !== undefined) {
      // A lone dollar is text: only runs of two or more delimit math here.
      if (match[1] === '$') continue;
      const mark = match[1][0] === '$' ? '\\$' : '`';
      const closer = new RegExp(`(?<!${mark})${mark}{${match[1].length}}(?!${mark})`, 'g');
      closer.lastIndex = TEXT_CONSTRUCT.lastIndex;
      if (!closer.test(paragraph)) {
        if (unfinished) return true;
        continue;
      }
      TEXT_CONSTRUCT.lastIndex = closer.lastIndex;
      // The opener itself may start a flow in a container, or continue
      // one from an earlier line. Dedent ends that flow without a closer.
      // The apparent closer can then open text math across the next link.
      if (unfinished && /[\r\n]/.test(paragraph.slice(match.index, closer.lastIndex))) {
        let from = match.index;
        while (from && paragraph[from - 1] !== '\n' && paragraph[from - 1] !== '\r') from--;
        if (
          (hasContainer && (paragraph[from] === ' ' || paragraph[from] === '\t')) ||
          MAY_INTERRUPT.test('\n' + paragraph.slice(from, closer.lastIndex))
        )
          return true;
      }
    }
    const construct = raw.slice(match.index, TEXT_CONSTRUCT.lastIndex);
    // A block interrupt inside a quoted attribute ends the tag's paragraph.
    // The new block can start its own open tag or math run, even when the
    // apparent outer tag ends before the next link.
    if (unfinished && construct.startsWith('<') && MAY_INTERRUPT.test(construct)) return true;
    if (/[\r\n]/.test(construct) && possibleDestination(construct)) return true;
  }
  return false;
}

// A code span or HTML tag closed beyond the cut can hide a display delimiter
// in the indentation scan and turn an earlier line into code. In that case the
// shorter slice would freeze a different reading of the same bytes.
// Compare boundaries only. The cut can shorten the last text segment.
function sameProtectedPrefix(active: readonly Segment[], prefix: readonly Segment[]): boolean {
  if (active === prefix) return true;
  return prefix.every(({ kind, text }, i) => {
    const part = active[i];
    if (kind !== part?.kind) return false;
    if (i === prefix.length - 1) return kind === 'text' && text.length <= part.text.length;
    return text.length === part.text.length;
  });
}

/** Only attempt a freeze once the unfrozen region exceeds this many chars —
 *  below it the extra pipeline pass costs more than it saves. */
const DEFAULT_FREEZE_ATTEMPT_THRESHOLD = 512;
// Destinations and container fences need Markdown tokenizers. A shorter
// window keeps the last few complete lines out of repeated scans.
const MARKDOWN_FREEZE_THRESHOLD = 128;

// A series of simple displays ending inside a TeX comment can switch
// between two readings on every append. A real closer restores the raw
// text, so neither reading may be frozen. Keep both and let the normal
// scanner decide from the suffix. The first two peers establish the
// alternate pairing and the third witnesses its first corrected closer
// (see reconsiderFencePairing). Beyond that the two scans repeat the same
// states at each peer. Retain those three witnesses in the scanned suffix.
//
// Only compact whole, unindented lines with no Markdown or TeX escapes,
// percentage literals, or other transforms. Leave this path on any other
// input, including a real closer followed by prose or a protected region.
const COMMENT_DISPLAY = /\$\$[ \t]*\r?\n[a-zA-Z0-9][a-zA-Z0-9 +*/=^()-]*%[ \t]*\$\$[ \t]*\r?\n/y;

class TentativeDisplays {
  private end = 0;
  private repaired = '';
  private witnesses: { start: number; repaired: string }[] = [];

  reuse(source: string, enginePlugins?: readonly AIMarkdownEnginePlugin[]): string | undefined {
    for (;;) {
      COMMENT_DISPLAY.lastIndex = this.end;
      const match = COMMENT_DISPLAY.exec(source);
      if (!match) break;
      const comment = match[0].indexOf('%');
      if (/\d/.test(match[0][comment - 1])) return;
      const close = match[0].lastIndexOf('$$');
      const edit = commentRepair(match[0], comment, close, { start: 0, kind: 'flow', indent: 0 });
      const repaired = match[0].slice(0, comment) + edit.replacement + match[0].slice(close);
      this.witnesses.push({ start: this.end, repaired });
      if (this.witnesses.length > 3) this.repaired += this.witnesses.shift()!.repaired;
      this.end = COMMENT_DISPLAY.lastIndex;
    }
    const rest = source.slice(this.end);
    if (
      rest.length > DEFAULT_FREEZE_ATTEMPT_THRESHOLD ||
      !/^(?:\$?|\$\$[ \t]*\r?(?:\n[a-zA-Z0-9 +*/=^()-]*(?:%[ \t]*\${0,2}[ \t]*\r?)?)?)$/.test(rest)
    )
      return;
    const first = this.witnesses[0];
    if (!first?.start) return;
    const suffix = preprocessLaTeX(source.slice(first.start), { enginePlugins });
    if (suffix.startsWith(source.slice(first.start, this.end))) return source.slice(0, first.start) + suffix;
    if (suffix.startsWith(this.witnesses.map((part) => part.repaired).join(''))) return this.repaired + suffix;
  }
}

/**
 * Append-aware `preprocessLaTeX`: one instance per streaming lineage (the
 * component holds it like the smooth-stream controller). Byte-identical to
 * `preprocessLaTeX(full)` on every call; non-append input resets all state;
 * identical input replays the cached output (StrictMode/idempotence).
 *
 * @param options.freezeThreshold Active-region size below which no freeze
 *   is attempted. Tests pass `0` so SHORT pinned counterexamples actually
 *   exercise the freeze path instead of passing vacuously through the
 *   full-reprocess fallback.
 * Public: exported from the package root and used by the React and Vue
 * adapters; keep one instance per append-only stream.
 */
/** @soak-entry latex-preprocessor */
export function createIncrementalLatexPreprocessor(options?: {
  /** Match the renderer's block grammar. Create a new stream when this selection changes. */
  enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined;
  freezeThreshold?: number | undefined;
  /** Failure backoff (default on). Tests that rely on `freezeThreshold: 0`
   *  to attempt a freeze on EVERY call turn it off, so 1-char chunkings keep
   *  exercising the cut rules instead of skipping most attempts; backoff
   *  can only freeze LESS, so passing without it implies passing with it.
   *  @internal */
  backoff?: boolean | undefined;
  /** Test hook: called once per freeze ATTEMPT (a scan of the active
   *  region) with the region's length and how many source bytes the
   *  attempt froze (0 = failed), so the backoff bound and freeze progress
   *  can be pinned. @internal */
  onAttempt?: ((info: { activeLength: number; frozenBytes: number }) => void) | undefined;
  /** Test hook: called when the lineage degrades to whole-source legacy
   *  processing, with the reason. @internal */
  onDegrade?: ((reason: Exclude<DegradedReason, null>) => void) | undefined;
}): (content: string) => string {
  const freezeThreshold = options?.freezeThreshold;
  const onAttempt = options?.onAttempt;
  const backoff = options?.backoff ?? true;
  const onDegrade = options?.onDegrade;
  let tentative: TentativeDisplays | null | undefined;
  let prevSource = '';
  let prevOutput = '';
  let frozenSrcEnd = 0;
  let previewStart = 0;
  let previewPrefix = '';
  let previewHardEnd = 0;
  let previewColumns = 0;
  let checked = 0;
  let frozenOut = '';
  let frozenHardEnd = 0;
  let hasContainer = false;
  // Pipe escaping tracks transformed rows. Only the raw Markdown scan
  // can certify a paragraph boundary across a successful freeze.
  let afterTableRow = false;
  const frozenTable = { columns: 0, atLineStart: true };
  let triggered = false;
  // Failure backoff (2026-08-19 review P2-3): a candidate that is not
  // quiescent stays that way for as long as it is the candidate (its bytes
  // never change under append — an early stray `$` keeps parity odd for
  // every later slice), yet each frame paid a full active-region scan plus
  // a wasted candidate pass on top of the unavoidable tail pass (3× the
  // stateless cost on such documents). After a failed attempt the next one
  // waits until the active region has doubled; failed-attempt cost is then
  // a geometric series (≤ 4·O(n) over the whole stream). Freezing later
  // never changes output — every frame equals `preprocessLaTeX(full)`.
  let nextAttemptLen = 0;
  // Lineage degradation: once this lineage has gone legacy (mask alphabet
  // exhausted over the complete source, or a restore-invariant violation),
  // every later call is whole-source legacy — the stateless path would be
  // too, and composing a frozen soft-atom prefix with a legacy tail is not
  // byte-equal. Reset with the rest of the lineage state, nowhere else.
  let lineageDegraded = false;
  const presence = new PuaPresence();
  const indentCache = createIndentCache(options?.enginePlugins);

  /** Every non-replay return commits the frame: a return that skipped this
   *  would leave the cache on the previous frame, so the next identical
   *  input would be classified as an append, presence accounting would run
   *  again and an injected restore failure would fire and log twice. */
  const commit = (source: string, out: string): string => {
    // A first snapshot (or replacement) is often a complete historical
    // message. Keep its output, but only retain document tokenizers once
    // an actual append establishes a stream.
    if (!prevSource) {
      delete indentCache.parsed;
      delete indentCache.destinationCheckpoint;
      delete indentCache.view;
    }
    prevSource = source;
    prevOutput = out;
    return out;
  };
  const legacyWhole = (source: string): string => processSlice(source, { legacy: true, probe: false, indentCache }).out;
  const degrade = (source: string, reason: Exclude<DegradedReason, null>): string => {
    lineageDegraded = true;
    frozenSrcEnd = 0;
    frozenOut = '';
    frozenHardEnd = 0;
    onDegrade?.(reason);
    return commit(source, legacyWhole(source));
  };

  function incrementalPreprocessLaTeX(source: string): string {
    // (1) identical replay: nothing else runs, the bitmap is already right.
    if (source === prevSource) return prevOutput;
    // (2) lineage classification and reset.
    const isAppend = source.length > prevSource.length && source.startsWith(prevSource);
    if (!isAppend) {
      previewStart = checked = 0;
      previewPrefix = '';
      tentative = undefined;
      frozenSrcEnd = 0;
      frozenOut = '';
      frozenHardEnd = 0;
      hasContainer = false;
      afterTableRow = false;
      frozenTable.columns = 0;
      frozenTable.atLineStart = true;
      triggered = false;
      nextAttemptLen = 0;
      lineageDegraded = false;
      prevSource = '';
      delete indentCache.parsed;
      delete indentCache.destinationCheckpoint;
      delete indentCache.paragraphEnd;
      delete indentCache.probedParagraphEnd;
      delete indentCache.expensiveRegions;
      delete indentCache.tentativeIndent;
      delete indentCache.simple;
      delete indentCache.view;
      presence.reset();
      presence.add(source, 0);
    } else {
      // (3) presence accounting on EVERY new source value, before the
      // trigger gate: a literal private-use character in a trigger-free
      // frame is still in the document when the first `$` arrives.
      presence.add(source, prevSource.length);
    }
    // (4) the monotone trigger gate — BEFORE any degradation decision: the
    // legacy arm is not identity-preserving for trigger-free input
    // (`\text{a_b}` still transforms there), so exhaustion consulted here
    // would rewrite bytes the stateless path returns untouched.
    if (!triggered) {
      // Monotone gate (B4): while the ACCUMULATED string has no trigger, the
      // original early-exits with the identity — freezing transformed output
      // in that regime would diverge the moment a later `$` arrives and the
      // full run starts transforming the prefix (`\text{a_b}` quirk). Only
      // the appended chunk plus one char of overlap needs checking (`\[` /
      // `\(` can straddle the seam).
      const checkFrom = isAppend ? Math.max(0, prevSource.length - 1) : 0;
      if (!hasLatexTrigger(source.slice(checkFrom))) return commit(source, source);
      triggered = true;
    }
    // (5) a triggered lineage: existing degradation, or exhaustion over the
    // complete current source, means whole-source legacy — the stateless
    // path's answer for this input.
    if (lineageDegraded) return commit(source, legacyWhole(source));
    const mask = presence.select();
    if (mask === null) return degrade(source, 'mask-exhausted');
    // (6) candidate and tail, both with the one mask selected for this call.
    let active = source.slice(frozenSrcEnd);
    // Keep the caller's threshold and failed-attempt backoff authoritative.
    const threshold =
      freezeThreshold ?? (indentCache.expensiveRegions ? MARKDOWN_FREEZE_THRESHOLD : DEFAULT_FREEZE_ATTEMPT_THRESHOLD);
    let scanned: Segment[] | undefined;
    if (active.length > threshold && active.length >= nextAttemptLen) {
      const activeLength = active.length;
      let advanced = false;
      let frozenBytes = 0;
      const freeze = (cut: number, slice: SliceResult) => {
        if (slice.lastHardEnd) frozenHardEnd = frozenOut.length + slice.lastHardEnd;
        if (frozenTable.columns || slice.out.includes('|')) scanTableLines(slice.out, frozenTable);
        frozenOut += slice.out;
        frozenSrcEnd += cut;
        if (indentCache.probedParagraphEnd === frozenSrcEnd) indentCache.paragraphEnd = frozenSrcEnd;
        active = source.slice(frozenSrcEnd);
        scanned = undefined;
        advanced = true;
        frozenBytes = cut;
      };
      const preceding = source.slice(0, frozenSrcEnd);
      scanned = splitByProtectedRegions(active, preceding, indentCache);
      const cut = findRawSafeCut(active, scanned);
      if (cut > 0) {
        const prefix = active.slice(0, cut);
        // Only reuse the split for exactly the same input. A shorter
        // prefix can give the Markdown grammar different destinations.
        const prefixSegments =
          cut === active.length ? scanned : splitByProtectedRegions(prefix, preceding, indentCache);
        const candidate = processSlice(
          prefix,
          {
            probe: true,
            mask,
            indentCache,
            precedingText: preceding,
            tableColumns: frozenTable.columns,
          },
          prefixSegments
        );
        if (candidate.degradedReason !== null) {
          // The attempt happened; the instrumentation contract is one
          // callback per attempt whatever its outcome.
          onAttempt?.({ activeLength, frozenBytes: 0 });
          return degrade(source, candidate.degradedReason);
        }
        // Only complete lines reach the probe. A marker stays present on
        // append even if this particular freeze attempt fails.
        hasContainer ||= CONTAINER_LINE.test(prefix);
        // The indent scan sees dollars inside paired HTML scopes that the
        // transform masks. A tentative closer can still move a code boundary
        // in this prefix even when the transformed run has no open delimiter.
        const checkpoint =
          candidate.quiescent &&
          !indentCache.tentativeIndent &&
          textCheckpoint(prefixSegments, afterTableRow, hasContainer, (end) =>
            confirmedTableDivider(end, prefix, preceding, destinationView, indentCache)
          );
        if (checkpoint && sameProtectedPrefix(scanned, prefixSegments) && preservesListContext(prefix, candidate.out)) {
          afterTableRow = checkpoint.inTable;
          freeze(cut, candidate);
        }
      }
      // A shorter fallback cut (largest cut before the first non-quiescent
      // segment) was designed and rejected: quiescence is segment-granular
      // (plain prose is ONE segment) and, with the threshold, the unfrozen
      // prefix before trouble is < threshold bytes anyway — the backoff
      // alone brings a permanently-failing document to ≈ the stateless
      // cost (oracle review, 2026-08-19).
      nextAttemptLen = advanced || !backoff ? 0 : active.length * 2;
      onAttempt?.({ activeLength, frozenBytes });
    }
    if (prevSource && tentative !== null && !frozenSrcEnd && active.length > DEFAULT_FREEZE_ATTEMPT_THRESHOLD) {
      tentative ??= new TentativeDisplays();
      const reused = tentative.reuse(active, options?.enginePlugins);
      if (reused !== undefined) return commit(source, reused);
      tentative = null;
    }
    // Tail pass: transforms only — its `quiescent` is never read, only the
    // first run's B3 flag, so the per-run probes are skipped (they were
    // ~40% on top of the stateless cost for a document whose freeze never
    // succeeds; the backoff had already removed the other 2×).
    const tail = processSlice(
      active,
      {
        probe: false,
        mask,
        indentCache,
        precedingText: source.slice(0, frozenSrcEnd),
        tableColumns: frozenTable.columns,
      },
      scanned
    );
    if (tail.degradedReason !== null) return degrade(source, tail.degradedReason);
    // B3 seam correction: the original's run-level `trimEnd` reaches back
    // across our cut when the truncated `$$` block's run starts with
    // nothing but whitespace. Applied at COMPOSE time only — the frozen
    // output itself stays untrimmed, because the block will close in a
    // later append and the untrimmed bytes become correct again.
    const head = tail.truncatedAtSeamStart
      ? frozenOut.slice(0, Math.max(frozenHardEnd, frozenOut.trimEnd().length))
      : frozenOut;
    return commit(source, head + tail.out);
  }

  // A private companion entry lets streaming callers examine the active
  // window from *this* invocation, including untrimmed seam whitespace.
  // Keep the public unary preprocessor contract (including Array.map).
  return Object.assign(incrementalPreprocessLaTeX, {
    [latexWindow](
      source: string,
      settled: (active: string, preceding: string, plugins?: readonly AIMarkdownEnginePlugin[]) => boolean
    ) {
      const normalized = incrementalPreprocessLaTeX(source);
      if (frozenSrcEnd === 0) {
        previewStart = checked = 0;
        previewPrefix = '';
        previewColumns = 0;
      } else if (checked !== frozenSrcEnd) {
        checked = frozenSrcEnd;
        if (settled(source.slice(previewStart, checked), source.slice(0, previewStart), options?.enginePlugins)) {
          previewStart = checked;
          previewPrefix = frozenOut;
          previewHardEnd = frozenHardEnd;
          previewColumns = frozenTable.columns;
        }
      }
      return {
        normalized,
        start: previewStart,
        prefix: previewPrefix,
        hardEnd: previewHardEnd,
        tableColumns: previewColumns,
        enginePlugins: options?.enginePlugins,
      };
    },
  });
}

/** @internal Shared only with the frame preprocessor. */
export const latexWindow = Symbol('latexWindow');
