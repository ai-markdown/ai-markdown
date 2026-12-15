import type { PhrasingContent, Root } from 'mdast';
import { defaultHandlers, type Attention, type Handle, type Info, type State } from 'mdast-util-to-markdown';

type Parse = (source: string) => Root;
type Container = State['containerPhrasing'];
type InlineParent = Parameters<Container>[0];

function sameContent(expected: PhrasingContent[], actual: PhrasingContent[]): boolean {
  return (
    expected.length === actual.length &&
    expected.every((node, index) => {
      const other = actual[index];
      if (node.type !== other.type) return false;
      if ('value' in node && (!('value' in other) || node.value !== other.value)) return false;
      if (
        'url' in node &&
        (!('url' in other) || node.url !== other.url || (node.title ?? null) !== (other.title ?? null))
      )
        return false;
      if ('alt' in node && (!('alt' in other) || (node.alt ?? null) !== (other.alt ?? null))) return false;
      return !('children' in node) || ('children' in other && sameContent(node.children, other.children));
    })
  );
}

// Read the installed handlers' choices during the normal pass. This also
// works with a second copy of mdast-util-to-markdown in the host. Preserve
// leaf spellings so retries never call a handler again or rewrite code/URLs.
type Spellings = Map<PhrasingContent, string>;
type Handler = Handle & { attention?: Attention };
function remember(
  types: Set<PhrasingContent['type']>,
  state: State,
  spellings: Spellings,
  render: () => string
): string {
  const saved = new Map<PhrasingContent['type'], Handle>();
  try {
    for (const type of types) {
      const handler: Handler = state.handlers[type];
      const attention = handler.attention;
      saved.set(type, handler);
      const record: Handler = function (this: unknown, node: PhrasingContent, parent, context, info) {
        const value = handler.call(this, node, parent, context, info);
        spellings.set(node, value);
        return value;
      };
      Object.assign(record, handler);
      if (attention) {
        record.attention = (node: PhrasingContent, context) => {
          const result = attention(node, context);
          const options = result.markers.join('');
          const size = type === 'strong' ? 2 : 1;
          if (
            result.construct === type &&
            result.sizes.length === 1 &&
            result.sizes[0] === size &&
            (options === '*_' || options === '_*')
          ) {
            spellings.set(node, options[0].repeat(size));
          }
          return result;
        };
      }
      state.handlers[type] = record;
    }
    return render();
  } finally {
    for (const [type, handler] of saved) state.handlers[type] = handler;
  }
}

// A character reference can restore flanking when a required escape
// turns an adjacent word boundary into punctuation (e.g. word**\=x**).
// Only consider plain text outside an emphasis or strong run.
function reference(char: string): string {
  // Match the code point separately: a property class immediately before
  // $ can skip astral characters on Node 26.
  if (/[\s\p{P}]/u.test(char)) return char;
  return '&#x' + char.codePointAt(0)!.toString(16).toUpperCase() + ';';
}

function attention(node: PhrasingContent | undefined): boolean {
  return node?.type === 'emphasis' || node?.type === 'strong';
}

// Eight binary choices give 256 assignments. Above 256 characters
// per assignment, spend the same character budget on fewer retries.
// Always allow the four combinations of a simple inner/outer pair.
const maxChoices = 8;
const shortSpan = 256;
const characterBudget = shortSpan * 2 ** maxChoices;

