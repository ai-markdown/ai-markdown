import fc from 'fast-check';
import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { expect, onTestFinished, test, vi } from 'vitest';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  buildCrossChunkHandlers,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  EngineRawHtmlDepthError,
  extendSanitizeSchema,
  preprocessAIMDFrame,
  renderMathPreview,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createMathPreviewSession, createPipelineSession, type PipelineFrameOptions } from './index';
import * as pipeline from './pipelineSession';

function config(cross = false, plugins = true, labels = {}) {
  const opts: PipelineFrameOptions = {
    content: '',
    targetPhantoms: {
      missingFootnotes: new Set(cross ? ['Y'] : []),
      missingLinks: new Set(cross ? ['EXT'] : []),
    },
    documentId: 'test',
    provenance: 'test',
    incrementalParse: true,
    defListEnabled: plugins,
    gfmTaskListItems: true,
    mathFlow: true,
    remarkPlugins: buildCoreRemarkPlugins(plugins ? defaultEnginePlugins : []),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'test-', { provenance: 'test', accessibilityLabels: labels }),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(plugins, labels),
    handlers: cross ? buildCrossChunkHandlers() : undefined,
    preserveForBodyHarvest: cross,
  };
  return opts;
}

function find(tree: Root, cls: string) {
  const nodes: Element[] = [];
  visit(tree, 'element', (node) => {
    const classes = node.properties.className;
    if (Array.isArray(classes) && classes.includes(cls)) nodes.push(node);
  });
  return nodes;
}

function textContent(tree: Root | Element) {
  let value = '';
  visit(tree, 'text', (node) => {
    value += node.value;
  });
  return value;
}

// Compare against an independently closed input. Only the final formula's
// hidden annotation and the source coordinates of a different input can
// differ. Visible glyphs, neighbors, destinations, footnotes and table
// columns are all part of the oracle.
function shape(tree: Root) {
  const math = find(tree, 'katex').at(-1);
  return JSON.stringify(tree, (key, value) => {
    if (key === 'position') return undefined;
    if (math && value === math) return { ...math, children: math.children.slice(-1) };
    return value;
  });
}

test('display is a read-only projection across containers, frozen prefixes and reference scopes', () => {
  const generated = fc.record({
    container: fc.constantFrom(
      ['', ''],
      ['> ', '> '],
      ['- ', '  '],
      ['> - ', '>   '],
      ['1. ', '   '],
      ['- one\n- two\n- ', '  '],
      ['| A | B |\n|---|---|\n| [left](/test) | ', ''],
      ['**解释** $a$ 与 ', ''],
      ['**解释** $a$ 与:\n', ''],
      ['- 解释 $a$:\n  ', '  '],
      ['> 解释 $a$ <span>x</span>:\n> ', '> ']
    ),
    opener: fc.constantFrom('$', '$$', '\\(', '\\[', '$$\n', '\\[\n', '```math\n'),
    formula: fc.constantFrom(
      ['x_i', 'x_i'],
      ['\\frac{a', '\\frac{a}{}'],
      ['\\ce{H2O', '\\ce{H2O}'],
      ['P(A | B', 'P(A | B']
    ),
    cross: fc.boolean(),
    plugins: fc.boolean(),
    mode: fc.constantFrom(true, false, 'conservative' as const),
  });
  fc.assert(
    fc.property(generated, ({ container: [start, indent], opener, formula: [tex, complete], cross, plugins, mode }) => {
      const block = opener.endsWith('\n');
      fc.pre(!(block && (start.includes('|') || start.endsWith('与 '))));
      fc.pre(!(opener.startsWith('`') && tex.includes('|')));
      // The open formula is a display there, the closed one is not.
      fc.pre(!(opener === '$$' && start.endsWith('\n> ')));
      const configHere = config(cross, plugins);
      const prefix = cross
        ? '[ext][EXT] [^y] [^n]\n\n[^n]: note\n\n'
        : '[ref][id] [^n]\n\n[id]: /test\n\n[^n]: note\n\n';
      const session = createPipelineSession();
      const display = createMathPreviewSession(sanitizeSchema, 'test-');
      const latexPreprocessor = createIncrementalLatexPreprocessor({
        enginePlugins: plugins ? defaultEnginePlugins : [],
        freezeThreshold: 0,
        backoff: false,
      });
      const first = preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor });
      session.parse({ ...configHere, content: first.text, incrementalParse: mode });
      const source = prefix + start + opener + (block ? indent : '');
      const frame = preprocessAIMDFrame(source + tex, { streaming: true, latexPreprocessor });
      const options = { ...configHere, content: frame.text, incrementalParse: mode };
      const formal = session.parse(options);
      const before = JSON.stringify(formal);
      const view = display.project(options, formal, frame.tail, frame.tail);
      const close = opener.startsWith('`')
        ? '```'
        : opener === '\\('
          ? '\\)'
          : opener.startsWith('\\[')
            ? '\\]'
            : opener.trim();
      const closed = preprocessAIMDFrame(source + complete + (block ? '\n' + indent : '') + close).text;
      const expected = createPipelineSession().parse({ ...options, content: closed, incrementalParse: false });
      expect(shape(view)).toBe(shape(expected.hast));
      expect(find(view, 'katex-html').length).toBe(start.includes('$a$') ? 2 : 1);
      expect(view.children[0]).toBe(formal.hast.children[0]);
      expect(JSON.stringify(formal)).toBe(before);
      expect(display.project(options, formal, undefined)).toBe(formal.hast);
    }),
    { seed: 121847, numRuns: 128 }
  );
}, 15000);

