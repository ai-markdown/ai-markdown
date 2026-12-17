import { createRegistry, sanitizeSchema, type LinkDef } from '@ai-markdown/engine';
import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { describe, expect, test, vi } from 'vitest';
import {
  buildAggregateTree,
  buildFootnoteMark,
  scopeLocalFootnotes,
  resolveDocumentReference,
  type DocumentReferenceInput,
  type FootnoteMarkInput,
} from './index';

const clobberPrefix = 'doc-';

function anchor(input: FootnoteMarkInput) {
  const mark = buildFootnoteMark(input);
  expect(mark).toMatchObject({ type: 'element', tagName: 'sup', properties: {} });
  const link = mark?.children[0];
  if (link?.type !== 'element' || link.tagName !== 'a') throw new Error('Expected a footnote anchor');
  return link;
}

test('a footer inside unclosed HTML scopes only its own items and leaves the contribution tree intact', () => {
  const authored: Element = { type: 'element', tagName: 'li', properties: { id: 'doc-fn-a' }, children: [] };
  const item: Element = { ...authored };
  const list: Element = { type: 'element', tagName: 'ol', properties: {}, children: [item] };
  const footer: Element = {
    type: 'element',
    tagName: 'section',
    properties: { dataFootnotes: '' },
    children: [list],
  };
  const container: Element = { type: 'element', tagName: 'div', properties: {}, children: [footer] };
  const tree: Root = { type: 'root', children: [authored, container] };
  const local = scopeLocalFootnotes(tree, 'doc-', 'one');
  expect(local.tree.children[0]).toBe(authored);
  const ids: string[] = [];
  visit(local.tree, 'element', (node) => {
    if (typeof node.properties.id === 'string') ids.push(node.properties.id);
  });
  expect(ids).toEqual(['doc-fn-a', 'doc-chunk-one-fn-a']);
  expect(item.properties.id).toBe('doc-fn-a');
  expect(tree.children[1]).toBe(container);
});

