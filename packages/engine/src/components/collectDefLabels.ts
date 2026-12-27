/**
 * Lightweight def-only parse: runs a minimal unified pipeline
 * (remark-parse + GFM, with optional math and definition lists) to extract
 * identifiers of all `footnoteDefinition` and `definition` nodes from a
 * markdown source string.
 *
 * Used by PASS 0 of cross-chunk coordination to discover label sets without
 * triggering the full to-hast pipeline. Output is normalized via normalizeId
 * (uppercase, whitespace-collapsed) — same canonical form used everywhere in
 * the registry, phantomFootnoteLabels Set, and handler comparisons.
 *
 * The parse must agree with the production chain (`pluginChain.ts`) on
 * every BLOCK-level construct that can contain or interrupt a definition,
 * or PASS 0 advertises labels the real parse never defines (and vice
 * versa). `$$` flow math is such a construct: it swallows blank lines and
 * def-shaped lines, and a definition directly under its closing fence is a
 * definition to remark-math but paragraph text to a math-less grammar
 * (a link definition cannot interrupt a paragraph). The shipped adapters
 * therefore scan with the current math setting, which when true adds the
 * production `singleDollarTextMath: false` setting. They also forward the
 * active definition-list setting for labels in descriptions. The no-argument form
 * keeps the documented CommonMark + GFM grammar for hand-assembled chains
 * without remark-math and for existing custom `parse` hooks.
 *
 * @module components/collectDefLabels
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { remarkDefinitionList } from 'remark-definition-list';
import { visitTree } from './visitTree';
import type { Root as MdastRoot } from 'mdast';
import { normalizeId } from './normalizeId';
import { remarkTaskCheckInItem } from './remarkTaskCheckInItem';
import { createBlankLineScanner } from './blankLineScanner';
import { computeFreezeBoundary, type FreezeScanCheckpoint } from './incrementalParse/computeFreezeBoundary';

/**
 * Grammar switches shared by {@link collectDefLabels} and
 * {@link createDefLabelScanner}. The scanner's parse and its freeze-boundary
 * profile are derived from the SAME object, so the two can never disagree
 * about what `$$` means.
 */
export interface DefLabelGrammarOptions {
  /**
   * Parse `$$` flow math (remark-math with `singleDollarTextMath: false`,
   * exactly as the production chain does). Pass `true` whenever the chain
   * that renders the same source includes remark-math — the shipped React
   * and Vue adapters do by default — so PASS 0 reads a definition directly under
   * a closing `$$` fence as a definition and a def-shaped line inside a
   * math block as math. Default `false`: the pinned CommonMark + GFM grammar
   * of the no-argument form, where `$$` is paragraph text to both the parse
   * and the boundary scan.
   */
  math?: boolean | undefined;
  /** Match the renderer's definition-list syntax, including definitions
   *  nested directly after a description marker. Default false. */
  definitionList?: boolean | undefined;
}

/**
 * The scanner's freeze-boundary grammar profile for a given grammar.
 * `mathFlow` follows {@link DefLabelGrammarOptions.math}: with remark-math in
 * the pipeline `$$` opens a block that swallows blank lines, so no candidate
 * inside it may freeze (the production profile); without it `$$` is
 * paragraph text and the math masking would hide comment/fence opens from
 * the balance scan (ghost-def counterexample, Phase B design review).
 * `referenceTaint: false` because only definition IDENTITIES matter to
 * PASS 0 — a block-level fact independent of inline reference resolution —
 * and taint would collapse the boundary to the body's first citation
 * exactly while a def footer streams. The same definition-list option
 * controls both description parsing and whether the preceding term can freeze.
 */
const scannerBoundaryProfile = (math: boolean, defListEnabled: boolean) =>
  ({ defListEnabled, mathFlow: math, referenceTaint: false }) as const;

export interface DefLabels {
  footnoteLabels: Set<string>;
  linkLabels: Set<string>;
}