test.each([
  // The formula is a display while it is open and inline once it is closed.
  ['- 说明\n    $$x_i', '说明\nx_i', 0],
  ['说明\\\n$$x_i', '说明', 1],
  ['说明 ![图](/i)\\\n$$x_i', '说明', 1],
  ['- **说明**\n  \\[\n  x_i', '说明', 1],
  ['说明\n$$x_i', '说明', 1],
])('a formula on the line below text is shown once: %j', (content, text, formulas) => {
  const frame = preprocessAIMDFrame(content, { streaming: true });
  const options = { ...config(false, false), content: frame.text, incrementalParse: false };
  const formal = createPipelineSession().parse(options);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, frame.tail, frame.tail);
  expect(find(view, 'katex-html')).toHaveLength(formulas);
  const shown = textContent(view).trim();
  if (formulas === 0) expect(shown).toBe(text);
  else expect(shown.startsWith(text) && !shown.includes('\\')).toBe(true);
});

// Core session seed 989847455. The list owns the opener even when HTML
// repair has put the list in a formatting element with a stale range.
test('a moved list does not show both the open display and its inline preview', () => {
  const raw = '[^a]: note\n\n<b> [a]\n\n- [a]\n    $$x_i';
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  expect(tail?.kind).toBe('inline');
  const options = { ...config(true), content: text };
  const formal = createPipelineSession().parse(options);
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  for (const ready of [undefined, tail]) {
    const view = preview.project(options, formal, tail, ready);
    expect(find(view, 'katex-html')).toHaveLength(0);
    expect(textContent(view)).toContain('[a]\nx_i\n');
  }
});

// Core session seed 448605551. HTML repair splits the formatting element
// across blocks. An anchor in the second copy cannot trim the first one.
test.each(['b', 'i', 'em'])('a split <%s> cannot duplicate raw display text', (tag) => {
  const raw = '[^a]: note\n\n[^a] <' + tag + '> [link](/u)\\\n\\[\nx_i + y\n\\';
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  expect(tail?.kind).toBe('display');
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  expect(preview.project(options, formal, tail, tail)).toBe(formal.hast);
});

test.each([
  ['说明 [a](/u):\n\\[\nx + y', '说明 a:'],
  ['说明 <span>\n\\[\nx + y', '说明'],
  ['<span>说明\n\\[\nx + y', '说明'],
  // Core session seed 645811235. HTML repair moves list text into the paragraph.
  ['<select> w\n\n- [a] </select>\n    \\[\n    x', 'w\n\n[a]'],
])('a display ends the paragraph above it while it is open: %j', (content, above) => {
  const frame = preprocessAIMDFrame(content, { streaming: true });
  const options = { ...config(false, false), content: frame.text, incrementalParse: false };
  const formal = createPipelineSession().parse(options);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, frame.tail, frame.tail);
  expect(textContent(view.children[0] as Element).trim()).toBe(above);
  expect(find(view, 'katex-html')).toHaveLength(1);
});

test.each(['<a href="/h">\n\n```math\nx', '- [a](/h)\n- b $x_i', '> [a](/h)\n> \\[\n> x'])(
  'a copied element shares no properties with the page: %j',
  (content) => {
    const frame = preprocessAIMDFrame(content, { streaming: true });
    const options = { ...config(false, false), content: frame.text, incrementalParse: false };
    const formal = createPipelineSession().parse(options);
    const preview = createMathPreviewSession(sanitizeSchema, 'test-');
    const page = new Map<unknown, Element>();
    visit(formal.hast, 'element', (node) => void page.set(node.properties, node));
    for (const ready of [undefined, frame.tail]) {
      const view = preview.project(options, formal, frame.tail, ready);
      if (ready) expect(view).not.toBe(formal.hast);
      visit(view, 'element', (node) => void expect(page.get(node.properties) ?? node).toBe(node));
    }
  }
);

// Core session seed 1085638449. Editing the body invalidates the previous
// preview. Even an invisible fallback must preserve the exact source text.
test.each(['\n\n ', '\n\n y'])('an edited math fence keeps its literal %j', (literal) => {
  const base = config(false, false);
  const parser = createPipelineSession();
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  const frame = (body: string) => {
    const { text, tail } = preprocessAIMDFrame('```math\n' + body, { streaming: true });
    if (!tail?.marker) throw new Error('Expected an open math fence');
    const options = { ...base, content: text };
    return { options, formal: parser.parse(options), tail };
  };
  const previous = frame('x ');
  preview.project(previous.options, previous.formal, previous.tail, previous.tail);
  const { options, formal, tail } = frame(literal);
  const view = preview.project(options, formal, tail, previous.tail);
  expect(view.children).toEqual([{ type: 'text', value: literal }]);
});

