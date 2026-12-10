/** Structural equality for prop values that are data, not behaviour: arrays,
 * plain objects, primitives and RegExp (the sanitize schema holds className
 * patterns). Functions and any other object kind (Set, Map, Date, class
 * instances) compare by identity only. Engine plugins are frozen module
 * singletons, so an equal plugin list short-circuits per element. */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return a instanceof RegExp && b instanceof RegExp && a.source === b.source && a.flags === b.flags;
  }
  const proto = Object.getPrototypeOf(a);
  if (proto !== Object.getPrototypeOf(b) || (proto !== null && proto !== Object.prototype)) return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  const other = b as Record<string, unknown>;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(other, key)) return false;
    if (!deepEqual((a as Record<string, unknown>)[key], other[key])) return false;
  }
  return true;
}

/** Component options can be recursive. Compare only the overrides selected for each tag. */
export function sameEntries(a: Readonly<Record<string, unknown>> | null | undefined, b: typeof a): boolean {
  if (!a || !b || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && a[key] === b[key]);
}

/** Each prop keeps its own comparison policy and warning window for one renderer. */
export function createPropStabilizer<T>(name: string, equal?: (a: T, b: T) => boolean) {
  let previous: T;
  let previousSource: unknown;
  let stable: T;
  let seeded = false;
  let flips = 0;
  let lastFlip = -Infinity;
  let lastWarning = -Infinity;
  return (next: T, source: unknown = next): T => {
    if (seeded && previous === next && previousSource === source) return stable;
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
    previous = next;
    previousSource = source;
    seeded = true;
    return stable;
  };
}
