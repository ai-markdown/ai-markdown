// @vitest-environment jsdom
/** A mounted renderer updated frame by frame must show what a fresh mount of
 * the same frame shows. Everything a block takes from outside its own source
 * is covered here: earlier raw HTML, definitions, footnote order, positions. */
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, shallowRef, type PropType } from 'vue';
import type { Element } from 'hast';
import { visibleMarkup } from '../../../tests/blocks/visibleMarkup';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownProps, type MarkdownElementContext } from './index';

// A math preview appears one animation frame later. Two mounts would show it at
// different times, so keep it out: previews have their own tests.
beforeAll(() => vi.stubGlobal('requestAnimationFrame', () => 0));
afterAll(() => vi.unstubAllGlobals());

const enginePlugins: AIMarkdownProps['enginePlugins'] = [];
/** Components that print the source position of the node they render. */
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

interface Frame {
  /** One renderer, or the chunks of one document. */
  content: string | readonly string[];
  props?: Partial<AIMarkdownProps>;
}
const strong = ({ children }: MarkdownElementContext) => [h('b', { 'data-slot': 'yes' }, children)];
function mount(first: Frame, slots = {}) {
  const frame = shallowRef(first);
  const host = document.createElement('main');
  const chunk = (content: string, props: object) =>
    h(AIMarkdown, { content, enginePlugins, customComponents: positioned, ...frame.value.props, ...props }, slots);
  const app = createApp({
    render() {
      const { content } = frame.value;
      if (typeof content === 'string') return chunk(content, { documentId: 'f' });
      return h(AIMarkdownDocuments, null, {
        default: () => content.map((text, key) => chunk(text, { key, documentId: 'f', documentIndex: key })),
      });
    },
  });
  app.config.idPrefix = 'app';
  app.config.warnHandler = () => {};
  // Document chunks compare positions, so they must be in the page.
  document.body.append(host);
  app.mount(host);
  return {
    show(next: Frame) {
      frame.value = next;
    },
    async markup() {
      await nextTick();
      if (typeof frame.value.content !== 'string') {
        // Publications travel through a microtask and one more flush.
        await new Promise((resolve) => setTimeout(resolve));
        await nextTick();
      }
      return visibleMarkup(host);
    },
    stop() {
      app.unmount();
      host.remove();
    },
  };
}
async function check(frames: readonly Frame[], slots = {}) {
  const live = mount(frames[0], slots);
  try {
    for (const frame of frames) {
      live.show(frame);
      const got = await live.markup();
      const fresh = mount(frame, slots);
      try {
        expect(got, JSON.stringify(frame.content)).toBe(await fresh.markup());
      } finally {
        fresh.stop();
      }
    }
  } finally {
    live.stop();
  }
}

test.each([true, 'conservative', false] as const)(
  'cross-block changes match a fresh mount with incrementalParse=%s',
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
    for (const frames of cases) await check(frames.map((content) => ({ content, props: { incrementalParse } })));
  }
);

/** Documents that mix raw HTML, footnotes, references, tables and math,
 * streamed in and then edited in place. */
function generator(seed: number) {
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
  const document = () => {
    const body = Array.from({ length: 2 + Math.floor(r() * 5) }, block).join('\n\n');
    const ds = defs
      .filter(() => r() < 0.6)
      .sort(() => r() - 0.5)
      .join(r() < 0.5 ? '\n' : '\n\n');
    return `${body}\n\n${ds}\n`;
  };
  const swaps: Array<[string, string]> = [
    ['/x', '/q'],
    ['/y', '/w'],
    ['[^a]', '[^b]'],
    ['[^b]', '[^a]'],
    ['[x]', '[z]'],
    ['| g |', '| gg|'],
    ['| h |', '| hh|'],
    ['w', 'v'],
    ['na', 'nq'],
    ['w', ''],
  ];
  const edit = (source: string) => {
    const [from, to] = pick(swaps);
    const at = source.indexOf(from, Math.floor(r() * source.length));
    return at < 0 ? source : source.slice(0, at) + to + source.slice(at + from.length);
  };
  const prefixes = (source: string, step: number) => {
    const points = Array.from(source);
    const out: string[] = [];
    for (let i = step; i < points.length; i += step) out.push(points.slice(0, i).join(''));
    return [...out, source];
  };
  const props = (): Partial<AIMarkdownProps> => ({
    streaming: true,
    preserveOrphanReferences: r() < 0.5,
    incrementalParse: pick([true, 'conservative', false] as const),
    ...(r() < 0.4 && { urlTransform: (url: string) => url + '?v=1' }),
  });
  return { r, document, edit, prefixes, props };
}

test('seeded append and rewrite frames match a fresh mount', async () => {
  const { r, document, edit, prefixes, props } = generator(1);
  let count = 0;
  for (let d = 0; d < 12; d++) {
    const options = props();
    const contents = prefixes(document(), 2 + Math.floor(r() * 3));
    for (let k = 0; k < 8; k++) contents.push(edit(contents.at(-1)!));
    const frames: Frame[] = contents.map((content) => ({ content, props: options }));
    frames.push({ content: contents.at(-1)!, props: { ...options, streaming: false } });
    await check(frames, d % 3 === 0 ? { strong, a: strong } : {});
    count += frames.length;
  }
  expect(count).toBeGreaterThan(12 * 20);
}, 30_000);

test('seeded chunks of one document match a fresh mount', async () => {
  const { r, document, edit, prefixes, props } = generator(2);
  for (let d = 0; d < 10; d++) {
    const options = props();
    const chunks = [document(), document(), document()];
    const frames: Frame[] = prefixes(chunks[0], 9).map((content) => ({
      content: [content, ...chunks.slice(1)],
      props: options,
    }));
    for (let k = 0; k < 10; k++) {
      const at = Math.floor(r() * chunks.length);
      chunks[at] = edit(chunks[at]);
      frames.push({ content: [...chunks], props: options });
    }
    await check(frames, d % 3 === 0 ? { strong } : {});
  }
}, 30_000);

test('citing a footnote earlier renumbers the later mark in place', async () => {
  // Its number stays, only the occurrence moves: no block is replaced for it.
  const frames = [{ content: ['x', 'see[^n]\n\n[^n]: note'] }, { content: ['x[^n]', 'see[^n]\n\n[^n]: note'] }];
  await check(frames);
  const live = mount(frames[0]);
  try {
    await live.markup();
    const mark = document.querySelector('sup')!;
    const id = mark.querySelector('a')!.id;
    live.show(frames[1]);
    await live.markup();
    expect(document.querySelectorAll('sup')[1]).toBe(mark);
    expect(mark.querySelector('a')!.id).not.toBe(id);
  } finally {
    live.stop();
  }
});