// Core session seed 274342646. The literal belongs to an open HTML pre.
test.each(['x + y\n`', '\n\n '])('a math fallback in pre keeps the exact literal %j', (literal) => {
  const prefix = 'x    >\n    ```\t<pre>\n\n```m\n```\n';
  const { text, tail } = preprocessAIMDFrame(prefix + '```math\n' + literal, { streaming: true });
  expect(tail?.kind).toBe('fence');
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, tail);
  const pre = view.children.at(-1);
  if (pre?.type !== 'element' || pre.tagName !== 'pre') throw new Error('Expected an open pre');
  expect(pre.children.at(-1)).toEqual({ type: 'text', value: literal });
});

// Core session seed 296898075. A note may render in a footer or not at all.
// Its unfinished formula must never displace the last display in the body.
test.each([false, true])('an open display in a note preserves the body (referenced=%s)', (referenced) => {
  const prefix = (referenced ? 'See [^a].\n\n' : '') + '$$\ne = mc^2\n$$\n\n[^a]: note\n\n';
  const { text, tail } = preprocessAIMDFrame(prefix + '\t$$\r\n  ', { streaming: true });
  if (!tail?.marker) throw new Error('Expected an open display');
  const options = { ...config(false, false), content: text };
  const formal = createPipelineSession().parse(options);
  expect(formal.mdast.children.at(-1)?.type).toBe('footnoteDefinition');
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  for (const ready of [undefined, tail]) {
    const view = preview.project(options, formal, tail, ready);
    expect(view).toBe(formal.hast);
  }
});

// Core session seed 2142035543. Repairing the table moves both the fence
// and the footer into a list whose source ends before the fence.
test.each([false, true])('a relocated math fence keeps its own preview and footer (referenced=%s)', (referenced) => {
  const prefix = '- w' + (referenced ? ' [^a]' : '') + '\n- <table> w\n\n> </table>\n\n[^a]: note\n\n';
  const { text, tail } = preprocessAIMDFrame(prefix + '```math\nx + ', { streaming: true });
  if (!tail?.marker) throw new Error('Expected an open fence');
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const before = JSON.stringify(formal.hast);
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  const waiting = preview.project(options, formal, tail);
  expect(find(waiting, 'katex')).toHaveLength(0);
  expect(textContent(waiting)).toContain('x + ');
  const drawn = preview.project(options, formal, tail, tail);
  expect(find(drawn, 'katex-html')).toHaveLength(1);
  expect(find(drawn, 'katex-mathml')).toHaveLength(0);
  for (const view of [waiting, drawn]) expect(find(view, 'footnotes')).toEqual(find(formal.hast, 'footnotes'));
  expect(JSON.stringify(formal.hast)).toBe(before);
});

// The last span is an earlier, complete formula if HTML swallowed the open fence.
test.each(['<iframe>w', '<title>w', '<select>w', '<template>w'])(
  'a fence lost inside %s leaves earlier math alone',
  (tag) => {
    const raw = '```math\np + q\n```\n\n' + tag + '\n\n```math\n\\frac{a';
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    if (!tail?.marker) throw new Error('Expected an open fence');
    const options = { ...config(), content: text };
    const formal = createPipelineSession().parse(options);
    expect(find(formal.hast, 'katex-mathml')).toHaveLength(1);
    const preview = createMathPreviewSession(sanitizeSchema, 'test-');
    expect(preview.project(options, formal, tail)).toBe(formal.hast);
    expect(preview.project(options, formal, tail, tail)).toBe(formal.hast);
  }
);

// HTML repair moves the fence (and sometimes the footer) before the open table.
test.each(['<table>', '- <table> row\n- next', '<table><tr><td>A</td></tr>'])(
  'an open fence keeps its own place before %s',
  (table) => {
    const prefix = 'Keep $x_i$ [^a].\n\n[^a]: note\n\n' + table + '\n\n```math\n';
    const { text, tail } = preprocessAIMDFrame(prefix + '\\frac{a', { streaming: true });
    if (!tail?.marker) throw new Error('Expected an open fence');
    const options = { ...config(), content: text };
    const formal = createPipelineSession().parse(options);
    const before = JSON.stringify(formal.hast);
    const preview = createMathPreviewSession(sanitizeSchema, 'test-');
    const waiting = preview.project(options, formal, tail);
    expect(textContent(waiting)).toContain('\\frac{a');
    const drawn = preview.project(options, formal, tail, tail);
    for (const view of [waiting, drawn]) {
      expect(find(view, 'katex-error')).toHaveLength(0);
      expect(find(view, 'katex-mathml')).toEqual(find(formal.hast, 'katex-mathml'));
      expect(find(view, 'footnotes')).toEqual(find(formal.hast, 'footnotes'));
    }
    expect(find(waiting, 'katex-html')).toHaveLength(1);
    expect(find(drawn, 'katex-html')).toHaveLength(2);
    expect(JSON.stringify(formal.hast)).toBe(before);
  }
);

