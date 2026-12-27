import fc from 'fast-check';
import type { Element, ElementContent, Nodes, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { describe, expect, it } from 'vitest';
import { visitTree, type VisitResult } from './visitTree';

type Action = 'none' | 'skip' | 'exit' | 'stay' | 'unwrap' | 'remove' | 'jump' | 'empty';

const text = fc.constantFrom('a', 'b').map((value): ElementContent => ({ type: 'text', value }));
const { content } = fc.letrec<{ content: ElementContent }>((tie) => ({
  content: fc.oneof(
    { maxDepth: 4, withCrossShrink: true },
    text,
    fc
      .array(tie('content'), { maxLength: 4 })
      .map((children): Element => ({ type: 'element', tagName: 'p', properties: {}, children }))
  ),
}));
const root = fc.array(content, { maxLength: 5 }).map((children): Root => ({ type: 'root', children }));
const action = fc.oneof(
  { weight: 5, arbitrary: fc.constant<Action>('none') },
  { weight: 4, arbitrary: fc.constantFrom<Action>('skip', 'exit', 'stay', 'unwrap', 'remove', 'jump', 'empty') }
);

/** Applies the scripted actions, and records every call. */
function script(tree: Root, actions: Action[]) {
  const ids = new Map<unknown, number>();
  const id = (node: unknown) => {
    if (node === undefined) return undefined;
    if (!ids.has(node)) ids.set(node, ids.size);
    return ids.get(node);
  };
  const calls: unknown[] = [];
  const visitor = (node: Nodes, index: number | undefined, parent: Root | Element | undefined): VisitResult => {
    const next = calls.length < 200 ? (actions[calls.length] ?? 'none') : 'exit';
    calls.push([node.type, id(node), index, id(parent)]);
    if (next === 'exit') return false;
    if (next === 'skip') return 'skip';
    if (next === 'empty' && 'children' in node) node.children = [];
    if (!parent || index === undefined) return undefined;
    if (next === 'jump') return index + 2;
    if (next === 'stay') {
      parent.children[index] = { type: 'text', value: 'replaced' };
      return ['skip', index + 1];
    }
    if (next === 'remove') {
      parent.children.splice(index, 1);
      return index;
    }
    if (next === 'unwrap') {
      parent.children.splice(index, 1, ...('children' in node ? (node.children as ElementContent[]) : []));
      return ['skip', index];
    }
    return undefined;
  };
  return { tree, calls, visitor };
}

describe('visitTree', () => {
  it('makes the calls and leaves the tree that unist-util-visit does', () => {
    fc.assert(
      fc.property(root, fc.array(action, { maxLength: 40 }), fc.boolean(), (tree, actions, elements) => {
        const own = script(structuredClone(tree), actions);
        const reference = script(structuredClone(tree), actions);
        if (elements) {
          visitTree(own.tree, 'element', own.visitor);
          visit(reference.tree, 'element', reference.visitor);
        } else {
          visitTree(own.tree, own.visitor);
          visit(reference.tree, reference.visitor);
        }
        expect(own.calls).toEqual(reference.calls);
        expect(own.tree).toEqual(reference.tree);
      }),
      { numRuns: 3000 }
    );
  });
});