describe('document footnote marks', () => {
  test('local numbering follows the standalone footer until a global number is readable', () => {
    const input = { label: '注', localNumber: '3', localOccurrence: '2', clobberPrefix };
    const local = anchor(input);
    expect(local.properties).toStrictEqual({
      href: '#doc-fn-%E6%B3%A8',
      id: 'doc-fnref-%E6%B3%A8-2',
      dataFootnoteRef: '',
      ariaLabel: 'Footnote 3',
    });
    expect(local.children).toEqual([{ type: 'text', value: '3' }]);
    // A hidden and an active chunk may coexist. Only the visible mark owns the target.
    expect(anchor({ ...input, suppressLocalId: true }).properties.id).toBeUndefined();
    local.properties.href = '/transformed';
    local.children.length = 0;
    expect(anchor(input)).toMatchObject({
      properties: { href: '#doc-fn-%E6%B3%A8' },
      children: [{ type: 'text', value: '3' }],
    });
  });

  test('missing, malformed and non-positive local numbers leave phantoms empty', () => {
    for (const localNumber of [undefined, '', 'invalid', Infinity, 0, -1]) {
      expect(buildFootnoteMark({ label: 'x', clobberPrefix, localNumber })).toBeNull();
    }
    const input = { label: 'x', clobberPrefix, localNumber: '1.9' };
    expect(anchor({ ...input, localOccurrence: 'invalid' })).toMatchObject({
      properties: { id: 'doc-fnref-x' },
      children: [{ type: 'text', value: '1' }],
    });
    expect(anchor({ ...input, localOccurrence: 2.9 }).properties.id).toBe('doc-fnref-x-2');
  });

  test('a harvested definition has no chunk-local occurrence and keeps its aggregate return target', () => {
    const registry = { globalNumber: () => 4, globalOccurrenceForRef: vi.fn() };
    const link = anchor({ registry, sym: Symbol('footer'), clobberPrefix, label: 'Nested' });
    expect(link.properties).toStrictEqual({
      href: '#doc-fn-nested',
      id: 'doc-fnref-nested',
      dataFootnoteRef: '',
      ariaLabel: 'Footnote 4',
    });
    expect(link.children).toEqual([{ type: 'text', value: '4' }]);
    expect(registry.globalOccurrenceForRef).not.toHaveBeenCalled();
  });

  test('global ordinals and disambiguated IDs match aggregate targets across repeated and colliding labels', () => {
    const registry = createRegistry();
    const first = registry.allocateSymbol('one');
    const second = registry.allocateSymbol('two');
    const labels = ['X', '注', '注-2'];
    const body: Element = {
      type: 'element',
      tagName: 'p',
      properties: {},
      children: [{ type: 'text', value: 'note' }],
    };
    registry.contributeChunkData(first, {
      refs: labels.map((label) => ({ label, kind: 'footnote' })),
      defs: new Map(labels.map((identifier) => [identifier, { identifier, contentSource: 'note', bodyHast: [body] }])),
      linkDefs: new Map(),
      ownFootnoteLabels: new Set(labels),
      ownLinkLabels: new Set(),
    });
    const input = { registry, sym: second, label: '注', clobberPrefix, localOccurrence: '1', localNumber: 8 };
    for (const sym of [null, second]) {
      const pending = anchor({ ...input, sym });
      expect(pending.children).toEqual([{ type: 'text', value: '2' }]);
      expect(pending.properties.id).toBeUndefined();
      expect(pending.properties).not.toHaveProperty('ariaDescribedBy');
      expect(pending.properties.ariaLabel).toBe('Footnote 2');
    }
    registry.contributeChunkData(second, {
      refs: [
        { label: '注', kind: 'footnote' },
        { label: '注', kind: 'footnote' },
      ],
      defs: new Map(),
      linkDefs: new Map(),
      ownFootnoteLabels: new Set(),
      ownLinkLabels: new Set(),
    });
    const version = registry.version;
    const marks = [
      anchor({ ...input, sym: first }),
      anchor(input),
      anchor({ ...input, localOccurrence: '2' }),
      anchor({ ...input, sym: first, label: '注-2' }),
    ];
    expect(marks.map((mark) => mark.children)).toEqual(['2', '2', '2', '3'].map((value) => [{ type: 'text', value }]));
    const ids = marks.map((mark) => mark.properties.id);
    expect(ids.slice(0, 3)).toEqual(['doc-fnref-%E6%B3%A8', 'doc-fnref-%E6%B3%A8-2', 'doc-fnref-%E6%B3%A8-3']);
    expect(new Set(ids).size).toBe(4);
    const footer = buildAggregateTree(registry, clobberPrefix)!;
    const backrefs = new Map<string, string[]>();
    visit(footer, 'element', (node) => {
      if (node.tagName !== 'li') return;
      const targets: string[] = [];
      visit(node, 'element', (child) => {
        if (child.properties.dataFootnoteBackref !== undefined) targets.push(String(child.properties.href));
      });
      backrefs.set('#' + node.properties.id, targets);
    });
    for (const mark of marks) {
      expect(backrefs.get(String(mark.properties.href))).toContain('#' + mark.properties.id);
    }
    expect(registry.version).toBe(version);
    expect(body.children).toEqual([{ type: 'text', value: 'note' }]);
  });
});

const node: Element = {
  type: 'element',
  tagName: 'cross-chunk-link',
  properties: {},
  position: { start: { line: 1, column: 1 }, end: { line: 1, column: 20 } },
  children: [
    { type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: 'bold' }] },
    { type: 'text', value: ' text' },
  ],
};

