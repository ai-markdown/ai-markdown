/**
 * Cache identity against what a block's render takes from OUTSIDE its own
 * source: parse5 state left by earlier raw html, formatting elements it
 * copies across blocks, alt text flattened from bracketed labels, footnote
 * order, the url transform's view of the element, definition positions.
 * Each case streams frames through the pipeline session, the incremental
 * planner and one persistent block cache, in every incremental mode, and
 * every frame must render exactly what an empty cache renders. Found in the
 * release reviews of the optimistic reference branch; several predate it.
 */
import { describe, expect, test } from 'vitest';
import { createElement, Fragment, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createBlockPlanner, createPipelineSession, type PipelineFrameOptions } from '@ai-markdown/core';
import { createCache, renderBlocksWithCache, type PostOptions, type RenderedItem } from './blockMemo';

// Every planner lookup reserializes and throws if a carried block changed in place.
(globalThis as { __AIM_VERIFY_BLOCK_SHAPES__?: boolean }).__AIM_VERIFY_BLOCK_SHAPES__ = true;

const markup = (items: RenderedItem[]) =>
  renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      items.map((item) => createElement(Fragment, { key: item.key }, item.node))
    )
  );

const base: PipelineFrameOptions = {
  content: '',
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  remarkPlugins: buildCoreRemarkPlugins([]),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'r-'),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  preserveForBodyHarvest: true,
  documentId: 'r',
  provenance: 'r',
  incrementalParse: true,
  defListEnabled: false,
  gfmTaskListItems: true,
  mathFlow: true,
};

/** Components that print the source position of the node they render. */
const positioned = Object.fromEntries(
  ['p', 'a', 'b', 'i', 'li', 'pre', 'code', 'strong', 'img', 'h1', 'td'].map((tag) => [
    tag,
    (props: {
      node?: { position?: { start: { offset?: number }; end: { offset?: number } } };
      children?: ReactNode;
    }) => {
      const { node, children, ...rest } = props;
      const at = node?.position ? `${node.position.start.offset}-${node.position.end.offset}` : '-';
      return createElement(tag, { ...rest, 'data-at': at }, children);
    },
  ])
);

function check(frames: string[], post: PostOptions = {}, overrides: Partial<PipelineFrameOptions> = {}): void {
  checkWith(frames, post, overrides);
  // Again with components that see positions, as a custom component does.
  checkWith(frames, { ...post, components: { ...positioned, ...post.components } }, overrides);
}

function checkWith(frames: string[], post: PostOptions, overrides: Partial<PipelineFrameOptions>): void {
  for (const mode of [true, 'conservative', false] as const) {
    const options = { ...base, ...overrides, incrementalParse: mode };
    const session = createPipelineSession();
    const planner = createBlockPlanner();
    const cacheRef = { current: createCache() };
    for (const content of frames) {
      const trees = session.parse({ ...options, content });
      const built = planner(trees.mdast, trees.hast, content);
      const got = markup(renderBlocksWithCache(cacheRef, built.plan, built.globalCtx, post, built.linkDefinitions));
      const fresh = createPipelineSession().parse({ ...options, content, incrementalParse: false });
      const plan = createBlockPlanner()(fresh.mdast, fresh.hast, content);
      const want = markup(
        renderBlocksWithCache({ current: createCache() }, plan.plan, plan.globalCtx, post, plan.linkDefinitions)
      );
      expect(got, `[${String(mode)}] ${JSON.stringify(content)}`).toBe(want);
    }
  }
}

