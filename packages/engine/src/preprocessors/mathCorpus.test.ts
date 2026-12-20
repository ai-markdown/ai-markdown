import { describe, expect, test } from 'vitest';
import {
  GENERATED_IDENTIFIER_COUNT,
  MATH_SYMBOLS,
  LITERAL_CHARS,
  TEXT_SYMBOLS,
  MATH_FUNCTIONS,
  MATH_MACROS,
  MATH_ENVIRONMENTS,
  DISPLAY_ONLY,
  MATH_AUTHORED,
  MATH_SEAM_CASES,
  COLLECTED_MATH_CASES,
} from '../../../../corpus/src/math/index';
import { preprocessAIMDFrame } from './index';
import { createIncrementalLatexPreprocessor } from './latex';
import { probe, renderer } from './mathPreviewProbe';

// The generated corpus includes pure spacing and invisible commands.
// Compare visible output to the actual closed result; an empty annotation
// or a shell counts as neither progress nor a glyph.
const inline = [
  ...MATH_SYMBOLS,
  ...TEXT_SYMBOLS,
  ...MATH_MACROS,
  ...MATH_FUNCTIONS,
  ...LITERAL_CHARS,
  ...MATH_ENVIRONMENTS,
];
const all = [...inline, ...DISPLAY_ONLY];
const individual = all.flatMap((t) => t.split(' \\quad '));
const render = renderer();
const frame = (raw: string) => preprocessAIMDFrame(raw, { streaming: true });

function checkFragment(tex: string, open: string, close: string) {
  const raw = open + tex;
  const expected = render(preprocessAIMDFrame(raw + close).text);
  expect(expected.count, raw).toBe(1);
  expect(expected.displays, raw).toBe(Number(open.endsWith('\n')));
  const tail = frame(raw).tail;
  const actual = probe(tail);
  expect(actual.text, raw).toBe(expected.text);
  if (expected.text) {
    expect(actual.count, raw).toBe(1);
    expect(actual.displays, raw).toBe(expected.displays);
    expect(tail?.start, raw).toBe(0);
    expect(tail?.end, raw).toBe(raw.length);
  }
  expect(frame(raw + close).tail, raw).toBeUndefined();
  return Number(!!expected.text);
}

describe('generated math corpus', () => {
  test('all applicable groups before and after closure', { timeout: 60000 }, () => {
    expect(inline).toHaveLength(132);
    expect(all).toHaveLength(143);
    let visible = 0;
    for (const tex of inline) {
      visible += checkFragment(tex, '$', '$');
      visible += checkFragment(tex, '\\(', '\\)');
    }
    for (const tex of all) {
      visible += checkFragment(tex, '$$\n', '\n$$');
      visible += checkFragment(tex, '\\[\n', '\n\\]');
      visible += checkFragment(tex, '\x60\x60\x60math\n', '\n\x60\x60\x60');
    }
    // One spacing-only group in five wrappers.
    expect(visible).toBe(688);
  });
  test.each(['$', '\\(', '$$\n', '\\[\n', '\x60\x60\x60math\n'])(
    'committed glyphs survive every open prefix of generated groups after %s',
    { timeout: 60000 },
    (open) => {
      let started = 0;
      const groups = open.endsWith('\n') ? all : inline;
      for (const tex of groups) {
        let visible = false;
        for (let i = 1; i <= tex.length; i++) {
          const raw = open + tex.slice(0, i);
          const current = probe(frame(raw).tail);
          // Labels, individual glyphs and grouping may change as commands
          // finish. A complete disappearance at e.g. & or }{ is a defect.
          if (visible && !current.text) throw new Error('Preview disappeared at ' + JSON.stringify({ raw, tex }));
          visible = !!current.text;
        }
        if (visible) started++;
      }
      expect(started).toBe(groups.length - 1);
    }
  );

  test('all identifiers are also exercised individually', { timeout: 60000 }, () => {
    expect(individual).toHaveLength(GENERATED_IDENTIFIER_COUNT);
    expect(GENERATED_IDENTIFIER_COUNT).toBe(1139);
    let visible = 0;
    for (const tex of individual) {
      visible += checkFragment(tex, '$$\n', '\n$$');
      // A single literal enclosed in braces could still be a shell
      // interpolation. Supply mathematical context before it.
      if (!DISPLAY_ONLY.includes(tex)) visible += checkFragment('x+' + tex, '$', '$');
    }
    expect(visible).toBeGreaterThan(2100);
  });
});

test('all authored and preprocessor seam cases have an explicit outcome', () => {
  const expected = [0, 1, 0, 0, 2, 0, 0, 2, 1, 2, 2, 0, 0, 0, 0, 0, 0, 2, 7, 1, 1, 1, 1, 1, 1, 1, 1, 1, 10];
  const cases = [...MATH_SEAM_CASES, ...MATH_AUTHORED];
  expect(cases.length).toBe(expected.length);
  for (const [i, { src, id }] of cases.entries()) {
    const result = render(frame(src).text);
    expect(result.count, id).toBe(expected[i]);
    if (expected[i]) expect(result.text, id).not.toBe('');
    if (id === 'seam-mhchem') {
      expect(result.classes).toContain('msupsub');
      expect(result.classes).toContain('mfrac');
      expect(result.text).toContain('mol');
    }
  }
});

test('all six collected categories including every prefix of text and raw negatives', { timeout: 30000 }, () => {
  const multiple: Record<string, number> = {
    a5: 2,
    a6: 2,
    a7: 2,
    j1: 2,
    j2: 2,
    j6: 3,
    k5: 2,
    k6: 3,
    k7: 2,
    l2: 2,
    l4: 2,
    o1: 2,
    o3: 2,
    p3: 2,
    q4: 2,
  };
  expect(COLLECTED_MATH_CASES).toHaveLength(79);
  const categories = new Set<string>();
  for (const { id, src, expectation, equivalentTo } of COLLECTED_MATH_CASES) {
    categories.add(expectation);
    const result = render(preprocessAIMDFrame(src).text);
    switch (expectation) {
      case 'raw':
      case 'text': {
        const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0 });
        for (let i = 1; i <= src.length; i++) {
          const prefix = src.slice(0, i);
          const { tail, text } = preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor });
          expect(tail?.marker, prefix).toBeFalsy();
          expect(render(tail?.guarded ?? text).count, prefix).toBe(0);
          if (expectation === 'raw' && prefix.startsWith('~~~')) expect(text).toBe(prefix);
        }
        break;
      }
      case 'repair':
        expect(result.count, id).toBe(1);
        expect(result.text, id).toBe(render(preprocessAIMDFrame(equivalentTo!).text).text);
        break;
      case 'ambig': {
        const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0 });
        for (let i = 1; i <= src.length; i++) {
          const prefix = src.slice(0, i);
          expect(preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor })).toEqual(frame(prefix));
        }
        if (id === 'collected-n3') expect(result.images).toHaveLength(1);
        break;
      }
      case 'mixed':
      case 'math':
        expect(result.count, id).toBe(multiple[id.replace('collected-', '')] ?? 1);
        expect(result.text, id).not.toBe('');
        if (expectation === 'mixed' && /\$(?:50|1,200|2,500|300)\b/.test(src)) expect(result.prose, id).toContain('$');
    }
  }
  expect(categories.size).toBe(6);
});