// Try inner substitutions first. A long document with many independent
// highlights should not cause exponential work.
function spell(nodes: PhrasingContent[], spellings: Spellings, parse: Parse): string | undefined {
  const parts: (string | number)[] = [];
  const markers: string[] = [];
  const literal = new Map<number, string>();
  const encoded = new Map<number, string>();
  function compile(node: PhrasingContent, index: number, siblings: PhrasingContent[]): void {
    if (node.type === 'mark' || node.type === 'emphasis' || node.type === 'strong') {
      const id = node.type === 'mark' ? '==' : markers.length;
      if (node.type !== 'mark') markers.push(spellings.get(node)!);
      parts.push(id);
      node.children.forEach(compile);
      parts.push(id);
    } else {
      const value = spellings.get(node)!;
      if (node.type === 'text') {
        const plain = value.replace(/\\([*_])/g, '$1');
        if (plain !== value) literal.set(parts.length, plain);
        let edge = value;
        if (attention(siblings[index - 1])) edge = edge.replace(/^./u, reference);
        if (attention(siblings[index + 1])) edge = edge.replace(/.$/u, reference);
        if (edge !== value) encoded.set(parts.length, edge);
      }
      parts.push(value);
    }
  }
  nodes.forEach(compile);
  // Bound both parser calls and the amount of text retried per spelling.
  const budget = Math.max(4, Math.floor(characterBudget / parts.join('').length));
  const limit = Math.min(budget, 2 ** Math.min(markers.length, maxChoices));
  for (const variant of [undefined, literal, encoded]) {
    if (variant?.size === 0) continue;
    for (let mask = 0; mask < limit; mask++) {
      const chosen = markers.map((marker, index) => {
        const bit = markers.length - 1 - index;
        const flip = bit < maxChoices && (mask & (1 << bit)) !== 0;
        return flip ? (marker[0] === '_' ? '*' : '_').repeat(marker.length) : marker;
      });
      const candidate = parts
        .map((part, i) => (typeof part === 'number' ? chosen[part] : (variant?.get(i) ?? part)))
        .join('');
      if (matches(parse, nodes, candidate)) return candidate;
    }
  }
}

function matches(parse: Parse, children: PhrasingContent[], value: string): boolean {
  let tree: Root;
  try {
    tree = parse(value);
  } catch {
    // An extension can reject a tentative spelling. Never let a failed
    // validation prevent serialization of an otherwise supported tree.
    return false;
  }
  const block = tree.children[0];
  return tree.children.length === 1 && block.type === 'paragraph' && sameContent(children, block.children);
}

// CommonMark's writer does not know which punctuation micromark treats as
// extra attention markers. Let the active parser decide whether a spelling
// pairs the intended runs across a highlight.
function serialize(parent: InlineParent, info: Info, state: State, write: Container, parse: Parse): string {
  const children = parent.children as PhrasingContent[];
  const types = new Set<PhrasingContent['type']>();
  let highlighted = false;
  const runs: PhrasingContent[] = [];
  function supported(node: PhrasingContent): boolean {
    switch (node.type) {
      case 'mark':
        highlighted = true;
        return node.children.every(supported);
      case 'emphasis':
      case 'strong':
        if (!(state.handlers[node.type] as Handler).attention) return false;
        types.add(node.type);
        runs.push(node);
        return node.children.every(supported);
      case 'text':
      case 'inlineCode':
      case 'link':
      case 'delete':
      case 'html':
      case 'image':
      case 'break':
        if ((state.handlers[node.type] as Handler | undefined)?.attention) return false;
        types.add(node.type);
        return true;
      default:
        return false;
    }
  }
  const render = () => write.call(state, parent, info);
  if (!children.every(supported) || !highlighted || !runs.length) return render();
  const spellings: Spellings = new Map();
  const ordinary = remember(types, state, spellings, render);
  // A custom attention handler can forbid one of the two markers.
  if (runs.some((node) => !spellings.has(node))) return ordinary;
  if (matches(parse, children, ordinary)) return ordinary;

  // Solve independent spans separately in long paragraphs. Keep the
  // intervening text verbatim and check the assembled result: punctuation
  // between spans can change which runs pair.
  if (runs.length > maxChoices || ordinary.length > shortSpan) {
    let result = '';
    for (const child of children) {
      const fragment =
        child.type === 'mark' || attention(child) ? spell([child], spellings, parse) : spellings.get(child);
      if (fragment === undefined) return ordinary;
      result += fragment;
    }
    return matches(parse, children, result) ? result : ordinary;
  }
  return spell(children, spellings, parse) ?? ordinary;
}

// Scope the hook to this invocation. The root also covers phrasing in
// extension containers (e.g. GFM cells). Raw toMarkdown accepts single
// paragraphs and headings without constructing a root.
export function checkedHandlers(parse: Parse, mark: Handle) {
  const wrap =
    (handle: Handle): Handle =>
    (node, parent, state, info) => {
      if (parent || state.handlers.mark !== mark) return handle(node, parent, state, info);
      const write = state.containerPhrasing;
      state.containerPhrasing = (container, context) => serialize(container, context, state, write, parse);
      try {
        return handle(node, parent, state, info);
      } finally {
        state.containerPhrasing = write;
      }
    };
  return {
    root: wrap(defaultHandlers.root),
    paragraph: wrap(defaultHandlers.paragraph),
    heading: wrap(defaultHandlers.heading),
  };
}
