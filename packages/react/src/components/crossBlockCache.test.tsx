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

function check(frames: string[], post: PostOptions = {}): void {
  for (const mode of [true, 'conservative', false] as const) {
    const options = { ...base, incrementalParse: mode };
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

  test('footnote definitions shifted down keep their positions current', () =>
    check(['Short\n\nSee[^a].\n\n[^a]: body\n', 'Short\n\nLine2\n\nSee[^a].\n\n[^a]: body\n'], {
      components: {
        p: (props: { node?: { position?: { start: { line: number } } }; children?: ReactNode }) =>
          createElement('p', { 'data-line': props.node?.position?.start.line }, props.children),
      },
    }));
});