describe('document link and image references', () => {
  test.each([
    ['full', '[bold text][Label]', '![alt][Label]'],
    ['collapsed', '[Label][]', '![alt][]'],
    ['shortcut', '[Label]', '![Label]'],
    [undefined, '[Label]', '![Label]'],
  ] as const)('unresolved %s references retain the display label', (referenceType, link, image) => {
    const options = { clobberPrefix, urlTransform: vi.fn() };
    const input = { label: 'Label', identifier: 'key', referenceType, node };
    expect(resolveDocumentReference({ ...input, tagName: 'a' }, options)).toEqual({ kind: 'text', text: link });
    expect(resolveDocumentReference({ ...input, tagName: 'img', alt: 'alt' }, options)).toEqual({
      kind: 'text',
      text: image,
    });
    expect(options.urlTransform).not.toHaveBeenCalled();
  });

  test('definition arrival and withdrawal select the whole definition, including an empty URL or absent title', () => {
    let canonical: LinkDef | null = null;
    const registry = { resolveLinkDef: vi.fn((_key: string) => canonical) };
    const urlTransform = vi.fn((url: string) => url);
    const input: DocumentReferenceInput = {
      tagName: 'a',
      label: 'display',
      identifier: 'lookup',
      referenceType: 'full',
      localUrl: '/own',
      localTitle: 'local',
      linkText: vi.fn(() => 'child'),
    };
    const resolve = (localUrl = input.localUrl) =>
      resolveDocumentReference({ ...input, localUrl }, { clobberPrefix, registry, urlTransform });
    expect(resolve()).toMatchObject({ kind: 'element', element: { properties: { href: '/own', title: 'local' } } });
    canonical = Object.freeze({ identifier: 'LOOKUP', url: '' });
    const result = resolve();
    expect(registry.resolveLinkDef).toHaveBeenLastCalledWith('lookup');
    expect(result.kind === 'element' && result.element.properties).toStrictEqual({ href: '' });
    canonical = null;
    expect(resolve('')).toMatchObject({ kind: 'element', element: { properties: { href: '', title: 'local' } } });
    expect(urlTransform.mock.calls.map(([url]) => url)).toEqual(['/own', '', '']);
    expect(input.linkText).not.toHaveBeenCalled();
    expect(
      resolveDocumentReference({ ...input, localUrl: undefined }, { clobberPrefix, registry, urlTransform })
    ).toEqual({
      kind: 'text',
      text: '[child][display]',
    });
    expect(input.linkText).toHaveBeenCalledTimes(1);
    expect(urlTransform).toHaveBeenCalledTimes(3);
  });

  test('each resolution transforms the final attribute once and leaves borrowed HAST intact', () => {
    const original = structuredClone(node);
    const urlTransform = vi.fn((url: string, key: string, element: Element) => {
      expect(element.position).toEqual(original.position);
      expect(element.children).toEqual(original.children);
      expect(element.properties[key]).toBe(url);
      const child = element.children[0];
      if (child.type === 'element') child.properties.title = 'render';
      element.children.pop();
      return '/proxy/' + url;
    });
    const input = { label: 'x', node, localUrl: '#注' };
    const options = { clobberPrefix, urlTransform };
    for (const tagName of ['a', 'img'] as const) {
      const key = tagName === 'a' ? 'href' : 'src';
      const expected = tagName === 'a' ? '#doc-%E6%B3%A8' : '#%E6%B3%A8';
      const result = resolveDocumentReference({ ...input, tagName, alt: 'alt' }, options);
      expect(result).toMatchObject({
        kind: 'element',
        element: { tagName, properties: { [key]: '/proxy/' + expected }, position: original.position, children: [] },
      });
      expect(urlTransform).toHaveBeenLastCalledWith(expected, key, expect.objectContaining({ tagName }));
      expect(node).toStrictEqual(original);
    }
    expect(urlTransform).toHaveBeenCalledTimes(2);
  });

  test('a custom URL callback sees only attributes allowed for the verified ancestor chain', () => {
    const urlTransform = vi.fn((url: string, _key: string, element: Element) => {
      expect(element.properties).toEqual({ href: '/x', rel: ['nofollow'] });
      return url;
    });
    const options = {
      clobberPrefix,
      urlTransform,
      sanitizeSchema: {
        ...sanitizeSchema,
        ancestors: { ...sanitizeSchema.ancestors, a: ['p'] },
        attributes: { ...sanitizeSchema.attributes, '*': [], a: ['href'] },
        required: { a: { rel: ['nofollow'] } },
      },
    };
    const input = { tagName: 'a', label: 'x', localUrl: '/x', localTitle: 'removed' } as const;
    const unverified = { ...node, properties: { referenceAncestors: ['p'] } };
    expect(resolveDocumentReference({ ...input, node: unverified }, options)).toEqual({ kind: 'children' });
    expect(urlTransform).not.toHaveBeenCalled();
    const verified = { ...node, data: { referenceAncestors: ['p'] } as Element['data'] };
    expect(resolveDocumentReference({ ...input, node: verified }, options)).toMatchObject({
      kind: 'element',
      element: { properties: { href: '/x', rel: ['nofollow'] } },
    });
    expect(urlTransform).toHaveBeenCalledTimes(1);
  });

  test('the consuming schema can unwrap a link, strip its contents or remove just a URL', () => {
    const input = { tagName: 'a', label: 'x', localUrl: '/x', node } as const;
    const schema = { ...sanitizeSchema, tagNames: sanitizeSchema.tagNames!.filter((name) => name !== 'a') };
    const options = { clobberPrefix, urlTransform: vi.fn(), sanitizeSchema: schema };
    expect(resolveDocumentReference(input, options)).toEqual({ kind: 'children' });
    expect(resolveDocumentReference(input, { ...options, sanitizeSchema: { ...schema, strip: ['a'] } })).toEqual({
      kind: 'empty',
    });
    const blocked = resolveDocumentReference(
      { ...input, localUrl: 'javascript:alert(1)' },
      { ...options, sanitizeSchema: undefined }
    );
    expect(blocked.kind === 'element' && blocked.element.properties).toEqual({});
    expect(options.urlTransform).not.toHaveBeenCalled();
  });
});