// Only block syntax that changes where definitions can occur belongs
// here. Keep a frozen processor per grammar, never per rendered chunk.
function buildProcessor(math: boolean, definitionList: boolean) {
  const parser = unified().use(remarkParse).use(remarkGfm).use(remarkTaskCheckInItem);
  if (math) parser.use(remarkMath, { singleDollarTextMath: false });
  if (definitionList) parser.use(remarkDefinitionList);
  return parser.freeze();
}
const processors = new Map<string, ReturnType<typeof buildProcessor>>();
function processor({ math = false, definitionList = false }: DefLabelGrammarOptions = {}) {
  const key = `${math}:${definitionList}`;
  const cached = processors.get(key);
  if (cached) return cached;
  const parser = buildProcessor(math, definitionList);
  processors.set(key, parser);
  return parser;
}

export function collectDefLabels(source: string, options?: DefLabelGrammarOptions): DefLabels {
  if (!source) {
    return { footnoteLabels: new Set(), linkLabels: new Set() };
  }
  const mdast = processor(options).parse(source) as MdastRoot;
  const footnoteLabels = new Set<string>();
  const linkLabels = new Set<string>();
  visitTree(mdast, (node) => {
    if (node.type === 'footnoteDefinition' && 'identifier' in node) {
      footnoteLabels.add(normalizeId(node.identifier as string));
    } else if (node.type === 'definition' && 'identifier' in node) {
      linkLabels.add(normalizeId(node.identifier as string));
    }
  });
  return { footnoteLabels, linkLabels };
}

const setsEqual = (a: Set<string>, b: Set<string>): boolean => {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
};

/** Blank line (whitespace-only), the boundary no definition can span.
 *  CRLF-aware on both newlines — without `\r?` a CRLF document never
 *  matches, the region silently becomes the whole source, and the fast
 *  path is vacuously off for that entire input class. */
const BLANK_LINE_RE = /\r?\n[ \t]*\r?\n/g;

/** Index just past the LAST blank line of `source`, or 0 if none.
 *  Plain non-overlapping scan: for runs of blanks ("\n\n\n") this can land
 *  a newline or two early, but the slack is whitespace-only and whitespace
 *  can never satisfy hasDefLineStart, so the decision is identical.
 *  @internal exported for tests only (module path — not on the package barrel) — the fast path is otherwise
 *  indistinguishable from a full parse whose sets came out equal. */
export function lastRegionStart(source: string): number {
  BLANK_LINE_RE.lastIndex = 0;
  let start = 0;
  for (let m = BLANK_LINE_RE.exec(source); m !== null; m = BLANK_LINE_RE.exec(source)) {
    start = m.index + m[0].length;
  }
  return start;
}

/** Characters that may sit between a line start and a definition's `[`:
 *  indentation, blockquote `>`, list bullets, ordered-list digits and their
 *  `.` / `)` — the container prefixes a definition can nest under. */
const isDefPrefixChar = (c: number): boolean =>
  c === 0x20 /* space */ ||
  c === 0x09 /* tab */ ||
  c === 0x3e /* > */ ||
  c === 0x2a /* * */ ||
  c === 0x2b /* + */ ||
  c === 0x2d /* - */ ||
  c === 0x2e /* . */ ||
  c === 0x29 /* ) */ ||
  (c >= 0x30 && c <= 0x39); /* 0-9 */

