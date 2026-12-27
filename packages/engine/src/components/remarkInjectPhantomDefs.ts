/**
 * Direction B: source-level phantom-definition injection helpers.
 *
 * @module components/remarkInjectPhantomDefs
 */

import cloneDeep from 'lodash-es/cloneDeep';
import { computeFreezeBoundary, pendingFenceCloser } from './incrementalParse/computeFreezeBoundary';
import type { FreezeScanCheckpoint } from './incrementalParse/computeFreezeBoundary';
import type { FreezeScanCheckpointInternal } from './incrementalParse/freezeScanState';

export const SENTINEL_LINK_URL = '__aimd_sentinel_link__';
export const SENTINEL_FN_CONTENT = '__aimd_sentinel_fn__';

export interface PhantomLabels {
  missingFootnotes: Set<string>;
  missingLinks: Set<string>;
}

/**
 * The phantom-definition SUFFIX for labels not locally defined ('' when
 * there are none). Kept separate from the join so the incremental engine
 * can treat it as always-tail: the suffix may shrink/grow/reorder between
 * frames (registry label churn) without breaking the append gate.
 *
 * Labels are expected to already be normalized via normalizeId (uppercase).
 */
export function buildPhantomSuffix(phantoms: PhantomLabels): string {
  if (phantoms.missingFootnotes.size === 0 && phantoms.missingLinks.size === 0) {
    return '';
  }
  let suffix = '\n\n';
  for (const label of phantoms.missingLinks) {
    // Without the space `[^a]:` would define a footnote.
    suffix += `[${/^\^[^ ]+$/.test(label) ? ' ' : ''}${label}]: ${SENTINEL_LINK_URL}\n`;
  }
  for (const label of phantoms.missingFootnotes) {
    suffix += `[^${label}]: ${SENTINEL_FN_CONTENT}\n`;
  }
  return suffix;
}

/**
 * The definition lines of a phantom suffix — `buildPhantomSuffix`'s
 * output — with the `phantomSuffixCloser` bytes in front of them removed
 * ('' when the suffix has none). The engine's optimistic reference mode
 * compares this between frames: the closer changes with the chunk's last
 * open fence or `$$` block (its leading newline comes and goes as each line
 * ends) and only affects how the tail parses, which every frame re-parses
 * anyway. The definitions start at the first `[`: a closer is fence or
 * math-fence characters and newlines only.
 */
export function phantomDefinitionsOf(suffix: string): string {
  const firstLabel = suffix.indexOf('[');
  return firstLabel === -1 ? '' : suffix.slice(firstLabel);
}

/**
 * The bytes to put BETWEEN a chunk's content and its phantom suffix so the
 * suffix's definition lines are parsed as definitions.
 *
 * `buildPhantomSuffix` is appended (never prepended: the incremental engine
 * treats the suffix as an always-tail input, and prepending would shift
 * every source position). But an append lands INSIDE whatever block the
 * content ends in — and a fenced code block or `$$` flow-math block that is
 * still open at the end of a streaming frame swallows everything up to EOF:
 * the sentinel lines render as code/math text and, since no definition was
 * registered, every cross-chunk reference in the chunk falls back to literal
 * `[text][label]` for the whole time the block streams (2026-08 project
 * review, core-render-01). Closing the block first is output-neutral: an
 * unclosed fence/math block already renders exactly the lines it has, so
 * `content + closer` yields the same code/math node value (positions
 * extend past `content.length`, which every consumer already tolerates for
 * the suffix's own nodes).
 *
 * A closer is emitted ONLY for a block whose opener line sits at column 0:
 * that is provably a top-level fence, which only a top-level closer (same
 * char, ≥ length, ≤3 spaces indent) can end — exactly what the line scanner
 * tracks. Openers with any indent are left alone: the line model cannot
 * see container boundaries, and an indented opener may live in a list item
 * that later de-indented content already ended (micromark closed the fence
 * with the item; an emitted closer would OPEN a new fence around the
 * sentinel lines — v2.4.0 review R1) or be closed by a ≥4-space closer the
 * `^ {0,3}` scan does not recognize. The core pipeline checks the parsed
 * definition tail before exposing a frame and can close a confirmed root
 * fence or retry without the suffix when this prediction is insufficient.
 *
 * Only fences and flow math are closed. Raw-HTML constructs (`<!--`, `<?`,
 * `<![CDATA[`, `<!X`, `<script>`) that stay open to EOF also swallow the
 * suffix (invisibly — sanitize strips them), but their closers are not
 * position-neutral for the paragraph-inline forms and the shapes are rare
 * in LLM output; they keep the plain-append behaviour. When the scanner's
 * fence/math phase is untrusted (`phasePoisonedAt` — a suppressed open in a
 * container, see computeFreezeBoundary blocker 7) no closer is emitted
 * either: a wrong closer would OPEN a block around the suffix.
 *
 * A document-leading U+FEFF is skipped before the scan, exactly as
 * micromark skips it before tokenizing: with the BOM left in, the scanner
 * reads the first line as text, misses a fence that opens there, and then
 * reports the fence's CLOSER as an opener still pending at the end of the
 * content, so the emitted "closer" would open a new fence around the
 * suffix. Stage A strips every leading BOM in production; the skip keeps
 * the raw-input contract of this function equal to the parser's (found by
 * the release soak's cross-chunk fuzz on a raw BOM-led document).
 *
 * Returns '' when nothing needs closing. Cost: one line scan of `content`
 * (regex per line; no reference tracking) — only paid by chunks that have a
 * non-empty phantom suffix. A streaming caller should use
 * {@link createPhantomSuffixCloser}, which returns the same bytes and scans
 * only what each frame appended.
 */
