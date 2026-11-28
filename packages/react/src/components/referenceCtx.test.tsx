/**
 * Standalone blocks whose only dependencies are references (link, image,
 * footnote) are cached by the definitions they cite and the footnotes
 * before them, not by the whole document's `globalCtx`. Driven the way MarkdownContent drives it — pipeline session
 * (incremental engine), incremental block planner, one persistent cache —
 * every frame must render exactly what a fresh planner and an empty cache
 * render. Non-vacuity: on frames where a definition changed, some
 * reference-bearing block must still be served from the cache (the
 * `globalCtx` key would have missed all of them).
 */
import { describe, expect, test } from 'vitest';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createBlockPlanner, createPipelineSession, type PipelineFrameOptions } from '@ai-markdown/core';
import { createCache, renderBlocksWithCache, type RenderedItem } from './blockMemo';

const baseOptions: PipelineFrameOptions = {
  content: '',
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  remarkPlugins: buildCoreRemarkPlugins([]),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'link-ctx-'),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  preserveForBodyHarvest: false,
  documentId: 'link-ctx',
  provenance: 'link-ctx-test',
  incrementalParse: true,
  defListEnabled: false,
  gfmTaskListItems: true,
  mathFlow: true,
};

const markup = (items: RenderedItem[]) =>
  renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      items.map((item) => createElement(Fragment, { key: item.key }, item.node))
    )
  );

const SCENARIOS: Array<{ name: string; frames: string[]; reuse?: false }> = [
  {
    name: 'a reference list streaming in after cited paragraphs',
    frames: codePoints(
      'Survey [1] says so.\n\nOthers [2] and [3] disagree.\n\nA table:\n\n| k | v |\n| - | - |\n| a | see [2] |\n\n' +
        'Image ![fig][3] and [link text][1] and [2][].\n\n## References\n\n' +
        '[1]: https://example.test/one "One"\n[2]: <https://example.test/two>\n[3]: /fig.png \'Fig\'\n'
    ),
  },
  {
    name: 'duplicate definitions, case folding and a definition in a quote',
    frames: codePoints(
      'Use [Foo] and [bar].\n\nAlso [FOO].\n\n[foo]: /first\n[Foo]: /second\n\n> [bar]: /quoted\n\n[bar]: /later\n'
    ),
  },
  {
    name: 'footnotes and links side by side',
    frames: codePoints(
      'Claim[^a] and [x].\n\nOnly [x] here.\n\nOnly [y] here.\n\n[^a]: note\n\n[x]: /x\n[y]: /y "Y"\n'
    ),
  },
  {
    name: 'footnotes cited by several blocks while a reference list streams in',
    frames: codePoints(
      'Claim[^a] and [x].\n\nAgain[^a], then[^b].\n\n> Quoted[^b] [y].\n\n- item[^c]\n- item [x]\n\n' +
        '[^a]: note a\n[^b]: note b [^c]\n\n[^c]: note c\n\n## References\n\n[x]: /x "X"\n[y]: /y\n'
    ),
  },
  {
    name: "a copy of an earlier block's link inside a block citing another label",
    frames: [
      ...codePoints('A [te <math><a href="/z"> w  xt][r] tail\n\nB [x][y] plain\n\nC [x][y].\n\n[r]: /old\n[y]: /y\n'),
      'A [te <math><a href="/z"> w  xt][r] tail\n\nB [x][y] plain\n\nC [x][y].\n\n[r]: /new\n[y]: /y\n',
    ],
  },
  {
    name: 'an image whose alt text holds a label defined later',
    // Correctness only: these blocks must miss.
    reuse: false,
    frames: [
      '![see [x]][y] end\n\n![see [x]](/i) too\n\n[y]: /y\n',
      '![see [x]][y] end\n\n![see [x]](/i) too\n\n[y]: /y\n[x]: /x\n',
      '![see [x]][y] end\n\n![see [x]](/i) too\n\n[y]: /y2\n[x]: /x\n',
      '![see [x]][y] end\n\n![see [x]](/i) too\n\n[y]: /y2\n',
    ],
  },
  {
    name: 'a footnote in a table cell past the header width (same offsets, same references)',
    // Correctness only: these blocks must miss.
    reuse: false,
    frames: [
      '| h | y |\n| - | - |\n| shown | hidden[^a] |\n\nNext[^b] [y].\n\n[^a]: A\n\n[^b]: B\n\n[y]: /y\n',
      '| hhhhh |\n| ----- |\n| shown | hidden[^a] |\n\nNext[^b] [y].\n\n[^a]: A\n\n[^b]: B\n\n[y]: /y\n',
      '| hhhhh |\n| ----- |\n| shown | hidden[^a] |\n\nNext[^b] [y].\n\n[^a]: A\n\n[^b]: B\n\n[y]: /y2\n',
      '| h | y |\n| - | - |\n| shown | hidden[^a] |\n\nNext[^b] [y].\n\n[^a]: A\n\n[^b]: B\n\n[y]: /y2\n',
    ],
  },
  {
    name: 'definitions edited in place (non-append frames)',
    frames: [
      'See [a] and [b].\n\nOnly [b].\n\n[a]: /a\n[b]: /b\n',
      'See [a] and [b].\n\nOnly [b].\n\n[a]: /a2\n[b]: /b\n',
      'See [a] and [b].\n\nOnly [b].\n\n[a]: /a2\n[b]: /b "T"\n',
      'See [a] and [b].\n\nOnly [b].\n\n[a]: /a2\n',
      'See [a] and [b].\n\nOnly [b].\n\n[b]: /b\n[a]: /a3\n',
    ],
  },
];

