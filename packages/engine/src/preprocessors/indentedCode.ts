import { parse, postprocess, preprocess } from 'micromark';
import { unified } from 'unified';
import { computeFreezeBoundary, type FreezeScanCheckpoint } from '../components/incrementalParse/computeFreezeBoundary';
import { buildRemarkSyntax } from '../components/remarkSyntax';
import { defaultEnginePlugins } from '../plugins/catalog';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';

// Loose prefilter, not a Markdown recognizer. A tab can supply up to four
// columns. A blank continuation after a frozen code line also qualifies.
// Indentation can follow a container marker or definition.
const possibleIndent = /(?:^|[\r\n>+*.):-])(?: {4}| {0,3}\t)/;

// Later lines cannot create an earlier indented block. Leave the tail
// unconsumed until another code candidate actually needs that context.
// In particular, an HTML line at the stream tip can still acquire a
// display opener on the next line and require a different block boundary.
export function throughLastIndent(slice: string): string {
  let end = slice.length;
  while (end > 0) {
    let start = end;
    while (start && slice[start - 1] !== '\r' && slice[start - 1] !== '\n') start--;
    if (possibleIndent.test(slice.slice(start, end))) {
      if (slice[end] === '\r' && slice[end + 1] === '\n') return slice.slice(0, end + 2);
      return slice.slice(0, end + 1);
    }
    end = start - 1;
  }
  return '';
}

// A document/flow tokenizer is expensive to retain for each past message.
// For simple, line-local dollar math, indent classification cannot change
// the result unless a possible code line itself contains syntax or ends
// in whitespace (a later truncated display can trim back to that boundary).
// Fall back to the full grammar for cross-line constructs, container fences
// and inline code. Only column-zero fences are unambiguous here.
export function needsIndentScan(slice: string, start: number, cache?: IndentCache): boolean {
  if (!possibleIndent.test(slice)) return false;
  // A long open fence can keep the active slice growing for many frames.
  // A completed line stays simple on append. Recheck the partial line.
  const checked = cache?.simple?.start === start ? cache.simple.end : 0;
  if (checked >= slice.length) return false;
  const text = slice.slice(checked);
  if (/[\\<|]|\$\$|\r(?!\n)/.test(text)) return true;
  for (const { 0: line, index } of text.matchAll(/[^\r\n]+/g)) {
    if (/[`~]/.test(line) && !/^(?:`{3,}|~{3,})[^`~]*$/.test(line)) return true;
    if (possibleIndent.test(line) && (/[$`~]/.test(line) || (index + line.length < text.length && /\s$/.test(line))))
      return true;
  }
  if (cache) cache.simple = { start, end: checked + text.lastIndexOf('\n') + 1 };
  return false;
}

// Only definition lists change container offsets. Reuse the frozen syntax
// across streams, but never share a document tokenizer between them.
const plain = unified().use(buildRemarkSyntax(new Set()));
const definitions = unified().use(buildRemarkSyntax(new Set(['definitionList'])));

export function createIndentCache(
  enginePlugins: readonly AIMarkdownEnginePlugin[] = defaultEnginePlugins
): IndentCache {
  return { definitions: enginePlugins.some((plugin) => plugin.name === 'definitionList') };
}

interface Range {
  start: number;
  end: number;
}

