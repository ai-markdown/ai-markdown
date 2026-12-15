/**
 * mdast extensions for `==mark==` highlight: from-markdown (build a `mark`
 * node rendered as `<mark>` via `data.hName`, so no custom hast handler is
 * needed downstream) and to-markdown (serialize back to `==…==`).
 *
 * The node shape (from-markdown direction: mdast + hast) is pinned against
 * `remark-mark-highlight@0.1.1` by the parity corpus (`parity.test.ts`);
 * the to-markdown direction is tested separately by re-parsing the output
 * and comparing the trees without source positions.
 *
 * @module mdast
 */

import type { Data, Parent, PhrasingContent, Root } from 'mdast';
import {
  fromMarkdown,
  type Options as FromOptions,
  type CompileContext,
  type Extension as FromMarkdownExtension,
  type Token,
} from 'mdast-util-from-markdown';
import type {
  Attention,
  ConstructName,
  Handle as ToMarkdownHandle,
  Options as ToMarkdownExtension,
} from 'mdast-util-to-markdown';
import { markHighlight } from './syntax.js';
import { checkedHandlers } from './serialize.js';

/** A `==highlight==` span, rendered as `<mark>` through `data.hName`.
 *  `data` stays assignable to mdast's `Data` (hProperties/hChildren etc.) so
 *  generic tree visitors that write those fields still compile on `mark`. */
export interface Mark extends Parent {
  type: 'mark';
  children: PhrasingContent[];
  data?: Data & { hName?: 'mark' };
}

declare module 'mdast' {
  interface PhrasingContentMap {
    mark: Mark;
  }
  interface RootContentMap {
    mark: Mark;
  }
}

declare module 'mdast-util-to-markdown' {
  interface ConstructNameMap {
    highlight: 'highlight';
  }
}

/** Constructs inside which a `=` needs no escaping when serializing. */
const constructsWithoutEquals: ConstructName[] = [
  'autolink',
  'destinationLiteral',
  'destinationRaw',
  'reference',
  'titleQuote',
  'titleApostrophe',
];

function enterMark(this: CompileContext, token: Token): undefined {
  this.enter({ type: 'mark', children: [], data: { hName: 'mark' } }, token);
}

function exitMark(this: CompileContext, token: Token): undefined {
  this.exit(token);
}

/** From-markdown extension: map `highlight` tokens to `mark` nodes. */
export const markHighlightFromMarkdown: FromMarkdownExtension = {
  canContainEols: ['mark'],
  enter: { highlight: enterMark },
  exit: { highlight: exitMark },
};

const handleMark: ToMarkdownHandle = function (node: Mark, _, state, info) {
  const tracker = state.createTracker(info);
  const exit = state.enter('highlight');
  let value = tracker.move('==');
  value += state.containerPhrasing(node, { ...tracker.current(), before: value, after: '=' });
  value += tracker.move('==');
  exit();
  return value;
};

const attentionMark: Attention = () => ({ construct: 'highlight', markers: ['='], sizes: [2] });
Object.assign(handleMark, { peek: () => '=', attention: attentionMark });

export function parseMark(value: string): Root {
  // The parser can resolve a different patch release of micromark-util-types
  // with its own augmented token map.
  const extensions = [markHighlight()] as FromOptions['extensions'];
  return fromMarkdown(value, { extensions, mdastExtensions: [markHighlightFromMarkdown] });
}

export function createMarkWriter(parse: (source: string) => Root = parseMark): ToMarkdownExtension {
  return {
    unsafe: [{ character: '=', inConstruct: 'phrasing', notInConstruct: constructsWithoutEquals }],
    handlers: { mark: handleMark, ...checkedHandlers(parse, handleMark) },
  };
}

/** To-markdown extension: serialize `mark` nodes back to `==…==`. */
export const markHighlightToMarkdown: ToMarkdownExtension = createMarkWriter();
