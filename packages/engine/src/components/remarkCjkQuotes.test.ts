/**
 * The `smartypants` engine plugin is `remarkCjkQuotes` then
 * `remark-smartypants`, and `pangu` runs after both. SmartyPants alone made
 * both quotes of `中文"引号"中文` closers (a CJK character is a word to it);
 * pangu-before-SmartyPants cured that and broke `中文'引号'中文` instead,
 * because pangu pads each straight `'` on its own. The pass here curls the
 * quotes that touch CJK text by pairing, and the pins below are the outputs
 * of the WHOLE display chain — the only thing a reader sees.
 */
import { describe, expect, test } from 'vitest';
import type { Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Root as MdastRoot } from 'mdast';
import remarkMath from 'remark-math';
import remarkPangu from 'remark-pangu';
import remarkParse from 'remark-parse';
import remarkSmartypants from './remarkSmartypants';
import { unified } from 'unified';
import remarkCjkQuotes, { curlCjkQuotes } from './remarkCjkQuotes';
import { buildCoreRehypePlugins, buildCoreRemarkPlugins } from './pluginChain';
import { parseStage, transformStage } from './markdown';
import { sanitizeSchema } from './sanitizeSchema';
import { defaultEnginePlugins, pangu, smartypants } from '../plugins/catalog';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';
import { CATALOG } from './incrementalParse/testPluginCatalog';
import { assertStreamEquivalence, runFull } from './incrementalParse/spliceArbiterHarness';

function textOf(node: HastRoot | HastContent): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element' || node.type === 'root') return node.children.map(textOf).join('');
  return '';
}

function renderHast(markdown: string, enginePlugins: readonly AIMarkdownEnginePlugin[]): HastRoot {
  return transformStage(
    parseStage({
      children: markdown,
      remarkPlugins: buildCoreRemarkPlugins(enginePlugins),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, ''),
      remarkRehypeOptions: { allowDangerousHtml: true, clobberPrefix: '' },
    })
  );
}

function renderText(markdown: string, enginePlugins: readonly AIMarkdownEnginePlugin[] = defaultEnginePlugins): string {
  return textOf(renderHast(markdown, enginePlugins)).trim();
}

/** Unwrap `[plugin, options]` tuples to the plugin function for identity comparison. */
function chainShape(enginePlugins: readonly AIMarkdownEnginePlugin[]): unknown[] {
  return buildCoreRemarkPlugins(enginePlugins).map((entry) => (Array.isArray(entry) ? entry[0] : entry));
}

function mdastOf(markdown: string, plugins: Array<() => (tree: MdastRoot) => void> = []): MdastRoot {
  const processor = unified().use(remarkParse).use(remarkMath);
  for (const plugin of plugins) processor.use(plugin);
  return processor.runSync(processor.parse(markdown)) as MdastRoot;
}

