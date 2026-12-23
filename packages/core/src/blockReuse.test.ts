import { expect, test } from 'vitest';
import type { Element, Root } from 'hast';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  buildCrossChunkHandlers,
  createRegistry,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createBlockPlanner } from './blockPlanner';
import {
  createBlockCache,
  displayPlan,
  reuseBlocks,
  scopedFormalTree,
  type BlockCache,
  type BlockDocument,
} from './blockReuse';
import { createPipelineSession } from './pipelineSession';

/** One mounted chunk: parse, plan and reuse, counting what had to be rendered. */
function mountChunk(document: BlockDocument | null = null) {
  const session = createPipelineSession();
  const planner = createBlockPlanner();
  let cache: BlockCache<object> = createBlockCache();
  return (content: string) => {
    const trees = session.parse({
      content,
      targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
      remarkPlugins: buildCoreRemarkPlugins([]),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'd-', { provenance: 'test' }),
      remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
      ...(document && { handlers: buildCrossChunkHandlers() }),
      preserveForBodyHarvest: true,
      documentId: 'd',
      provenance: 'test',
      incrementalParse: false,
      defListEnabled: false,
    });
    const drawn: string[] = [];
    const next = reuseBlocks(cache, planner(trees.mdast, trees.hast, content), document, (node) => {
      if (node.type === 'element') drawn.push(node.tagName);
      return { node };
    });
    cache = next.cache;
    return { drawn, rendered: next.rendered, trees };
  };
}
const nodes = (frame: ReturnType<ReturnType<typeof mountChunk>>) => frame.rendered.map((item) => item.node);

test('an edit renders only the block it touches', () => {
  const chunk = mountChunk();
  const first = chunk('one\n\n# two\n\nthree');
  expect(first.drawn).toEqual(['p', 'h1', 'p']);
  const edited = chunk('one\n\n# TWO\n\nthree');
  expect(edited.drawn).toEqual(['h1']);
  expect(edited.rendered.map((item) => item.key)).toEqual(first.rendered.map((item) => item.key));
  expect(nodes(edited)[0]).toBe(nodes(first)[0]);
  expect(nodes(edited).at(-1)).toBe(nodes(first).at(-1));
});

test('blocks that move render again, because components see their position', () => {
  const chunk = mountChunk();
  chunk('one\n\ntwo\n\nthree');
  expect(chunk('longer\n\ntwo\n\nthree').drawn).toEqual(['p', 'p', 'p']);
});

test('a definition reaches only the blocks that cite it', () => {
  const chunk = mountChunk();
  chunk('see [a]\n\nsee [b]\n\nplain');
  expect(chunk('see [a]\n\nsee [b]\n\nplain\n\n[b]: /b').drawn).toEqual(['p']);
  expect(chunk('see [a]\n\nsee [b]\n\nplain\n\n[b]: /bb').drawn).toEqual(['p']);
});

test('equal blocks are matched by occurrence', () => {
  const chunk = mountChunk();
  const first = chunk('same\n\nsame');
  expect(chunk('same\n\nsame\n\nsame').drawn).toEqual(['p']);
  const [a, b] = nodes(first).filter((_, i) => i !== 1);
  expect(a).not.toBe(b);
});

test('removed blocks leave the cache', () => {
  const chunk = mountChunk();
  chunk('one\n\ntwo');
  chunk('one');
  expect(chunk('one\n\ntwo').drawn).toEqual(['p']);
});

test('the local footer is one slot, and a live document leaves it to the aggregate', () => {
  const chunk = mountChunk();
  const source = 'a[^1]\n\nb\n\n[^1]: note';
  expect(chunk(source).drawn).toEqual(['p', 'p', 'section']);
  expect(chunk(source).drawn).toEqual([]);
  expect(chunk(source + ' more').drawn).toEqual(['section']);

  const registry = createRegistry();
  const sym = registry.registerChunk('chunk', new Set(['1']), new Set());
  const live = mountChunk({ registry, sym, clobberPrefix: 'd-' });
  expect(live(source).drawn).toEqual(['p', 'p']);
  // An unclosed container swallows the footer; the aggregate still owns it.
  const swallowed = live('<details>\n\na[^1]\n\n[^1]: note');
  expect(swallowed.drawn).toEqual(['details']);
  expect(JSON.stringify(nodes(swallowed))).not.toContain('dataFootnotes');
  expect(JSON.stringify(swallowed.trees.hast)).toContain('dataFootnotes');
});

test('a published definition renders the blocks that cite it, though their source is unchanged', () => {
  const registry = createRegistry();
  const sym = registry.registerChunk('chunk', new Set(), new Set(['X']));
  const live = mountChunk({ registry, sym, clobberPrefix: 'd-' });
  const source = 'a [x]\n\nb\n\n[x]: /x';
  live(source);
  expect(live(source).drawn).toEqual([]);
  registry.contributeChunkData(sym, {
    refs: [],
    defs: new Map(),
    linkDefs: new Map([['X', { identifier: 'X', url: '/x' }]]),
    ownFootnoteLabels: new Set(),
    ownLinkLabels: new Set(['X']),
  });
  expect(live(source).drawn).toEqual(['p']);
});

const p = (value: string): Element => ({
  type: 'element',
  tagName: 'p',
  properties: {},
  children: [{ type: 'text', value }],
});

test('a preview keeps every formal record except the block it replaced', () => {
  const { trees } = mountChunk()('one\n\ntwo\n\na[^1]\n\n[^1]: note');
  const { plan } = createBlockPlanner()(trees.mdast, trees.hast, 'one\n\ntwo\n\na[^1]\n\n[^1]: note');
  expect(displayPlan(plan, trees.hast, trees.hast)).toBe(plan);
  const replaced: Root = { ...trees.hast, children: trees.hast.children.slice() };
  replaced.children[2] = p('preview');
  const shown = displayPlan(plan, trees.hast, replaced);
  expect(shown[2]).toEqual({ kind: 'inline', el: replaced.children[2], key: plan[2].key });
  expect(shown.filter((item, i) => item !== plan[i])).toHaveLength(1);
  // An inserted block shifts the footer, which keeps its own record.
  const inserted: Root = {
    ...trees.hast,
    children: [...trees.hast.children.slice(0, -1), p('preview'), trees.hast.children.at(-1)!],
  };
  expect(displayPlan(plan, trees.hast, inserted).at(-1)).toBe(plan.at(-1));
});

test('planning a scoped display keeps the formal form of replaced blocks', () => {
  const formal: Root = { type: 'root', children: [p('a'), p('b')] };
  const scoped: Root = { type: 'root', children: [p('scoped a'), p('scoped b')] };
  expect(scopedFormalTree(formal, formal, null)).toBe(formal);
  expect(scopedFormalTree(formal, formal, scoped)).toBe(scoped);
  const display: Root = { type: 'root', children: [formal.children[0], p('preview')] };
  expect(scopedFormalTree(formal, display, scoped).children).toEqual([scoped.children[0], formal.children[1]]);
});
