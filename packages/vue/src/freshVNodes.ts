import { cloneVNode, isVNode, type VNodeChild } from 'vue';

function fresh(child: VNodeChild): VNodeChild {
  if (Array.isArray(child)) return child.map(fresh);
  if (!isVNode(child)) return child;
  const { children } = child;
  const next = Array.isArray(children) ? children.map((item) => fresh(item as VNodeChild)) : null;
  if (!child.el && !next?.some((item, i) => item !== (children as unknown[])[i])) return child;
  const copy = cloneVNode(child);
  copy.el = null;
  if (next) copy.children = next as typeof copy.children;
  return copy;
}

/** Children drawn once, for a component that may draw them any number of times.
 *
 * A VNode keeps the element of its first mount, and so do the copies Vue makes
 * of it. In a hydrated app Vue takes a component VNode with an element for
 * server markup: when the component around it hides and shows its slot, or
 * changes its element, the content would stay out of the page. */
export const freshVNodes = (children: readonly VNodeChild[]): VNodeChild[] => children.map(fresh);
