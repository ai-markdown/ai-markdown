import { expect, test } from 'vitest';
import { createSSRApp, defineComponent, h, type PropType } from 'vue';
import { renderToString } from '@vue/server-renderer';
import type { Element } from 'hast';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  defaultUrlTransform,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createPipelineSession, type PipelineFrameOptions } from '@ai-markdown/core';
import { createTreeRenderer, renderTree } from './render';

const positioned = Object.fromEntries(
  ['p', 'a', 'b', 'li', 'img', 'td', 'strong'].map((tag) => [
    tag,
    defineComponent({
      props: { node: { type: Object as PropType<Element>, required: true } },
      setup:
        (props, { slots }) =>
        () => {
          const pos = props.node.position;
          return h(tag, { 'data-at': pos ? `${pos.start.offset}-${pos.end.offset}` : '-' }, slots.default?.());
        },
    }),
  ])
);

const options = {
  registry: null,
  sym: null,
  clobberPrefix: 'f-',
  sanitizeSchema,
  urlTransform: defaultUrlTransform,
  customComponents: positioned,
  slots: {},
  streaming: true,
  metadata: undefined,
};
const base: PipelineFrameOptions = {
  content: '',
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  remarkPlugins: buildCoreRemarkPlugins([]),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, options.clobberPrefix),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  preserveForBodyHarvest: true,
  documentId: 'f',
  provenance: 'f',
  incrementalParse: true,
  defListEnabled: false,
  gfmTaskListItems: true,
  mathFlow: true,
};
const markup = (children: ReturnType<typeof renderTree>) =>
  renderToString(createSSRApp({ render: () => h('main', children) }));
async function check(frames: string[], config = base, renderOptions = options) {
  const session = createPipelineSession();
  const render = createTreeRenderer();
  for (const content of frames) {
    const frame = session.parse({ ...config, content });
    const fresh = createPipelineSession().parse({ ...config, content, incrementalParse: false });
    expect(await markup(render(frame.hast, renderOptions)), content).toBe(
      await markup(renderTree(fresh.hast, renderOptions))
    );
  }
}

test.each([true, 'conservative', false] as const)(
  'cross-block changes match a fresh parse with incrementalParse=%s',
  async (incrementalParse) => {
    const cases = [
      ['[^a]: A\n\n    [^b]: B\n\nNext[^c].\n\n[^c]: C', '[^a]: Axxxx\n\n[^b]: B\n\nNext[^c].\n\n[^c]: C'],
      ['<xmp>[r]\n\n<select>[y]\n\n[y]: /y', '<xmp>[r]\n\n<select>[y]\n\n[y]: /y\n[r]: /r'],
      ['<b> x\n\nSee[^a].\n\n[^a]: n', '<b> x\n\nSee[^a].\n\n[^a]: na', '<b> x\n\nSee[^a].\n\n[^a]: na b'],
      ['[x]: /u\n2. [y]\n\n[y]: /y', '-------\n2. [y]\n\n[y]: /y'],
      ['<xmp>[r]\n\n<a href="/go">go</a> *ok*\n\n', '<xmp>[r]\n\n<a href="/go">go</a> *ok*\n\n[r]: /u'],
      ['A <select> B[^f]\n\n[^f]: foo', 'A <select> B[^f]\n\n[^f]: foobar'],
      ['See ![[^f](/u)][y].\n\n[y]: /img', 'See ![[^f](/u)][y].\n\n[y]: /img\n\n[^f]: note'],
      ['See[^1].\n\n[^1]: note\n\nA <a href="/a">x', 'See[^1].\n\n[^1]: note\n\nA <a href="/a">x</a>'],
      [
        '<select>x\n\nSee[^a].\n\n[^a]: note',
        '<select>x\n\nSee[^a].\n\n[^a]: note more',
        '<select>x\n\nPara 1\n\n$a$',
        '<select>x\n\nPara 1 and 2\n\n$a$',
        '# <table> [^c]\n\n> <caption> <tr> [^a',
        '# <table> [^c]\n\n> <caption> <tr> [^a] </style',
        '<div>\n</h1> <style>\n</div>\n\n- <a href="/h"> <title> </a',
        '<div>\n</h1> <style>\n</div>\n\n- <a href="/h"> <title> </a> </textarea',
      ],
      [
        'A ![<xmp>][r]\n\nB <b>hi</b> extra',
        'A ![<xmp>][r]\n\nB <b>hi</b> extra\n\n[r]: /r',
        'A ![<form>][r]\n\nB <form>hi</form> extra',
        'A ![<form>][r]\n\nB <form>hi</form> extra\n\n[r]: /r',
      ],
      ['Hi ![[^a][b]](img.png)\n\n[b]: /1', 'Hi ![[^a][b]](img.png)\n\n[b]: /1\n\n[^a]: note'],
      [
        '<b>x\n\n<table>\n\n- <td> a',
        '<b>x\n\n<table>\n\n- <td> ab',
        '<details>\n\n<table>\n\n- <td> a',
        '<details>\n\n<table>\n\n- <td> ab',
      ],
      ['<div>\n<select> [x][y] w w\n</div>\n\n*e', '<div>\n<select> [x][y] w w\n</div>\n\n*e*\n\n[x]: /x'],
      ['<b>x\n\nHello', '<b>x\n\nHello world'],
      ['![see [x] [y]](/i)\n\n', '![see [x] [y]](/i)\n\n[x]: /x\n'],
      ['<details>\n\n![see [x]](/i)\n\n', '<details>\n\n![see [x]](/i)\n\n[x]: /x\n'],
      ['<details>\n\n![a [x]](/img.png)\n\n</details>\n', '<details>\n\n![a [x]](/img.png)\n\n</details>\n\n[x]: /u\n'],
      [
        'A [te <math><a href="/z"> w  xt][r] tail\n\nB [x](/y) plain\n\n[r]: /o',
        'A [te <math><a href="/z"> w  xt][r] tail\n\nB [x](/y) plain\n\n[r]: /old',
      ],
      [
        'A ![<strong>][r] tail\n\nB [x][y]</strong> plain\n\n[y]: /y\n',
        'A ![<strong>][r] tail\n\nB [x][y]</strong> plain\n\n[y]: /y\n[r]: /r\n',
      ],
      [
        '[^a]: note\n\n\n\nA <button>x',
        '\n\n[^a]: note\n\nA <button>x',
        '[^a]: note\n\n\n\n<details>\n\nHi',
        '\n\n[^a]: note\n\n<details>\n\nHi',
      ],
      ['A <i><style>xx\n\nB', 'AA <i><style>x\n\nB'],
    ];
    for (const frames of cases) await check(frames, { ...base, incrementalParse });
  }
);

test('seeded append and rewrite frames match a fresh parse and whole-root conversion', async () => {
  const DOCS = 12;
  let seed = 1;
  const r = () => (seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0) / 2 ** 32;
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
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
    seq.push(doc);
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
    await check(
      seq,
      { ...base, preserveForBodyHarvest: r() < 0.5, incrementalParse: pick([true, 'conservative'] as const) },
      d % 3 === 0 ? { ...options, urlTransform: (url: string) => url + '?v=1' } : options
    );
    frames += seq.length;
  }
  expect(frames).toBeGreaterThan(DOCS * 20);
}, 30_000);