export function phantomSuffixCloser(content: string, mathFlow?: boolean): string;
// Keep the original unary callback contract (e.g. frames.map(phantomSuffixCloser)).
export function phantomSuffixCloser(content: string): string;
export function phantomSuffixCloser(content: string, mathFlow?: boolean): string {
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  if (content === '') return '';
  const endsWithNewline = content.endsWith('\n');
  // Confirm the trailing partial line: the suffix's own leading newline
  // will, so the state that matters is the one AFTER that line.
  const confirmed = endsWithNewline ? content : content + '\n';
  const { checkpoint } = computeFreezeBoundary(confirmed, closerScan(mathFlow));
  // Phase trust and the column-0-only indent rule are the scanner's calls;
  // `pendingFenceCloser` owns them (the checkpoint shape is opaque here).
  const closer = pendingFenceCloser(checkpoint);
  if (closer === '') return '';
  return endsWithNewline ? closer : `\n${closer}`;
}

// Omitted means unknown grammar, distinct from a known math-less chain.
// Bind the profile to the lifetime of a checkpoint, never to an individual append.
function closerScan(mathFlow?: boolean) {
  return {
    defListEnabled: false,
    referenceTaint: false,
    mathFlow: typeof mathFlow === 'boolean' ? mathFlow : undefined,
  };
}

/** @soak-entry phantom-suffix-closer */
/**
 * A stateful {@link phantomSuffixCloser} for one stream of frames: same
 * input, same bytes, but an append frame scans only what it appended
 * instead of the whole chunk (a full scan costs 1.8 ms per frame at 80 KB,
 * measured 2026-11, more than the incremental parse it accompanies).
 *
 * The scan checkpoint covers the chunk's confirmed lines and resumes when
 * the next frame extends the previous one; any other frame scans afresh.
 * The unterminated last line must be confirmed to decide the closer (a
 * fence opener may be on it), but the next frame may extend that line, so
 * it is confirmed on a copy. The copy leaves out the boundary candidates,
 * which grow with every block and which the closer never reads (a line
 * only appends a candidate or settles the newest one; fence and math state
 * never depend on them). The definition maps also grow, with the
 * definitions, and are copied: the confirmed line may add to them, and at
 * ~650 definitions the whole call costs 0.09 ms (80 KB, measured 2026-11).
 */
export function createPhantomSuffixCloser(mathFlow?: boolean): (content: string) => string;
export function createPhantomSuffixCloser(): (content: string) => string;
export function createPhantomSuffixCloser(...args: [mathFlow?: boolean]): (content: string) => string {
  // map and Array.from pass an index after the value, even when the value is a boolean.
  const scan = closerScan(args.length === 1 ? args[0] : undefined);
  let scanned = '';
  let checkpoint: FreezeScanCheckpoint | null = null;
  return (content) => {
    if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
    if (content === '') return '';
    const resume = checkpoint !== null && content.startsWith(scanned) ? checkpoint : null;
    // The scan advances `resume` in place: forget it first, so a scan that
    // throws leaves a fresh scan next frame, not a half-advanced resume.
    checkpoint = null;
    scanned = '';
    checkpoint = computeFreezeBoundary(content, scan, resume).checkpoint;
    scanned = content;
    if (content.endsWith('\n')) return pendingFenceCloser(checkpoint);
    const { candidates: _omitted, ...rest } = checkpoint as FreezeScanCheckpointInternal;
    // lodash `cloneDeep`, not `structuredClone`: see extendSanitizeSchema.
    const copy = { ...cloneDeep(rest), candidates: [] } as FreezeScanCheckpointInternal;
    const closer = pendingFenceCloser(computeFreezeBoundary(content + '\n', scan, copy).checkpoint);
    return closer === '' ? '' : `\n${closer}`;
  };
}
