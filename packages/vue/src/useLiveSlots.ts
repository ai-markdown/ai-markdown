import { getCurrentInstance, onBeforeUpdate, shallowReactive, type Slot, type Slots } from 'vue';

/** The caller's slots as reactive values, one per name.
 *
 * Vue's own slots object is not reactive: it changes in place and the owner is
 * simply rendered again. Blocks convert in their own components, so each needs
 * to know when a slot it uses was replaced.
 *
 * A compiled template marks the slots it never needs to replace with `_: 1`.
 * It can still pass new wrappers for them, as inside another component's slot.
 * Only a hot reload changes them, and that changes the template's `render`. A
 * hand-written `h()` call passes new slots on every render, unless the caller
 * keeps the function or marks the slots `$stable`.
 */
export function useLiveSlots(slots: Slots): Slots {
  const instance = getCurrentInstance()!;
  const live = shallowReactive<Record<string, Slot | undefined>>({});
  const seen = new Map<string, { slot: Slot | undefined; source: unknown }>();
  let template: unknown;
  const sync = () => {
    // Vue wraps a hand-written slot again on every render. The function the
    // caller passed tells whether it was replaced.
    const sources = (instance.vnode.children ?? {}) as Record<string, unknown> & {
      $stable?: boolean;
      _?: number;
    };
    const { ctx } = instance.vnode as unknown as { ctx: { render: unknown } | null };
    const stable = sources.$stable || (sources._ === 1 && ctx?.render === template);
    template = ctx?.render;
    for (const name of seen.keys()) {
      if (slots[name]) continue;
      seen.delete(name);
      delete live[name];
    }
    for (const name of Object.keys(slots)) {
      const slot = slots[name];
      const previous = seen.get(name);
      seen.set(name, { slot, source: sources[name] });
      if (previous && (stable || previous.slot === slot || previous.source === sources[name])) continue;
      live[name] = slot;
    }
  };
  sync();
  onBeforeUpdate(sync);
  return live;
}
