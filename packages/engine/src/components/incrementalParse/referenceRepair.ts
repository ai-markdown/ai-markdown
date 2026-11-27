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
 * post-transform), and each resulting element replaces its block's element
 * in the spliced hast. Every other node keeps its identity.
 *
 * Returns null — the caller parses in full — whenever the block's hast
 * could depend on more than the block and its definitions:
 *  - a definition appeared or vanished (the mdast itself may differ);
 *  - an affected block holds a footnote reference or definition (numbering
 *    and backrefs depend on the whole document), a definition, or raw html;
 *  - raw html sits anywhere in the document up to the last affected block:
 *    hast-util-raw re-parses the whole tree with parse5, which carries an
 *    unclosed formatting element (`<a href>`, `<b>`) into later blocks;
 *  - a top-level child has no position, or the re-rendered output is not
 *    exactly one element at the block's position, or the spliced hast does
 *    not hold exactly one element there.
 *
 * Contract this adds for the rehype chain: every top-level block renders
 * independently of its siblings (the tail splice needs only the tail to be
 * independent of the prefix). The engine's own chain satisfies it; the
 * adapters accept no other rehype plugins.
 *
 * @module components/incrementalParse/referenceRepair
 */

import type { Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Definition, Root as MdastRoot, RootContent as MdastContent } from 'mdast';
import type { Node as UnistNode } from 'unist';

import { createFile, createProcessor } from '../markdown/processor';
import type { PipelineOptions } from '../markdown';
import type { DefinitionTable } from './referenceSignature';

/** Parents whose children are phrasing content: no definition below them
 *  (the same rule as referenceSignature.ts). */
const PHRASING_PARENTS = new Set(['paragraph', 'heading', 'table']);

/** Node types that make a block's hast depend on more than the block. */
const BLOCK_BLOCKERS = new Set(['footnoteReference', 'footnoteDefinition', 'definition', 'html']);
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
  for (let i = 0; i < last; i++) if (contains(children[i], HTML)) return null;

  // One run for all affected blocks: the run's fixed costs (rehype-raw maps
  // positions over the whole source) are paid once per frame, not per
  // block. mdast-util-to-hast renders sibling nodes independently, and the
  // blocks hold no raw html for parse5 to carry across them; each output
  // element is still matched to its own block below.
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
  const processor = createProcessor({ remarkPlugins: [], ...input.pipeline });
  const rendered = processor.runSync(
    { type: 'root', children: [...defs, ...blocks] },
    createFile({ children: input.source })
  ) as HastRoot;
  const output = rendered.children.filter((node) => !(node.type === 'text' && node.value.trim() === ''));
  if (output.length !== blocks.length) return null;

  // Top-level elements of the spliced hast by start offset; a start shared
  // by two elements is ambiguous and refused.
  const at = new Map<number, number>();
  input.hast.children.forEach((node, h) => {
    const start = node.type === 'element' ? node.position?.start.offset : undefined;
    if (start !== undefined) at.set(start, at.has(start) ? -1 : h);
  });
  const hastChildren = input.hast.children.slice();
  for (let k = 0; k < blocks.length; k++) {
    const block = blocks[k];
    const element = output[k];
    if (element.type !== 'element' || !sameSpan(element, block)) return null;
    const h = at.get(block.position!.start.offset!) ?? -1;
    if (h === -1 || !sameSpan(hastChildren[h], block)) return null;
    hastChildren[h] = element as HastContent;
  }
  const hast: HastRoot = { type: 'root', children: hastChildren };
  if (input.hast.position) hast.position = input.hast.position;
  if (input.hast.data !== undefined) hast.data = input.hast.data;
  return hast;
}