/** Does `text` contain a line that can START a definition? Such a line
 *  carries the FULL def signature: container prefixes (blockquote `>`,
 *  list bullets, ordered-list digits), then `[label]` with the closing
 *  bracket IMMEDIATELY followed by `:` — remark accepts a definition only
 *  with that adjacency (grammar-verified: `[x]\n: url` and `[x] : url` are
 *  paragraphs, and `[a][b]: url` is a reference because the label's first
 *  unescaped `]` isn't followed by `:`). The label admits escape pairs
 *  (`\]` stays inside the label) and spans newlines (labels may soft-wrap;
 *  they cannot cross the blank line that bounds the region).
 *
 *  This predicate used to be the regex
 *  `/^[ \t>*+\d.)-]*\[(?:[^\]\\]|\\[\s\S])*\]:/m`. Its label subpattern
 *  spans newlines, so on a region with many line-start `[` and no `]:`
 *  every line start rescanned to the end of the region — quadratic, 1.4 s
 *  for 20k lines of `[a`. The single pass below decides the same
 *  predicate. From a line-start `[` it walks to the first unescaped `]`.
 *  If that `]` is not followed by `:`, every line-start `[` between the
 *  two would reach the SAME `]` — an escape pair cannot straddle a
 *  line-start `[`, because the character before it is a prefix character
 *  or a line ending, never a backslash — so the scan resumes after the `]`
 *  instead of revisiting them. If no `]` follows at all, no later
 *  candidate can close either. Each character is visited once. A `[`
 *  inside the label is accepted, as the regex did; micromark rejects it,
 *  so this direction only over-matches.
 *
 *  Requiring the signature (not just a line-start `[`) is what keeps the
 *  streaming-heavy shapes — bulleted link lists `- [t](u)`, task boxes
 *  `- [x]`, reference lists `- [a][b]` — on the fast path; a bracket-only
 *  probe made every append inside a blank-line-free link list pay a full
 *  reparse (the measured Documents+smooth cliff). An INCOMPLETE def line
 *  (`[x` with `]:` still in flight) correctly stays on the fast path too:
 *  the parser sees no definition in it either, and the region re-check on
 *  the completing append flips to the full parse exactly when the answer
 *  can change. Index 0 counts as a line start (the region begins just past
 *  a blank line or at the document start), and so does the position after
 *  any `\n` or `\r`, as the regex's `m` flag did. Residual over-matching
 *  (e.g. `[x]:` inside an open code fence) is safe: it costs a redundant
 *  full parse, never a wrong result.
 *  @internal exported for tests only (module path — not on the package barrel). */
export function hasDefLineStart(text: string, definitionList = false): boolean {
  const n = text.length;
  // True while every character since the last line start is a prefix
  // character, i.e. a `[` here is where a definition's label would start.
  let prefixOk = true;
  let i = 0;
  while (i < n) {
    const c = text.charCodeAt(i);
    if (c === 0x0a /* \n */ || c === 0x0d /* \r */) {
      prefixOk = true;
      i += 1;
      continue;
    }
    if (c === 0x5b /* [ */ && prefixOk) {
      // Candidate label: find its first unescaped `]`.
      let k = i + 1;
      while (k < n) {
        const d = text.charCodeAt(k);
        if (d === 0x5c /* \ */) {
          k += 2;
          continue;
        }
        if (d === 0x5d /* ] */) break;
        k += 1;
      }
      // No `]` after this `[`: no later candidate can close either.
      if (k >= n) return false;
      if (text.charCodeAt(k + 1) === 0x3a /* : */) return true;
      i = k + 1;
      prefixOk = false;
      continue;
    }
    if (!isDefPrefixChar(c) && !(definitionList && c === 0x3a /* : */)) prefixOk = false;
    i += 1;
  }
  return false;
}

export interface DefLabelScanner {
  /** Equivalent to `collectDefLabels(source, options)` at every call, but
   *  cheap for the streaming common case. Returns a REFERENCE-STABLE result
   *  while the label set is unchanged. */
  scan(source: string): DefLabels;
}

export interface DefLabelScannerOptions extends DefLabelGrammarOptions {
  /**
   * Full-parse fallback — injectable so tests can COUNT parses and assert
   * the fast path actually fires (from the outside, a skipped parse is
   * indistinguishable from a parse whose sets came out equal). Defaults to
   * `collectDefLabels` under this scanner's grammar; a replacement must
   * parse the selected grammar, because the boundary profile is derived
   * from these options, not from the function. Production callers never pass it.
   */
  parse?: ((source: string) => DefLabels) | undefined;
}