describe('the display chain — quotes beside CJK text', () => {
  // input → output of the whole default chain (removeComments, smartypants,
  // pangu). The pangu spacing around `“…”` is pangu's own rule; it leaves
  // `‘…’` alone.
  const cases: Array<[string, string]> = [
    ['中文"引号"中文', '中文 “引号” 中文'],
    ["中文'引号'中文", '中文‘引号’中文'],
    ["中文 '引号' 中文", '中文 ‘引号’ 中文'],
    ['中文"English"中文', '中文 “English” 中文'],
    ['中文"多"个"引号"了', '中文 “多” 个 “引号” 了'],
    ['English "quote" 中文', 'English “quote” 中文'],
    ['中文"English" 中文"引号"中文', '中文 “English” 中文 “引号” 中文'],
    ['中文"English quote" 中文', '中文 “English quote” 中文'],
    ['中文 "English quote"中文', '中文 “English quote” 中文'],
    ['日本語"引用"です', '日本語 “引用” です'],
    ['한국어"인용"입니다', '한국어“인용”입니다'],
    // Pairing across inline markup inside one block (emphasis, strong,
    // link), across a soft line break (a `break` node after remark-breaks),
    // nested inside curly quotes, and beside inline code (opaque ink).
    ["中文'*引号*'中文", '中文‘引号’中文'],
    ['中文"*引号*"中文', '中文 “引号” 中文'],
    ['中文"[链接](http://x)"中文', '中文 “链接” 中文'],
    ['中文"引号\n引号"中文', '中文 “引号\n引号” 中文'],
    ["中文'引号\n引号'中文", '中文‘引号\n引号’中文'],
    ["“他说：'引号'”", '“他说：‘引号’”'],
    ['中文"`code`"中文', '中文 “code” 中文'],
    ["中文'`code`'中文", '中文‘code’中文'],
    ["台北's population", '台北’s population'],
    ["中文's", '中文’s'],
    ["東京's 夜景", '東京’s 夜景'],
    ["他说台北's", '他说台北’s'],
    ["``中文''", '“中文”'],
    ["中文''", '中文”'],
    ["he said ``中文''", 'he said “中文”'],
    ['他说"甲\'\'又说"乙"。', '他说 “甲” 又说 “乙”。'],
    ["中文'*90s*", '中文’90s'],
    ["'90s的音乐", '’90s 的音乐'],
    ["上世纪'90s的音乐", '上世纪’90s 的音乐'],
    ["他写'台北's 夜景'为题", '他写‘台北’s 夜景’为题'],
    ["术语're-entry'在此", '术语‘re-entry’在此'],
    ["把'甲''乙'连起来", '把‘甲’‘乙’连起来'],
    ["把'甲'**'乙'**连起来", '把‘甲’‘乙’连起来'],
    ["选中'*90s*'标签", '选中‘90s’标签'],
    ["写作'*90s𠮷*'即可", '写作‘90s𠮷’即可'],
    ["按'S'键", '按‘S’键'],
    ["用's'表示", '用‘s’表示'],
    ["中文'90s", '中文’90s'],
    ["台北 isn't", '台北 isn’t'],
    ["我don't知道", '我 don’t 知道'],
    ["台北's and 'word'", '台北’s and ‘word’'],
    ["术语'[école](url)'在此", '术语‘école’在此'],
    ['“甲\'\'又说"乙"。', '“甲” 又说 “乙”。'],
    ["台北's 中文''", '台北’s 中文”'],
    // Latin prose: SmartyPants' output, unchanged by the pass — and the
    // apostrophes do not disturb the pair state of a CJK pair after them.
    ["it's", 'it’s'],
    ["'90s", '’90s'],
    ["don't and '90s and 中文'引号'中文", 'don’t and ’90s and 中文‘引号’中文'],
    ["中文'引号'中文 don't", '中文‘引号’中文 don’t'],
    ['a"b"c', 'a”b”c'],
    ['"quoted" text', '“quoted” text'],
    ['He said "hello" -- and "quoted" text...', 'He said “hello” — and “quoted” text…'],
  ];
  test.each(cases)('%s', (input, expected) => {
    expect(renderText(input)).toBe(expected);
  });

  test.each([
    ["他说'Python很好'然后走了", '他说‘Python很好’然后走了'],
    ["使用'React组件'来渲染", '使用‘React组件’来渲染'],
    ["称为'Git仓库'的东西", '称为‘Git仓库’的东西'],
    ["这个'API接口'很好用", '这个‘API接口’很好用'],
    ["叫'iPhone手机'吧", '叫‘iPhone手机’吧'],
    ["选择'TypeScript版本'后", '选择‘TypeScript版本’后'],
    ["在'main分支'上", '在‘main分支’上'],
    ["台北's population and 他说'你好'然后", '台北’s population and 他说‘你好’然后'],
    ["台北's 和 '甲'", '台北’s 和 ‘甲’'],
    ["'80s和'90s的歌", '’80s和’90s的歌'],
    ["我爱'90s音乐'了", '我爱‘90s音乐’了'],
    ["他说'它是'OK'的'", '他说‘它是’OK’的’'],
    ["这叫'rock'n'roll'吧", '这叫‘rock’n’roll’吧'],
    ["写作'*90s𠮷*'即可", '写作‘90s𠮷’即可'],
    ["𠮷'即", '𠮷‘即'],
  ])('smartypants only: %s', (input, expected) => {
    expect(renderText(input, [smartypants])).toBe(expected);
  });

  test('the pass alone leaves Latin-only quotes untouched for SmartyPants', () => {
    for (const value of ["it's", "'90s", 'a"b"c', '"quoted" text', 'He said "hello"']) {
      expect(curlCjkQuotes(value)).toBeNull();
    }
  });
});

