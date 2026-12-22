import katex from 'katex';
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
  CHEMISTRY_CASES,
  CHEMISTRY_SYNTAX,
  COLLECTED_MATH_CASES,
} from '../../../../corpus/src/math/index';
import { preprocessAIMDFrame } from './index';
import { createIncrementalLatexPreprocessor } from './latex';
import { probe, renderer } from './mathPreviewProbe';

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
// The characters stand in runs. The gate of the corpus counts them.
const individual = all.filter((t) => !LITERAL_CHARS.includes(t)).flatMap((t) => t.split(' \\quad '));
const render = renderer();
const frame = (raw: string) => preprocessAIMDFrame(raw, { streaming: true });

function checkFragment(tex: string, open: string, close: string) {
  const raw = open + tex;
  const expected = render(preprocessAIMDFrame(raw + close).text);
  expect(expected.count, raw).toBe(1);
  expect(expected.displays, raw).toBe(Number(open.endsWith('\n')));
  expect(expected.text, raw).not.toBe('');
  const tail = frame(raw).tail;
  const actual = probe(tail);
  expect(actual.text, raw).toBe(expected.text);
  expect(actual.count, raw).toBe(1);
  expect(actual.displays, raw).toBe(expected.displays);
  expect(tail?.start, raw).toBe(0);
  expect(tail?.end, raw).toBe(raw.length);
  expect(frame(raw + close).tail, raw).toBeUndefined();
}

describe('generated math corpus', () => {
  test('math nested in the text argument of every command that has one', () => {
    const html = (tex: string) => {
      try {
        return katex.renderToString(tex, { displayMode: true, output: 'html', strict: false });
      } catch {
        return '';
      }
    };
    const commands = new Set(['\\ce', ...(all.join(' ').match(/\\[a-zA-Z]+/g) ?? [])]);
    const found: string[] = [];
    for (const command of commands)
      // The arguments before the text: none, colors, a length.
      for (const lead of ['', '{red}', '{red}{red}', '{1em}']) {
        const tex = `${command}${lead}{a $x_1$ b}`;
        if (!/mathnormal">x/.test(html(tex))) continue;
        found.push(command);
        checkFragment(tex, '$$\n', '\n$$');
        if (command !== '\\tag') checkFragment(tex, '$', '$');
      }
    expect(found).toEqual(expect.arrayContaining(['\\text', '\\fbox', '\\fcolorbox', '\\raisebox', '\\tag', '\\ce']));
  });
  test('all applicable groups before and after closure', { timeout: 60000 }, () => {
    for (const tex of inline) {
      checkFragment(tex, '$', '$');
      checkFragment(tex, '\\(', '\\)');
    }
    for (const tex of all) {
      checkFragment(tex, '$$\n', '\n$$');
      checkFragment(tex, '\\[\n', '\n\\]');
      checkFragment(tex, '\x60\x60\x60math\n', '\n\x60\x60\x60');
    }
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
          // No decoder hands over half a character.
          if (/[\ud800-\udbff]/.test(tex[i - 1])) continue;
          const raw = open + tex.slice(0, i);
          const current = probe(frame(raw).tail);
          // Labels, individual glyphs and grouping may change as commands
          // finish. A complete disappearance at e.g. & or }{ is a defect.
          if (visible && !current.text) throw new Error('Preview disappeared at ' + JSON.stringify({ raw, tex }));
          visible = !!current.text;
        }
        if (visible) started++;
      }
      expect(started).toBe(groups.length);
    }
  );

  test('all identifiers are also exercised individually', { timeout: 60000 }, () => {
    expect(individual).toHaveLength(GENERATED_IDENTIFIER_COUNT);
    individual.push(...LITERAL_CHARS);
    for (const tex of individual) {
      checkFragment(tex, '$$\n', '\n$$');
      // A single literal enclosed in braces could still be a shell
      // interpolation. Supply mathematical context before it.
      if (!DISPLAY_ONLY.includes(tex)) checkFragment('x+' + tex, '$', '$');
    }
  });
});

test.each([...MATH_SEAM_CASES, ...MATH_AUTHORED, ...CHEMISTRY_CASES, ...CHEMISTRY_SYNTAX])(
  '$id typesets its $formulas formulas',
  ({ src, id, formulas }) => {
    const result = render(preprocessAIMDFrame(src).text);
    expect(result.count).toBe(formulas);
    if (formulas) expect(result.text).not.toBe('');
    if (id === 'seam-mhchem') {
      expect(result.classes).toContain('msupsub');
      expect(result.classes).toContain('mfrac');
      expect(result.text).toContain('mol');
    }
  }
);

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