// HTML repair wrapped the code inside the pre. The matched slot can
// show the literal, but must not enable drawing in a link or code block.
test.each(['<a>w<table>', '<b>w<table>', 'See [^a]\n\n[^a]: note\n\n<p>w<b>'])(
  'a wrapped fence stays literal after %s',
  (prefix) => {
    for (const body of ['\\frac{a', 'x + y']) {
      const { text, tail } = preprocessAIMDFrame(prefix + '\n\n```math\n' + body, { streaming: true });
      if (!tail?.marker) throw new Error('Expected an open fence');
      const options = { ...config(), content: text };
      const formal = createPipelineSession().parse(options);
      const preview = createMathPreviewSession(sanitizeSchema, 'test-');
      for (const ready of [undefined, tail]) {
        const view = preview.project(options, formal, tail, ready);
        expect(textContent(view)).toContain(body);
        expect(find(view, 'katex-error')).toHaveLength(0);
        expect(find(view, 'katex')).toHaveLength(0);
      }
    }
  }
);

test.each(['a < b', '<span>AimdMathPreview</span>', '<table>'])(
  'a sanitizer that unwraps pre keeps a fence literal after %s',
  (prefix) => {
    const schema = { ...sanitizeSchema, tagNames: sanitizeSchema.tagNames?.filter((tag) => tag !== 'pre') ?? [] };
    for (const body of ['\\frac{a', 'x + y']) {
      const raw = 'Keep $z_i$.\n\n' + prefix + '\n\n```math\n' + body;
      const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
      if (!tail?.marker) throw new Error('Expected an open fence');
      const options = {
        ...config(),
        content: text,
        rehypePlugins: buildCoreRehypePlugins(schema, 'test-', { provenance: 'test' }),
      };
      const formal = createPipelineSession().parse(options);
      const preview = createMathPreviewSession(schema, 'test-');
      for (const ready of [undefined, tail]) {
        const view = preview.project(options, formal, tail, ready);
        expect(textContent(view)).toContain(body);
        expect(find(view, 'katex-error')).toHaveLength(0);
        expect(find(view, 'katex')).toEqual(find(formal.hast, 'katex').slice(0, 1));
      }
    }
  }
);

test.each([false, true])('a filtered fence class permits only literal protection (ready=%s)', (ready) => {
  const schema = extendSanitizeSchema((draft) => {
    draft.attributes = { ...draft.attributes, code: [['className', /^language-math$/g]] };
  });
  const { text, tail } = preprocessAIMDFrame('a < b\n\n```math\n\\frac{a', { streaming: true });
  if (!tail?.marker) throw new Error('Expected an open fence');
  const options = {
    ...config(),
    content: text,
    rehypePlugins: buildCoreRehypePlugins(schema, 'test-', { provenance: 'test' }),
  };
  const formal = createPipelineSession().parse(options);
  expect(find(formal.hast, 'katex-error')).toHaveLength(1);
  const preview = createMathPreviewSession(schema, 'test-');
  const view = preview.project(options, formal, tail, ready ? tail : undefined);
  expect(view.children.at(-1)).toEqual({ type: 'text', value: '\\frac{a' });
  expect(find(preview.project(options, formal, tail, tail), 'katex-html')).toHaveLength(1);
});

test.each(['details', 'select', 'table'])('a fence moved past </%s> stays protected before a trailing gap', (tag) => {
  const raw = 'Before <' + tag + '> w\n\n- [a] </' + tag + '>\n    ```math\n    x';
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  expect(tail?.kind).toBe('fence');
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const preview = createMathPreviewSession(sanitizeSchema, 'test-');
  const waiting = preview.project(options, formal, tail);
  expect(find(waiting, 'katex')).toHaveLength(0);
  expect(textContent(waiting).trim().endsWith('x')).toBe(true);
  const drawn = preview.project(options, formal, tail, tail);
  expect(find(drawn, 'katex-mathml')).toHaveLength(0);
  expect(find(drawn, 'katex-html')).toHaveLength(1);
});

test('opening a display after blank lines keeps the settled prefix and rebuilds the formal tail', () => {
  const prefix = 'Keep $z_i$.\n\n' + 'A **stable** [link](/doc).\n\n'.repeat(24);
  for (const tex of ['\\begin{aligned}\nx_i &= 1\\end{aligned}', '\\ce{NaCl}']) {
    const base = config();
    const session = createPipelineSession();
    const display = createMathPreviewSession(sanitizeSchema, 'test-');
    const latexPreprocessor = createIncrementalLatexPreprocessor({ enginePlugins: defaultEnginePlugins });
    const frame = (raw: string, streaming = true) => {
      const { text, tail } = preprocessAIMDFrame(raw, { streaming, latexPreprocessor });
      const options = { ...base, content: text };
      const formal = session.parse(options);
      const full = createPipelineSession().parse({ ...options, incrementalParse: false });
      expect(formal).toEqual(full);
      const view = display.project(options, formal, tail, tail);
      const fresh = createMathPreviewSession(sanitizeSchema, 'test-');
      expect(view).toEqual(fresh.project(options, full, tail, tail));
      return { formal, view, text };
    };
    const before = frame(prefix);
    const open = prefix + '$$\n' + tex;
    const first = frame(open);
    expect(before.text).toBe(first.text + '\n\n');
    expect(first.formal.hast.children[0]).toBe(before.formal.hast.children[0]);
    expect(first.formal.mdast.children.at(-1)).not.toBe(before.formal.mdast.children.at(-1));
    expect(find(first.view, 'katex-html')).toHaveLength(2);
    const grown = frame(open + '+1');
    expect(grown.formal.hast).toBe(first.formal.hast);
    expect(grown.view).not.toEqual(first.view);
    expect(find(frame(open + '+1', false).view, 'katex-html')).toHaveLength(1);
    expect(find(frame(open).view, 'katex-html')).toHaveLength(2);
    const closed = open + '\n$$';
    expect(frame(closed).view).toEqual(frame(closed, false).view);
    session.reset();
    expect(frame(prefix).formal.hast.children[0]).not.toBe(before.formal.hast.children[0]);
    expect(find(frame('reset', false).view, 'katex-html')).toHaveLength(0);
  }
});