describe('the display chain — unbalanced quotes and CJK punctuation', () => {
  test('an opening quote with no closer stays an opening quote', () => {
    expect(renderText('中文"引号')).toBe('中文 “引号');
    expect(renderText("中文'引号")).toBe('中文‘引号');
  });

  test('a lone quote between two CJK characters opens (pinned: the pair state starts closed)', () => {
    expect(renderText('引号"中文')).toBe('引号 “中文');
    expect(renderText("引号'中文")).toBe('引号‘中文');
  });

  test('a quote after a fullwidth colon opens; one after a fullwidth stop closes', () => {
    expect(renderText('他说："你好。"')).toBe('他说：“你好。”');
    expect(renderText("他说：'你好。'")).toBe('他说：‘你好。’');
  });

  test('a quote before a fullwidth comma closes', () => {
    expect(renderText('中文"引号"，中文')).toBe('中文 “引号”，中文');
  });

  test('quotes inside fullwidth parentheses pair', () => {
    expect(renderText('中文（"引号"）中文')).toBe('中文（“引号”）中文');
  });

  test('a quote ending the node closes even when the pair state is closed', () => {
    expect(curlCjkQuotes('引号"')).toBe('引号”');
    expect(curlCjkQuotes('中文 引号"')).toBe('中文 引号”');
  });

  test('a Latin word before the quote closes it', () => {
    expect(curlCjkQuotes('English"中文')).toBe('English”中文');
  });
});

describe('remarkCjkQuotes — scope', () => {
  test('only text nodes change; inline code, code blocks, html and math keep straight quotes', () => {
    const md = '中文`"code"`中文\n\n```\n中文"引号"中文\n```\n\n<div title="中文">中文"引号"</div>\n\n$$\n"中文"\n$$';
    const tree = mdastOf(md, [remarkCjkQuotes]);
    const values: string[] = [];
    const walk = (node: { type: string; value?: string; children?: unknown[] }): void => {
      if (typeof node.value === 'string') values.push(`${node.type}:${node.value}`);
      for (const child of node.children ?? []) walk(child as never);
    };
    walk(tree as never);
    expect(values).toEqual([
      'text:中文',
      'inlineCode:"code"',
      'text:中文',
      'code:中文"引号"中文',
      'html:<div title="中文">中文"引号"</div>',
      'math:"中文"',
    ]);
  });

  test('pairing spans inline markup within the block: text is never moved between nodes', () => {
    // `"引号**强调**"中文` is three text nodes; the third's quote closes
    // because the state carries across the block's text nodes.
    expect(renderText('"引号**强调**"中文')).toBe('“引号强调” 中文');
    expect(renderText('**强调**"引号"')).toBe('强调“引号”');
    const tree = mdastOf("中文'*引号*'中文", [remarkCjkQuotes]);
    const paragraph = tree.children[0] as { children: Array<{ type: string; value?: string; children?: unknown[] }> };
    expect(paragraph.children.map((c) => c.type)).toEqual(['text', 'emphasis', 'text']);
    expect(paragraph.children[0].value).toBe('中文‘');
    expect(paragraph.children[2].value).toBe('’中文');
    expect((paragraph.children[1].children as Array<{ value: string }>)[0].value).toBe('引号');
  });

  test('the pair state is per block: a heading, a paragraph and a table cell each start closed', () => {
    expect(renderText('# 标题"引号"中文')).toBe('标题 “引号” 中文');
    expect(renderText('中文"引号\n\n引号"中文')).toBe('中文 “引号\n引号 “中文');
    expect(renderText('| 中文"引号" | b |\n| --- | --- |\n| c | d |')).toContain('中文 “引号”');
  });

  test('a definite closer in another block cannot turn an apostrophe into an opener', () => {
    const blocks = ["台北's", "word'下文"];
    expect(renderText(blocks.join('\n\n'))).toBe(blocks.map((block) => renderText(block)).join('\n'));
  });

  test('decade boundaries and apostrophes read whole code points across leaves', () => {
    expect(curlCjkQuotes("'90s𠮷")).toBe('’90s𠮷');
    expect(curlCjkQuotes("𠮷'é")).toBe('𠮷’é');
    // An astral Latin letter continues the word, so this is no decade.
    expect(curlCjkQuotes("𠮷'90s𝼄")).toBe('𠮷‘90s𝼄');
    expect(renderText("𠮷'*90s𠮷*'即可")).toBe('𠮷‘90s𠮷’即可');
  });

  test.each(['one text leaf', 'many text leaves'])('16,000-quote look-ahead scales linearly with %s', (layout) => {
    const transform = remarkCjkQuotes();
    const fastest = (count: number): number => {
      const perLeaf = layout === 'one text leaf' ? count : 4;
      const value = "台北's".repeat(perLeaf);
      let best = Infinity;
      for (let sample = 0; sample < 7; sample++) {
        const children = Array.from({ length: count / perLeaf }, () => ({ type: 'text' as const, value }));
        const tree: MdastRoot = { type: 'root', children: [{ type: 'paragraph', children }] };
        const start = performance.now();
        transform(tree);
        best = Math.min(best, performance.now() - start);
      }
      return best;
    };
    // Eight times the input, with room for timer jitter, allocation and slower CI workers.
    const baseline = fastest(2000);
    expect(fastest(16000)).toBeLessThan(Math.max(25, 24 * baseline));
  });

  test('positions are preserved and the original node is not mutated', () => {
    const tree = mdastOf('中文"引号"中文');
    const paragraph = tree.children[0];
    if (paragraph.type !== 'paragraph') throw new Error('expected a paragraph');
    const textBefore = paragraph.children[0];
    remarkCjkQuotes()(tree);
    const textAfter = paragraph.children[0];
    if (textAfter.type !== 'text' || textBefore.type !== 'text') throw new Error('expected text');
    expect(textAfter).not.toBe(textBefore);
    expect(textAfter.value).toBe('中文“引号”中文');
    expect(textAfter.position).toEqual(textBefore.position);
    expect(textBefore.value).toBe('中文"引号"中文');
  });

  test('astral CJK (Han extension B) counts as a CJK neighbour', () => {
    expect(curlCjkQuotes('𠀀"引号"𠀀')).toBe('𠀀“引号”𠀀');
  });

  test('the two quote kinds pair independently', () => {
    expect(curlCjkQuotes('中文"引\'号"中文')).toBe('中文“引‘号”中文');
  });

  test('the canonical chain runs the pass before SmartyPants and pangu after both, whatever the caller order', () => {
    for (const selection of [
      [smartypants, pangu],
      [pangu, smartypants],
    ]) {
      const shape = chainShape(selection);
      const iCjk = shape.indexOf(remarkCjkQuotes);
      const iSmarty = shape.indexOf(remarkSmartypants);
      const iPangu = shape.indexOf(remarkPangu);
      expect(iCjk).toBeGreaterThan(-1);
      expect(iSmarty).toBeGreaterThan(iCjk);
      expect(iPangu).toBeGreaterThan(iSmarty);
    }
    // Only the `smartypants` plugin selects the pass.
    const shape = chainShape([pangu]);
    expect(shape).not.toContain(remarkCjkQuotes);
    expect(shape).not.toContain(remarkSmartypants);
    expect(shape).toContain(remarkPangu);
  });
});

