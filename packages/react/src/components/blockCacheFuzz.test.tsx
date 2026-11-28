/**
 * React-layer differential fuzz: seeded documents mixing raw html, footnotes,
 * link/image references (bracketed alts too), tables wider and narrower than
 * their rows, math and containers are streamed in and then edited in place,
 * under both incremental modes, both orphan settings and three url
 * transforms. Every frame, the persistent block cache must render exactly
 * what an empty cache renders. Small by default; `CACHE_FUZZ_DOCS=250
 * CACHE_FUZZ_SEED=<n>` runs a campaign.
 */
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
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

// Every planner lookup reserializes and throws if a carried block changed in place.
(globalThis as { __AIM_VERIFY_BLOCK_SHAPES__?: boolean }).__AIM_VERIFY_BLOCK_SHAPES__ = true;

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SEED = Number(env.CACHE_FUZZ_SEED ?? 1);
const DOCS = Number(env.CACHE_FUZZ_DOCS ?? 12);
const markup = (items: RenderedItem[]) =>
  renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      items.map((i) => createElement(Fragment, { key: i.key }, i.node))
    )
  );

test('block cache fuzz: a cache hit renders what a fresh render renders', () => {
  let seed = SEED;
  const r = () => (seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const inline = [
    '[x]',
    '[y]',
    '[x][y]',
    '![alt][x]',
    '![see [y]][x]',
    '![see [z]](/i)',
    '![[^a][y]](/i)',
    '[^a]',
    '[^b]',
    '[^c]',
    'w',
    'w w',
    '<b>',
    '</b>',
    '</p>',
    '<a href="/h">',
    '</a>',
    '<br>',
    '<select>',
    '<xmp>',
    '<td>',
    '<table>',
    '<style>',
    '</style',
    '\uFEFF',
    '`c`',
    '*e*',
    '$m$',
  ];
  const line = () => Array.from({ length: 1 + Math.floor(r() * 5) }, () => pick(inline)).join(' ');
  const block = () =>
    pick([
      () => line(),
      () => `> ${line()}`,
      () => `- ${line()}\n- ${line()}`,
      () => `| h${r() < 0.5 ? ' | g' : ''} |\n| -${r() < 0.5 ? ' | -' : ''} |\n| ${line()} | ${line()} |`,
      () => `$$\nx\n$$`,
      () => `<div>\n${line()}\n</div>`,
      () => `# ${line()}`,
    ])();
  const defs = ['[x]: /x', '[y]: /y "Y"', '[z]: /z', '[^a]: na', '[^b]: nb [x]', '[^c]: nc'];
  const failures: unknown[] = [];
  let frames = 0;
  for (let d = 0; d < DOCS; d++) {
    const body = Array.from({ length: 3 + Math.floor(r() * 5) }, block).join('\n\n');
    const ds = defs
      .filter(() => r() < 0.7)
      .sort(() => r() - 0.5)
      .join(r() < 0.5 ? '\n' : '\n\n');
    const doc = `${body}\n\n${ds}\n`;
    const points = Array.from(doc);
    const seq: string[] = [];
    const step = 1 + Math.floor(r() * 3);
    for (let i = step; i <= points.length; i += step) seq.push(points.slice(0, i).join(''));
    let cur = doc;
    const swaps: Array<[string, string]> = [
      ['/x', '/q'],
      ['/y', '/w'],
      ['[^a]', '[^b]'],
      ['[x]', '[z]'],
      ['| g |', '| gg|'],
      ['| h |', '| hh|'],
      ['w', 'v'],
      ['na', 'nq'],
    ];
    for (let k = 0; k < 8; k++) {
      const [a, b] = pick(swaps);
      const at = cur.indexOf(a, Math.floor(r() * cur.length));
      if (at >= 0) seq.push((cur = cur.slice(0, at) + b + cur.slice(at + a.length)));
    }
    const transform = pick([undefined, (u: string) => `${u}?t=1`, (u: string) => u.toUpperCase()]);
    const post = transform ? { urlTransform: transform } : {};
    const base: PipelineFrameOptions = {
      content: '',
      targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
      remarkPlugins: buildCoreRemarkPlugins([]),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'f-'),
      remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
      preserveForBodyHarvest: r() < 0.5,
      documentId: 'f',
      provenance: 'f',
      incrementalParse: pick([true, 'conservative'] as const),
      defListEnabled: false,
      gfmTaskListItems: true,
      mathFlow: true,
    };
    const session = createPipelineSession();
    const planner = createBlockPlanner();
    const cacheRef = { current: createCache() };
    for (const content of seq) {
      frames++;
      let got: string, want: string;
      try {
        const t = session.parse({ ...base, content });
        const b = planner(t.mdast, t.hast, content);
        got = markup(renderBlocksWithCache(cacheRef, b.plan, b.globalCtx, post, b.linkDefinitions));
        const f = createPipelineSession().parse({ ...base, content, incrementalParse: false });
        const fb = createBlockPlanner()(f.mdast, f.hast, content);
        want = markup(
          renderBlocksWithCache({ current: createCache() }, fb.plan, fb.globalCtx, post, fb.linkDefinitions)
        );
      } catch (e) {
        failures.push({ d, error: String(e), content });
        break;
      }
      if (got !== want) {
        failures.push({
          d,
          mode: base.incrementalParse,
          orphan: base.preserveForBodyHarvest,
          transform: String(transform),
          frameIndex: seq.indexOf(content),
          prev: seq[seq.indexOf(content) - 1],
          content,
          got,
          want,
        });
        break;
      }
    }
  }
  // `CACHE_FUZZ_OUT=<path>` keeps every failure (prev/current frame, both
  // renders) for triage.
  if (env.CACHE_FUZZ_OUT && failures.length > 0) writeFileSync(env.CACHE_FUZZ_OUT, JSON.stringify(failures, null, 1));
  expect(frames).toBeGreaterThan(DOCS * 20);
  expect(failures, JSON.stringify(failures[0])).toEqual([]);
}, 3_600_000);