test.each(['<a href="/foo">$x_i', '<details>\n$$\nx_i'])('reuses only the failed anchor for %s', (start) => {
  const base = config();
  const parser = createPipelineSession();
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  const probes = vi.spyOn(pipeline, 'createPipelineSession');
  onTestFinished(() => probes.mockRestore());
  const frame = (raw: string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    if (!tail?.marker) throw new Error(raw);
    const options = { ...base, content: text };
    return { options, formal: parser.parse(options), tail };
  };
  let previous;
  for (let i = 0; i < 8; i++) {
    const { options, formal, tail } = frame('before\n\n'.repeat(16) + start + '+1'.repeat(i));
    expect(display.project(options, formal, tail, previous)).toBe(formal.hast);
    expect(display.project(options, formal, tail, tail)).toBe(formal.hast);
    previous = tail;
  }
  expect(probes).toHaveBeenCalledTimes(1);
  const { options, formal, tail } = frame('after $x_i');
  expect(find(display.project(options, formal, tail, tail), 'katex')).toHaveLength(1);
});

test.each([
  { start: '<a href="/foo">\n\n```math\nx_i', literal: 'x_i', close: '\n```\n\n</a>', settled: 0 },
  { start: '价格 $100 + $x_i$ = <a href="/foo">$a+b', literal: '$a+b', close: '$</a>', settled: 1 },
])('a cached anchor miss keeps the protected fallback current for $start', ({ start, literal, close, settled }) => {
  const base = config();
  const parser = createPipelineSession();
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  // Count marker parses separately from the changing price correction.
  const inputs: string[] = [];
  const record = () => (_tree: unknown, file: VFile) => {
    inputs.push(String(file));
  };
  const remarkPlugins = [...(base.remarkPlugins ?? []), record];
  const frame = (raw: string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    const options = { ...base, content: text, remarkPlugins };
    const formal = parser.parse(options);
    const view = display.project(options, formal, tail, tail);
    const fresh = createMathPreviewSession(sanitizeSchema, 'test-');
    expect(view).toEqual(fresh.project({ ...base, content: text }, formal, tail, tail));
    expect(find(view, 'katex-error')).toHaveLength(0);
    return { view, tail };
  };
  let suffix = '';
  for (const chunk of ['', '+', '1', '+', '2']) {
    suffix += chunk;
    const { view, tail } = frame(start + suffix);
    if (!tail?.marker) throw new Error(start + suffix);
    expect(inputs.filter((input) => input.includes(tail.marker))).toEqual([tail.projection]);
    expect(textContent(view)).toContain(literal + suffix);
    expect(find(view, 'katex-html')).toHaveLength(settled);
    if (settled) {
      expect(tail.guarded).toBeDefined();
      expect(textContent(view)).toContain('$100');
      expect(textContent(find(view, 'katex-mathml')[0])).toContain('x_i');
    }
  }
  const closed = start + suffix + close;
  expect(find(frame(closed).view, 'katex-html')).toHaveLength(settled + 1);
  expect(find(frame(closed + '\n\nNext $z_i').view, 'katex-html')).toHaveLength(settled + 2);
});

test('a template miss expires on a dependency change or session reset', () => {
  const { text, tail } = preprocessAIMDFrame('before $x_i', { streaming: true });
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  const noMath = { ...options, remarkPlugins: buildCoreRemarkPlugins([], false) };
  const probes = vi.spyOn(pipeline, 'createPipelineSession');
  onTestFinished(() => probes.mockRestore());
  expect(display.project(noMath, formal, tail, tail)).toBe(formal.hast);
  expect(display.project(noMath, formal, tail, tail)).toBe(formal.hast);
  expect(probes).toHaveBeenCalledTimes(1);
  expect(find(display.project(options, formal, tail, tail), 'katex')).toHaveLength(1);
  expect(display.project(noMath, formal, tail, tail)).toBe(formal.hast);
  display.project(noMath, formal, undefined);
  expect(display.project(noMath, formal, tail, tail)).toBe(formal.hast);
  expect(probes).toHaveBeenCalledTimes(4);
});

