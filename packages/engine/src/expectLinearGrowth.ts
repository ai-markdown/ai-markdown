import { expect } from 'vitest';

/** Test helper for scans that used to restart at every candidate. Compare
 * 4x input on the same worker. A quadratic scan tends to 16x. Warm up first,
 * alternate order and compare medians so one scheduler pause cannot fail CI.
 * Ignore ratios below the resolution of a useful small-input measurement. */
export function expectLinearGrowth(label: string, small: string, large: string, scan: (doc: string) => unknown) {
  const measure = (doc: string) => {
    const start = performance.now();
    scan(doc);
    return performance.now() - start;
  };
  scan(small);
  const baseline: number[] = [];
  const expanded: number[] = [];
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) baseline.push(measure(small));
    expanded.push(measure(large));
    if (i % 2 !== 0) baseline.push(measure(small));
  }
  const median = (values: number[]) => values.sort((a, b) => a - b)[2];
  const a = median(baseline);
  const b = median(expanded);
  expect(b, label + ': median ' + a.toFixed(2) + ' → ' + b.toFixed(2) + ' ms at 4x size').toBeLessThan(
    9 * Math.max(1, a)
  );
}