/**
 * Append-aware wrapper around {@link collectDefLabels} for the streaming
 * hot path: PASS 0 re-runs on every token, but its result — the def label
 * set — almost never changes while prose streams in.
 *
 * Fast path: when the new source merely APPENDS to the previous one, the
 * label set can only differ if the affected region contains a line-start
 * `[label]:` def signature (see hasDefLineStart — mid-line brackets,
 * bulleted links, task boxes and reference lists all lack the adjacent
 * `]:` and stay on the fast path). That region is the previous source's
 * text SINCE ITS LAST BLANK LINE plus the appended text — not just the
 * appended text, because CommonMark definitions span lines (`[x]:` with
 * the destination on the next line) and a trailing append can re-type an
 * entire paragraph (setext `===`). No construct that produces or destroys
 * a definition crosses a blank line (labels, destinations and titles all
 * forbid them), so text before that boundary is settled. `$$` flow math
 * DOES cross blank lines, but whether a line is math interior is decided
 * only by the lines before it (the opener sits at a line start and, once
 * unclosed, runs to EOF), so an append can never move an earlier def line
 * into or out of a math block; a def line it opens or closes math AROUND
 * carries the signature itself and takes the slow path. When the region
 * has no def-capable line, the previous result is returned AS-IS;
 * otherwise (and for any non-append change) a full re-parse runs, and the
 * previous result object is kept whenever the recomputed sets are equal.
 *
 * Misjudging conservatively (an unnecessary `[` hit — e.g. inside an open
 * code fence) only costs a redundant full parse, never a wrong result.
 *
 * The reference stability doubles as churn control: consumers that list
 * the result in effect deps (chunk re-registration) stop firing per token.
 *
 * @param options Grammar switches ({@link DefLabelGrammarOptions}) plus the
 *   test-only `parse` hook ({@link DefLabelScannerOptions}). A bare
 *   function is accepted as the `parse` hook (the original signature).
 */