test('custom sanitizer rules can accept a previously missing anchor on the next frame', () => {
  const schema = extendSanitizeSchema((draft) => {
    draft.attributes = {
      ...draft.attributes,
      code: [['className', 'math-inline', 'math-display', /^language-math$/g]],
    };
  });
  const base = { ...config(), rehypePlugins: buildCoreRehypePlugins(schema, 'test-', { provenance: 'test' }) };
  const parser = createPipelineSession();
  const display = createMathPreviewSession(schema, 'test-');
  const preview = (raw: string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    const options = { ...base, content: text };
    return display.project(options, parser.parse(options), tail, tail);
  };
  // A completed formula advances the custom rule's lastIndex. The first
  // probe misses and resets it, so the same template can now match.
  preview('Keep $x$');
  expect(find(preview('a\n\n$$\nx_i'), 'katex')).toHaveLength(0);
  expect(find(preview('a\n\n$$\nx_i+1'), 'katex')).toHaveLength(1);
});

test.each([new Error('transient'), new EngineRawHtmlDepthError('depth')])(
  'a template parse retries after %s',
  (error) => {
    const { text, tail } = preprocessAIMDFrame('before $x_i', { streaming: true });
    const options = { ...config(), content: text };
    const formal = createPipelineSession().parse(options);
    const display = createMathPreviewSession(sanitizeSchema, 'test-');
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => log.mockRestore());
    const plugin = vi
      .fn(() => {})
      .mockImplementationOnce(() => {
        throw error;
      });
    options.remarkPlugins = [...(options.remarkPlugins ?? []), plugin];
    expect(display.project(options, formal, tail, tail)).toBe(formal.hast);
    expect(find(display.project(options, formal, tail, tail), 'katex')).toHaveLength(1);
  }
);

test('failed location or rendering retains confirmed protection on the first frame', () => {
  for (const raw of ['> $$\n>', '> $$\n> \\frac{a', '- $$\n  \\frac{a', '```math\n\\in', '满$100减$x_i$ 后 $a+b']) {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    if (!tail) throw new Error(raw);
    const options = { ...config(), content: text };
    const formal = createPipelineSession().parse(options);
    const display = createMathPreviewSession(sanitizeSchema, 'test-');
    const initial = display.project(options, formal, tail);
    expect(find(initial, 'katex-error')).toHaveLength(0);
    expect(find(initial, 'katex')).toHaveLength(raw.startsWith('满') ? 1 : 0);
    const broken = { ...tail, projection: tail.projection.replace(tail.marker, 'MISSING') };
    expect(display.project(options, formal, broken, broken)).toEqual(initial);
    const invalid = { ...tail, tex: '\\notacommand{}' };
    expect(display.project(options, formal, invalid, invalid)).toEqual(initial);
  }
});

test('location checks stop at the first finished sibling in a long active paragraph', () => {
  const raw = 'before\n\n'.repeat(64) + '$a$ '.repeat(64) + 'last $x_i';
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  if (!tail) throw new Error('expected inline tail');
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  const active = formal.mdast.children.at(-1);
  if (active?.type !== 'paragraph' || active.children.length < 64) throw new Error('expected many inline siblings');
  const read = vi.fn();
  for (const node of [...formal.mdast.children.slice(0, -2), ...active.children.slice(0, -2)]) {
    const position = node.position;
    Object.defineProperty(node, 'position', {
      get() {
        read();
        return position;
      },
    });
  }
  for (const tex of ['x_i', 'x_i+1', 'x_i+12']) {
    const frame = { ...tail, tex };
    const view = display.project(options, formal, frame, frame);
    expect(find(view, 'katex-html')).toHaveLength(65);
  }
  expect(read).not.toHaveBeenCalled();
});

test.each([
  ['> $$\n> x_i', '\n\n[A](url)'],
  ['> $$\n> x_i', '\n\n$$\ny+2\n$$'],
  ['- $$\n  x_i', '\n- text'],
  ['x $x_i', ' <!--secret--> + 1'],
  ['x $x_i', ' <script>hidden</script>'],
  ['x $x_i', ' https://abc.com'],
  ['x $x_i', ' ![image](/a)'],
  ['x $x_i', ' [link](/a)'],
  ['[ref]: /z\n\nx $x_i', ' [ext][ref]'],
  ['[^n]: Foot\n\nx $x_i', ' [^n]'],
  ['x $x_i', ' [ext][EXT]'],
  ['x $x_i', ' [^y]'],
])('rejects stale locations over Markdown structure in %s%s', (start, suffix) => {
  const { tail } = preprocessAIMDFrame(start, { streaming: true });
  if (!tail) throw new Error(start);
  const { text } = preprocessAIMDFrame(start + suffix, { streaming: true });
  const options = { ...config(true), content: text };
  const formal = createPipelineSession().parse(options);
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  // Bypass the scanner on purpose. Even if a later scanner accepts this
  // suffix, neither first-frame protection nor an older rAF may touch it.
  const stale = { ...tail, source: tail.source + suffix, end: tail.end + suffix.length };
  expect(display.project(options, formal, stale)).toBe(formal.hast);
  expect(display.project(options, formal, stale, tail)).toBe(formal.hast);
});

