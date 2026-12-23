/**
 * The tree walk behind the engine's and the adapters' own passes.
 *
 * Same order and results as `unist-util-visit` in preorder, for the forms
 * these passes use. That package creates a function, names it with
 * `Object.defineProperty` and copies the ancestor list for every node, which
 * took a sixth of a first render: a document is walked about ten times.
 *
 * @module components/visitTree
 */
import type { Nodes as HastNodes } from 'hast';
import type { Nodes as MdastNodes } from 'mdast';

/** Do not walk the node's children. */
export const SKIP = 'skip';
/** Stop the whole walk. */
export const EXIT = false;

/**
 * What to do after a node. An index continues at that sibling, after the
 * node's children unless they are skipped too.
 */
export type VisitResult = typeof SKIP | typeof EXIT | number | [typeof SKIP, number] | undefined | void;

type NodesOf<Tree> = [Tree] extends [HastNodes] ? HastNodes : MdastNodes;
type ParentOf<Nodes, Child> = Nodes extends { children: (infer Content)[] }
  ? Child extends Content
    ? Nodes
    : never
  : never;

export type TreeVisitor<Nodes, Node = Nodes> = (
  node: Node,
  index: number | undefined,
  parent: ParentOf<Nodes, Node> | undefined
) => VisitResult;

type AnyNode = { type: string; children?: AnyNode[] };
type AnyVisitor = (node: AnyNode, index: number | undefined, parent: AnyNode | undefined) => VisitResult;

/** Visit `tree` and everything in it, or only the nodes of one type. */
export function visitTree<Tree extends HastNodes | MdastNodes>(tree: Tree, visitor: TreeVisitor<NodesOf<Tree>>): void;
export function visitTree<Tree extends HastNodes | MdastNodes, Type extends NodesOf<Tree>['type']>(
  tree: Tree,
  type: Type,
  visitor: TreeVisitor<NodesOf<Tree>, Extract<NodesOf<Tree>, { type: Type }>>
): void;
export function visitTree(tree: unknown, typeOrVisitor: unknown, maybeVisitor?: unknown): void {
  const type = maybeVisitor ? (typeOrVisitor as string) : undefined;
  walk(tree as AnyNode, undefined, undefined, type, (maybeVisitor ?? typeOrVisitor) as AnyVisitor);
}

/** Returns `EXIT`, the index to continue at, or nothing for the next sibling. */
function walk(
  node: AnyNode,
  index: number | undefined,
  parent: AnyNode | undefined,
  type: string | undefined,
  visitor: AnyVisitor
): typeof EXIT | number | undefined {
  const result = type === undefined || node.type === type ? visitor(node, index, parent) : undefined;
  if (result === EXIT) return EXIT;
  const skip = result === SKIP || Array.isArray(result);
  if (!skip && node.children) {
    // Read again on every step: a visitor can change or replace the list.
    for (let i = 0; i > -1 && i < node.children.length;) {
      const next = walk(node.children[i], i, node, type, visitor);
      if (next === EXIT) return EXIT;
      i = next ?? i + 1;
    }
  }
  if (Array.isArray(result)) return result[1];
  return typeof result === 'number' ? result : undefined;
}
