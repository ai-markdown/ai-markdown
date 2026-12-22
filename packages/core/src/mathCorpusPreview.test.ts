import { expect, test, vi } from 'vitest';
import type { Element, Nodes, Root } from 'hast';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  preprocessAIMDContent,
  preprocessAIMDFrame,
  sanitizeSchema,
} from '@ai-markdown/engine';
import {
  CHEMISTRY_CASES,
  CHEMISTRY_SYNTAX,
  COLLECTED_MATH_CASES,
  DISPLAY_ONLY,
  LITERAL_CHARS,
  MATH_AUTHORED,
  MATH_ENVIRONMENTS,
  MATH_FUNCTIONS,
  MATH_MACROS,
  MATH_SEAM_CASES,
  MATH_SYMBOLS,
  TEXT_SYMBOLS,
} from '../../../corpus/src/math';
import { createMathPreviewSession, createPipelineSession, type PipelineFrameOptions } from './index';

const options: PipelineFrameOptions = {
  content: '',
  documentId: 'corpus',
  provenance: 'corpus',
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  preserveForBodyHarvest: false,
  incrementalParse: true,
  defListEnabled: true,
  gfmTaskListItems: true,
  mathFlow: true,
  remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'corpus-', { provenance: 'corpus' }),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
};

// A checkpoint is an actual raw Markdown prefix after its animation frame.
// The parser and display both evolve in one session, including when the
// normalized text is unchanged because the open block has been truncated.
function stream(schema = sanitizeSchema) {
  const parser = createPipelineSession();
  const display = createMathPreviewSession(schema, 'corpus-');
  const rehypePlugins = buildCoreRehypePlugins(schema, 'corpus-', { provenance: 'corpus' });
  const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  return (raw: string, streaming = true) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming, latexPreprocessor });
    const frame = { ...options, content: text, rehypePlugins };
    return display.project(frame, parser.parse(frame), tail, tail);
  };
}

function staticTree(raw: string) {
  return createPipelineSession().parse({
    ...options,
    content: preprocessAIMDContent(raw),
    incrementalParse: false,
  }).hast;
}

function checkClosure(raw: string, render: ReturnType<typeof stream>, streaming = true) {
  const expected = staticTree(raw);
  expect(render(raw, streaming), raw).toEqual(expected);
  return read(expected, raw);
}

// Only count the actual KaTeX HTML branch. Raw fallback, the invisible
// TeX annotation, empty boxes and spacing commands are all zero progress.
function read(tree: Root, raw: string) {
  const html: Element[] = [];
  let glyphs = '';
  let annotations = 0;
  function walk(node: Nodes, inFormula: boolean) {
    if (node.type === 'element') {
      // mhchem uses a transparent X for alignment around subscripts.
      if (inFormula && String(node.properties.style).includes('color:transparent')) return;
      const classes = node.properties.className;
      if (Array.isArray(classes)) {
        if (classes.includes('katex-error')) throw new Error('KaTeX error at ' + raw);
        if (classes.includes('katex-mathml')) {
          annotations++;
          return;
        }
        if (classes.includes('katex-html')) {
          html.push(node);
          inFormula = true;
        }
      }
      if (inFormula && node.tagName === 'svg') glyphs += '◼';
    }
    if (inFormula && node.type === 'text') glyphs += node.value;
    if ('children' in node) for (const child of node.children) walk(child, inFormula);
  }
  walk(tree, false);
  return { html, annotations, glyphs: glyphs.replace(/[\s\u200B]/g, '') };
}

const inline = [
  ...MATH_SYMBOLS,
  ...TEXT_SYMBOLS,
  ...LITERAL_CHARS,
  ...MATH_MACROS,
  ...MATH_FUNCTIONS,
  ...MATH_ENVIRONMENTS,
];
const display = [...inline, ...DISPLAY_ONLY];