// A text command in prose holds a formula of its own, one in a formula does not.
test.each([
  ['Save 5$ and \\textbf{Let $z_1', 'z_1'],
  ['\\emph{so $x^2', 'x^2'],
  ['Tickets cost $5 each. \\textbf{If $x_i', 'x_i'],
  ['\\textbf{if $x$} `code` $y = \\text{if $z_i$}', 'y = \\text{if $z_i$}'],
  ['$y = 1 \\text{ if $x_1', 'y = 1 \\text{ if $x_1'],
  ['$0 \\text{ when $n$}', '0 \\text{ when $n$}'],
  ['Now $20 \\textbf{when $x_1', undefined],
  ['Pay $5; see \\textbf{let \\(x_i', 'x_i'],
  ['Tickets $5; see \\textbf{let $x_i$}.', undefined],
])('previews the formula being typed: %s', (raw, tex) => {
  expect(preprocessAIMDFrame(raw, { streaming: true }).tail?.tex).toBe(tex);
});

test.each([
  ['x+\\verb!$x!', 'x+$x'],
  ['\\text{if $\\text{yes\\textbar{}no}$}', 'if yes|no'],
  ['\\text{if $\\text{with $y_i$}$}', 'if with yi'],
  ['\\text{see \\verb!a_b! and $x_i$}', 'see a_b and xi'],
])('completes %s', (tex, shown) => {
  let glyphs = '';
  visit(renderMathPreview(tex, false)!, 'text', ({ value }) => void (glyphs += value));
  expect(glyphs.replace(/[\s\u200b]/g, '')).toBe(shown.replace(/\s/g, ''));
});

// The sign of a price before the formula must not free the math in its text.
test.each([
  'Pay $5 for $\\text{if $x_i$}$',
  'Pay $5 for $\\text{if \\(x_i\\)}$',
  '费用 $5，其中 $\\text{若 $x_i$ 为正}$',
])('keeps the formula while its text argument closes: %s', (source) => {
  const parser = createPipelineSession();
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  for (let i = source.indexOf('{') + 2; i <= source.length; i++) {
    const raw = source.slice(0, i);
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
    const options = { ...config(true), content: text };
    const view = display.project(options, parser.parse(options), tail, tail);
    let glyphs = '';
    for (const html of find(view, 'katex-html')) visit(html, 'text', ({ value }) => void (glyphs += value));
    expect(glyphs.startsWith(source[source.indexOf('{') + 1]), raw).toBe(true);
  }
});

// Only the definitions of the document tell [i][j] from a reference link.
test.each([
  ['[ref]: /z\n\nx $x_i [ext][ref]', false],
  ['[ref]: /z\n\nx $\\ce{A ->[a][b] B} [ext][ref]', false],
  ['[ref]: /z\n\nx $A[i][j] = 1', true],
  ['[j]: /z\n\nx $A[i][j] = 1', false],
])('previews adjacent brackets unless they resolve to a link: %s', (raw, previewed) => {
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  expect(tail).toBeDefined();
  const options = { ...config(true), content: text };
  const formal = createPipelineSession().parse(options);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, tail, tail);
  expect(find(view, 'katex-html')).toHaveLength(previewed ? 1 : 0);
});

test.each([
  ['1. abc\n\n   $$\n   x+1', '\n   $$'],
  ['- 题\n\n  $$\n  x+1', '\n  $$'],
  ['- prior\n- $a$ and b\n\n  $$\n  x_i', '\n  $$'],
  ['- [x] **abc** [A](/t)\n\n  $$\n  x+1', '\n  $$'],
  ['- item\n  - nest\n\n  $$\n  x_i', '\n  $$'],
  ['x $x_i < y', '$'],
  ['| A | B | C |\n|---|---|---|\n| [left](/t) | \\(P(A | B', '\\)'],
])('matches authored neighbors across list reflow, comparisons and TeX pipes in %s', (raw, close) => {
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true });
  const options = { ...config(), content: text };
  const formal = createPipelineSession().parse(options);
  const before = JSON.stringify(formal);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, tail, tail);
  const closed = preprocessAIMDFrame(raw + close).text;
  const expected = createPipelineSession().parse({ ...options, content: closed, incrementalParse: false });
  expect(find(view, 'katex-html').length).toBeGreaterThan(0);
  if (raw.startsWith('- [x]')) {
    // The display-only trial must not enter the checkbox accessible name.
    const checkbox = (tree: Root) => find(tree, 'task-list-item')[0];
    const input = (tree: Root) => {
      let node: Element | undefined;
      visit(checkbox(tree), 'element', (child) => {
        if (child.tagName === 'input') node = child;
      });
      if (!node) throw new Error('expected checkbox');
      return node;
    };
    expect(input(view)).toBe(input(formal.hast));
    input(expected.hast).properties.ariaLabel = input(formal.hast).properties.ariaLabel;
  }
  expect(shape(view)).toBe(shape(expected.hast));
  expect(JSON.stringify(formal)).toBe(before);
});

