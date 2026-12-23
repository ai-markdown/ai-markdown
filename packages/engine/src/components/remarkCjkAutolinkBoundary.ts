/**
 * Ends a GFM literal autolink at the first fullwidth punctuation mark.
 *
 * GFM ends a bare URL at whitespace, `<` or trailing ASCII punctuation, so
 * in `见 https://example.com，然后` the comma and the words after it join
 * the link, and in `https://example.com/a、https://example.com/b` two URLs
 * become one. This pass splits the text of such a link at every mark of
 * {@link MARKS} and links each run between two marks as the parser would
 * have linked it standing alone after a mark: the same URLs, `www.`
 * addresses and email addresses, ending at the same character.
 *
 * The parser links literals twice, and both are ported here, in its order:
 * the tokenizer of `micromark-extension-gfm-autolink-literal`, then, over
 * the text that is left, the text pass of `mdast-util-gfm-autolink-literal`.
 * The test suite checks the port against the parser on generated runs.
 * The one departure: `www.` with nothing after it is not a link to `www`.
 *
 * Only literal autolinks are cut: `<https://example.com，然后>` and
 * `[text](https://example.com，然后)` say where they end. A literal is told
 * from those by its source span, which equals its text.
 *
 * A literal's text is its source verbatim, so every piece gets an exact
 * position. Nodes are replaced, not mutated, as in `remarkCjkQuotes`.
 *
 * @module components/remarkCjkAutolinkBoundary
 */

import type { Link, Parent, PhrasingContent, Root, Text } from 'mdast';
import type { Point, Position } from 'unist';
import { SKIP, visitTree } from './visitTree';

/** The marks that end a bare URL: CJK clause and sentence punctuation,
 *  brackets and quotes. None is valid unescaped in a URL. */
const MARKS = '。．，、？！：；（）【】「」『』〈〉《》“”‘’';
const MARK_RE = new RegExp(`[${MARKS}]`);
const RUN_RE = new RegExp(`[^${MARKS}]+`, 'g');

/** micromark's `unicodePunctuation`, read one UTF-16 unit at a time as it is there. */
const PUNCTUATION_RE = /[\p{P}\p{S}]/u;
const BEFORE_TEXT_PASS_RE = /[\s\p{P}\p{S}]/u;
const ATEXT_RE = /[-+.\w]/;

/** A piece of the original link text: `url` is set for the linked ones. */
interface Piece {
  start: number;
  end: number;
  url?: string | undefined;
}

// --- The tokenizer -------------------------------------------------------

/** The punctuation the tokenizer leaves out when nothing else follows,
 *  besides a character reference. */
const TOKEN_TRAIL = '!"\')*,.:;?_~]';
const TOKEN_PROTOCOL_RE = /https?:\/\//iy;
const TOKEN_WWW_RE = /www\./iy;
const TOKEN_EMAIL_RE = /[-+.\w]+@((?:[-\w]|\.(?=[A-Za-z\d]))*)/y;
/** What may stand before `www.`, besides whitespace and the start. */
const BEFORE_WWW = '(*_[]~';

/** Where the trailing run of `trail` characters starts, read backwards
 *  so that a long run costs its length once. With `references`, a
 *  `&name;` belongs to the run. */
function trailStart(text: string, trail: string, references: boolean): number {
  let end = text.length;
  while (end > 0) {
    if (references && text[end - 1] === ';') {
      let name = end - 1;
      while (name > 0 && /[A-Za-z]/.test(text[name - 1])) name--;
      if (name < end - 1 && text[name - 1] === '&') {
        end = name - 1;
        continue;
      }
    }
    if (!trail.includes(text[end - 1])) break;
    end--;
  }
  return end;
}

/** `end` moved past each `)` that closes a `(` in `text[start, end)`.
 *  The tokenizer takes a `)` only at `end` itself; the text pass
 *  (`skipping`) takes the punctuation ahead of it along. */
function closeParens(text: string, start: number, end: number, skipping: boolean): number {
  let close = skipping ? text.indexOf(')', end) : text[end] === ')' ? end : -1;
  if (close === -1) return end;
  let open = 0;
  for (let at = start; at < end; at++) open += text[at] === '(' ? 1 : text[at] === ')' ? -1 : 0;
  for (; close !== -1 && open > 0; open--) {
    end = close + 1;
    close = skipping ? text.indexOf(')', end) : text[end] === ')' ? end : -1;
  }
  return end;
}

