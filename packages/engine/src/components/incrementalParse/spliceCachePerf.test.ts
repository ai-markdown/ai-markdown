/**
 * Per-frame fixed cost of a splice must not grow with the number of frozen
 * blocks. Before the splice cache (2026-09-15) every splice frame re-walked
 * the whole frozen prefix — prefix cut, hast attribution, html-value
 * guards, alignment loop, newline count, injection-plan ordering scan —
 * and appending one token to a 64,000-paragraph document cost 28.8 ms
 * (node 24, 1,000 paragraphs: 1.2 ms; 8,000: 2.0 ms) while the tail parse
 * itself took under 0.5 ms. With the cache the same frame measured 4.6 ms
 * (1,000: 0.54 ms; 8,000: 0.67 ms), the remainder being the array copies
 * that build the fresh roots and the append check on a 1.4 MB string.
 *
 * Compare each append with an identical replay that drops just the splice
 * cache. The original measurements give a ratio of 0.16. A median below
 * half the uncached cost leaves room for noise on slower workers while
 * catching a return to a prefix-wide walk.
 */
import { expect, test } from 'vitest';

import { advanceIncrementalParse } from './advanceIncrementalParse';
import { buildAdvanceOptions, CATALOG } from './testPluginCatalog';

const BLOCKS = 64_000;
const FRAMES = 9;

test('appending a token to a 64,000-block document benefits from the prefix cache', () => {
  let doc = '';
  for (let i = 0; i < BLOCKS; i++) doc += `para ${i} text here.\n\n`;
  doc += 'tail paragraph';
  const options = buildAdvanceOptions(CATALOG[0]);
  let state = advanceIncrementalParse(null, doc, options).nextState;
  // First append pays the one-time plan walk and builds the cache.
  doc += ' warm';
  state = advanceIncrementalParse(state, doc, options).nextState;

  const ratios: number[] = [];
  for (let k = 0; k < FRAMES; k++) {
    doc += ' word' + k;
    const measure = (previous: typeof state) => {
      const start = performance.now();
      const result = advanceIncrementalParse(previous, doc, options);
      const elapsed = performance.now() - start;
      expect(result.usedIncremental).toBe(true);
      return { elapsed, next: result.nextState };
    };
    const control = { ...state, spliceCache: null };
    const [cached, uncached] =
      k % 2 ? [measure(state), measure(control)] : [measure(control), measure(state)].reverse();
    ratios.push(cached.elapsed / uncached.elapsed);
    state = cached.next;
  }
  ratios.sort((a, b) => a - b);
  expect(ratios[FRAMES >> 1], 'median cached / uncached splice time').toBeLessThan(0.5);
}, 120_000);
