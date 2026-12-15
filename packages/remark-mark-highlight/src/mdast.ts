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

import type { Data, Parent, PhrasingContent } from 'mdast';
import type { CompileContext, Extension as FromMarkdownExtension, Token } from 'mdast-util-from-markdown';
import type {
  Attention,
  ConstructName,
  Handle as ToMarkdownHandle,
  Options as ToMarkdownExtension,
  State,
} from 'mdast-util-to-markdown';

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

type AttentionHandler = ToMarkdownHandle & { attention?: Attention };

// micromark treats '=' as an attention marker. In *==*x*==*, the second
// star can close the first before the equals signs pair. Underscores have
// stricter closing rules. Prefer them only for the same kind of attention
// nested across a mark, leaving the writer free to resolve adjacent runs.
function nestedAttention(handler: AttentionHandler): ToMarkdownHandle {
  const attention = handler.attention;
  if (!attention) return handler;
  const choose: Attention = (node, state) => {
    const info = attention(node, state);
    const outer = state.stack.indexOf(info.construct);
    if (outer < 0 || outer >= state.stack.lastIndexOf('highlight')) return info;
    if (info.markers[0] !== '*' || info.markers[1] !== '_') return info;
    return { ...info, markers: ['_', '*'] };
  };
  return Object.assign(
    function (this: unknown, ...args: Parameters<ToMarkdownHandle>) {
      return handler.apply(this, args);
    },
    handler,
    { attention: choose }
  );
}

// Each toMarkdown call owns its handler table. Decorate that table once,
// using the installed handlers (including peek) without mutating their
// shared functions or importing the entire writer into parse-only bundles.
const configured = new WeakSet<State>();
const attentionMark: Attention = (_, state) => {
  if (!configured.has(state) && (state.stack.includes('emphasis') || state.stack.includes('strong'))) {
    state.handlers.emphasis = nestedAttention(state.handlers.emphasis);
    state.handlers.strong = nestedAttention(state.handlers.strong);
    configured.add(state);
  }
  return { construct: 'highlight', markers: ['='], sizes: [2] };
};

Object.assign(handleMark, { peek: () => '=', attention: attentionMark });

/** To-markdown extension: serialize `mark` nodes back to `==…==`. */
export const markHighlightToMarkdown: ToMarkdownExtension = {
  unsafe: [{ character: '=', inConstruct: 'phrasing', notInConstruct: constructsWithoutEquals }],
  handlers: { mark: handleMark },
};
