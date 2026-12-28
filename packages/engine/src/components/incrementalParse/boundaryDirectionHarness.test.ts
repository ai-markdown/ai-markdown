import type { Root } from 'hast';
import { expect, test } from 'vitest';
import { lateDefinitionFuture } from './boundaryDirectionHarness';
import { runFull } from './spliceArbiterHarness';
import { CATALOG } from './testPluginCatalog';

test('only missing labels need a future, with duplicates folded into one append', () => {
  expect(lateDefinitionFuture('See [a], [^a], [x] and [X].')).toBeUndefined();
  expect(lateDefinitionFuture('[b] [^spec] [b] [注一\r\n注一] [注一\n注一]')).toBe(
    '\n\n[b]: /u\n\n[^spec]: /u\n\n[注一 注一]: /u\n'
  );
});

test.each(['prose [text][b] used', 'Claim[^注一]', 'see [a\na]', 'see [spec\nspec]'])(
  'a late definition exposes a wrongly frozen %j',
  (paragraph) => {
    const first = (doc: string) => (runFull(doc, CATALOG[0]).hast as Root).children[0];
    const prefix = paragraph + '\n\nTail';
    const future = lateDefinitionFuture(paragraph);
    expect(future).toBeDefined();
    expect(first(prefix + '\n\n[a]: /retarget\n')).toEqual(first(prefix));
    expect(first(prefix + future)).not.toEqual(first(prefix));
  }
);