// A fence run following indentation or a container marker needs the
// document grammar. Column-zero fences keep the cheap line scanner.
export const containerFence = /[ \t>+*):.-](?:`{3}|~{3})/;

/** A single append lineage. The caller resets it on edits and rewinds. */
export interface IndentCache {
  readonly definitions: boolean;
  parsed?: ReturnType<typeof createScanner>;
  destinationCheckpoint?: FreezeScanCheckpoint;
  /** A speculative parse must not evict the last committed restart point. */
  paragraphEnd?: number;
  probedParagraphEnd?: number;
  /** Offsets within the most recent protected-region scan, before line endings. */
  probedBlockEnds?: Set<number>;
  /** Scheduling hint only. A completed cut must pass the same grammar checks. */
  expensiveRegions?: boolean;
  /** The last protected-region scan used a reversible display pairing. */
  tentativeIndent?: boolean;
  simple?: { start: number; end: number };
  view?: { frozen: string; slice: string; canIndent: boolean };
}

/**
 * Drive the same block grammar as remark, stopping before inline parsing
 * or tree construction. Each complete line goes through the tokenizer
 * once. The LaTeX freeze point is allowed inside a list or a code block,
 * so all positions and parser state stay relative to the original source.
 */
function createScanner(withDefinitions: boolean) {
  const syntax = withDefinitions ? definitions : plain;
  const extensions = syntax.freeze().data('micromarkExtensions');
  const parser = parse({ extensions });
  const doc = parser.document();
  const blocks: Range[] = [];
  // The live flow fills in a fence token's end on the closing line or
  // at container exit. Read that decision instead of comparing columns.
  const fences: { start: { offset: number }; end?: { offset: number } }[] = [];
  let partialEnd: number | undefined;
  let preview: typeof doc | undefined;
  let delivered: ReturnType<typeof doc.now> | undefined;
  let position = 0;
  let lineStart = 0;
  let columns = 0;

  function write(source: string, end: number, next: number) {
    const complete = end < next;
    // Preprocess the new bytes with the tab stop of a partial line. Flush
    // the last text chunk, but never send EOF to the live document.
    const text = source.slice(position, next);
    const padding = ' '.repeat(columns % 4 || (text.startsWith('\uFEFF') ? 4 : 0));
    let chunks = preprocess()(padding + text, undefined, true);
    chunks.pop();
    if (padding) {
      chunks[0] = String(chunks[0]).slice(padding.length);
      if (!chunks[0]) chunks.shift();
    }
    // A token that starts where one string ends and the next begins cannot be
    // read back: `[^`, then `a]:` in a later write. Single codes have no such
    // seam.
    if (!complete || position > lineStart)
      chunks = chunks.flatMap((chunk) =>
        typeof chunk === 'string' ? Array.from({ length: chunk.length }, (_, i) => chunk.charCodeAt(i)) : [chunk]
      );
    doc.write(chunks);
    position = next;
    if (complete) lineStart = next;
    if (!complete) {
      for (const c of text) columns += c === '\t' ? 4 - (columns % 4) : c.length;
    } else {
      columns = 0;
    }

    partialEnd = undefined;
    const event = doc.events.at(-1);
    if (!event || event[1].type !== 'chunkFlow' || (!complete && event[0] !== 'enter')) return;
    const token = event[1];
    const start = token.start.offset;
    if (complete && token._tokenizer) {
      const events = token._tokenizer.events;
      for (let i = events.length - 1; i >= 0; i--) {
        const [action, item] = events[i];
        if (item.start.offset < start) break;
        if (
          action === 'enter' &&
          item.type === 'codeFenced' &&
          item.start.offset > 0 &&
          !/[\r\n]/.test(source[item.start.offset - 1])
        )
          fences.push(item);
      }
    } else if (!complete && parser.lazy[token.start.line]) {
      // Fences cannot accept lazy continuation. The token itself only
      // closes once this line is delivered to the flow tokenizer.
      partialEnd = start;
    }
    const ink = start < end && /[^ \t]/.test(source.slice(start, end));
    if (!complete && !ink) return;
    // micromark already tokenized completed lines. Read its flow without
    // modifying it. Only an unfinished line needs a speculative tokenizer.
    // On the first preview in a container, seed it from preceding chunks
    // once, then feed just new bytes until the document starts a new flow.
    if (!token.previous && !delivered) preview = undefined;
    let flow = token._tokenizer;
    if (!complete || preview || !flow) {
      if (!preview) {
        const prior = [];
        for (let t = token.previous; t; t = t.previous) prior.push(t);
        preview = parser.flow(prior.at(-1)?.start ?? token.start);
        for (const chunk of prior.reverse()) {
          preview.defineSkip(chunk.start);
          preview.write(doc.sliceStream(chunk));
        }
      }
      preview.defineSkip(token.start);
      preview.write(doc.sliceStream({ start: delivered ?? token.start, end: complete ? token.end : doc.now() }));
      delivered = complete ? undefined : doc.now();
      flow = preview;
    }
    // A lazy continuation can close its previous container and start
    // and finish an indented block all on this line. Look for an actual
    // codeIndented token as well as a still-open construct.
    let opens = false;
    let continues = ink;
    for (let i = flow.events.length - 1; i >= 0; i--) {
      const [event, t] = flow.events[i];
      if (t.start.offset < start) break;
      // A blank line with a full four-column prefix is part of the
      // code even when no more code follows. The tokenizer has already
      // accounted for list/quote prefixes and the current tab stop.
      if (!continues && event === 'exit' && t.type === 'linePrefix' && flow.sliceSerialize(t, true).length >= 4)
        continues = true;
      if (t.type === 'codeIndented') {
        opens = true;
        break;
      }
    }
    const previous = blocks.at(-1);
    if (opens && previous?.start !== start) blocks.push({ start, end });
    else if (previous && (opens || (continues && flow.currentConstruct?.name === 'codeIndented'))) previous.end = end;
  }

  const endings = /\r\n?|\n/g;
  function advance(source: string) {
    // A final CR may acquire an LF in the next chunk.
    const limit = source.endsWith('\r') ? source.length - 1 : source.length;
    endings.lastIndex = position;
    while (position < limit) {
      const eol = endings.exec(source);
      if (!eol || eol.index === limit) {
        // After the first nonblank flow byte settles a partial line, the
        // rest of that line can wait until its line ending arrives.
        if (
          !delivered &&
          (columns > 0 || (fences.length && !fences.at(-1)?.end) || possibleIndent.test(source.slice(position, limit)))
        )
          write(source, limit, limit);
        break;
      }
      write(source, eol.index, endings.lastIndex);
    }
  }

  return {
    blocks,
    fences,
    get partialEnd() {
      return partialEnd;
    },
    advance,
    get position() {
      return position;
    },
  };
}

/**
 * A partial container marker can remain undecided until a non-marker
 * character or a line ending arrives. A freeze probe may request a shorter prefix
 * of the same source. Clip the cached ranges without rewinding the parser.
 */
export function indentedCodeRanges(slice: string, preceding: string, cache?: IndentCache, includeFences = false) {
  if (!includeFences && !possibleIndent.test(slice)) return;

  const state = cache ?? createIndentCache();
  const scanner = (state.parsed ??= createScanner(state.definitions));
  if (scanner.position < preceding.length + slice.length) scanner.advance(preceding + slice);

  const ranges: Range[] = [];
  const blocks = scanner.blocks;
  for (let index = blocks.length - 1; index >= 0; index--) {
    const block = blocks[index];
    if (block.end <= preceding.length) break;
    if (block.start >= preceding.length + slice.length) continue;
    // A negative start distinguishes continuation across a freeze.
    const start = block.start - preceding.length;
    let end = Math.min(slice.length, block.end - preceding.length);
    if (block.end === scanner.position) end = slice.endsWith('\r') ? slice.length - 1 : slice.length;
    ranges.push({ start, end });
  }
  if (includeFences) {
    for (let i = scanner.fences.length - 1; i >= 0; i--) {
      const fence = scanner.fences[i];
      const start = fence.start.offset - preceding.length;
      const end = (fence.end?.offset ?? scanner.partialEnd ?? preceding.length + slice.length) - preceding.length;
      if (end <= 0) break;
      if (start < slice.length) ranges.push({ start, end: Math.min(end, slice.length) });
    }
  }
  return ranges.reverse();
}

// A soft-wrapped link can cross a line, but not a blank paragraph.
// Skip inline parsing unless a destination itself could contain math.
export function possibleDestination(slice: string): boolean {
  if (!/[$\\]/.test(slice)) return false;
  // Let the grammar handle angle destinations (spaces), container
  // continuations and email autolinks. Consume whole URL candidates once
  // so a long run of unmatched "](" cannot repeatedly scan to EOF.
  if (/\][(:][ \t]*[<\r\n]/.test(slice) || (slice.includes('@') && slice.includes('<'))) return true;
  for (const [candidate] of slice.matchAll(/(?:\][(:][ \t]*|<[a-z][\w+.-]*:|https?:\/\/|www\.)[^\s<>]*/gi)) {
    if (/[$\\]/.test(candidate)) return true;
  }
  return false;
}
const destinations = new Set(['resourceDestination', 'definitionDestination', 'autolink', 'literalAutolink']);
// The LaTeX transform may freeze at a soft wrap, including the line
// before an indented continuation. Restart Markdown only where its own
// block grammar permits a fresh document. We need destination tokens,
// independent of whether reference labels have definitions elsewhere.
function destinationContext(preceding: string, slice: string, cache: IndentCache): string {
  if (!preceding) return '';
  // A settled inline continuation of a known root paragraph needs
  // only the open-paragraph state. Keep a neutral line so four spaces
  // cannot start indented code and a definition cannot interrupt it.
  // A potential table delimiter, setext underline or description needs
  // the original lines, as do all containers and non-paragraph flows.
  if (cache.paragraphEnd === preceding.length && !/^[ \t]*(?:[:=-]|\|[ \t|]*[:-])/.test(slice)) return 'x\n';
  // The tentative next line can settle a definition-list term after a
  // blank line. Never commit any of its bytes to the checkpoint.
  const eol = slice.search(/[\r\n]/);
  const scan = computeFreezeBoundary(
    preceding + (eol < 0 ? slice : slice.slice(0, eol)),
    { defListEnabled: cache.definitions, mathFlow: true, referenceTaint: false },
    cache.destinationCheckpoint
  );
  cache.destinationCheckpoint = scan.checkpoint;
  return preceding.slice(scan.boundary);
}

// A heading or table can matter before the first link arrives. Only pay for a
// separate parse when a freeze candidate actually needs a block boundary
// and its protected-region scan skipped destination tokenization.
export function confirmedBlockEnd(
  end: number,
  slice: string,
  preceding: string,
  projectDisplays: (text: string) => string,
  state: IndentCache
) {
  if (!state.probedBlockEnds) {
    state.probedBlockEnds = new Set();
    scanDestinations(slice, preceding, projectDisplays, state);
  }
  return state.probedBlockEnds.has(end);
}

export function destinationRanges(
  slice: string,
  preceding: string,
  projectDisplays: (text: string) => string,
  cache?: IndentCache
): Range[] {
  if (cache) delete cache.probedBlockEnds;
  if (!possibleDestination(slice)) return [];
  const state = cache ?? createIndentCache();
  if (cache) cache.probedBlockEnds = new Set();
  const ranges: Range[] = [];
  scanDestinations(slice, preceding, projectDisplays, state, ranges);
  return ranges;
}

// GFM adds token names beyond micromark's built-in TokenTypeMap.
const blockEnds = new Set(['tableDelimiterRow', 'atxHeading', 'setextHeading', 'thematicBreak']);

function scanDestinations(
  slice: string,
  preceding: string,
  projectDisplays: (text: string) => string,
  state: IndentCache,
  ranges?: Range[]
) {
  const context = destinationContext(preceding, slice, state);
  // Match the block boundaries used for indented code. An unprojected
  // closer can otherwise keep the tokenizer inside a display and hide
  // every link after it. The projection preserves UTF-16 offsets.
  const text = projectDisplays(context + slice);
  // The tokenizer drops one leading U+FEFF as a byte order mark. When the
  // context starts inside the document that character is text and decides
  // what its line is (no fence, no definition), so give it one to drop.
  const midDocument = preceding.length > context.length && text.startsWith('\uFEFF');
  const source = midDocument ? '\uFEFF' + text : text;
  const syntax = state.definitions ? definitions : plain;
  const extensions = syntax.freeze().data('micromarkExtensions');
  const events = parse({ extensions })
    .document()
    .write(preprocess()(source, undefined, true));
  const shift = Number(!midDocument && source.startsWith('\uFEFF')) - context.length;
  const tokens = postprocess(events);
  // Only a root paragraph immediately followed by a final line ending
  // certifies a restart. A list or quote has additional closing events.
  if (
    ranges &&
    slice.endsWith('\n') &&
    tokens.at(-1)?.[1].type === 'lineEnding' &&
    tokens.at(-3)?.[1].type === 'content' &&
    tokens.at(-4)?.[1].type === 'paragraph'
  )
    state.probedParagraphEnd = preceding.length + slice.length;
  for (const [action, token] of tokens) {
    if (action !== 'enter') continue;
    if (blockEnds.has(token.type)) state.probedBlockEnds?.add(token.end.offset + shift);
    if (!ranges || !destinations.has(token.type)) continue;
    const end = token.end.offset + shift;
    if (end <= 0) continue;
    const start = Math.max(0, token.start.offset + shift);
    if (/[$\\]/.test(slice.slice(start, end))) ranges.push({ start, end });
  }
}
