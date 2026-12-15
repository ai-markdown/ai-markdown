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

import type { Data, Emphasis, Parent, PhrasingContent, Strong } from 'mdast';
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

type AttentionNode = Emphasis | Strong;
type AttentionHandler = ToMarkdownHandle & { attention?: Attention };

function isAttention(node: PhrasingContent | undefined): node is AttentionNode {
  return node?.type === 'emphasis' || node?.type === 'strong';
}

function startsWord(node: AttentionNode): boolean {
  const head = node.children[0];
  return head?.type === 'text' && /^[\p{L}\p{M}\p{N}]/u.test(head.value);
}

function endsWord(node: AttentionNode): boolean {
  const tail = node.children.at(-1);
  // Node 26.14.0 misses astral letters such as 𐐀 immediately before $
  // with a Unicode property class. Matching backwards works on 24 and 26.
  return tail?.type === 'text' && /(?<=[\p{L}\p{M}\p{N}])$/u.test(tail.value);
}

interface Boundary {
  pair?: [AttentionNode, AttentionNode];
  following?: number[];
}

// At ==*word, micromark allows the star to close an earlier star even
// though the writer sees an opener. Prefer underscores there. When two
// runs of the same kind touch, the writer may swap them back: reserve
// both markers only if the competing runs can be isolated.
function boundary(node: Mark, { stack, indexStack }: State, outer: number): Boundary {
  if (outer === stack.length - 1) {
    const [first, sibling] = node.children;
    if (!isAttention(first) || first.type !== stack[outer] || !startsWord(first)) return {};
    // The first span's closing run touches either the next sibling's
    // opener (_a_*(*), or its last child's closer (_a*b*_).
    const next = endsWord(first) ? sibling : first.children.at(-1);
    if (!isAttention(next) || next.type !== first.type || next.children.some(isAttention)) return {};
    if (next === sibling || (startsWord(next) && endsWord(next))) return { pair: [first, next] };
  }

  // A triple run opens emphasis around strong. In ***==x==_y_***,
  // writing *y* can close the outer emphasis across the strong node.
  // Avoid constraining a second group of competing runs inside the mark.
  if (outer === stack.length - 2 && stack[outer] === 'emphasis' && stack.at(-1) === 'strong') {
    const competing = node.children.some(
      (child, index, children) =>
        isAttention(child) && (child.children.some(isAttention) || isAttention(children[index - 1]))
    );
    if (!competing) {
      const following = indexStack.slice();
      following[following.length - 1]++;
      return { following };
    }
  }
  return {};
}

const boundaries = new WeakMap<State, Boundary>();

function nestedAttention(handler: AttentionHandler): ToMarkdownHandle {
  const attention = handler.attention;
  if (!attention) return handler;
  const choose: Attention = (node: AttentionNode, state) => {
    const info = attention(node, state);
    const current = boundaries.get(state);
    if (!current) return info;
    const mark = state.stack.lastIndexOf('highlight');
    const { following, pair } = current;
    // Check the full path, and consume the hint once. Containers such as
    // GFM tables can reuse child indices for separate phrasing collections.
    if (mark < 0) delete current.following;
    const choices = info.markers.join('');
    if (info.construct !== node.type || (choices !== '*_' && choices !== '_*')) return info;
    if (mark < 0) {
      const adjacent =
        following?.length === state.indexStack.length &&
        following.every((index, depth) => index === state.indexStack[depth]);
      if (adjacent && node.type === 'emphasis' && startsWord(node) && endsWord(node)) {
        return { ...info, markers: ['_'] };
      }
      return info;
    }
    const outer = state.stack.indexOf(info.construct);
    if (outer < 0 || outer >= mark) return info;
    if (pair?.[0] === node) return { ...info, markers: ['_'] };
    if (pair?.[1] === node) return { ...info, markers: ['*'] };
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
const attentionMark: Attention = (node: Mark, state) => {
  const outer = state.stack.findIndex((name) => name === 'emphasis' || name === 'strong');
  if (outer >= 0) {
    if (!boundaries.has(state)) {
      state.handlers.emphasis = nestedAttention(state.handlers.emphasis);
      state.handlers.strong = nestedAttention(state.handlers.strong);
    }
    boundaries.set(state, boundary(node, state, outer));
  }
  return { construct: 'highlight', markers: ['='], sizes: [2] };
};

Object.assign(handleMark, { peek: () => '=', attention: attentionMark });

/** To-markdown extension: serialize `mark` nodes back to `==…==`. */
export const markHighlightToMarkdown: ToMarkdownExtension = {
  unsafe: [{ character: '=', inConstruct: 'phrasing', notInConstruct: constructsWithoutEquals }],
  handlers: { mark: handleMark },
};
