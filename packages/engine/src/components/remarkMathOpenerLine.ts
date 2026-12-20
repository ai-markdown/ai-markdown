/**
 * Formula text on the opening line of a `$$` display.
 *
 * remark-math reads text after an opening `$$` as metadata and drops it
 * from the formula. The LaTeX preprocessor moves such a line into the body
 * where its scanner models the display (top level and indented list
 * content). Inside a block quote or on a list marker line
 * (`> $$\frac{a}{b}`, `- $$\frac{a}{b}`) only the parser knows the
 * container, so the same rule is applied here, while the tree is built.
 *
 * The raw source of the line is read from its token: the parsed `meta` has
 * Markdown escapes and character references decoded (`\{` becomes `{`),
 * which is lossy for TeX. A line that reads as part of the formula
 * (`displayOpenerIsFormula`) becomes the first body line and `meta` stays
 * null; any other text remains metadata. Nodes are created per parse, so
 * no tree is shared or rewritten afterwards.
 *
 * @module components/remarkMathOpenerLine
 */
import type { Processor } from 'unified';
import { displayOpenerIsFormula } from '../preprocessors/latex';

interface Point {
  line: number;
  column: number;
  offset?: number | undefined;
}
interface Token {
  start: Point;
  end: Point;
}
interface Context {
  stack: { type: string; meta?: string | null; children?: unknown[] }[];
  data: Record<string, unknown>;
  sliceSerialize(token: Token): string;
}
type Handle = (this: Context, token: Token) => void;
interface Extension {
  exit?: Record<string, Handle | undefined>;
}

const point = ({ line, column, offset }: Point): Point => ({ line, column, offset });

/** Register after `remark-math`; does nothing without it. */
export function remarkMathOpenerLine(this: Processor): void {
  const data = this.data() as { fromMarkdownExtensions?: (Extension | Extension[])[] };
  const extensions = (data.fromMarkdownExtensions ??= []);
  const math = extensions.flat().find((e) => e.exit?.mathFlowFenceMeta && e.exit.mathFlowFence);
  const meta = math?.exit?.mathFlowFenceMeta;
  const fence = math?.exit?.mathFlowFence;
  if (!meta || !fence) return;
  extensions.push({
    exit: {
      mathFlowFenceMeta(token) {
        const raw = this.sliceSerialize(token);
        meta.call(this, token);
        if (!displayOpenerIsFormula(raw)) return;
        this.stack[this.stack.length - 1].meta = null;
        this.data.aimdMathOpener = { raw, token };
      },
      mathFlowFence(token) {
        fence.call(this, token);
        const opener = this.data.aimdMathOpener as { raw: string; token: Token } | undefined;
        if (!opener) return;
        this.data.aimdMathOpener = undefined;
        // The opening fence just started the body buffer. The line ending
        // after the fence follows as body data, as for any other line.
        this.stack[this.stack.length - 1].children!.push({
          type: 'text',
          value: opener.raw,
          position: { start: point(opener.token.start), end: point(opener.token.end) },
        });
      },
    },
  });
}
