/**
 * Optimistic reference mode, the frame where a definition's url or title
 * changed (`AdvanceOptions.optimisticReferences`).
 *
 * An AI answer streams its reference list last: `[1]: https://exa` grows by
 * one character per frame, the definition signature (referenceSignature.ts)
 * changes on every such frame, and G6 used to answer each of them with a
 * full parse — a cost that grows with the document, paid on almost every
 * frame of the list.
 *
 * When only url/title values changed — the same link and footnote
 * identifiers are defined as before — micromark resolves the same
 * references (it needs a definition's existence, not its value), so the
 * spliced mdast is still exactly a full parse's. What is stale is the hast
 * of the frozen blocks that cite a changed label: their `href`/`src`/`title`
 * were rendered from the old values. The tail was parsed with the current
 * definitions already. This module re-renders just those blocks: their
 * frozen mdast nodes, together with the current first definition of every
 * label they cite, go through remark-rehype and the rehype chain in one run
 * (no re-parse, no remark transforms — the frozen nodes are already
 * post-transform). Every other node keeps its identity.
 *
 * A block rendered alone is not trusted as is: raw html is re-parsed by
 * parse5 over the whole document, which can carry an unclosed element from
 * one block into the next, and footnote numbers follow the document's
 * reference order. So the fresh rendering is WITNESSED against the block's
 * rendering in the previous frame (`witness`): they must agree everywhere
 * except at the changed references (which take the new properties) and at
 * footnote references (which keep the document's numbering — the mdast
 * fixes it and the frame did not change it). Agreement shows the block did
 * not depend on its surroundings; the result is the old block with only the
 * references repointed.
 *
 * Returns null — the caller parses in full — whenever that cannot be shown:
 *  - a definition appeared or vanished (the mdast itself may differ);
 *  - an affected block holds a footnote definition or a definition (the
 *    footer renders the former; the latter is what changed);
 *  - the witness fails: a node differs, or lies outside the block's source
 *    range;
 *  - with raw html in the document up to the last affected block, another
 *    frozen block holds an element positioned at a changed reference, or an
 *    `<a>` with no position (parse5 reopened a copy of the link there, with
 *    the old url);
 *  - a top-level child has no position, or the output is not exactly one
 *    element per block at the block's position.
 *
 * Contract this adds for the rehype chain: a block's rendering may depend
 * on the rest of the document only through raw html and footnote numbering,
 * both witnessed above. The engine's own chain satisfies it; the adapters
 * accept no other rehype plugins.
 *
 * @module components/incrementalParse/referenceRepair
 */

import type { Element, Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Definition, Root as MdastRoot, RootContent as MdastContent } from 'mdast';
import type { Node as UnistNode } from 'unist';

import isEqual from 'lodash-es/isEqual';

import { isFootnoteSection } from '../hastPredicates';
import { createFile, createProcessor } from '../markdown/processor';
import type { PipelineOptions } from '../markdown';
import type { DefinitionTable } from './referenceSignature';

/** Parents whose children are phrasing content: no definition below them
 *  (the same rule as referenceSignature.ts). */
const PHRASING_PARENTS = new Set(['paragraph', 'heading', 'table']);

/** Node types whose rendering lives outside the block (the footer) or that
 *  hold definitions themselves: an affected block holding one is refused. */
const BLOCK_BLOCKERS = new Set(['footnoteDefinition', 'definition']);
const HTML = new Set(['html']);

type WithChildren = UnistNode & { children?: UnistNode[] };

export interface ReferenceRepairInput {
  /** The spliced trees; `mdast.children[0, prefixCount)` is the frozen prefix. */
  mdast: MdastRoot;
  hast: HastRoot;
  prefixCount: number;
  previous: DefinitionTable;
  current: DefinitionTable;
  /** The parse input (`content + phantomSuffix`), for plugins that read `file.value`. */
  source: string;
  pipeline: Pick<PipelineOptions, 'rehypePlugins' | 'remarkRehypeOptions'>;
}

/** The labels (link identifiers) whose first definition's url or title
 *  changed, or null when a definition appeared or vanished. */