// Stop after a third of a symbol group or the first cell of an environment.
// Fixed character fractions would skip the first row of subarray entirely.
function checkpoint(tex: string) {
  if (tex.startsWith('\\begin{')) {
    const first = tex.slice(0, tex.indexOf('}x') + 2);
    return { first, closed: first + tex.slice(tex.indexOf('\\end{')) };
  }
  if (tex === '\\tag{x}') return { first: '\\tag{', closed: '\\tag{}' };
  const parts = tex.split(' \\quad ');
  if (parts.length === 1) {
    // A run of characters: x + A + B, x = αβ, \text{αβ}.
    const separator = tex.startsWith('x + ') ? ' + ' : '';
    const units = separator ? tex.split(separator) : [...tex];
    const first = units.slice(0, Math.ceil(units.length / 2)).join(separator);
    return { first, closed: first + (tex.startsWith('\\text{') ? '}' : '') };
  }
  const first = parts.slice(0, Math.ceil(parts.length / 3)).join(' \\quad ');
  return { first, closed: first };
}

for (const [open, close, groups] of [
  ['$', '$', inline],
  ['\\(', '\\)', inline],
  ['$$\n', '\n$$', display],
  ['\\[\n', '\n\\]', display],
  ['~~~math\n', '\n~~~', display],
] as const) {
  test(
    'generated corpus advances before ' + JSON.stringify(close) + ' and hands off to static rendering',
    { timeout: 30000 },
    () => {
      // KaTeX warns repeatedly for a few known corpus symbols and extensions.
      const warn = console.warn;
      const spy = vi.spyOn(console, 'warn').mockImplementation((message, ...args) => {
        if (!/^(No character metrics for |LaTeX-incompatible input and strict mode)/.test(message))
          warn(message, ...args);
      });
      try {
        expect(groups.length).toBeGreaterThan(100);
        for (const tex of groups) {
          const render = stream();
          const { first, closed } = checkpoint(tex);
          const body = open + tex;
          const early = read(render(open + first), open + first);
          const latest = read(render(body), body);
          const expected = checkClosure(body + close, render);
          expect(expected.html, body).toHaveLength(1);
          expect(early.annotations + latest.annotations, body).toBe(0);
          const reference = read(staticTree(open + closed + close), first);
          expect(early.glyphs, first).not.toBe('');
          expect(early.glyphs, first).not.toBe(latest.glyphs);
          expect(JSON.stringify(early.html), first).toBe(JSON.stringify(reference.html));
          expect(JSON.stringify(latest.html), body).toBe(JSON.stringify(expected.html));
        }
      } finally {
        spy.mockRestore();
      }
    }
  );

  test('chemistry progresses character by character inside ' + JSON.stringify(open), () => {
    for (const [tex, feature, first, last] of [
      ['\\ce{H2O + CO2}', 'msupsub', 'H2O', 'H2O+CO2'],
      ['\\ce{2H2 + O2 -> 2H2O}', 'svg', '2H2+O2', '2H2+O2◼2H2O'],
      ['\\ce{Fe^{3+}}', 'msupsub', 'Fe', 'Fe3+'],
      ['\\pu{285.8 kJ//mol}', 'mfrac', '285.8kJ', '285.8molkJ'],
      ['\\ce{A ->[H2O] B}', 'svg', 'A◼', 'AH2O◼B'],
      ['\\ce{A ->[\\text{heat}][\\text{cat}] B}', 'svg', 'Aheat◼', 'Aheat◼catB'],
    ]) {
      const render = stream();
      const progress = new Set<string>();
      let html = '';
      for (let i = 1; i <= tex.length; i++) {
        const raw = open + tex.slice(0, i);
        const state = read(render(raw), raw);
        expect(state.annotations, raw).toBe(0);
        if (progress.size) expect(state.glyphs, raw).not.toBe('');
        if (state.glyphs) progress.add(state.glyphs);
        html = JSON.stringify(state.html);
      }
      expect(progress, tex).toContain(first);
      expect(progress, tex).toContain(last);
      expect(html, tex).toContain(feature);
      expect(html, tex).toBe(JSON.stringify(checkClosure(open + tex + close, render).html));
    }
  });
}

test.each([
  ['$', '\\text{for } 0<x \\text{ and } y>0', '$', 'for0<xandy>0'],
  ['$$\n', '\\text{for } 0<x \\text{ and } y>0', '\n$$', 'for0<xandy>0'],
  ['\\[\n', '\\begin{aligned}\na<b \\\\\nc>d\n\\end{aligned}', '\n\\]', 'a<bc>d'],
])('keeps compact comparisons visible across every prefix of %s%s', (open, tex, close, expected) => {
  const render = stream();
  const source = open + tex + close;
  let previous = '';
  for (let i = 1; i < source.length; ++i) {
    const raw = source.slice(0, i);
    const state = read(render(raw), raw);
    expect(state.annotations, raw).toBe(0);
    expect(state.glyphs.startsWith(previous), raw).toBe(true);
    previous = state.glyphs;
    if (i === open.length + tex.length) expect(previous, raw).toBe(expected);
  }
  expect(previous).toBe(expected);
  expect(checkClosure(source, render).glyphs).toBe(expected);
});

