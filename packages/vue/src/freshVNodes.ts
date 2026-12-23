import { cloneVNode, h, isVNode, type ComponentInternalInstance, type VNode, type VNodeChild } from 'vue';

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

/** Only a component inside one that is hydrating has server markup to take.
 * Anywhere else, its element is left over from an earlier mount. */
function forgetElement({ parent, vnode }: ComponentInternalInstance): void {
  if (!parent || parent.isMounted || !parent.vnode.el) vnode.el = null;
}

/** Draws a copy of one VNode. */
const Copy = ({ vnode }: { vnode: VNode }) => cloneVNode(vnode);
Copy.props = ['vnode'];

/** Lets a slot pass its children on to a component that hides and shows them.
 *
 * The slot function owns these VNodes, so they can't be copied for each
 * drawing. Vue calls `ce` for every instance it creates from a VNode or its
 * copies, before it decides whether to hydrate. An async component hands its
 * `ce` to the component it loads, so another one carries it instead. */
export function remountable(children: unknown[]): void {
  children.forEach((child, index) => {
    if (Array.isArray(child)) remountable(child);
    else if (isVNode(child)) {
      if (Array.isArray(child.children)) remountable(child.children);
      if (typeof child.type === 'string') return;
      const drawn = (child.type as { __asyncLoader?: unknown }).__asyncLoader
        ? h(Copy, { key: child.key!, vnode: child })
        : child;
      children[index] = Object.assign(drawn, { ce: forgetElement });
    }
  });
}