export function changedLinkLabels(previous: DefinitionTable, current: DefinitionTable): Set<string> | null {
  if (previous.size !== current.size) return null;
  const changed = new Set<string>();
  for (const [key, value] of current) {
    const before = previous.get(key);
    if (before === undefined) return null;
    if (before === value) continue;
    // Footnote entries hold existence only; a value change cannot happen.
    if (key[0] !== 'L') return null;
    changed.add(key.slice(1));
  }
  return changed;
}

function isReference(node: UnistNode): node is UnistNode & { identifier: string } {
  return node.type === 'linkReference' || node.type === 'imageReference';
}

function cites(node: UnistNode, labels: ReadonlySet<string>): boolean {
  if (isReference(node) && labels.has(node.identifier)) return true;
  const children = (node as WithChildren).children;
  return children !== undefined && children.some((child) => cites(child, labels));
}

function contains(node: UnistNode, types: ReadonlySet<string>): boolean {
  if (types.has(node.type)) return true;
  const children = (node as WithChildren).children;
  return children !== undefined && children.some((child) => contains(child, types));
}

function citedLabels(node: UnistNode, out: Set<string>): Set<string> {
  if (isReference(node)) out.add(node.identifier);
  const children = (node as WithChildren).children;
  if (children) for (const child of children) citedLabels(child, out);
  return out;
}

/** `start:end` source span of a node, or null without offsets. */
function spanOf(node: UnistNode): string | null {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? null : `${start}:${end}`;
}

/** Spans of the block's footnote references and of its references to a
 *  changed label. */
function referenceSpans(block: UnistNode, changed: ReadonlySet<string>) {
  const footnotes = new Set<string>();
  const references = new Set<string>();
  const visit = (node: UnistNode): void => {
    const span = spanOf(node);
    if (span !== null) {
      if (node.type === 'footnoteReference') footnotes.add(span);
      else if (isReference(node) && changed.has(node.identifier)) references.add(span);
    }
    const children = (node as WithChildren).children;
    if (children) for (const child of children) visit(child);
  };
  visit(block);
  return { footnotes, references };
}

interface Witness {
  /** The block's source range: every positioned node of its output lies in it. */
  start: number;
  end: number;
  footnotes: ReadonlySet<string>;
  references: ReadonlySet<string>;
  /** The changed labels, for coordinated placeholders (no position). */
  changed: ReadonlySet<string>;
}

const PLACEHOLDERS = new Set(['cross-chunk-link', 'cross-chunk-image']);

/**
 * Merge `fresh` (the block rendered alone with the current definitions) into
 * `old` (its rendering inside the previous frame's document), or null when
 * they differ anywhere but where the frame changed:
 *  - an element at a changed reference's span, or a coordinated
 *    placeholder for a changed label, takes `fresh`'s properties (the new
 *    url/title); its children are compared like any other;
 *  - a footnote reference keeps `old`'s subtree: its number and ids follow
 *    the document's reference order, which the mdast fixes and the frame
 *    did not change, and which a render of the block alone cannot know;
 *  - everything else must be equal, positions included, and lie inside the
 *    block's source range. (Equality alone already shows a leak from
 *    outside the batch; the range check also refuses one the batch would
 *    reproduce from an earlier affected block. No stream reaches that — the
 *    scanner does not freeze past unclosed html — so it is a precaution.)
 * Equality is the witness that the block renders independently of its
 * surroundings: anything parse5 carried in from earlier raw html shows up in
 * `old` as nodes positioned outside the block, or as structure `fresh` lacks.
 * Unchanged subtrees keep their identity.
 */
