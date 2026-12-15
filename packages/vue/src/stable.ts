import isEqual from 'lodash-es/isEqual';
import { computed, isProxy, toValue, unref, type ComputedRef, type MaybeRef, type MaybeRefOrGetter } from 'vue';

export { isEqual as deepEqual };

/** Component options can be recursive. Compare only the overrides selected for each tag. */
export function sameEntries(a: Readonly<Record<string, unknown>> | null | undefined, b: typeof a): boolean {
  if (!a || !b || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}

/** Each prop keeps its own comparison policy and warning window for one renderer. */
export function createPropStabilizer<T>(name: string, equal?: (a: T, b: T) => boolean) {
  let previousSource: unknown;
  let stable: T;
  let seeded = false;
  let flips = 0;
  let lastFlip = -Infinity;
  let lastWarning = -Infinity;
  return (next: T, source: unknown = next): T => {
    // Compare with the selected value. After a restore, the current input
    // may have changed through a nested reactive field without changing identity.
    const restored = seeded && stable !== next && equal?.(stable, next);
    if (process.env.NODE_ENV !== 'production' && seeded && source !== previousSource && (!equal || restored)) {
      const now = Date.now();
      if (now - lastFlip > 10_000) flips = 0;
      lastFlip = now;
      if (++flips >= 3 && now - lastWarning >= 5000) {
        lastWarning = now;
        const change = equal
          ? 'is re-created on every render with equal contents'
          : 'reference is changing on every render';
        console.warn(
          `[AIMarkdown] \`${name}\` ${change}. Define it at module scope or keep a stable reference in setup.`
        );
      }
    }
    if (!restored) stable = next;
    previousSource = source;
    seeded = true;
    return stable;
  };
}

/** Per-field reference policies for wrapper components. */
export enum AIMarkdownStabilityPolicy {
  /** Reuse the last equal value. Frequent restorations warn in development. */
  DEEP_EQUAL = 'DEEP_EQUAL',
  /** Forward the value. Frequent reference changes warn in development. */
  WARN_ONLY = 'WARN_ONLY',
  /** Forward opaque values without comparing or warning. */
  PASS_THROUGH = 'PASS_THROUGH',
}

/** Every field, including an optional one, must have an explicit policy. */
export type AIMarkdownStabilityTable<T extends object> = Required<Record<keyof T, AIMarkdownStabilityPolicy>>;

// Vue 3.5.0 doesn't pass the previous result into a computed getter.
// Keep it per invocation, outside the reactive graph, across all supported peers.
function computedWithPrevious<T>(read: (previous: T | undefined) => T): ComputedRef<T> {
  let previous: T | undefined;
  return computed(() => {
    previous = read(previous);
    return previous;
  });
}

/**
 * Keep the previous reference for structurally equal values.
 *
 * **Why**: a computed that returns a fresh options object can wake every consumer.
 * **Recommended pattern**: pass a ref or computed and replace its data immutably.
 * **Footguns**: a function is itself a value. Wrap a getter in computed to derive an input.
 */
export function useStableValue<T>(value: MaybeRef<T>): ComputedRef<T> {
  return computedWithPrevious<T>((previous) => {
    const next = unref(value);
    return previous !== undefined && isEqual(previous, next) ? previous : next;
  });
}

/**
 * Stabilize a wrapper's inputs with a fixed policy per field.
 *
 * **Why**: consumers can reuse the entire record while all its selected fields are stable.
 * **Recommended pattern**: declare the table at module scope and pass a getter, ref or reactive record.
 * **Footguns**: the table fixes the set of keys for the lifetime of the call. Replace nested data
 * rather than mutating an already selected object.
 */
export function useStableRecord<T extends object>(
  record: MaybeRefOrGetter<T>,
  table: AIMarkdownStabilityTable<T>
): ComputedRef<T> {
  const rows = (Object.keys(table) as (keyof T)[]).map((key) => {
    const policy = table[key];
    const select =
      policy === AIMarkdownStabilityPolicy.PASS_THROUGH
        ? undefined
        : createPropStabilizer<T[keyof T]>(
            String(key),
            policy === AIMarkdownStabilityPolicy.DEEP_EQUAL ? isEqual : undefined
          );
    return { key, select };
  });
  return computedWithPrevious<T>((previous) => {
    const source = toValue(record);
    // A reactive record can change in place. Keep a shallow snapshot of its
    // selected fields so a mutation cannot change our previous result.
    const next = {} as T;
    let changed = false;
    for (const { key, select } of rows) {
      const value = source[key];
      next[key] = select ? select(value) : value;
      if (previous && previous[key] !== next[key]) changed = true;
    }
    if (previous) return changed ? next : previous;
    // Plain records can keep their original identity. Accessors, like reactive
    // properties, can otherwise change what a previously returned record reads.
    const live = isProxy(source) || rows.some(({ key }) => Object.getOwnPropertyDescriptor(source, key)?.get);
    return live ? next : source;
  });
}