/** The end of the address in `run` whose domain starts at `domainStart`,
 *  or -1 when the domain is not one. `trail` is the run's `trailStart`. */
function tokenAddressEnd(run: string, domainStart: number, trail: number): number {
  const end = Math.max(trail, domainStart);
  let domainEnd = domainStart;
  while (domainEnd < end && (/[-._]/.test(run[domainEnd]) || !PUNCTUATION_RE.test(run[domainEnd]))) domainEnd++;
  const labels = run.slice(domainStart, domainEnd).split('.');
  const named = labels.some((label) => label.replaceAll('_', '') !== '');
  if (!named || labels.slice(-2).some((label) => label.includes('_'))) return -1;
  return closeParens(run, domainStart, end, false);
}

/** The literal the tokenizer starts at `at`, if any. `before` is the
 *  character ahead of it, `undefined` at the start of the link, and
 *  `trail` the run's `trailStart`. */
function tokenAt(run: string, at: number, before: string | undefined, trail: number): Piece | null {
  const char = run[at];
  if (ATEXT_RE.test(char) && (before === undefined || (before !== '/' && !ATEXT_RE.test(before)))) {
    TOKEN_EMAIL_RE.lastIndex = at;
    const email = TOKEN_EMAIL_RE.exec(run);
    if (email && email[1].includes('.') && /[A-Za-z]$/.test(email[1])) {
      return { start: at, end: at + email[0].length, url: `mailto:${email[0]}` };
    }
  }
  if ((char === 'h' || char === 'H') && (before === undefined || !/[A-Za-z]/.test(before))) {
    TOKEN_PROTOCOL_RE.lastIndex = at;
    if (TOKEN_PROTOCOL_RE.test(run)) {
      const domainStart = TOKEN_PROTOCOL_RE.lastIndex;
      const first = run[domainStart];
      if (first === undefined || first < ' ' || first === '\x7f' || PUNCTUATION_RE.test(first)) return null;
      const end = tokenAddressEnd(run, domainStart, trail);
      return end === -1 ? null : { start: at, end, url: run.slice(at, end) };
    }
  }
  if ((char === 'w' || char === 'W') && (before === undefined || BEFORE_WWW.includes(before))) {
    TOKEN_WWW_RE.lastIndex = at;
    // Something follows `www.`, and the domain is read from the `w` on.
    if (TOKEN_WWW_RE.test(run) && at + 4 < run.length) {
      const end = tokenAddressEnd(run, at, trail);
      // The parser links the bare `www` of `www..`; see the text pass.
      return end - at <= 3 ? null : { start: at, end, url: `http://${run.slice(at, end)}` };
    }
  }
  return null;
}

// --- The text pass -------------------------------------------------------

/** The path is the rest of the text, which holds no whitespace. */
const TEXT_URL_RE = /(https?:\/\/|www(?=\.))([-.\w]+)/gi;
const TEXT_EMAIL_RE = /(?<=^|\s|\p{P}|\p{S})([-.\w+]+)@([-\w]+(?:\.[-\w]+)+)/gu;
const TEXT_TRAIL = '!"&\'),.:;<>?]}';

/** The last two labels hold a letter or digit and no underscore. */
function isTextDomain(domain: string): boolean {
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  return labels.slice(-2).every((label) => !label || (!label.includes('_') && /[a-zA-Z\d]/.test(label)));
}

function startsTextMatch(text: string, index: number): boolean {
  return index === 0 || BEFORE_TEXT_PASS_RE.test(text[index - 1]);
}

/** The email addresses of one text node, which starts at `offset`. */
function textEmails(text: string, offset: number, out: Piece[]): void {
  if (!text.includes('@')) return;
  TEXT_EMAIL_RE.lastIndex = 0;
  for (let match = TEXT_EMAIL_RE.exec(text); match; match = TEXT_EMAIL_RE.exec(text)) {
    if (!startsTextMatch(text, match.index) || text[match.index - 1] === '/' || /[-\d_]$/.test(match[2])) {
      TEXT_EMAIL_RE.lastIndex = match.index + 1;
      continue;
    }
    const start = offset + match.index;
    out.push({ start, end: start + match[0].length, url: `mailto:${match[0]}` });
  }
}

/** The literals of one text node, which starts at `offset`: at most one
 *  URL, since it runs to the end of the text, and the email addresses
 *  before it. */
