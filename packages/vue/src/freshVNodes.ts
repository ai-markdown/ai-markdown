import { cloneVNode, isVNode, type VNodeChild } from 'vue';

function fresh(child: VNodeChild): VNodeChild {
  if (Array.isArray(child)) return child.map(fresh);
  if (!isVNode(child)) return child;
  const copy = cloneVNode(child);
  if (Array.isArray(child.children)) {
    copy.children = child.children.map((item) => fresh(item as VNodeChild)) as never;
    // The compiler's shortcut list still names the originals, which are never
    // mounted. Without it Vue compares the children themselves.
    Object.assign(copy, { dynamicChildren: null });
  }
  return copy;
}

/** Copies of children drawn once, for a component that may draw them any
 * number of times, or twice at once.
 *
 * Mounting writes to a VNode: its element, its instance, whether KeepAlive
 * holds it. Vue's own copies carry those over. In a hydrated app, for one, Vue
 * takes a component VNode with an element for server markup and leaves its
 * content out of the page. So the originals are never mounted. */
export const freshVNodes = (children: readonly VNodeChild[]): VNodeChild[] => children.map(fresh);
