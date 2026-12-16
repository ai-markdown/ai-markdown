import { parse, preprocess } from 'micromark';
import { unified } from 'unified';
import { buildRemarkSyntax } from '../components/remarkSyntax';
import { defaultEnginePlugins } from '../plugins/catalog';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';

// Loose prefilter, not a Markdown recognizer. A tab can supply up to four
// columns. A blank continuation after a frozen code line also qualifies.
// Indentation can follow a container marker or definition.
const possibleIndent = /(?:^|[\r\n>+*.):-])(?: {4}| {0,3}\t)/;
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

/** A single append lineage. The caller resets it on edits and rewinds. */
export interface IndentCache {
  readonly definitions: boolean;
  parsed?: ReturnType<typeof createScanner>;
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
  let flow: typeof doc | undefined;
  let delivered: ReturnType<typeof doc.now> | undefined;
  let position = 0;
  let columns = 0;

  function write(source: string, end: number, next: number) {
    const complete = end < next;
    // Preprocess the new bytes with the tab stop of a partial line. Flush
    // the last text chunk, but never send EOF to the live document.
    const text = source.slice(position, next);
    const padding = ' '.repeat(columns % 4 || (text.startsWith('\uFEFF') ? 4 : 0));
    const chunks = preprocess()(padding + text, undefined, true);
    chunks.pop();
    if (padding) {
      chunks[0] = String(chunks[0]).slice(padding.length);
      if (!chunks[0]) chunks.shift();
    }
    doc.write(chunks);
    position = next;
    if (!complete) {
      for (const c of text) columns += c === '\t' ? 4 - (columns % 4) : c.length;
    } else {
      columns = 0;
    }

    const event = doc.events.at(-1);
    if (!event || event[1].type !== 'chunkFlow' || (!complete && event[0] !== 'enter')) return;
    const token = event[1];
    const start = token.start.offset;
    // The document tokenizer forwards only finished lines. Follow its
    // container boundaries with a flow tokenizer of our own so incomplete
    // lines can be classified without closing or modifying the document.
    const ink = start < end && /[^ \t]/.test(source.slice(start, end));
    if (!complete && !ink) return;
    if (!flow || (!token.previous && !delivered)) flow = parser.flow(token.start);
    const to = complete ? token.end : doc.now();
    flow.defineSkip(token.start);
    flow.write(doc.sliceStream({ start: delivered ?? token.start, end: to }));
    delivered = complete ? undefined : to;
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
        if (!delivered && (columns > 0 || possibleIndent.test(source.slice(position, limit))))
          write(source, limit, limit);
        break;
      }
      write(source, eol.index, endings.lastIndex);
    }
  }

  return {
    blocks,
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
export function indentedCodeRanges(slice: string, preceding: string, cache?: IndentCache) {
  if (!possibleIndent.test(slice)) return;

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
  return ranges.reverse();
}