function codePoints(doc: string): string[] {
  const points = Array.from(doc);
  return points.map((_, i) => points.slice(0, i + 1).join(''));
}

/** Seeded random documents mixing footnote and link references and
 *  definitions, streamed in and then edited in place — what moves a
 *  footnote's number or occurrence without moving the block citing it. */
function randomScenarios(count: number): Array<{ name: string; frames: string[] }> {
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const pieces = ['[^a]', '[^b]', '[^c]', '[^z]', '[x]', '[y]', 'w', 'w ', ' ', '\n', '\n\n', '> ', '- '];
  const definitions = ['[^a]: na', '[^b]: nb [^a]', '[^c]: nc', '[x]: /x', '[y]: /y "Y"'];
  const document = () => {
    let body = '';
    for (let i = 0; i < 40; i++) body += pick(pieces);
    const defs = definitions.filter(() => random() < 0.8).sort(() => random() - 0.5);
    return `${body}\n\n${defs.join(random() < 0.5 ? '\n' : '\n\n')}\n`;
  };
  // Same-length edits: the blocks after the edit keep their offsets.
  const swaps: Array<[string, string]> = [
    ['[^a]', '[^b]'],
    ['[^b]', '[^z]'],
    ['[^c]', 'wwww'],
    ['wwww', '[^a]'],
    ['/x', '/q'],
    ['nb', 'nq'],
  ];
  return Array.from({ length: count }, (_, n) => {
    const doc = document();
    const frames = codePoints(doc);
    let current = doc;
    for (let i = 0; i < 12; i++) {
      const [from, to] = pick(swaps);
      const at = current.indexOf(from, Math.floor(random() * current.length));
      if (at >= 0) frames.push((current = current.slice(0, at) + to + current.slice(at + from.length)));
    }
    return { name: `random ${n}: ${JSON.stringify(doc)}`, frames };
  });
}

describe.each([false, true])(
  'reference-only blocks — per-block keys stay equivalent (orphan protection %s)',
  (preserveForBodyHarvest) => {
    test.each([...SCENARIOS, ...randomScenarios(24)])(
      '$name',
      ({ name, frames, reuse }: { name: string; frames: string[]; reuse?: false }) => {
        const options = { ...baseOptions, preserveForBodyHarvest };
        const session = createPipelineSession();
        const planner = createBlockPlanner();
        const cacheRef = { current: createCache() };
        let previous = new Map<string, unknown>();
        let previousDefinitions = '';
        let reusedAcrossDefinitionChange = 0;
        for (const content of frames) {
          const trees = session.parse({ ...options, content });
          const built = planner(trees.mdast, trees.hast, content);
          const items = renderBlocksWithCache(cacheRef, built.plan, built.globalCtx, {}, built.linkDefinitions);

          const freshTrees = createPipelineSession().parse({ ...options, content, incrementalParse: false });
          const fresh = createBlockPlanner()(freshTrees.mdast, freshTrees.hast, content);
          const expected = renderBlocksWithCache(
            { current: createCache() },
            fresh.plan,
            fresh.globalCtx,
            {},
            fresh.linkDefinitions
          );
          expect(markup(items), JSON.stringify(content)).toBe(markup(expected));

          const definitions = JSON.stringify([...(built.linkDefinitions ?? [])]);
          if (previousDefinitions !== '' && definitions !== previousDefinitions) {
            built.plan.forEach((item, i) => {
              if (item.kind === 'block' && item.info.hasReference && previous.get(item.key) === items[i].node)
                reusedAcrossDefinitionChange += 1;
            });
          }
          previousDefinitions = definitions;
          previous = new Map(items.map((item) => [item.key, item.node]));
        }
        if (!name.startsWith('random') && reuse !== false) expect(reusedAcrossDefinitionChange).toBeGreaterThan(0);
      }
    );
  }
);

// React's url transform stashes each element's original url in its `data`
// and recomputes from it on later renders; the engine's repair used to keep
// the old element's `data` on a repointed link, so a streamed url stayed at
// its first partial value.
test('a non-identity urlTransform follows a definition streaming in', () => {
  const postOptions = { urlTransform: (url: string) => `${url}?tracked=1` };
  const doc = 'See [doc][1] and ![i][1].\n\nMore.\n\n[1]: https://example.test/final';
  const frames = codePoints(doc).slice(doc.indexOf('[1]: h') + 6);
  const session = createPipelineSession();
  const planner = createBlockPlanner();
  const cacheRef = { current: createCache() };
  // Spliced frames retain the first block's mdast node.
  let spliced = 0;
  let first: unknown = null;
  for (const content of frames) {
    const trees = session.parse({ ...baseOptions, content });
    if (trees.mdast.children[0] === first) spliced += 1;
    first = trees.mdast.children[0];
    const built = planner(trees.mdast, trees.hast, content);
    const items = renderBlocksWithCache(cacheRef, built.plan, built.globalCtx, postOptions, built.linkDefinitions);
    const freshTrees = createPipelineSession().parse({ ...baseOptions, content, incrementalParse: false });
    const fresh = createBlockPlanner()(freshTrees.mdast, freshTrees.hast, content);
    const expected = renderBlocksWithCache(
      { current: createCache() },
      fresh.plan,
      fresh.globalCtx,
      postOptions,
      fresh.linkDefinitions
    );
    expect(markup(items), JSON.stringify(content)).toBe(markup(expected));
  }
  expect(spliced).toBeGreaterThan(0);
});
