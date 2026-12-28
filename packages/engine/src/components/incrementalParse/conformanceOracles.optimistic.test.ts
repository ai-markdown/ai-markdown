import { afterAll, afterEach, expect, test, vi } from 'vitest';

import * as incremental from './advanceIncrementalParse';
import { computeFreezeBoundary } from './computeFreezeBoundary';
import { engineProbe } from './conformanceOracles';
import * as repair from './referenceRepair';
import { CATALOG, scannerProfile } from './testPluginCatalog';

// The catalog selects the reference mode at import time.
vi.hoisted(() => {
  vi.stubEnv('INCREMENTAL_REFERENCES', 'optimistic');
});
afterAll(() => vi.unstubAllEnvs());
afterEach(() => vi.restoreAllMocks());

const link = 'See [id]\n\nNext\n\n';

// The conservative sweep has no frozen prefix here. A late definition can
// legitimately change the prefix, so compare the engine with full parses
// without extending the raw snapshot gate to these boundaries.
test.each([
  ['plain append splices', link, 8, 'probe tail text\n', true, false],
  ['late link definition falls back', link, 8, '[id]: /probe\n', false, true],
  ['late footnote definition falls back', 'See [^id]\n\nNext\n\n', 8, '[^id]: probe body\n', false, true],
  ['URL continuation repairs the link', 'See [id]\n\n[id]: /a', 9, '===\n', true, true],
])('optimistic engine probe — %s', (_, doc, cut, tail, usedIncremental, definitionsChanged) => {
  const config = CATALOG[0];
  expect(computeFreezeBoundary(doc, scannerProfile(config)).boundary).toBe(0);

  const advance = vi.spyOn(incremental, 'advanceIncrementalParse');
  const repairValues = vi.spyOn(repair, 'repairReferenceValues');
  expect(engineProbe(doc, tail, config)).toEqual({ disagreement: null, usedIncremental, definitionsChanged });
  expect(advance.mock.calls.map(([, content]) => content)).toEqual([doc.slice(0, cut), doc, doc + tail]);
  // Starting over on a late definition would also give a correct full parse.
  const [first, base, last] = advance.mock.results;
  expect(advance.mock.calls[1][0]).toBe(first.value.nextState);
  expect(advance.mock.calls[2][0]).toBe(base.value.nextState);
  expect(base.value.nextState.stableBoundary).toBeGreaterThan(0);
  expect(last.value.usedIncremental).toBe(usedIncremental);
  if (definitionsChanged && usedIncremental) expect(repairValues.mock.results.at(-1)?.value).toBe(last.value.hast);
});