describe('block cache — dependencies outside the block', () => {
  test('a footnote definition moved out of another one renumbers later footnotes', () =>
    check(['[^a]: A\n\n    [^b]: B\n\nNext[^c].\n\n[^c]: C', '[^a]: Axxxx\n\n[^b]: B\n\nNext[^c].\n\n[^c]: C']));

  test("a url transform reading the element's own href sees the original url", () =>
    check(
      [
        'See [r] and note[^f].\n\n[^f]: text\n\nOther.\n\n[r]: /r',
        'See [r] and note[^f].\n\n[^f]: text\n\nOther.\n\n[r]: /r1',
        'See [r] and note[^f].\n\n[^f]: text\n\nOther.\n\n[r]: /r12',
      ],
      {
        urlTransform: (url, key, node) =>
          url.startsWith('#') ? `/notes${String(node.properties[key as string])}` : url,
      }
    ));

  test("earlier raw html changes how parse5 reads a later block's own html", () =>
    check(['<xmp>[r]\n\n<select>[y]\n\n[y]: /y', '<xmp>[r]\n\n<select>[y]\n\n[y]: /y\n[r]: /r']));

  test('a footnote section inside the clone of an inline tag left open', () =>
    check(['<b> x\n\nSee[^a].\n\n[^a]: n', '<b> x\n\nSee[^a].\n\n[^a]: na', '<b> x\n\nSee[^a].\n\n[^a]: na b']));

  test('the same source after another block parses into another block type', () =>
    check(['[x]: /u\n2. [y]\n\n[y]: /y', '-------\n2. [y]\n\n[y]: /y']));

  test("earlier raw html changes how parse5 reads a reference-free block's html", () =>
    check(['<xmp>[r]\n\n<a href="/go">go</a> *ok*\n\n', '<xmp>[r]\n\n<a href="/go">go</a> *ok*\n\n[r]: /u']));

  test('an open <select> folds the footnote footer into its paragraph as text', () =>
    check(['A <select> B[^f]\n\n[^f]: foo', 'A <select> B[^f]\n\n[^f]: foobar']));

  test('an image description whose bracketed construct reparses without leaving a bracket', () =>
    check(['See ![[^f](/u)][y].\n\n[y]: /img', 'See ![[^f](/u)][y].\n\n[y]: /img\n\n[^f]: note']));

  test('an inline tag left open reopens inside the footnote section', () =>
    check(['See[^1].\n\n[^1]: note\n\nA <a href="/a">x', 'See[^1].\n\n[^1]: note\n\nA <a href="/a">x</a>']));

  test('text parse5 moves or merges without a position', () =>
    check([
      '<select>x\n\nSee[^a].\n\n[^a]: note',
      '<select>x\n\nSee[^a].\n\n[^a]: note more',
      '<select>x\n\nPara 1\n\n$a$',
      '<select>x\n\nPara 1 and 2\n\n$a$',
      '# <table> [^c]\n\n> <caption> <tr> [^a',
      '# <table> [^c]\n\n> <caption> <tr> [^a] </style',
      '<div>\n</h1> <style>\n</div>\n\n- <a href="/h"> <title> </a',
      '<div>\n</h1> <style>\n</div>\n\n- <a href="/h"> <title> </a> </textarea',
    ]));

  test('earlier raw html that a resolved reference turns into alt text', () =>
    check([
      'A ![<xmp>][r]\n\nB <b>hi</b> extra',
      'A ![<xmp>][r]\n\nB <b>hi</b> extra\n\n[r]: /r',
      'A ![<form>][r]\n\nB <form>hi</form> extra',
      'A ![<form>][r]\n\nB <form>hi</form> extra\n\n[r]: /r',
    ]));

  test('an image description reparsed between two bracket-free alts', () =>
    check(['Hi ![[^a][b]](img.png)\n\n[b]: /1', 'Hi ![[^a][b]](img.png)\n\n[b]: /1\n\n[^a]: note']));

  test('text streaming into a table cell inside a container', () =>
    check([
      '<b>x\n\n<table>\n\n- <td> a',
      '<b>x\n\n<table>\n\n- <td> ab',
      '<details>\n\n<table>\n\n- <td> a',
      '<details>\n\n<table>\n\n- <td> ab',
    ]));

  test('a raw html container whose swallowed text parse5 merges', () =>
    check(['<div>\n<select> [x][y] w w\n</div>\n\n*e', '<div>\n<select> [x][y] w w\n</div>\n\n*e*\n\n[x]: /x']));

  test('an inline tag left open reopens around every later block', () =>
    check(['<b>x\n\nHello', '<b>x\n\nHello world']));

  test('an image alt flattened from a label that becomes defined', () =>
    check(['![see [x] [y]](/i)\n\n', '![see [x] [y]](/i)\n\n[x]: /x\n']));

  test('an alt bracket inside an open raw html container', () =>
    check(['<details>\n\n![see [x]](/i)\n\n', '<details>\n\n![see [x]](/i)\n\n[x]: /x\n']));

  test('an alt bracket inside a closed raw html container', () =>
    check([
      '<details>\n\n![a [x]](/img.png)\n\n</details>\n',
      '<details>\n\n![a [x]](/img.png)\n\n</details>\n\n[x]: /u\n',
    ]));

  test("a copy of an earlier block's link in a block without references", () =>
    check([
      'A [te <math><a href="/z"> w  xt][r] tail\n\nB [x](/y) plain\n\n[r]: /o',
      'A [te <math><a href="/z"> w  xt][r] tail\n\nB [x](/y) plain\n\n[r]: /old',
    ]));

  test('a formatting element copied in from an earlier block', () =>
    check([
      'A ![<strong>][r] tail\n\nB [x][y]</strong> plain\n\n[y]: /y\n',
      'A ![<strong>][r] tail\n\nB [x][y]</strong> plain\n\n[y]: /y\n[r]: /r\n',
    ]));

  test('a footnote section rendered twice under a url transform, then edited', () =>
    // The second render reads the carried section after the transform
    // rewrote it in place; its key must still hold the source urls.
    check(
      [
        'See[^1].\n\n[^1]: note\n\nA <a href="/a">x',
        'See[^1].\n\n[^1]: note\n\nA <a href="/a">x',
        'See[^1].\n\n[^1]: note\n\nA <a href="/ax">x',
      ],
      { urlTransform: (url) => (url.startsWith('/') ? `${url}x` : url) }
    ));

  test('a sanitize ancestors rule whose required ancestor goes away', () =>
    // `a` needs a `div` ancestor, and `div` itself is stripped: the link
    // survives only while parse5 nests the paragraph inside the open `<div>`.
    // Replacing that line leaves the paragraph's source, position and cited
    // definition unchanged while sanitize now drops the link.
    check(
      ['<div>\n\nTarget [y].\n\n[y]: /y', '[x]:x\n\nTarget [y].\n\n[y]: /y'],
      {},
      {
        rehypePlugins: buildCoreRehypePlugins(
          {
            ...sanitizeSchema,
            tagNames: (sanitizeSchema.tagNames ?? []).filter((tag) => tag !== 'div'),
            ancestors: { ...sanitizeSchema.ancestors, a: ['div'] },
          },
          'r-'
        ),
      }
    ));

  test('an attribute named data', () =>
    check(
      ['A <b data="a">x\n\nB y</b>', 'A <b data="b">x\n\nB y</b>'],
      {},
      {
        rehypePlugins: buildCoreRehypePlugins(
          { ...sanitizeSchema, attributes: { ...sanitizeSchema.attributes, b: ['data'] } },
          'r-'
        ),
      }
    ));

  test('a footnote section an open scope barrier keeps inside a paragraph', () =>
    check([
      '[^a]: note\n\n\n\nA <button>x',
      '\n\n[^a]: note\n\nA <button>x',
      '[^a]: note\n\n\n\n<details>\n\nHi',
      '\n\n[^a]: note\n\n<details>\n\nHi',
    ]));

  test('an element parse5 copied in moves while its block stays put', () =>
    check(['A <i><style>xx\n\nB', 'AA <i><style>x\n\nB']));

  test('a block the url transform rewrote in place still hits the cache', () => {
    // The render rewrites the carried hast's urls in place; the block's shape
    // reads the originals, so the next frame is a hit, not a spurious miss.
    const session = createPipelineSession();
    const planner = createBlockPlanner();
    const cacheRef = { current: createCache() };
    const post: PostOptions = { urlTransform: (url) => `${url}?t=1` };
    const frame = (content: string) => {
      const trees = session.parse({ ...base, content });
      const built = planner(trees.mdast, trees.hast, content);
      return renderBlocksWithCache(cacheRef, built.plan, built.globalCtx, post, built.linkDefinitions);
    };
    const first = frame('See ![pic](/i.png) and [go](/go).\n\nTail');
    const second = frame('See ![pic](/i.png) and [go](/go).\n\nTail more');
    expect(second[0].node).toBe(first[0].node);
    expect(markup(second)).toContain('src="/i.png?t=1"');
  });

  test('footnote definitions shifted down keep their positions current', () =>
    check(['Short\n\nSee[^a].\n\n[^a]: body\n', 'Short\n\nLine2\n\nSee[^a].\n\n[^a]: body\n'], {
      components: {
        p: (props: { node?: { position?: { start: { line: number } } }; children?: ReactNode }) =>
          createElement('p', { 'data-line': props.node?.position?.start.line }, props.children),
      },
    }));
});
