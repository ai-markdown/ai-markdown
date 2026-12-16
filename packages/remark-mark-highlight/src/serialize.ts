import type { PhrasingContent, Root } from 'mdast';
import { defaultHandlers, type Attention, type Handle, type Info, type State } from 'mdast-util-to-markdown';

type Parse = (source: string) => Root;
type Check = (nodes: PhrasingContent[], value: string) => boolean;
type Container = State['containerPhrasing'];
type InlineParent = Parameters<Container>[0];

function sameContent(expected: PhrasingContent[], actual: PhrasingContent[]): boolean {
  return (
    expected.length === actual.length &&
    expected.every((node, index) => {
      const other = actual[index];
      if (node.type !== other.type) return false;
      if ('identifier' in node && (!('identifier' in other) || node.identifier !== other.identifier)) return false;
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
          // GFM can expose delete as a normal handler or as attention.
          // In the latter case, keep its preferred delimiter fixed and
          // search only emphasis/strong choices inside and around it.
          const construct: string = result.construct;
          if (
            type === 'delete' &&
            construct === 'strikethrough' &&
            options === '~' &&
            (result.sizes[0] === 2 || result.sizes[0] === 1)
          ) {
            spellings.set(node, '~'.repeat(result.sizes[0]));
          }
          const size = type === 'strong' ? 2 : 1;
          if (
            result.construct === type &&
            result.sizes.length === 1 &&
            result.sizes[0] === size &&
            (options === '*_' || options === '_*')
          ) {
            // At ==*word the star can close an earlier star across the
            // highlight. Keep the host's choices, but prefer the stricter
            // underscore for a run nested inside another of the same kind.
            const outer = context.stack.indexOf(result.construct);
            const nested = outer >= 0 && context.stack.lastIndexOf('highlight') > outer;
            const first = nested ? '_' : options[0];
            spellings.set(node, first.repeat(size));
            if (first !== options[0]) return { ...result, markers: ['_', '*'] };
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
// Only ever encode a character from a text node.
function reference(char: string): string {
  // Match the code point separately: a property class immediately before
  // $ can skip astral characters on Node 26.
  if (/[\s\p{P}]/u.test(char)) return char;
  return '&#x' + char.codePointAt(0)!.toString(16).toUpperCase() + ';';
}

// Keep the maximum number of parser calls fixed as nesting increases.
// Spend less of it on long fragments, with enough room to vary both
// markers of a simple inner/outer pair.
const maxChoices = 10;
const maxAttempts = 768;
const shortSpan = 256;
const characterBudget = 65536;

// Try inner substitutions first. A long document with many independent
// highlights should not cause exponential work.
function spell(
  nodes: PhrasingContent[],
  spellings: Spellings,
  runs: ReadonlySet<PhrasingContent>,
  check: Check
): string | undefined {
  const parts: (string | number)[] = [];
  const markers: string[] = [];
  const literal = new Map<number, string>();
  const encoded = new Map<number, string>();
  let lastText = -1;
  // A repeated subtree can have dozens of markers but just two or
  // three distinct nesting paths. Beyond the independent-choice budget,
  // try changing equivalent runs together.
  const groups = new Map<string, number>();
  const groupOf: number[] = [];
  function compile(children: PhrasingContent[], path: string): void {
    for (const node of children) {
      if ('children' in node && (node.type === 'mark' || runs.has(node))) {
        const key = path + '/' + node.type;
        const id = node.type === 'mark' ? '==' : node.type === 'delete' ? spellings.get(node)! : markers.length;
        if (typeof id === 'number') {
          markers.push(spellings.get(node)!);
          if (!groups.has(key)) groups.set(key, groups.size);
          groupOf.push(groups.get(key)!);
        }
        parts.push(id);
        compile(node.children, key);
        parts.push(id);
      } else {
        const value = spellings.get(node)!;
        if (node.type === 'text') {
          const plain = value.replace(/\\([*_])/g, '$1');
          if (plain !== value) literal.set(parts.length, plain);
          // An escaped '=' after a delimiter changes its flanking.
          // The affected text can be on the other side of several
          // opening or closing sequences. Never cross a non-text leaf.
          if (lastText >= 0 && lastText < parts.length - 1 && value.startsWith('\\=')) {
            const previous = parts[lastText] as string;
            const edge = previous.replace(/.$/u, reference);
            if (edge !== previous) encoded.set(lastText, edge);
          }
          lastText = parts.length;
        } else {
          lastText = -1;
        }
        parts.push(value);
      }
    }
  }
  compile(nodes, '');
  const grouped = markers.length > maxChoices;
  const choices = grouped ? groups.size : markers.length;
  // Bound both parser calls and the amount of text retried per spelling.
  const budget = Math.max(4, Math.floor(characterBudget / parts.join('').length));
  const limit = Math.min(budget, 2 ** Math.min(choices, maxChoices));
  const variants = [undefined, literal, encoded];
  if (literal.size && encoded.size) variants.push(new Map([...literal, ...encoded]));
  let attempts = 0;
  for (const variant of variants) {
    if (variant?.size === 0) continue;
    for (let mask = 0; mask < limit; mask++) {
      const chosen = markers.map((marker, index) => {
        const bit = choices - 1 - (grouped ? groupOf[index] : index);
        const flip = bit < maxChoices && (mask & (1 << bit)) !== 0;
        return flip ? (marker[0] === '_' ? '*' : '_').repeat(marker.length) : marker;
      });
      const candidate = parts
        .map((part, i) => (typeof part === 'number' ? chosen[part] : (variant?.get(i) ?? part)))
        .join('');
      if (check(nodes, candidate)) return candidate;
      if (++attempts >= maxAttempts) return;
    }
  }
}

// Link brackets and strikethrough delimiters affect which emphasis runs
// pair. Recreate these boundaries even when a host handler serializes just
// their children. GFM also unescapes code pipes only in table cells.
interface PhrasingContext {
  cell: boolean;
  label: boolean;
  strike: string;
}
function checker(children: PhrasingContent[], { cell, label, strike }: PhrasingContext, parse: Parse): Check {
  const definitions = new Set<string>();
  function collect(node: PhrasingContent): void {
    if ('identifier' in node) {
      const prefix = node.type === 'footnoteReference' ? '^' : '';
      definitions.add('[' + prefix + node.identifier + ']: x');
    }
    if ('children' in node) node.children.forEach(collect);
  }
  children.forEach(collect);
  const suffix = definitions.size ? '\n\n' + [...definitions].join('\n\n') : '';
  return (expected, value) => {
    let tree: Root;
    try {
      if (strike) value = strike + value + strike;
      if (label) value = '[' + value + '](/)';
      tree = parse((cell ? '| ' + value + ' |\n| - |' : value) + suffix);
    } catch {
      // An extension can reject a tentative spelling.
      return false;
    }
    const block = tree.children[0];
    if (tree.children.length !== 1 + definitions.size) return false;
    let actual: PhrasingContent[];
    if (cell) {
      if (block.type !== 'table' || block.children.length !== 1 || block.children[0].children.length !== 1)
        return false;
      actual = block.children[0].children[0].children;
    } else {
      if (block.type !== 'paragraph') return false;
      actual = block.children;
    }
    if (label) {
      if (actual.length !== 1 || actual[0].type !== 'link') return false;
      actual = actual[0].children;
    }
    if (strike) {
      if (actual.length !== 1 || actual[0].type !== 'delete') return false;
      actual = actual[0].children;
    }
    return sameContent(expected, actual);
  };
}

// A separator on either side and a word on the inside make each
// delimiter exclusively opening or closing. No attention run can pair
// across a highlight here. Keep the parser check for adjacent markers,
// nesting, escaped punctuation, and constructs with their own context.
function independentWords(children: PhrasingContent[]): boolean {
  return children.every((node, index) => {
    if (node.type === 'text') return !/[*_=\\\r\n]/.test(node.value);
    if (node.type !== 'emphasis' && node.type !== 'strong' && node.type !== 'mark') return false;
    const [body] = node.children;
    if (node.children.length !== 1 || body.type !== 'text' || !/^[\p{L}\p{N}]+$/u.test(body.value)) return false;
    const before = children[index - 1];
    const after = children[index + 1];
    return (
      (!before || (before.type === 'text' && /\s$/.test(before.value))) &&
      (!after || (after.type === 'text' && /^[\s.,;:!?]/.test(after.value)))
    );
  });
}

// CommonMark's writer does not know which punctuation micromark treats as
// extra attention markers. Let the active parser decide whether a spelling
// pairs the intended runs across a highlight.
function serialize(parent: InlineParent, info: Info, state: State, write: Container, parse: Parse): string {
  const children = parent.children as PhrasingContent[];
  const types = new Set<PhrasingContent['type']>();
  let highlighted = false;
  const runs = new Set<PhrasingContent>();
  function supported(node: PhrasingContent): boolean {
    switch (node.type) {
      case 'mark':
        highlighted = true;
        return node.children.every(supported);
      case 'emphasis':
      case 'strong':
      case 'delete':
        if (!(state.handlers[node.type] as Handler | undefined)?.attention) {
          if (node.type === 'delete') break;
          return false;
        }
        types.add(node.type);
        runs.add(node);
        return node.children.every(supported);
      case 'linkReference':
      case 'footnoteReference':
      case 'imageReference':
      case 'link':
      case 'image':
      case 'break':
        break;
      default:
        // Text and literal extensions (including inline code and math)
        // keep the spelling emitted by their installed handler.
        if (!('value' in node)) return false;
    }
    const handler = state.handlers[node.type] as Handler | undefined;
    if (!handler || handler.attention) return false;
    types.add(node.type);
    return true;
  }
  const render = () => write.call(state, parent, info);
  if (!children.every(supported) || !highlighted || !(types.has('emphasis') || types.has('strong'))) return render();
  if (parent.type === 'paragraph' && independentWords(children)) return render();
  const spellings: Spellings = new Map();
  const ordinary = remember(types, state, spellings, render);
  // A custom attention handler can forbid one of the two markers.
  for (const node of runs) if (!spellings.has(node)) return ordinary;
  const context = {
    cell: parent.type === 'tableCell' || state.stack.includes('tableCell'),
    label: state.stack.includes('label'),
    strike: parent.type === 'delete' && (info.before === '~~' || info.before === '~') ? info.before : '',
  };
  const check = checker(children, context, parse);
  if (check(children, ordinary)) return ordinary;

  // Solve independent spans separately in long paragraphs. Keep the
  // intervening text verbatim and check the assembled result: punctuation
  // between spans can change which runs pair.
  if (children.length > 1 && (runs.size > maxChoices || ordinary.length > shortSpan)) {
    let result = '';
    for (const child of children) {
      // Avoid reparsing every reference in the paragraph for every span.
      const fragment =
        child.type === 'mark' || runs.has(child)
          ? spell([child], spellings, runs, checker([child], context, parse))
          : spellings.get(child);
      if (fragment === undefined) return ordinary;
      result += fragment;
    }
    return check(children, result) ? result : ordinary;
  }
  return spell(children, spellings, runs, check) ?? ordinary;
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
      // Repeated cells or paragraphs can propose identical Markdown.
      // Reuse only the parse within this write, never the verdict or a
      // custom handler's output. Bound both count and input size.
      const recent = new Map<string, Root>();
      const parseOnce = (source: string) => {
        if (source.length > shortSpan) return parse(source);
        const cached = recent.get(source);
        if (cached) return cached;
        const tree = parse(source);
        if (recent.size === 8) recent.delete(recent.keys().next().value!);
        recent.set(source, tree);
        return tree;
      };
      state.containerPhrasing = (container, context) => serialize(container, context, state, write, parseOnce);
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