/** @soak-entry definition-label-scanner */
export function createDefLabelScanner(
  options?: DefLabelScannerOptions | ((source: string) => DefLabels)
): DefLabelScanner {
  const resolved: DefLabelScannerOptions = typeof options === 'function' ? { parse: options } : (options ?? {});
  const math = resolved.math ?? false;
  const definitionList = resolved.definitionList ?? false;
  const grammar: DefLabelGrammarOptions = { math, definitionList };
  const parse = resolved.parse ?? ((source: string) => collectDefLabels(source, grammar));
  // A slice can begin at a U+FEFF in the middle of the document, where it is
  // ordinary text (before a fence run it keeps the fence from opening). At the start of a parse
  // micromark takes one for a byte order mark and drops it, so hand it one
  // to drop. The source itself never gets here with a leading U+FEFF.
  const parseSlice = (slice: string) => parse(slice.charCodeAt(0) === 0xfeff ? '\uFEFF' + slice : slice);
  const boundaryProfile = scannerBoundaryProfile(math, definitionList);
  let prevSource: string | null = null;
  let prevLabels: DefLabels | null = null;
  const scanBlankLines = createBlankLineScanner();
  let regionStart = 0;
  // Frozen-prefix cache (Phase B): labels extracted from the region before
  // `frozenEnd` are FINAL — the freeze boundary guarantees every block
  // beginning before it parses byte-identically under any future append,
  // so a def there can neither appear nor disappear. The checkpoint makes
  // the boundary scan O(new lines) per call; it belongs to this scanner's
  // single append-only lineage (non-append resets it).
  let frozenEnd = 0;
  let frozenFootnotes = new Set<string>();
  let frozenLinks = new Set<string>();
  let checkpoint: FreezeScanCheckpoint | null = null;

  const resetFrozen = () => {
    frozenEnd = 0;
    frozenFootnotes = new Set();
    frozenLinks = new Set();
    checkpoint = null;
  };

  return {
    scan(source: string): DefLabels {
      if (source === prevSource && prevLabels !== null) return prevLabels;
      // A document-leading BOM is invisible to micromark (dropped before
      // tokenizing) but not to hasDefLineStart, whose line-start probe
      // sees U+FEFF where the `[` of a line-1 definition sits, nor to the
      // freeze scan, which grants no boundary. Stage A strips every leading
      // BOM before the engine sees the text, so this path is for the
      // scanner driven directly with raw input. Do not strip here and hand
      // the rest to the parser: with two BOMs the scanner and its parser
      // would each drop one and report a line-1 definition the full
      // collector (one BOM dropped, one left in the text) does not. Take
      // the conservative path instead — a full parse of the raw source,
      // exactly `collectDefLabels(source)` — and keep the frozen prefix
      // empty so a later frame never resumes from state built on it.
      if (source.charCodeAt(0) === 0xfeff) {
        resetFrozen();
        const next = parse(source);
        prevSource = source;
        if (
          prevLabels !== null &&
          setsEqual(next.footnoteLabels, prevLabels.footnoteLabels) &&
          setsEqual(next.linkLabels, prevLabels.linkLabels)
        ) {
          return prevLabels;
        }
        prevLabels = next;
        return next;
      }
      const previousRegionStart = regionStart;
      const appended = prevSource !== null && source.startsWith(prevSource);
      regionStart = scanBlankLines(source, appended ? prevSource!.length : 0);
      let isAppend = false;
      if (prevSource !== null && prevLabels !== null) {
        if (source === prevSource) return prevLabels;
        if (source.startsWith(prevSource)) {
          isAppend = true;
          // Joined so a def line straddling the append boundary keeps its
          // line-start context.
          const region = source.slice(previousRegionStart);
          if (!hasDefLineStart(region, definitionList)) {
            prevSource = source;
            return prevLabels;
          }
        }
      }
      // Slow path — the region really may contain a definition. Advance the
      // frozen prefix as far as the boundary allows, then parse ONLY the
      // live tail instead of the whole document.
      if (!isAppend && prevSource !== null) resetFrozen();
      const scanResult = computeFreezeBoundary(source, boundaryProfile, isAppend ? checkpoint : null);
      checkpoint = scanResult.checkpoint;
      // An older freeze is permanently valid — never move backwards even if
      // a later scan reports a smaller boundary (over-blocking direction).
      const boundary = Math.max(scanResult.boundary, frozenEnd);
      if (boundary > frozenEnd) {
        const slice = source.slice(frozenEnd, boundary);
        // The slice can only add labels if it contains a def signature —
        // the same probe that gates the slow path.
        if (hasDefLineStart(slice, definitionList)) {
          const sliceLabels = parseSlice(slice);
          for (const label of sliceLabels.footnoteLabels) frozenFootnotes.add(label);
          for (const label of sliceLabels.linkLabels) frozenLinks.add(label);
        }
        frozenEnd = boundary;
      }
      const tailSource = source.slice(frozenEnd);
      const tail = hasDefLineStart(tailSource, definitionList)
        ? parseSlice(tailSource)
        : { footnoteLabels: new Set<string>(), linkLabels: new Set<string>() };
      const next: DefLabels = {
        footnoteLabels: new Set([...frozenFootnotes, ...tail.footnoteLabels]),
        linkLabels: new Set([...frozenLinks, ...tail.linkLabels]),
      };
      if (
        prevLabels !== null &&
        setsEqual(next.footnoteLabels, prevLabels.footnoteLabels) &&
        setsEqual(next.linkLabels, prevLabels.linkLabels)
      ) {
        prevSource = source;
        return prevLabels;
      }
      prevSource = source;
      prevLabels = next;
      return next;
    },
  };
}