function witness(fresh: HastContent, old: HastContent, w: Witness): HastContent | null {
  if (fresh.type !== old.type) return null;
  const span = spanOf(old);
  if (span !== spanOf(fresh)) return null;
  if (old.position !== undefined) {
    const start = old.position.start.offset!;
    if (start < w.start || old.position.end.offset! > w.end) return null;
  }
  if (old.type !== 'element') {
    if (fresh.type === 'element' || !isEqual(fresh, old)) return null;
    return old;
  }
  const element = fresh as typeof old;
  if (element.tagName !== old.tagName) return null;
  // Footnote reference: the standalone `<sup>` carries the reference's span,
  // the coordinated `<footnote-sup>` placeholder no position. Only the sup
  // itself is exempt: a paragraph that is nothing but `[^a]` shares its span
  // and must still be compared. A positioned `<footnote-sup>` is authored
  // raw html (a chain without the provenance check keeps it): compared.
  if (
    (span !== null && w.footnotes.has(span) && old.tagName === 'sup') ||
    (old.tagName === 'footnote-sup' && old.position === undefined)
  )
    return old;
  const repointed =
    (span !== null && w.references.has(span) && (old.tagName === 'a' || old.tagName === 'img')) ||
    (PLACEHOLDERS.has(old.tagName) && w.changed.has(String(old.properties.identifier)));
  if (!repointed && !isEqual(element.properties, old.properties)) return null;
  // At a reference's span but no longer an `<a>`/`<img>`: a plugin rewrote
  // the link, and may have moved its url into `data` (an `<a>` turned into a
  // `<span>` holding `data.target`), where neither tag nor properties show
  // the change. The render's url stash aside, its data must match.
  if (!repointed && span !== null && w.references.has(span) && !isEqual(dataOf(element), dataOf(old))) return null;
  if (element.children.length !== old.children.length) return null;
  let children: typeof old.children | null = null;
  for (let i = 0; i < old.children.length; i++) {
    const merged = witness(element.children[i], old.children[i], w);
    if (merged === null) return null;
    if (merged !== old.children[i]) (children ??= old.children.slice())[i] = merged as (typeof old.children)[number];
  }
  if (!repointed && children === null) return old;
  const merged: Element = { ...old, children: children ?? old.children };
  if (repointed) {
    // A repointed link is the fresh element: its properties, and whatever a
    // plugin derived from them into `data`.
    merged.properties = element.properties;
    if (element.data === undefined) delete merged.data;
    else merged.data = element.data;
  }
  return merged;
}

/** An element's `data` without the renderer's url stash. */
function dataOf(node: Element): unknown {
  if (node.data === undefined) return undefined;
  const { originalUrls: _stash, ...rest } = node.data as Record<string, unknown>;
  return Object.keys(rest).length > 0 ? rest : undefined;
}

/** Whether `node` holds what parse5 leaves of an `<a>` it carried out of
 *  its block: a copy positioned at one of `starts`, or an `<a>` with no
 *  position at all (the adoption agency's clones carry none). */
function holdsCarriedLink(node: HastContent, starts: ReadonlySet<number>): boolean {
  if (node.type !== 'element') return false;
  const start = node.position?.start.offset;
  if (start === undefined ? node.tagName === 'a' : starts.has(start)) return true;
  return node.children.some((child) => holdsCarriedLink(child, starts));
}

/** First definition node per identifier, in document order — the nodes
 *  mdast-util-to-hast would resolve against on a full parse. */
function firstDefinitions(mdast: MdastRoot): Map<string, Definition> {
  const first = new Map<string, Definition>();
  const visit = (node: UnistNode): void => {
    if (node.type === 'definition') {
      const def = node as Definition;
      if (!first.has(def.identifier)) first.set(def.identifier, def);
      return;
    }
    if (PHRASING_PARENTS.has(node.type)) return;
    const children = (node as WithChildren).children;
    if (children) for (const child of children) visit(child);
  };
  visit(mdast);
  return first;
}

const sameSpan = (a: UnistNode, b: UnistNode): boolean =>
  a.position?.start.offset !== undefined &&
  a.position.start.offset === b.position?.start.offset &&
  a.position.end.offset === b.position?.end.offset;

/** The spliced hast with the affected frozen blocks re-rendered, or null
 *  when the frame must be parsed in full (module docs). */