// A shape that turns out to be a link or code takes its preview back.
const RETRACTED = new Set(['seam-bracket-vs-link', 'seam-inline-code-protected', 'chem-literal']);

test.each([...MATH_SEAM_CASES, ...MATH_AUTHORED, ...CHEMISTRY_CASES, ...CHEMISTRY_SYNTAX])(
  '$id keeps every formula it has shown, prefix by prefix',
  { timeout: 60000 },
  ({ id, src, formulas }) => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const render = stream();
      let shown = 0;
      let retracted = false;
      for (let i = 1; i < src.length; i++) {
        const raw = src.slice(0, i);
        const { html, glyphs } = read(render(raw), raw);
        const now = glyphs ? html.length : 0;
        if (now < shown) {
          retracted = true;
          if (!RETRACTED.has(id)) throw new Error('A formula disappeared at ' + JSON.stringify(raw.slice(-80)));
        }
        shown = now;
      }
      expect(retracted).toBe(RETRACTED.has(id));
      expect(checkClosure(src, render, false).html).toHaveLength(formulas);
    } finally {
      spy.mockRestore();
    }
  }
);

const cases = [...MATH_SEAM_CASES, ...MATH_AUTHORED, ...COLLECTED_MATH_CASES];
test.each(['seam-html-protected', 'collected-c5', 'collected-c6'])('%s stays plain on every frame', (id) => {
  const { src } = cases.find((c) => c.id === id)!;
  const render = stream();
  for (let i = 1; i <= src.length; i++) {
    const raw = src.slice(0, i);
    expect(read(render(raw), raw).html, raw).toHaveLength(0);
  }
  checkClosure(src, render);
});

test.each([
  'authored-cd-diagram',
  'collected-i2',
  'collected-i5',
  'collected-k3',
  'collected-m4',
  'collected-o2',
  'collected-q1',
  'collected-q3',
  'collected-q4',
])('%s retains the formula during partial commands, containers and inner dollar signs', (id) => {
  const { src } = cases.find((c) => c.id === id)!;
  const render = stream();
  const progress = new Set<string>();
  for (let i = 1; i < src.length; i++) {
    const raw = src.slice(0, i);
    const { html, glyphs, annotations } = read(render(raw), raw);
    if (progress.size) {
      expect(html.length, raw).toBeGreaterThan(0);
      expect(glyphs, raw).not.toBe('');
    }
    if (id === 'collected-k3') {
      expect(glyphs, raw).not.toContain('>');
      if (!glyphs) expect(html, raw).toHaveLength(0);
    }
    if (glyphs && !annotations) progress.add(glyphs);
  }
  expect(progress.size, id).toBeGreaterThan(1);
  expect(checkClosure(src, render).html).toHaveLength(id === 'collected-q4' ? 2 : 1);
});

test.each(['seam-unclosed-tail', 'seam-unclosed-with-pipe'])('%s retires the preview when streaming stops', (id) => {
  const { src } = cases.find((c) => c.id === id)!;
  const render = stream();
  expect(read(render(src), src).glyphs).not.toBe('');
  expect(render(src, false)).toEqual(staticTree(src));
});

test.each(['collected-q1', 'collected-q4'])('%s respects configured HTML exclusions', (id) => {
  const { src } = cases.find((c) => c.id === id)!;
  const raw = src.slice(0, src.indexOf('$', src.indexOf('$') + 1));
  const allowed = read(stream()(raw), raw);
  expect(allowed.glyphs).toBe(id === 'collected-q1' ? 'x<br>y' : 'a<b>x</b>b');
  const tag = id === 'collected-q1' ? 'br' : 'b';
  for (const schema of [
    { ...sanitizeSchema, tagNames: sanitizeSchema.tagNames?.filter((name) => name !== tag) ?? [] },
    { ...sanitizeSchema, strip: [...(sanitizeSchema.strip ?? []), tag] },
  ]) {
    const render = stream(schema);
    expect(render(raw)).toEqual(render(raw, false));
  }
});
