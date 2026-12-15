import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { computeFreezeBoundary } from '../components/incrementalParse/computeFreezeBoundary';

// Loose prefilter, not a Markdown recognizer. A tab can supply up to four
// columns. Indentation can also follow a container marker or definition.
const possibleIndent = /(?:^|[\r\n>+*.):-])(?: {4}| {0,3}\t)[ \t]*(?=[^ \t\r\n])/g;
// Match the definition scanner's math-enabled grammar. Initialize only for
// documents that actually have a candidate.
function createParser() {
  return unified().use(remarkParse).use(remarkGfm).use(remarkMath, { singleDollarTextMath: false });
}
let parser: ReturnType<typeof createParser> | undefined;

interface Range {
  start: number;
  end: number;
}

export interface IndentCache {
  parsed?: { prefix: string; blocks: Range[] };
}

/**
 * Indented code and paragraph/list continuation can have exactly the same
 * whitespace. Ask the renderer's block grammar, without any transforms.
 * Fenced nodes start at their marker, indented nodes at their whitespace.
 */
function parseBlocks(prefix: string, firstLineContent: number): Range[] {
  // A LaTeX freeze can land inside a list or a code block. Only a Markdown
  // boundary can drop that context. Keep the first candidate in the parse.
  const offset =
    firstLineContent > 512
      ? computeFreezeBoundary(prefix.slice(0, firstLineContent), {
          defListEnabled: false,
          mathFlow: true,
          referenceTaint: false,
        }).boundary
      : 0;
  const blocks: Range[] = [];
  parser ??= createParser();
  visit(parser.parse(prefix.slice(offset)), 'code', (node) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (prefix[offset + start] === ' ' || prefix[offset + start] === '\t') {
      blocks.push({ start: offset + start, end: offset + end });
    }
  });
  return blocks;
}

/**
 * The first nonblank character after the indentation is enough to decide
 * whether the line belongs to code. Once inside, the rest of that line is
 * literal. Reuse the decision across streamed additions to the same line
 * and subsequent prose, invalidating on a changed prefix or new candidate.
 */
export function indentedCodeRanges(slice: string, preceding: string, cache?: IndentCache) {
  possibleIndent.lastIndex = 0;
  if (!possibleIndent.test(slice)) return;
  const firstLineContent = possibleIndent.lastIndex + 1;
  let through = firstLineContent;
  while (possibleIndent.exec(slice)) through = possibleIndent.lastIndex + 1;
  const prefix = preceding + slice.slice(0, through);
  const blocks =
    cache?.parsed?.prefix === prefix ? cache.parsed.blocks : parseBlocks(prefix, preceding.length + firstLineContent);
  if (cache) cache.parsed = { prefix, blocks };

  const ranges: Range[] = [];
  for (const block of blocks) {
    if (block.end <= preceding.length) continue;
    // A frozen prefix may end between two lines of the same code node.
    const start = Math.max(0, block.start - preceding.length);
    let end = block.end - preceding.length;
    if (end === through) {
      while (end < slice.length && slice[end] !== '\n' && slice[end] !== '\r') end++;
    }
    // A lone indented $$ needs no rewriting. Keep its existing pairing
    // with a dedented closer so the latter cannot truncate following prose.
    // A continuation of a frozen code block is never a lone delimiter.
    if (block.start >= preceding.length && /^[ \t]+\$\$[ \t]*$/.test(slice.slice(start, end))) continue;
    ranges.push({ start, end });
  }
  return ranges;
}