export function repairReferenceValues(input: ReferenceRepairInput): HastRoot | null {
  const changed = changedLinkLabels(input.previous, input.current);
  if (changed === null) return null;
  const children = input.mdast.children;
  if (children.some((child) => child.position?.start.offset === undefined)) return null;

  const affected: number[] = [];
  for (let i = 0; i < input.prefixCount; i++) if (cites(children[i], changed)) affected.push(i);
  // The signature changed but no frozen block cites the changed labels:
  // the tail already rendered them with the current values.
  if (affected.length === 0) return input.hast;
  for (const i of affected) if (contains(children[i], BLOCK_BLOCKERS)) return null;
  const last = affected[affected.length - 1];
  let html = false;
  for (let i = 0; i <= last && !html; i++) html = contains(children[i], HTML);

  // One run for all affected blocks: the run's fixed costs (rehype-raw maps
  // positions over the whole source) are paid once per frame, not per
  // block. Each output element is matched to its own block and witnessed
  // against the block's previous rendering below.
  const definitions = firstDefinitions(input.mdast);
  const labels = new Set<string>();
  for (const i of affected) citedLabels(children[i], labels);
  const defs: MdastContent[] = [];
  for (const label of labels) {
    const def = definitions.get(label);
    // Every reference node was resolved by some definition in the tree.
    if (def === undefined) return null;
    defs.push(def);
  }
  const blocks = affected.map((i) => children[i]);
  // Only the to-hast half: callers hand in their full option set, whose
  // remark plugins already ran on these nodes and must not run on them again
  // (retained nodes are never mutated, and a transform need not be
  // idempotent).
  const processor = createProcessor({
    rehypePlugins: input.pipeline.rehypePlugins,
    remarkRehypeOptions: input.pipeline.remarkRehypeOptions,
  });
  const rendered = processor.runSync(
    { type: 'root', children: [...defs, ...blocks] },
    createFile({ children: input.source })
  ) as HastRoot;
  // Without their definitions in the run, footnote references leave at most
  // an empty footer behind; the blocks' own sups are kept from the document.
  const output = rendered.children.filter(
    (node) =>
      !(node.type === 'text' && node.value.trim() === '') && !(node.type === 'element' && isFootnoteSection(node))
  );
  if (output.length !== blocks.length) return null;

  // Top-level elements of the spliced hast by start offset; a start shared
  // by two elements is ambiguous and refused.
  const at = new Map<number, number>();
  input.hast.children.forEach((node, h) => {
    const start = node.type === 'element' ? node.position?.start.offset : undefined;
    if (start !== undefined) at.set(start, at.has(start) ? -1 : h);
  });
  const hastChildren = input.hast.children.slice();
  const replaced = new Set<number>();
  const repointedStarts = new Set<number>();
  for (let k = 0; k < blocks.length; k++) {
    const block = blocks[k];
    const h = at.get(block.position!.start.offset!) ?? -1;
    if (h === -1) return null;
    const { footnotes, references } = referenceSpans(block, changed);
    const merged = witness(output[k] as HastContent, hastChildren[h], {
      start: block.position!.start.offset!,
      end: block.position!.end.offset!,
      footnotes,
      references,
      changed,
    });
    if (merged === null || merged.type !== 'element' || !sameSpan(merged, block)) return null;
    hastChildren[h] = merged;
    replaced.add(h);
    for (const span of references) repointedStarts.add(Number(span.slice(0, span.indexOf(':'))));
  }
  // parse5 can also carry an element OUT of a block: a raw end tag inside a
  // link's text leaves the `<a>` open in its list of formatting elements,
  // and later text reopens a copy of it, old url and all — positioned at
  // the original, or (from the adoption agency) at nothing. Only raw html
  // makes that possible; with some up to the last affected block, no other
  // block of the frozen prefix may hold one. The tail was parsed this frame
  // on its own, and the footer's backrefs are position-less by design.
  if (html) {
    const prefixEnd = children[input.prefixCount - 1].position!.end.offset!;
    for (let h = 0; h < hastChildren.length; h++) {
      const node = hastChildren[h];
      if (replaced.has(h) || node.type !== 'element' || isFootnoteSection(node)) continue;
      const start = node.position?.start.offset;
      if (start !== undefined && start >= prefixEnd) continue;
      if (holdsCarriedLink(node, repointedStarts)) return null;
    }
  }
  const hast: HastRoot = { type: 'root', children: hastChildren };
  if (input.hast.position) hast.position = input.hast.position;
  if (input.hast.data !== undefined) hast.data = input.hast.data;
  return hast;
}