function textLiterals(text: string, offset: number, out: Piece[]): void {
  TEXT_URL_RE.lastIndex = 0;
  for (let match = TEXT_URL_RE.exec(text); match; match = TEXT_URL_RE.exec(text)) {
    const www = /^w/i.test(match[1]);
    // `www` is part of the domain, and of the address.
    const start = match.index + (www ? 0 : match[1].length);
    if (startsTextMatch(text, match.index) && isTextDomain(text.slice(start, match.index + match[0].length))) {
      const end = closeParens(text, start, Math.max(trailStart(text, TEXT_TRAIL, false), start), true);
      // The one departure from the parser: it links the bare `www` of `www.`.
      if (end > start && !(www && end - start === 3)) {
        textEmails(text.slice(0, match.index), offset, out);
        out.push({
          start: offset + match.index,
          end: offset + end,
          url: (www ? 'http://' : '') + text.slice(match.index, end),
        });
        // What is left is punctuation, a text node of its own.
        return;
      }
    }
    TEXT_URL_RE.lastIndex = match.index + 1;
  }
  textEmails(text, offset, out);
}

// --- The cut -------------------------------------------------------------

/** The links of one run of `value` free of marks and whitespace. */
function linksIn(value: string, from: number, to: number, out: Piece[]): void {
  const run = value.slice(from, to);
  // At the start of the link nothing stands before; later, a mark does.
  let before = from === 0 ? undefined : value[from - 1];
  const trail = trailStart(run, TOKEN_TRAIL, true);
  let text = 0;
  for (let at = 0; at < run.length;) {
    const token = tokenAt(run, at, before, trail);
    if (token) {
      textLiterals(run.slice(text, at), from + text, out);
      out.push({ start: from + token.start, end: from + token.end, url: token.url });
      at = text = token.end;
    } else at++;
    before = run[at - 1];
  }
  textLiterals(run.slice(text), from + text, out);
}

/** Where `value` splits, or `null` when the link stands as it is. */
function cut(value: string): Piece[] | null {
  if (!MARK_RE.test(value)) return null;
  const links: Piece[] = [];
  RUN_RE.lastIndex = 0;
  for (let run = RUN_RE.exec(value); run; run = RUN_RE.exec(value)) {
    linksIn(value, run.index, run.index + run[0].length, links);
  }
  const pieces: Piece[] = [];
  let at = 0;
  for (const link of links) {
    if (link.start > at) pieces.push({ start: at, end: link.start });
    pieces.push(link);
    at = link.end;
  }
  if (at < value.length) pieces.push({ start: at, end: value.length });
  return pieces;
}

function shift(point: Point, by: number): Point {
  return {
    line: point.line,
    column: point.column + by,
    offset: point.offset === undefined ? undefined : point.offset + by,
  };
}

/** Whether `link` is a literal autolink of a web address with text `value`. */
function isLiteral(link: Link, value: string): boolean {
  if ((link.url !== value && link.url !== `http://${value}`) || link.title != null) return false;
  // Links the parser's text pass made carry no position and are literals.
  const { position } = link;
  if (!position) return true;
  const { start, end } = position;
  return start.offset !== undefined && end.offset !== undefined && end.offset - start.offset === value.length;
}

export default function remarkCjkAutolinkBoundary() {
  return (tree: Root): void => {
    visitTree(tree, 'link', (link: Link, index, parent: Parent | undefined) => {
      const only = link.children.length === 1 ? link.children[0] : undefined;
      if (!parent || index === undefined || only?.type !== 'text') return SKIP;
      const value = only.value;
      const pieces = isLiteral(link, value) ? cut(value) : null;
      if (!pieces) return SKIP;

      const origin = link.position?.start;
      // A fresh object per node: the splice path shifts positions in place.
      const positionOf = (piece: Piece): { position: Position } | undefined =>
        origin && { position: { start: shift(origin, piece.start), end: shift(origin, piece.end) } };
      const replacement = pieces.map((piece): PhrasingContent => {
        const text: Text = { type: 'text', value: value.slice(piece.start, piece.end), ...positionOf(piece) };
        if (piece.url === undefined) return text;
        return { type: 'link', title: null, url: piece.url, children: [text], ...positionOf(piece) };
      });
      parent.children.splice(index, 1, ...(replacement as typeof parent.children));
      return [SKIP, index + replacement.length];
    });
  };
}
