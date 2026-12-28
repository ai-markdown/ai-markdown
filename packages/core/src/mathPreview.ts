import {
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  isFootnoteSection,
  renderMathPreview,
  sanitizeSchema,
  type MathPreviewTail,
  type SanitizeSchema,
} from '@ai-markdown/engine';
import type { Element, ElementContent, Root, RootContent } from 'hast';
import type { Nodes as MdNode, Root as MdRoot } from 'mdast';
import { copyNodeForRender } from './cloneHastForRender';
import { createPipelineSession, type PipelineFrameOptions, type PipelineTrees } from './pipelineSession';

/** Per-renderer display state. It never owns a registration, a block plan or
 * the formal parse checkpoint. `ready` is the last tail released by the
 * adapter's animation frame, absent on the server and during hydration. */
export interface MathPreviewSession {
  project(
    options: PipelineFrameOptions,
    formal: PipelineTrees,
    tail: MathPreviewTail | undefined,
    ready?: MathPreviewTail
  ): Root;
}

function classIs(node: Element, name: string) {
  const classes = node.properties.className;
  return Array.isArray(classes) && classes.includes(name);
}

function bodyAtOffset(node: MdNode, at: number): MdNode | undefined {
  // A definition has no corresponding body node. Its formula cannot own
  // the last positionless KaTeX span before the footer.
  if (node.type === 'footnoteDefinition') return;
  if ('children' in node) {
    for (let i = node.children.length - 1; i >= 0; --i) {
      const child = node.children[i];
      if ((child.position?.start.offset ?? Infinity) > at) continue;
      if ((child.position?.end.offset ?? -1) <= at) break;
      return bodyAtOffset(child, at);
    }
  }
  return node;
}

function autoClosed(tree: MdRoot, at: number) {
  const node = bodyAtOffset(tree, at);
  // The optional remark-math type augmentation is private to Engine.
  return node?.position?.start.offset === at &&
    'value' in node &&
    (String(node.type) === 'math' || (node.type === 'code' && node.lang === 'math'))
    ? node
    : undefined;
}

function validAnchor(tree: MdRoot, tail: MathPreviewTail) {
  const node = bodyAtOffset(tree, tail.at);
  if (node?.position?.start.offset !== tail.at || node.position.end.offset !== tail.projection.length) return false;
  const expected = tail.kind === 'fence' ? 'code' : tail.kind === 'display' ? 'math' : 'inlineMath';
  return (
    String(node.type) === expected &&
    'value' in node &&
    (node.type !== 'code' || node.lang === 'math') &&
    node.value === tail.marker
  );
}

// On a raw HTML depth error pipelineSession's plainTextTrees shares one
// text node between both trees. A regular paragraph has distinct nodes.
function isDepthFallback({ mdast, hast }: PipelineTrees) {
  const paragraph = mdast.children[0];
  const block = hast.children[0];
  return (
    paragraph?.type === 'paragraph' &&
    block?.type === 'element' &&
    paragraph.children[0]?.type === 'text' &&
    paragraph.children[0] === block.children[0]
  );
}