describe('remarkCjkQuotes — streaming', () => {
  const config = CATALOG.find((entry) => entry.label === 'defaults-all-on')!;
  const doc =
    '第一段"引号"中文。\n\n他说："你好。" and "Latin" text.\n\n中文\'引号\'中文 and 中文 \'引号\' 中文\n\n中文"多"个"引号"了\n';

  test('char-granular frames are each equal to a full parse, and the last frame is the settled output', () => {
    const frames: string[] = [];
    for (let i = 1; i <= doc.length; i++) frames.push(doc.slice(0, i));
    const stats = assertStreamEquivalence('cjk quotes', frames, config);
    expect(stats.incrementalFrames).toBeGreaterThan(0);
    expect(
      textOf(runFull(doc, config).hast as HastRoot)
        .trim()
        .split('\n')
    ).toEqual([
      '第一段 “引号” 中文。',
      '他说：“你好。” and “Latin” text.',
      '中文‘引号’中文 and 中文 ‘引号’ 中文',
      '中文 “多” 个 “引号” 了',
    ]);
  });
});

describe('remarkCjkQuotes — whitespace and MDX code', () => {
  test('U+0085 is whitespace, as SmartyPants reads it', () => {
    expect(curlCjkQuotes("中文'\u0085下文")).toBe('中文’\u0085下文');
  });

  test('text in an MDX script or style element or a fragment is left alone', () => {
    const tree = {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [
            { type: 'text', value: '前 ' },
            { type: 'mdxJsxTextElement', name: 'script', children: [{ type: 'text', value: 'const city = "台北"' }] },
            { type: 'mdxJsxTextElement', name: null, children: [{ type: 'text', value: '"台北"' }] },
            { type: 'text', value: ' 后"中文"' },
          ],
        },
      ],
    } as unknown as MdastRoot;
    remarkCjkQuotes()(tree);
    const children = (
      tree.children[0] as unknown as { children: Array<{ value?: string; children?: Array<{ value: string }> }> }
    ).children;
    expect(children[1].children![0].value).toBe('const city = "台北"');
    expect(children[2].children![0].value).toBe('"台北"');
    expect(children[3].value).toBe(' 后“中文”');
  });
});