test('the projection does not replay preprocessing, label formatters or untrusted Markdown', () => {
  const extra = vi.fn((src: string) => src);
  const back = vi.fn((number: number) => 'Back ' + number);
  const raw = '[ref][id] [^n]\n\n[id]: /test\n\n[^n]: note\n\n- [x] **test** $x_i';
  const { text, tail } = preprocessAIMDFrame(raw, { streaming: true, extraPreprocessors: [extra] });
  const options = { ...config(false, true, { footnoteBackref: back }), content: text };
  const formal = createPipelineSession().parse(options);
  const calls = back.mock.calls.length;
  const display = createMathPreviewSession(sanitizeSchema, 'test-');
  const view = display.project(options, formal, tail, tail);
  expect(find(view, 'katex')).toHaveLength(1);
  expect(JSON.stringify(view)).not.toContain('AimdMathPreview');
  expect(extra).toHaveBeenCalledTimes(1);
  expect(back).toHaveBeenCalledTimes(calls);
  const wrapped = preprocessAIMDFrame(raw, { streaming: true, extraPreprocessors: [(s) => '```js\n' + s] });
  expect(wrapped.tail).toBeUndefined();
  const stripped = { ...sanitizeSchema, tagNames: sanitizeSchema.tagNames?.filter((tag) => tag !== 'code') ?? [] };
  const restricted = createMathPreviewSession(stripped, 'test-');
  expect(restricted.project(options, formal, tail, tail)).toBe(formal.hast);
});

test('price repair preserves custom reference labels and task names before the formula', () => {
  const { text, tail } = preprocessAIMDFrame('[^n]: note\n\n- [x] **lead** [link](/a) [^n] $50 is $x_i', {
    streaming: true,
  });
  const options = { ...config(false, true, { footnote: () => 'Custom mark' }), content: text };
  const formal = createPipelineSession().parse(options);
  const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, tail, tail);
  expect(find(view, 'katex-html')).toHaveLength(1);
  const links = (tree: Root) => {
    const results: Element[] = [];
    visit(tree, 'element', (node) => {
      if (node.tagName === 'a' || node.tagName === 'input') results.push(node);
    });
    return results;
  };
  const before = links(formal.hast);
  const after = links(view);
  expect(after).toHaveLength(4);
  for (const [i, link] of after.entries()) expect(link).toBe(before[i]);
  expect(JSON.stringify(view)).toContain('Custom mark');
});

test('switching the grammar also invalidates the phantom closer checkpoint', () => {
  const session = createPipelineSession();
  for (const enabled of [true, false, true, false]) {
    for (const end of ['$$\nx', '```js\nx']) {
      const options = {
        ...config(true),
        mathFlow: enabled,
        content: '[go][EXT]\n\n' + end,
        remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins, enabled),
        rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'test-', { provenance: 'test', math: enabled }),
      };
      const result = session.parse(options);
      const fresh = createPipelineSession().parse({ ...options, incrementalParse: false });
      expect(result).toEqual(fresh);
      expect(JSON.stringify(result.hast)).not.toContain('__aimd_sentinel_');
      if (!enabled && end.startsWith('$')) {
        expect(JSON.stringify(result.hast).match(/\$\$/g)).toHaveLength(1);
      }
    }
  }
});

test('price repair shows only formal footnote references after the first changed dollar', () => {
  const references = (tree: Root) => {
    const found: Element[] = [];
    visit(tree, 'element', (node) => {
      if (node.tagName === 'footnote-sup' || (node.tagName === 'a' && node.properties.dataFootnoteRef !== undefined))
        found.push(node);
    });
    return found;
  };
  for (const cross of [false, true]) {
    for (const [raw, kept, exposed, preview] of [
      // The reference after the changed dollars keeps its custom label.
      ['[^n]: Shipping\n\nPrice $5 + $.95 [^n]', 1, 0, 0],
      // The formal pairing hides the reference in a formula: no target yet.
      ['[^n]: Policy\n\nPrice $5 [^n] and $x_i', 0, 1, 1],
      // An earlier occurrence stays linked; only the hidden one is text.
      ['[^n]: Policy\n\nSee [^n]. Price $5 [^n] and $x_i', 1, 1, 1],
    ] as const) {
      const labels = { footnote: (n: number) => `Local-${n}` };
      const { text: content, tail } = preprocessAIMDFrame(raw, { streaming: true });
      expect(tail?.guarded).toBeDefined();
      const options = { ...config(cross, true, labels), content };
      const formal = createPipelineSession().parse(options);
      const view = createMathPreviewSession(sanitizeSchema, 'test-').project(options, formal, tail, tail);
      const before = references(formal.hast);
      const after = references(view);
      expect(after, raw).toHaveLength(kept);
      for (const [i, node] of after.entries()) expect(node).toBe(before[i]);
      if (!cross) for (const node of after) expect(node.properties.ariaLabel).toBe('Local-1');
      expect(textContent(view).split('[^n]').length - 1, raw).toBe(exposed);
      expect(find(view, 'katex-html'), raw).toHaveLength(preview);
      expect(textContent(view)).toContain('$5');
      const ids = new Set<string>();
      const hrefs: string[] = [];
      visit(view, 'element', (node) => {
        if (typeof node.properties.id === 'string') ids.add(node.properties.id);
        if (typeof node.properties.href === 'string' && node.properties.href.startsWith('#'))
          hrefs.push(node.properties.href.slice(1));
      });
      // Coordinated placeholders get their IDs from the adapter.
      if (!cross) for (const href of hrefs) expect(ids, raw).toContain(href);
    }
  }
});