// Prove that replacing the suffix only consumes formula text. A Markdown
// link, HTML node or independent block wholly *after* the opener matters
// just as much as one straddling it. Ignore synthetic phantom definitions
// following the actual source. Check the real tree before any trial.
function crossesBoundary(
  node: MdNode,
  tail: MathPreviewTail,
  end: number,
  schema: SanitizeSchema,
  auto?: MdNode
): boolean {
  if (!('children' in node)) return false;
  const { at } = tail;
  for (let i = node.children.length - 1; i >= 0; --i) {
    const child = node.children[i];
    if (child === auto) continue;
    const start = child.position?.start.offset;
    if (start !== undefined && start >= end) continue;
    if ((child.position?.end.offset ?? Infinity) <= at) break;
    switch (child.type) {
      case 'text':
      case 'break':
        continue;
      case 'html': {
        // These bare tokens also occur in TeX comparisons in the corpus.
        // Match Engine's narrow exception, only under an allowing schema.
        const name = /^<(br|\/?b)>$/i.exec(child.value)?.[1].replace('/', '').toLowerCase();
        if (!name || !schema.tagNames?.includes(name) || schema.strip?.includes(name)) return true;
        continue;
      }
      case 'emphasis':
      case 'strong':
      case 'delete':
        // Stars and underscores inside TeX may introduce transient markup.
        if (start === undefined || start < at) return true;
        break;
      case 'tableCell':
        // A TeX pipe may temporarily split a GFM cell. The normalized
        // expression must own it, and each fragment is checked below.
        if (
          start !== undefined &&
          start > at &&
          !/\\(?:vert(?:\{\}|\s*['^_²³¹\u2070-\u209F])|textbar\{\})/.test(tail.tex)
        )
          return true;
        break;
      case 'paragraph':
      case 'blockquote':
      case 'list':
      case 'listItem':
      case 'table':
      case 'tableRow':
      case 'heading':
        if (start !== undefined && start > at) return true;
        break;
      default:
        return true;
    }
    if (crossesBoundary(child, tail, end, schema, auto)) return true;
  }
  return false;
}

interface Anchor {
  tree: Root;
  path: number[];
  literalOnly: boolean;
}

// Locate an actual math code node *after* the configured sanitizer and
// before KaTeX discards source positions. A sanitization policy removing
// the code element or its math class must disable this preview too.
function findAnchor(tree: Root, tail: MathPreviewTail, allowRelocation: boolean): Anchor | null {
  const path: number[] = [];
  const protectFence = allowRelocation && tail.kind === 'fence';
  function find(parent: Root | Element, literalOnly: boolean): Anchor | null {
    for (let i = parent.children.length - 1; i >= 0; --i) {
      const node = parent.children[i];
      if (node.type !== 'element' || isFootnoteSection(node)) continue;
      // HTML repair may move a flow before a table or a wrapped footer.
      // Only an existing flow permits looking past a finished sibling.
      if (!allowRelocation && (node.position?.end.offset ?? Infinity) <= tail.at) break;
      path.push(i);
      if (node.position?.start.offset === tail.at && node.position.end.offset === tail.projection.length) {
        const wrapper = tail.kind !== 'inline' && node.tagName === 'pre';
        const code = wrapper ? node.children[0] : node;
        if (
          code?.type === 'element' &&
          code.tagName === 'code' &&
          code.children.length === 1 &&
          code.children[0].type === 'text' &&
          code.children[0].value.trim() === tail.marker
        ) {
          // A sanitizer may unwrap pre or filter the class. The exact marker
          // still identifies an existing fence, but cannot authorize drawing.
          const drawable = (tail.kind === 'inline' || wrapper) && classIs(code, 'language-math');
          if (drawable || protectFence) return { tree, path, literalOnly: literalOnly || !drawable };
        }
      }
      // A wrapper reconstructed inside a fence can separate pre from code.
      // Its marker proves where to restore text, never permission to draw.
      const blocked = literalOnly || node.tagName === 'a' || node.tagName === 'code' || node.tagName === 'pre';
      if (!blocked || protectFence) {
        const found = find(node, blocked);
        if (found) return found;
      }
      path.pop();
    }
    return null;
  }
  return find(tree, false);
}

function bodyEnd(tree: Root | Element): number {
  const last = tree.children.at(-1);
  let end = tree.children.length;
  if (last?.type === 'element' && isFootnoteSection(last)) {
    --end;
    const gap = tree.children[end - 1];
    if (gap?.type === 'text' && !gap.value.trim()) --end;
  }
  return end;
}

// The page and the preview are drawn from the same nodes. A copy needs its own
// properties, or a `urlTransform` that runs on it rewrites the page's URLs too.
function withChildren(node: Element, children: ElementContent[]): Element {
  return { ...copyNodeForRender(node), children };
}

const isBreak = (node: RootContent | undefined): boolean => node?.type === 'element' && node.tagName === 'br';

function isGap(node: RootContent | undefined) {
  return node?.type === 'text' && !node.value.trim();
}

// HTML repair can leave structural whitespace after the last block even
// at the root. Skip it when locating the flow, but retain it in the tree.
function lastBodyChild(node: Root | Element) {
  let index = bodyEnd(node) - 1;
  while (index >= 0 && isGap(node.children[index])) --index;
  return index;
}

function isPadding(node: RootContent) {
  return isGap(node) || (node.type === 'element' && node.tagName === 'td' && !node.children.length);
}

// A truncated display opener can hide the blank line which makes a list
// loose. Its existing inline children then need a paragraph wrapper, in
// every item of the list. Keep the real links, labels, task boxes and
// already typeset math. Only take the wrapper and gaps from the template.
function loosenItem(item: Element, template: Element): Element {
  const [gap, paragraph, after] = template.children;
  if (
    item.tagName !== 'li' ||
    template.tagName !== 'li' ||
    item.position?.start.offset !== template.position?.start.offset ||
    isGap(item.children[0]) ||
    !isGap(gap) ||
    paragraph?.type !== 'element' ||
    paragraph.tagName !== 'p' ||
    !isGap(after)
  )
    return item;
  const count = paragraph.children.length;
  if (!count || count > item.children.length) return item;
  const children = item.children.slice(0, count);
  const rest = item.children.slice(count);
  const last = children[count - 1];
  const expected = paragraph.children[count - 1];
  if (isGap(rest[0])) rest.shift();
  else if (rest.length) {
    // rehype-raw can coalesce the newline before a nested list with its
    // preceding text. Split only a proven formatting newline.
    if (last.type !== 'text' || expected.type !== 'text' || last.value !== expected.value + '\n') return item;
    children[count - 1] = expected;
  }
  return withChildren(item, [gap, withChildren(paragraph, children), after, ...rest]);
}

// An element whose end tag is missing has no end behind its start.
function reaches({ position }: RootContent, at: number): boolean {
  if (!position) return false;
  const { start, end } = position;
  return (end.offset ?? 0) > at || (end.offset ?? 0) <= (start.offset ?? 0);
}

// `[x]` is a task only once something follows it.
function isSameElement(a: Element, b: Element): boolean {
  return (
    a.tagName === b.tagName &&
    a.position?.start.offset === b.position?.start.offset &&
    classIs(a, 'task-list-item') === classIs(b, 'task-list-item')
  );
}

// A display formula ends the paragraph above it. While it is open, a `\\[` is
// text of that paragraph. Cut the block there: its last text comes from the
// template, everything before it stays.
function endAbove(node: RootContent, template: RootContent | undefined, at: number): RootContent | null {
  // A backslash at the end of a paragraph makes no break.
  if (template?.type === 'text' && (node.type === 'text' || isBreak(node))) return template;
  // Html left open can put text where the closed page has a paragraph.
  if (node.type === 'text' && template?.type === 'element' && template.tagName === 'p') return null;
  // HTML repair can move the raw opener into a paragraph whose recorded
  // end precedes it. The closed projection also witnesses that boundary.
  const abutsDisplay = template?.type === 'element' && template.tagName === 'p' && template.position?.end.offset === at;
  if (!reaches(node, at) && !abutsDisplay) return node;
  if (node.type !== 'element' || template?.type !== 'element' || !isSameElement(node, template)) return null;
  let index = template.children.length - 1;
  while (index > 0 && isGap(template.children[index])) --index;
  if (index < 0) return withChildren(node, []);
  if (index >= node.children.length) return null;
  const last = endAbove(node.children[index], template.children[index], at);
  if (!last) return null;
  return withChildren(node, [
    ...node.children.slice(0, index),
    last as ElementContent,
    ...template.children.slice(index + 1),
  ]);
}

// Graft only the spine down to the verified target. The template has no
// KaTeX and no application label callbacks. Earlier blocks, links, footnote
// numbers, task labels and completed formulas come from the real render.
// A partial formula can have been parsed as multiple Markdown siblings
// (underscores, pipes); the projected tree isolates them as one token.
function graft(
  current: Root | Element,
  template: Root | Element,
  path: readonly number[],
  depth: number,
  value: ElementContent,
  opened: Element | undefined
): RootContent[] | null {
  const index = path[depth];
  const target = template.children[index];
  if (target.type !== 'element') return null;
  const end = bodyEnd(current);
  const final = depth === path.length - 1;
  // The marker and the rendered flow agree on the exact slot. A table
  // following that slot belongs to the page, not to the unfinished TeX.
  if (final && opened && current.children[index] === opened && index < end - 1 && target.tagName === 'pre') {
    const children = current.children.slice();
    children[index] = value;
    return children;
  }
  // Keep the leading part of the text node containing the raw opener.
  // Its formatted value comes from the same remark plugins as the body.
  const before = template.children[index - 1];
  const gap = index === end + 1 && isGap(before);
  const cut = (final || gap) && before?.type === 'text' ? index - 1 : index;
  const out: RootContent[] = current.children.slice(0, Math.min(cut, end));
  if (cut > end) {
    // A line that starts with the opener is cut off with the break above it.
    const missing = template.children.slice(end, cut);
    if (
      !final ||
      current.children[end - 1]?.type !== template.children[end - 1]?.type ||
      !missing.every((node) => isGap(node) || isBreak(node))
    )
      return null;
    // A backslash that makes the break is still text.
    const last = template.children[end - 1];
    if (last?.type === 'text') out[end - 1] = last;
    out.push(...missing);
  } else if (final && isBreak(template.children[cut - 1]) && out[cut - 1]?.type === 'text') {
    out[cut - 1] = template.children[cut - 1];
  }
  if (cut < index && before.type === 'text') {
    const existing = current.children[cut];
    if (cut < end && existing.type !== 'text' && !isBreak(existing) && before.value.trim()) return null;
    out.push(before);
  }
  if (final) {
    let above = cut - 1;
    while (above >= 0 && isGap(out[above])) --above;
    if (above >= 0) {
      const ended = endAbove(out[above], template.children[above], target.position?.start.offset ?? Infinity);
      if (!ended) return null;
      out[above] = ended;
    }
    // The parser may have read the open formula as another kind.
    if (opened && out.includes(opened)) return null;
    out.push(value);
  } else {
    // At every ancestor the target must be terminal in the *real* tree
    // too. An extra TeX pipe fragment may line up with a padding cell,
    // but cannot stand for a second paragraph, row or list item.
    for (let i = index + 1; i < end; ++i) {
      const old = current.children[i];
      const next = template.children[i];
      if (isPadding(old)) continue;
      if (old.type !== 'element' || old.tagName !== 'td' || next?.type !== 'element' || next.tagName !== 'td')
        return null;
    }
    const old = current.children[index];
    // A same-line $$ opener can truncate the entire paragraph, or
    // initially produce a flow element when nested inside a quote.
    const flow =
      old?.type === 'element' &&
      old.tagName === 'span' &&
      !old.position &&
      (classIs(old, 'katex-display') || classIs(old, 'katex-error'));
    if ((index >= end || flow) && target.tagName === 'p' && path[depth + 1] === 0 && depth + 2 === path.length) {
      out.push(withChildren(target, [value]));
    } else {
      if (old?.type !== 'element' || !isSameElement(old, target)) return null;
      const aligned = old.tagName === 'li' ? loosenItem(old, target) : old;
      if (aligned !== old) {
        // Only a tight-to-loose transition affects the earlier items.
        for (let i = 0; i < cut; ++i) {
          const item = out[i];
          const next = template.children[i];
          if (item.type === 'element' && next.type === 'element') out[i] = loosenItem(item, next);
        }
      }
      const children = graft(aligned, target, path, depth + 1, value, opened);
      if (!children) return null;
      out.push(withChildren(old, children as ElementContent[]));
    }
  }
  // A list or table has structural whitespace or empty padding cells
  // after the target. Never append placeholder-bearing attributes.
  for (let i = index + 1; i < bodyEnd(template); ++i) {
    const next = template.children[i];
    if (!isPadding(next)) return null;
    out.push(next);
  }
  return out.concat(current.children.slice(end));
}

// A real flow node can be accepted at EOF even when its delimiter is
// missing. Anchor its terminal rendered element separately so a failed
// trial (or a failed marker lookup) cannot reveal the premature output.
function protectFlow(
  tree: Root,
  tail: MathPreviewTail,
  literal: string,
  locate: () => Anchor | null
): { tree: Root; flow?: Element } {
  let flow: Element | undefined;
  const replace = (
    parent: Root | Element,
    anchor?: Anchor,
    depth = 0,
    displaced = false
  ): RootContent[] | undefined => {
    const index = anchor ? anchor.path[depth] : lastBodyChild(parent);
    const node = parent.children[index];
    if (node?.type !== 'element' || isFootnoteSection(node)) return;
    let replacement: ElementContent;
    // A formatting tag between pre and code makes KaTeX emit an inline
    // span. Only an exact marker match can identify that span as a fence.
    if (
      node.tagName === 'span' &&
      !node.position &&
      (classIs(node, 'katex-display') ||
        classIs(node, 'katex-error') ||
        (anchor?.literalOnly && classIs(node, 'katex')))
    ) {
      if (anchor ? depth + 1 !== anchor.path.length : displaced) return;
      flow = node;
      replacement = { type: 'text', value: literal };
    } else {
      // A nested list item may still own the opener even if its wrapper ended early.
      const next = replace(node, anchor, depth + 1, node.position ? !reaches(node, tail.at) : displaced);
      if (!next) return;
      replacement = withChildren(node, next as ElementContent[]);
    }
    const children = parent.children.slice();
    children[index] = replacement;
    return children;
  };
  // HTML can move a fence or swallow it altogether. In either case the
  // last body span may belong to an earlier formula. Require the marker.
  let children = tail.kind === 'fence' && tail.projection.includes('<') ? undefined : replace(tree);
  if (!children) {
    const anchor = locate();
    if (anchor) children = replace(tree, anchor);
    // A stateful sanitizer can give a different answer on a second lookup.
    if (children && anchor?.literalOnly) return { tree: { ...tree, children } };
  }
  return children && flow ? { tree: { ...tree, children }, flow } : { tree };
}

// Retain proven siblings before the first changed dollar, including
// custom reference labels and already transformed URLs. Task names belong
// to the formal item even while its text contains a partial formula.
function restorePrefix(original: Element, guarded: Element, boundary: number): Element {
  if (original.tagName !== guarded.tagName) return guarded;
  if (original.tagName === 'input' && original.properties.type === 'checkbox' && guarded.properties.type === 'checkbox')
    return original;
  const start = original.position?.start.offset;
  if (start === undefined || start !== guarded.position?.start.offset || start >= boundary) return guarded;
  const end = original.position?.end.offset;
  if (end !== undefined && end <= boundary && guarded.position?.end.offset === end) return original;
  const children = guarded.children.slice();
  for (let i = 0; i < children.length; ++i) {
    const prev = original.children[i];
    const next = children[i];
    if ((next.position?.start.offset ?? -1) >= boundary) break;
    if (prev?.type === 'element' && next.type === 'element') children[i] = restorePrefix(prev, next, boundary);
  }
  return withChildren(guarded, children);
}

// The forms of one footnote reference the formal chain emits: the
// coordinated placeholder or the standalone link. Same chain, same prefix,
// so the same key in the formal and the guarded tree.
function referenceKey(node: Element): string | undefined {
  if (node.tagName === 'footnote-sup') {
    const { label } = node.properties;
    return typeof label === 'string' ? '^' + label : undefined;
  }
  const [link] = node.children;
  if (
    node.tagName === 'sup' &&
    node.children.length === 1 &&
    link.type === 'element' &&
    link.tagName === 'a' &&
    link.properties.dataFootnoteRef !== undefined &&
    typeof link.properties.href === 'string'
  )
    return '#' + link.properties.href;
}

function collectReferences(node: Element, found: Map<string, Element[]>) {
  for (const child of node.children) {
    if (child.type !== 'element' || isFootnoteSection(child)) continue;
    const key = referenceKey(child);
    if (key === undefined) collectReferences(child, found);
    else found.set(key, [...(found.get(key) ?? []), child]);
  }
}

// A reference belongs to the formal render: its number, ID, labels and
// return link pair with the formal footer, a local chunk scope or the
// document registry. The guarded block may only show the formal references,
// in order per footnote. One it newly exposes (the formal pairing hid it in
// a formula) has no target and stays source text. If the guarded pairing
// would hide a formal reference instead, its return link would dangle: keep
// the formal block.
function reconcileReferences(formal: Element, block: Element, mdast: MdRoot, source: string): Element | null {
  const pool = new Map<string, Element[]>();
  collectReferences(formal, pool);
  const used = new Map<string, number>();
  let failed = false;
  const literal = (node: Element) => {
    const { label } = node.properties;
    if (typeof label === 'string') return `[^${label}]`;
    const start = node.position?.start.offset;
    const ref = start === undefined ? undefined : bodyAtOffset(mdast, start);
    const at = ref?.type === 'footnoteReference' ? ref.position : undefined;
    const end = at && at.start.offset === start ? at.end.offset : undefined;
    if (end !== undefined) return source.slice(start, end);
    failed = true;
    return '';
  };
  const visit = (node: Element): Element => {
    let children = node.children;
    for (const [index, child] of node.children.entries()) {
      if (child.type !== 'element' || isFootnoteSection(child)) continue;
      const key = referenceKey(child);
      let next: ElementContent;
      if (key === undefined) next = visit(child);
      else {
        const count = used.get(key) ?? 0;
        used.set(key, count + 1);
        next = pool.get(key)?.[count] ?? { type: 'text', value: literal(child) };
      }
      if (next !== child) {
        if (children === node.children) children = node.children.slice();
        children[index] = next;
      }
    }
    return children === node.children ? node : withChildren(node, children);
  };
  const result = visit(block);
  for (const [key, list] of pool) if ((used.get(key) ?? 0) < list.length) return null;
  return failed ? null : result;
}

function guardedTree(original: Root, guarded: PipelineTrees, source: string, repaired: string): Root {
  const index = bodyEnd(original) - 1;
  if (index < 0 || index !== bodyEnd(guarded.hast) - 1) return original;
  const a = original.children[index];
  const b = guarded.hast.children[index];
  if (
    a.type !== 'element' ||
    b.type !== 'element' ||
    a.tagName !== b.tagName ||
    a.position?.start.offset !== b.position?.start.offset
  )
    return original;
  // Only single-dollar pairings on the final line can move. No scan of
  // the complete document is needed to find the changed part.
  let boundary = Math.max(source.lastIndexOf('\n'), source.lastIndexOf('\r')) + 1;
  while (boundary < source.length && source[boundary] === repaired[boundary]) ++boundary;
  const block = reconcileReferences(a, restorePrefix(a, b, boundary), guarded.mdast, repaired);
  if (!block) return original;
  const children = original.children.slice();
  children[index] = block;
  return { ...original, children };
}

/** Make a projection session for the adapters' built-in chain. Pass the
 * same schema and clobber prefix as the formal render. As in the formal
 * parser, replace dependencies when they change. Template reuse assumes
 * a deterministic chain with stable inputs. */
export function createMathPreviewSession(
  schema: SanitizeSchema = sanitizeSchema,
  clobberPrefix = ''
): MathPreviewSession {
  let template: { key: unknown[]; anchor: Anchor | null } | undefined;
  let trial: { tex: string; display: boolean; value: Element | null } | undefined;
  let guard: { formal: PipelineTrees; content: string; trees: PipelineTrees } | undefined;

  // The template is constant during an append-only formula. A currency
  // correction, however, can grow every frame. Give it a separate
  // incremental checkpoint so it never typesets the frozen prefix again.
  // Neither parser sees user callbacks, registers or contributes.
  function shadow(options: PipelineFrameOptions, math: boolean) {
    const parser = createPipelineSession();
    const { provenance, defListEnabled } = options;
    const remarkRehypeOptions = buildCoreRemarkRehypeOptions(defListEnabled);
    const rehypePlugins = buildCoreRehypePlugins(schema, clobberPrefix, { provenance, math });
    return {
      provenance,
      defListEnabled,
      parse(frame: PipelineFrameOptions, content: string) {
        return parser.parse({
          ...frame,
          content,
          incrementalParse: math && frame.incrementalParse,
          remarkRehypeOptions,
          rehypePlugins,
          measure: undefined,
        });
      },
    };
  }
  let correcting: ReturnType<typeof shadow> | undefined;

  return {
    project(options, formal, tail, ready) {
      if (!tail || options.mathFlow !== true) {
        template = trial = guard = correcting = undefined;
        return formal.hast;
      }
      let base = formal;
      let fallback = formal.hast;
      let flow: Element | undefined;
      try {
        if (tail.guarded !== undefined && tail.guarded !== options.content) {
          if (guard?.formal !== formal || guard.content !== tail.guarded) {
            if (
              !correcting ||
              correcting.provenance !== options.provenance ||
              correcting.defListEnabled !== options.defListEnabled
            )
              correcting = shadow(options, true);
            const trees = correcting.parse(options, tail.guarded);
            guard = {
              formal,
              content: tail.guarded,
              trees: {
                ...trees,
                hast: guardedTree(formal.hast, trees, options.content, tail.guarded),
              },
            };
          }
          base = guard.trees;
          fallback = base.hast;
          // The page could not take the corrected dollars, so nor the formula
          // read with them.
          if (fallback === formal.hast) return fallback;
        }
        if (!tail.marker) return fallback;
        const auto = autoClosed(base.mdast, tail.at);
        // Only an existing display can prove its new location. Raw text
        // can remain in a different block when HTML splits a wrapper.
        const allowRelocation = !!auto && tail.kind !== 'inline';
        const locate = () => {
          const key = [
            allowRelocation,
            tail.projection,
            tail.marker,
            tail.kind,
            tail.at,
            options.remarkPlugins,
            options.targetPhantoms,
            options.handlers,
            options.preserveForBodyHarvest,
            options.documentId,
            options.provenance,
            options.defListEnabled,
          ];
          if (!template || !key.every((part, i) => template?.key[i] === part)) {
            const probe = shadow(options, false).parse(options, tail.projection);
            const anchor = validAnchor(probe.mdast, tail) ? findAnchor(probe.hast, tail, allowRelocation) : null;
            // Custom rules can be stateful (e.g. a global RegExp's lastIndex).
            if ((!anchor || anchor.literalOnly) && (schema !== sanitizeSchema || isDepthFallback(probe))) return anchor;
            // Cache only the anchor decision. Protection and the fallback
            // tree belong to this frame even when the template is unchanged.
            template = { key, anchor };
          }
          return template.anchor;
        };
        const source = tail.guarded ?? options.content ?? '';
        // A container can have ended the flow *before* EOF. In that case
        // it is a real completed element, not a candidate for protection.
        if (auto) {
          const rest = source.slice(auto.position?.end.offset).trim();
          // The final, empty quote marker may be outside the math node.
          if (rest && !(tail.continuation?.includes('>') && /^[>\s]+$/.test(rest))) return fallback;
          ({ tree: fallback, flow } = protectFlow(base.hast, tail, auto.value || tail.source, locate));
          // A closed inline projection can have a different path from the
          // open display. Never append it beside an unidentified flow.
          if (!flow) return fallback;
        }
        if (
          !ready ||
          ready.kind !== tail.kind ||
          ready.projection !== tail.projection ||
          !tail.source.startsWith(ready.source) ||
          // remarkStripComments removes whole comment nodes, so the
          // transformed mdast alone cannot witness this source boundary.
          tail.source.includes('<!--') ||
          source.indexOf('<!--', tail.at) !== -1 ||
          crossesBoundary(base.mdast, tail, source.length, schema, auto)
        )
          return fallback;

        const anchor = locate();
        if (!anchor || anchor.literalOnly) return fallback;
        const display = tail.kind !== 'inline';
        if (trial?.tex !== ready.tex || trial.display !== display) {
          const result = renderMathPreview(ready.tex, display)?.children[0];
          trial = { tex: ready.tex, display, value: result?.type === 'element' ? result : null };
        }
        if (!trial.value) return fallback;
        const children = graft(base.hast, anchor.tree, anchor.path, 0, trial.value, flow);
        return children ? { ...base.hast, children } : fallback;
      } catch {
        // Never expose a partial display edit. Exceptions during formal
        // parsing and application callbacks are outside this boundary.
        return fallback;
      }
    },
  };
}
