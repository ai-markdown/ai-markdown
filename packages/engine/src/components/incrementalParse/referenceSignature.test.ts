/**
 * `signatureOfSplice` reuses the previous frame's prefix table only when
 * that table describes exactly the children the splice carried over. A
 * reused table that covered MORE children than were carried over would
 * keep definitions the new tree no longer has at those positions, and the
 * G6 comparison could then miss a real change — the unsafe direction. In
 * the engine the guard cannot fail (the table and the splice cache are
 * written by the same frame), so it is tested here with hand-built inputs:
 * each case plants a sentinel entry in the previous prefix table that no
 * tree contains, and checks whether it survives.
 */
import { describe, expect, test } from 'vitest';
import type { Root as MdastRoot, RootContent } from 'mdast';

import { signatureOfSplice, signatureOfTree, type ReferenceSignature } from './referenceSignature';

const definition = (identifier: string, url: string, title: string | null = null): RootContent =>
  ({ type: 'definition', identifier, label: identifier, url, title }) as RootContent;
const paragraph = (): RootContent => ({ type: 'paragraph', children: [{ type: 'text', value: 'text' }] });
const root = (...children: RootContent[]): MdastRoot => ({ type: 'root', children });

const SENTINEL = 'Lstale-sentinel';

/** A previous frame's signature whose prefix covered `count` children of
 *  `previousRoot`, with the sentinel planted in its prefix table. */
function previousSignature(previousRoot: MdastRoot, count: number): ReferenceSignature {
  const prefixTable = new Map(
    signatureOfSplice(root(...previousRoot.children.slice(0, count)), count, null, previousRoot, null).table
  );
  prefixTable.set(SENTINEL, 'x\u0000');
  return { table: new Map(prefixTable), prefix: { root: previousRoot, count, table: prefixTable } };
}

describe('signatureOfSplice — prefix table reuse', () => {
  const previousRoot = root(paragraph(), definition('a', '/a'), paragraph(), definition('b', '/b'));
  // The new tree keeps the first two children, then differs.
  const next = root(previousRoot.children[0], previousRoot.children[1], paragraph(), definition('c', '/c'));

  test('reuses the table when the splice carried over exactly its children (non-vacuity)', () => {
    const signature = signatureOfSplice(next, 3, previousSignature(previousRoot, 2), previousRoot, 2);
    expect(signature.table.has(SENTINEL)).toBe(true);
    expect(signature.prefix!.count).toBe(3);
  });

  test.each([
    ['the previous prefix covered more children than were carried over', 3, previousRoot, 2, 3],
    ['the previous prefix covered fewer children than were carried over', 1, previousRoot, 2, 3],
    ['the previous signature belongs to other trees', 2, root(...previousRoot.children), 2, 3],
    ['the splice did not resume', 2, previousRoot, null, 3],
    ['the carried-over count exceeds the new prefix', 2, previousRoot, 2, 1],
  ] as const)('walks the prefix from the start when %s', (_, count, signatureRoot, resumed, prefixCount) => {
    const previous = previousSignature(signatureRoot, count);
    const signature = signatureOfSplice(next, prefixCount, previous, previousRoot, resumed);
    expect(signature.table.has(SENTINEL)).toBe(false);
    expect(signature.table).toEqual(signatureOfTree(next).table);
  });

  test('walks the prefix from the start after a full parse (no prefix table)', () => {
    const previous = signatureOfTree(previousRoot);
    previous.table.set(SENTINEL, 'x\u0000');
    expect(signatureOfSplice(next, 2, previous, previousRoot, 2).table).toEqual(signatureOfTree(next).table);
  });
});

describe('signatureOfTree — what the table holds', () => {
  test('first definition wins; title absent and empty differ', () => {
    const table = signatureOfTree(root(definition('a', '/1'), definition('a', '/2'), definition('b', '/b', ''))).table;
    expect(table.get('La')).toBe('/1\u0000');
    expect(table.get('Lb')).toBe('/b\u0000\u0000');
  });

  test('enters containers, footnote bodies and unknown parents; skips phrasing parents', () => {
    const tree = root(
      { type: 'blockquote', children: [definition('q', '/q')] } as RootContent,
      {
        type: 'footnoteDefinition',
        identifier: 'n',
        label: 'n',
        children: [definition('inner', '/i')],
      } as RootContent,
      { type: 'pluginContainer', children: [definition('p', '/p')] } as unknown as RootContent,
      { type: 'paragraph', children: [definition('hidden', '/h') as never] }
    );
    expect([...signatureOfTree(tree).table.keys()].sort()).toEqual(['Fn', 'Linner', 'Lp', 'Lq']);
  });
});
