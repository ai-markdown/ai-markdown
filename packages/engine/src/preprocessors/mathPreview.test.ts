import { describe, expect, test, vi } from 'vitest';
import { renderMathPreview } from '../components/renderMathPreview';
import { preprocessAIMDFrame } from './index';
import { createIncrementalLatexPreprocessor, preprocessLaTeX } from './latex';
import { probe, renderer, observe, sameFormula, sameFrame, sameMarkup } from './mathPreviewProbe';

const frame = (raw: string) => preprocessAIMDFrame(raw, { streaming: true });
const render = renderer();
const progress = (raw: string) => probe(frame(raw).tail);
const attempt = (tex: string) => observe(renderMathPreview(tex, true));

describe('math preview comparisons', () => {
  test('frame key order is immaterial, including inside the tail', () => {
    const { text, tail } = frame('See $x_i');
    if (!tail) throw new Error('missing preview');
    const { tex, ...rest } = tail;
    const original = { text, tail };
    expect(sameFrame(original, { tail: { ...rest, tex }, text })).toBe(true);
    expect(sameFrame(original, { text, tail: { ...rest, tex: 'x^i' } })).toBe(false);
    expect(sameFrame(original, { text: text + ' ', tail })).toBe(false);
  });

  test('equal glyphs do not hide a change from subscript to superscript', () => {
    const open = progress('$x_i');
    const wrong = render(frame('$x^i$').text);
    expect(open.text).toBe('xi');
    expect(wrong.text).toBe(open.text);
    expect(sameFormula(open, render(frame('$x_i$').text))).toBe(true);
    expect(sameFormula(open, wrong)).toBe(false);
  });

  test.each([
    ['x_{\\frac{a}{2}}+p+2', 'x^{\\frac{a}{2}}+p+2'],
    ['x_i+y^j', 'x^i+y_j'],
  ])('preserves script placement in %s even when the class sets match', (tex, changed) => {
    const closed = render(frame('$' + tex + '$').text);
    const wrong = progress('$' + changed);
    expect(wrong.text).toBe(closed.text);
    expect(wrong.classes).toEqual(closed.classes);
    expect(sameFormula(progress('$' + tex), closed)).toBe(true);
    expect(sameFormula(wrong, closed)).toBe(false);
  });

  test.each([
    ['[see](/f_1)', '[see](/incorrect)'],
    ['_or_', 'or'],
  ])('checks the markup in %s even when the visible words match', (seam, changed) => {
    const line = (s: string) => render(frame('In _binary_, $2 + k $ ' + s + ' $t=rn$.').text);
    const reference = render('In _binary_, A ' + seam + ' B.');
    const correct = line(seam);
    const wrong = line(changed);
    expect(correct.count).toBe(2);
    expect(wrong.prose).toBe(correct.prose);
    expect(sameMarkup(correct, reference)).toBe(true);
    expect(sameMarkup(wrong, reference)).toBe(false);
  });
});

test('disabled math bypasses only the built-in stage', () => {
  const visit = vi.fn((s: string) => s + '!');
  const latexPreprocessor = vi.fn((s: string) => preprocessLaTeX(s));
  const text = 'before\n\n$$\nx+1';
  const options = { streaming: true, math: false, latexPreprocessor, extraPreprocessors: [visit] };
  expect(preprocessAIMDFrame('\uFEFF\uFEFF' + text, options)).toEqual({ text: text + '!' });
  expect(latexPreprocessor).not.toHaveBeenCalled();
  expect(visit).toHaveBeenCalledExactlyOnceWith(text);
  expect(preprocessAIMDFrame('', options)).toEqual({ text: '' });
  expect(visit).toHaveBeenCalledTimes(1);
  expect(preprocessAIMDFrame(text)).toEqual({ text: 'before' });
});

describe('a display opener line', () => {
  test.each([
    ['$$ {#eq:1}', '\n', ''],
    ['> $$ class="numbered"', '\n> ', ''],
    ['- $$ equation-1', '\r\n  ', ''],
    ['> - $${x=1.5}', '\r\n>   ', '{x=1.5}'],
    ['$$x_i-1', '\n', 'x_i-1'],
  ])('uses the same formula after the first newline and at closure for %j', (opener, next, first) => {
    const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    const start = 'Before\n\n' + opener + next;
    const open = start + 'x^2';
    const source = open + next + '$$';
    const expected = render('$$\n' + (first ? first + '\n' : '') + 'x^2\n$$');
    for (let i = 1; i <= source.length; i++) {
      const prefix = source.slice(0, i);
      const current = preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor });
      expect(current, prefix).toEqual(frame(prefix));
      if (i === start.length) expect(current.tail?.tex.trim()).toBe(first);
      if (i === open.length || i === source.length - 1) expect(probe(current.tail).text).toBe(expected.text);
      if (i === source.length) {
        expect(current.text).toBe(preprocessLaTeX(source));
        expect(render(current.text).text).toBe(expected.text);
      }
    }
  });

  // The preview shows what the closed display keeps: formula text on the
  // opener line, never metadata.
  test.each([
    ['$$\\frac{a}{b}\n\\cdot c', '\n$$'],
    ['$$ E = mc^2\n\\quad c', '\n$$'],
    ['$$\\sum_{i=1}^n i\n= \\frac{n(n+1)}{2}', '\n$$'],
    ['$$\\frac{a}{b}\r\n\\cdot c', '\r\n$$'],
    ['- item\n  $$\\frac{a}{b}\n  \\cdot c', '\n  $$'],
    ['$$ label\nx^2', '\n$$'],
    ['$$ tex\n\\frac{a}{b}', '\n$$'],
  ])('previews %j as it renders after closing', (open, close) => {
    const closed = render(frame(open + close).text);
    expect(closed.count).toBe(1);
    expect(progress(open).text).toBe(closed.text);
    for (let i = open.search(/[\r\n]/) + 1; i <= open.length; i++) {
      const preview = progress(open.slice(0, i)).text;
      let j = 0;
      for (const c of closed.text) if (c === preview[j]) j++;
      expect(j, open.slice(0, i)).toBe(preview.length);
    }
  });
});

describe('strict, local trial', () => {
  test.each(['$', '\\(', '$$', '\\[', '$$\n', '\\[\n', '\x60\x60\x60math\n'])(
    'visible fraction progress for %s',
    (open) => {
      const frames = ['\\frac{a', '\\frac{a+b', '\\frac{a+b}{c', '\\frac{a+b}{c+d}'].map((t) => progress(open + t));
      for (const value of frames) expect(value.classes).toContain('mfrac');
      expect(frames[0].text).toBe('a');
      expect(frames[1].text).toContain('a+b');
      expect(frames[2].text).toContain('c');
      expect(frames[3].text).toContain('c+d');
    }
  );
  test.each([
    ['x^', 'x'],
    ['x^\\in', 'x'],
    ['\\frac{a_\\alp', 'a'],
    ['x_', 'x'],
    ['x+\\left', 'x+'],
    ['x+\\sqrt[3', 'x+'],
    ['\\binom{p', 'p'],
    ['\\overset{z', 'z'],
    ['x+\\textcolor{red', 'x+'],
    ['x+\\begin{array}{c', 'x+'],
    ['\\left(\\dfrac{x}{\\sqrt{y', 'x'],
    ['\\begin{cases}a&b\\\\c&d\\end{ca', 'd'],
    ['\\begin{aligned}a &= b \\\\ c &= d', 'd'],
    ['\\begin{array}{c|c}a&b', 'b'],
    ['\\left[\\frac{\\frac{a}{b}}{c', 'c'],
    ['\\color{red}x', 'x'],
    ['x+\\notacommand{}', 'x+'],
  ])('preserves a confirmed prefix of %s', (tex, expected) => {
    expect(attempt(tex).text).toContain(expected);
  });
  test('commands wait for a boundary and errors are isolated', () => {
    for (const token of ['\\', '\\i', '\\in', '\\inf', '\\inft', '\\infty']) {
      expect(attempt(token).count).toBe(0);
      expect(attempt('x+' + token).text).toBe('x+');
    }
    expect(attempt('\\infty+').text).toBe('∞+');
    expect(attempt('\\notacommand{}').count).toBe(0);
    expect(progress('katex-error $x_i').text).toBe('xi');
    expect(progress('$\\frac{a}$ 后 $x_i').text).toBe('xi');
    expect(attempt('\\gdef\\temporary{x}\\temporary ').text).toBe('x');
    expect(attempt('\\temporary ').count).toBe(0);
    expect(JSON.stringify(renderMathPreview('\\frac{x', true))).not.toContain('annotation');
  });
  test('mhchem receives the original escape and produces structured output', () => {
    const water = progress('$\\ce{H2O');
    expect(water.classes).toContain('msupsub');
    expect(water.text).not.toContain('C');
    expect(progress('$\\ce{H2O + CO2').text).toContain('C');
    expect(progress('$\\ce{Fe^{3').text).toContain('3');
    expect(progress('$\\pu{285.8 kJ//').text).toBe(progress('$\\pu{285.8 kJ').text);
    const units = progress('$\\pu{285.8 kJ//mol');
    expect(units.classes).toContain('mfrac');
    expect(units.text).toContain('mol');
    for (const input of [
      '$\\ce{H2O}$',
      '\\(\\ce{H2O}\\)',
      '$$\n\\ce{H2O}\n$$',
      '\\[\n\\ce{H2O}\n\\]',
      '\x60\x60\x60math\n\\ce{H2O}\n\x60\x60\x60',
    ]) {
      expect(render(frame(input).text).classes).toContain('msupsub');
    }
    expect(preprocessLaTeX('$\\\\ce{H2O}$')).toBe('$$\\\\ce{H2O}$$');
  });
});

describe('raw dollar ambiguity and source protection', () => {
  test.each([
    '$x',
    '$5M',
    '$2B',
    '$250k',
    '$10-20',
    '$24/7',
    '$120k+',
    '$PATH',
    '$(pwd).',
    '$' + '{name}.',
    '$_POST',
    '$.ajax(',
    '\\$2^n',
    '\x60$x_i',
    '\x60$x_i\x60',
    '    $x_i',
    '<pre>$x_i',
    '<code>$x_i',
    '[A](https://x/$x_i',
    '![pic $x_i',
    '**前$x_i**',
    '[a$x_i](url)',
    '\x60\x60\x60js\n$0 and $',
  ])('waits on %s', (value) => {
    expect(frame(value).tail?.marker).toBeFalsy();
  });
  test.each([
    '$a+b',
    'price $50 then $$x_i',
    '价 $100 与 \\(x_i',
    '$x_i',
    '$2^n',
    '$2x',
    '**解释** $x_i',
    '\x60code\x60 $x_i',
    '满$100减$x_i',
    '价 $100 and $x_i + \\text{a_b}',
  ])('recognizes %s', (input) => {
    expect(progress(input).count).toBe(1);
  });
  test.each(['$50 is $', '$50 is $20 + $', '$50 is $20 + $30', '满$100减$x', '满$100送$'])(
    'isolates prices in %s',
    (raw) => {
      const f = frame(raw);
      expect(render(f.tail?.guarded ?? f.text).count).toBe(0);
      expect(probe(f.tail).count).toBe(0);
    }
  );
  test.each(['算式 $2 + x $', '答案是 $50$。', '若 $2$是偶数', '$2^n$', '满$100减$2^n$'])(
    'hands closed formulas to the formal parser %s',
    (raw) => {
      const f = frame(raw);
      expect(f.tail).toBeUndefined();
      expect(render(f.text).count).toBe(1);
    }
  );
  test('a later opener cannot steal either delimiter from an earlier equation', () => {
    const raw = '满$100减$x_i$ 后 $a+b$';
    for (let i = '满$100减$x_i$'.length; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      const visible = render(tail?.guarded ?? text);
      expect(visible.text, prefix).toBe(i === raw.length ? 'xia+b' : 'xi');
      expect(visible.prose.replace(/\s/g, ''), prefix).toContain('满$100减');
      if (prefix.endsWith('+b')) expect(probe(tail).text).toBe('a+b');
    }
  });
});

test('seam whitespace, rewind and whole-document offsets survive real prefix freezing', () => {
  const attempts: number[] = [];
  const latexPreprocessor = createIncrementalLatexPreprocessor({
    freezeThreshold: 0,
    backoff: false,
    onAttempt: (m) => attempts.push(m.frozenBytes),
  });
  for (const raw of [
    'preceding $a$\n\n',
    '\uFEFFpreceding $a$\n\n$$\nx',
    'preceding $a$\n\n$$\nx+1\n$',
    '\n$$ E = mc^2\n\x60\x60x\x60\x60\n$$',
    '\n$$ E = mc^2\n\x60\x60x\x60\x60\n$$\n',
  ]) {
    const actual = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
    expect(actual).toEqual(frame(raw));
    if (actual.tail) {
      expect(raw.replace(/^\uFEFF/, '').slice(actual.tail.start)).toBe(actual.tail.source);
      expect(actual.tail.projection.indexOf('$$', actual.tail.at)).toBe(actual.tail.at);
    }
    if (raw.endsWith('\n$')) expect(probe(actual.tail).text).toBe('x+1');
  }
  expect(attempts.some((n) => n > 0)).toBe(true);
});

test('an opaque replacement for the built-in stage cannot revive removed content', () => {
  const latexPreprocessor = vi.fn(() => '');
  const raw = '$x_i';
  expect(preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor })).toEqual({ text: '' });
  expect(latexPreprocessor).toHaveBeenCalledExactlyOnceWith(raw);
});

test('user processors run once without fabricated closing tokens or lost context', () => {
  for (const [raw, fn, preview] of [
    ['old\n\n$x_i', (s: string) => 'extra\n\n' + s, true],
    ['a\r\n\r\n$x_i', (s: string) => s.replaceAll('\r\n', '\n'), true],
    ['x $a+b ', (s: string) => s.trimEnd(), true],
    ['x $a+b', (s: string) => '\x60\x60\x60js\n\n' + s, false],
    ['x $a+b', (s: string) => s.replace('x', '|x|'), false],
    ['$$\nx+1', () => 'replacement', false],
    ['$$\nx+1', (s: string) => s, true],
  ] as const) {
    const seen = vi.fn(fn);
    const f = preprocessAIMDFrame(raw, { streaming: true, extraPreprocessors: [seen] });
    expect(seen).toHaveBeenCalledExactlyOnceWith(preprocessLaTeX(raw));
    expect(f.tail !== undefined, raw).toBe(preview);
  }
});

describe('container boundaries and protected content', () => {
  test.each([
    '> $$\n> x_i\n\n[A](url)',
    '- $$\n  x_i\n- text',
    '代码 \x60x\n$x_i',
    '<span title="$x_i',
    '<span data-cost="$100">$</span> and then prose.',
    'x $x_i <!--secret-->',
    'x $x_i <x attr="hidden">',
    '$$\nx_i <span title="a>b">',
    "x $x_i <span title='a>b'>",
    'x $x_i <y and z>',
    '$$\nx<y and z>0',
    '$$\nx_i <script>hidden</script>',
    '$$\nx_i <!--hidden-->',
    'x $x_i <script>hidden</script>',
    'x $x_i https://abc.com',
    '[^n]: Foot\n\nx $x_i [^n]',
  ])('does not preview across %s', (raw) => {
    expect(frame(raw).tail).toBeUndefined();
  });

  test.each([
    ['> $$\n> x_i\n\ntext $a+b', 'a+b'],
    ['代码 \x60<!--\x60 公式 $x_i', 'xi'],
    ['AimdMathPreview $x_i', 'xi'],
    ['x $x_i < y', 'xi<y'],
    ['$x <br> y', 'x<br>y'],
    ['$$\na <br>', 'a<br>'],
    ['$$\n\\begin{CD}\nA @', 'A'],
    ['> $$\n>x_i', 'xi'],
    ['> \x60\x60\x60math\n>x_i', 'xi'],
    ['> $$\n> x+1\n>', 'x+1'],
    ['$$\nx+\\infty\n$', 'x+∞'],
    ['\x60\x60\x60math\nx+\\infty\n', 'x+∞'],
    ['\x60\x60\x60math\nx+\\infty\n\x60\x60', 'x+∞'],
  ])('preserves only confirmed content in %s', (raw, expected) => {
    expect(progress(raw).text).toBe(expected);
  });

  test('masked tags still discharge incomplete attribute hazards across a frozen seam', () => {
    const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    const doc = '<span title="unfinished\n<b>x</b>\n\\]\n$$\nx_i';
    for (let i = 1; i <= doc.length; i++) {
      const prefix = doc.slice(0, i);
      expect(preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor }), prefix).toEqual(frame(prefix));
    }
  });
});

// An opener behind a tag or a code span still open in its paragraph is not
// previewed, but it is still open: frozen away with that text, its closer
// would read as a new opener. A stream reads as a fresh frame at every prefix,
// with the default threshold and with none.
describe('an opener that is not previewed is still outstanding', () => {
  test.each([
    'settled prose with $x^2$ and \\(y\\) inline, nothing open.\n$$\n$$\\int_0^1 x\\,dx$$\n<span title="multi\n$$ E = mc^2\n\n$$\nx_i + 1\n$$\n',
    'Text <span title="multi\n$$ E = mc^2\n\n$$\nthen $x_i$ and\n\n$$\ny_i',
    'A stray \x60tick here\n$$ E = mc^2\n\n$$\nthen $x_i$ and\n\n$$\ny_i',
  ])('%j', (doc) => {
    for (const freezeThreshold of [0, undefined]) {
      const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold, backoff: false });
      for (let i = 1; i <= doc.length; i++) {
        const prefix = doc.slice(0, i);
        expect(preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor }), prefix).toEqual(
          preprocessAIMDFrame(prefix, { streaming: true })
        );
      }
    }
  });
});

describe('money, rates and equations', () => {
  const quotes = [
    'Total $99 + 5% tax. Delivery tomorrow.',
    '总计 $99 + 5% 税费',
    'Only $99 + fees',
    'Total: $99 + shipping',
    'Save $20 off $100+ orders today',
    '$3+ tips are welcome',
    'Offers for $40,000+ salary roles',
    '$1st place wins',
    'costs $1e6 total',
  ];
  test.each([
    ...quotes,
    'Only $99 + VAT today',
    'Total $1,000 + tax is due.',
    '套餐 $99/month',
    '总价 $19.99/mo',
    'USD $50 + tax',
    '价格 $10/day 起',
    '$24/7',
    '$10-20',
    '- **Total Savings**: $500 + $200 + $150 = $850',
  ])('every prefix stays prose in %s', (raw) => {
    for (let i = 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      expect(tail?.marker, prefix).toBeFalsy();
      expect(render(tail?.guarded ?? text).count, prefix).toBe(0);
    }
  });
  test.each([
    'Only $2^n',
    'Total $x_i',
    'Only $2 + x',
    '$99 + V',
    '$99 + t',
    '数学：$1+2+3=6',
    '$2+2=4',
    '$3*4=12',
    '$2 + x',
    '$2x',
    '若 $0<x<1',
    '$2 + xy',
    '$2 + sin(x)',
    '$2 + abc^2',
    '$10>y',
  ])('shows the equation in %s', (raw) => {
    expect(progress(raw).count).toBe(1);
  });
  test.each([
    ...quotes.map((raw) => raw + ' $x_i'),
    '价 $10 + $20 and $x_i',
    '$50 is $20 + $30 then $x_i',
    'Only $99 + VAT today $x_i',
    'Total $1,000 + tax is due. $x_i',
    '套餐 $99/month and $x_i',
    'USD $50 + tax and $x_i',
    '$24/7 and $x_i',
    '$10-20 and $x_i',
  ])('retains a new opener after prices in %s', (raw) => {
    const { text, tail } = frame(raw);
    expect(render(tail?.guarded ?? text).count).toBe(0);
    expect(probe(tail).text).toBe('xi');
  });
  test.each(['$0<x<1$', '$2 + x$', '$2x$', '$2^n$', '$2+xy$', '$2 + xy $', '$2 + sin(x) $'])(
    'closed math keeps the formal interpretation of %s',
    (raw) => {
      const f = frame(raw);
      expect(f.tail).toBeUndefined();
      expect(render(f.text).count).toBe(1);
    }
  );
  test.each(['$99 + VAT', '$1,000 + tax'])('waits on a complete tax term in %s until closure', (raw) => {
    expect(progress(raw).count).toBe(0);
    const closed = frame(raw + '$');
    expect(closed.tail).toBeUndefined();
    expect(render(closed.text).count).toBe(1);
  });
  test('price operands do not consume the final delimiter', () => {
    const raw = '- **ROI**: $\\text{ROI} = \\frac{$1,200 - $1,000}{$1,000} \\times 100\\% = 20\\%$';
    for (let i = raw.indexOf('{$') + 2; i < raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      expect(render(tail?.guarded ?? text).classes, prefix).not.toContain('katex-error');
      expect(probe(tail).text, prefix).toContain('ROI');
    }
    expect(frame(raw).tail).toBeUndefined();
    expect(frame('$x+$').tail).toBeUndefined();
    expect(progress('$$\\text{Total} = $5').text).toBe('Total=$5');
  });
});

describe('one role per dollar run after an amount', () => {
  // A letter run after an amount and an operator is either a product of
  // variables or a word. Until a later character decides, it keeps the
  // role of its first letter, so a preview never retracts mid-product.
  const visibleText = (raw: string) => {
    const { text, tail } = frame(raw);
    return tail?.marker ? probe(tail).text : render(tail?.guarded ?? text).text;
  };
  test.each([
    '$1 + ax + bx^2$',
    '$2 + ab = c$',
    '$2 + sin x$',
    '$2 + ab + c$',
    '$1e3 + x$',
    '$3 - bc + 1$',
    '$1 + 2ab$',
    'Only $2 + xy - ab$',
    '$1+2 x $',
    '$1+2 x$',
    '$2 + x + 2 y = 5 $',
    '$2 + sin (x) $',
    '$2 + sin(x)$',
    '$1 + (x-1)$',
  ])('algebra that has appeared stays visible through %s', (raw) => {
    // Evidence that is complete before the closer must already show.
    expect(visibleText(raw.slice(0, raw.lastIndexOf('$'))), 'last open frame').not.toBe('');
    let seen = '';
    for (let i = 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const text = visibleText(prefix);
      if (seen) expect(text, prefix).not.toBe('');
      if (text) seen = text;
    }
    expect(render(frame(raw).text).count).toBe(1);
  });
  test.each([
    ['$1 + \\frac{1', '1+1'],
    ['$2 + \\sqrt{3', '2+3'],
    ['$0 < \\epsilon ', '0<ϵ'],
    ['$3 + \\pi ', '3+π'],
    ['$1 - \\alpha ', '1−α'],
    ['$2(x+1) = 2x', '2(x+1)=2x'],
    ['$2 - 3 = -1', '2−3=−1'],
    ['$1 + (x-1', '1+(x−1'],
  ])('a number before a command, bracket or equation shows %s', (raw, expected) => {
    expect(progress(raw).text).toBe(expected);
  });
  // A single letter after a number is a factor ($1+2 x); a word decides
  // from its second letter on.
  const decided = [
    ['Total $99 + tax (5%) due tomorrow.', 0],
    ['Only $99 + VAT (5%) today.', 0],
    ['Only $99 + fees (5%) apply.', 0],
    ['Total $25 + 3 items today', 0],
    ['Tickets are $10 + 2 for parking', 'Tickets are $10 + 2 f'.length],
    ['$30 + 20 percent tip', '$30 + 20 p'.length],
    ['$3 + 2 more for delivery', '$3 + 2 m'.length],
    ['Buy $5 * 3 items now', 'Buy $5 * 3 i'.length],
    ['$9.99 + tax and more', '$9.99 + ta'.length],
  ] as const;
  test.each(decided)('prose stays prose once decided in %s', (raw, from) => {
    for (let i = from + 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      expect(tail?.marker, prefix).toBeFalsy();
      const observed = render(tail?.guarded ?? text);
      expect(observed.count, prefix).toBe(0);
      expect(observed.prose, prefix).toBe(prefix.replaceAll('\\$', '$').trimEnd());
    }
    const next = frame(raw + ' $x_i');
    expect(render(next.tail?.guarded ?? next.text).count).toBe(0);
    expect(probe(next.tail).text).toBe('xi');
    const closed = frame(raw + ' $x_i$');
    const final = render(closed.tail?.guarded ?? closed.text);
    expect(final.text).toBe('xi');
    expect(final.prose).toBe(raw + ' ');
  });
  // Markdown after a decided charge is still prose. The expectation is the
  // same text with every raw dollar escaped, rendered by the formal chain.
  const literal = (raw: string) => render(preprocessAIMDFrame(raw.replaceAll('$', '\\$')).text);
  test.each([
    ['$1+5% _t_', '$1+5%'.length],
    ['Total $99 + 5% tax. _Delivery tomorrow._', 1],
    ['Total $1 + tax (5%) _due_', 1],
    ['Total $99 + tax (5%) due tomorrow. See order_id.', 1],
    ['Total $5 + (shipping)', 1],
    ['$5 + (shipping) today', 1],
    ['Only $9 + (handling) _now_', 1],
  ] as const)('a later script or group does not overturn the charge in %s', (raw, from) => {
    for (let i = from; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      expect(tail?.marker, prefix).toBeFalsy();
      const observed = render(tail?.guarded ?? text);
      expect(observed.count, prefix).toBe(0);
      expect(observed.prose, prefix).toBe(literal(prefix).prose);
    }
    for (const suffix of [' $', ' $x', ' $x_i', ' $x_i$']) {
      const { text, tail } = frame(raw + suffix);
      const observed = render(tail?.guarded ?? text);
      const expected = literal(raw);
      expect(observed.prose.startsWith(expected.prose), suffix).toBe(true);
      expect(observed.count, suffix).toBe(suffix.endsWith('$') && suffix.length > 2 ? 1 : 0);
      if (suffix === ' $x_i') expect(probe(tail).text).toBe('xi');
    }
  });
  test.each([
    ['$2+ab+1 $ and $x_i$', ['2+ab+1', 'xi'], ' and '],
    ['若 $2 + ab + c = 5 $，则 $a+b$', ['2+ab+c=5', 'a+b'], '，则 '],
    ['$1+2 x $ and $y$', ['1+2x', 'y'], ' and '],
    ['若 $1+2 x $，则 $a+b$', ['1+2x', 'a+b'], '，则 '],
    ['若 $1+2 x$，则 $a+b$', ['1+2x', 'a+b'], '，则 '],
    ['若 $2 + x + 2 y = 5 $，则 $a+b$', ['2+x+2y=5', 'a+b'], '，则 '],
    ['若 $2 + sin (x) $，则 $a+b$', ['2+sin(x)', 'a+b'], '，则 '],
  ] as const)('a real closer hands %s to the formal parser', (raw, formulas, between) => {
    const first = raw.indexOf('$', raw.indexOf('$') + 1) + 1;
    for (let i = first; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const { text, tail } = frame(prefix);
      const observed = render(tail?.guarded ?? text);
      expect(observed.text.startsWith(formulas[0]), prefix).toBe(true);
      if (prefix.length >= first + between.length) expect(observed.prose, prefix).toContain(between.trim());
    }
    const done = render(preprocessAIMDFrame(raw).text);
    expect(done.count).toBe(2);
    expect(done.text).toBe(formulas.join(''));
  });
});

describe('a display guard changes the formal pairing only on positive evidence', () => {
  // What a reader sees in one frame: the formal (or guarded) document plus
  // the open preview, if any.
  const seen = (raw: string) => {
    const { text, tail } = frame(raw);
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return { text: body.text + open.text, count: body.count + open.count, prose: body.prose };
  };
  const formal = (raw: string) => render(preprocessAIMDFrame(raw).text);
  // A closed numeric formula is handed to the formal parser as soon as the
  // character after its closer cannot open another formula. The rest of the
  // line, a later formula and the end of the stream all agree.
  test.each([
    ['Sides $3, 4, 5$ form a triangle.', '3,4,5'],
    ['The ratio is $1:2$ overall.', '1:2'],
    ['A ratio of $1:2:3$ works.', '1:2:3'],
    ['Values $0, 1$ only.', '0,1'],
    ['Mass $2.5 kg$ total.', '2.5kg'],
    ['The width is $10 cm$ wide.', '10cm'],
    ['Area is $2 ab$ here.', '2ab'],
    ['Odds were $2:1$, so $p_1$ wins.', '2:1'],
    ['边长 $3, 4, 5$，构成直角三角形', '3,4,5'],
    ['Sides $3, 4, 5$ and $x_i$ then $y$.', '3,4,5'],
  ])('a closed numeric formula is kept after its closer in %s', (raw, formula) => {
    const after = raw.indexOf('$', raw.indexOf('$') + 1) + 1;
    for (let i = after; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.text.startsWith(formula), prefix).toBe(true);
      expect(view.prose, prefix).not.toContain('$' + formula.slice(0, 1));
    }
    const done = formal(raw);
    const last = seen(raw);
    expect(last.text).toBe(done.text);
    expect(last.prose).toBe(done.prose);
  });
  // The reverse: a dollar right before a digit is the next price.
  test.each(['Plans: $5, $10, and $20.', 'Tiers $5: basic, $10: pro.', 'From $5, $10 or $15 a month', '$5, $10, $20'])(
    'a price list stays prose in %s',
    (raw) => {
      for (let i = 1; i <= raw.length; i++) {
        const prefix = raw.slice(0, i);
        expect(seen(prefix).count, prefix).toBe(0);
      }
      const next = seen(raw + ' and $x_i$');
      expect(next.text).toBe('xi');
      expect(next.prose).toBe(raw + ' and ');
    }
  );
  // A two-letter product, a function call or a later script is algebra.
  // A word-like run may hide a preview for a frame, but a later script
  // restores it and a closer always keeps the formal pair.
  test.each([
    ['$1+(xy) $', ['1+(xy)'], ''],
    ['$1+f(xy) $ and $z$', ['1+f(xy)', 'z'], ' and '],
    ['$1+2 xy^2 $，则 $a+b$', ['1+2xy2', 'a+b'], '，则 '],
    ['$2 + f(ab) $ and $k_i$', ['2+f(ab)', 'ki'], ' and '],
    ['$3 + (ab) = c $ and $k$', ['3+(ab)=c', 'k'], ' and '],
    ['$1 + 2 ab^2$ and $k$', ['1+2ab2', 'k'], ' and '],
  ] as const)('a closed product keeps its pair in %s', (raw, formulas, between) => {
    const closer = raw.indexOf('$', 1);
    let shown = false;
    for (let i = 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      if (i > closer) {
        expect(view.text.startsWith(formulas[0]), prefix).toBe(true);
        expect(view.prose, prefix).not.toContain(raw.slice(0, 2));
      }
      // Once a script has arrived the product is visible until the closer.
      if (/[\^(]/.test(prefix.slice(1, closer + 1)) && i <= closer && view.count) shown = true;
      if (shown && i <= closer) expect(view.count, prefix).toBe(1);
    }
    const done = seen(raw);
    expect(done.text).toBe(formulas.join(''));
    expect(done.prose).toBe(between);
    expect(formal(raw).text).toBe(formulas.join(''));
  });
  test.each(['$1+f(xy', '$1+f(xy)', '$1+(xy', '$1+(xy)', '$1+(xy) ', '$1+2 xy^', '$1+2 xy^2', '$1+2 xy^2 '])(
    'an algebraic prefix shows in %s',
    (raw) => {
      expect(seen(raw).count).toBe(1);
    }
  );
  // A price context reaches the closed pair too: the next formula keeps
  // its own dollars.
  test.each([
    ['Price: $10 + shipping', ' $x_i$', 'xi'],
    ['USD $1 + fees', ' $x$', 'x'],
    ['USD $10 + fees', ' $x_i$', 'xi'],
    ['Price: $10 + shipping', ' $x_i$ and $a+b$', 'xia+b'],
    ['Cost: $20 + handling', ' $k$', 'k'],
    ['价格 $30 + 运费', ' $x_i$', 'xi'],
  ])('a priced charge in %s does not take the next formula', (charge, suffix, formulas) => {
    const raw = charge + suffix;
    for (let i = charge.length + 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.prose.startsWith(charge.replace(/\s+$/, '')), prefix).toBe(true);
      expect(view.text, prefix).not.toMatch(/^\d/);
    }
    expect(seen(charge + ' $x_i').text).toBe('xi');
    const done = seen(raw);
    expect(done.text).toBe(formulas);
    expect(done.prose.startsWith(charge + ' ')).toBe(true);
    expect(formal(raw).text).toBe(formulas);
  });
  test.each([
    ['Price $30 + 5x$', '30+5x'],
    ['USD $2 + 3 = 5$', '2+3=5'],
    ['Price: $50$ flat', '50'],
  ])('a priced line still keeps a real numeric formula in %s', (raw, formula) => {
    expect(seen(raw).text).toBe(formula);
    expect(formal(raw).text).toBe(formula);
  });
  // The first letter after "number, space" is still ambiguous. Both
  // continuations resolve on the next character, a pause changes nothing,
  // and an earlier formula is never touched.
  test.each([
    ['Tickets are $10 + 2 f', 'or parking', '^2$', '10+2f2'],
    ['$30 + 20 p', 'ercent tip', '^2$', '30+20p2'],
    ['$3 + 2 m', 'ore for delivery', '^2$', '3+2m2'],
    ['Buy $5 * 3 i', 'tems now', '^2$', '5∗3i2'],
  ])('the ambiguous prefix %s resolves both ways', (prefix, word, script, formula) => {
    const pause = seen(prefix);
    expect(seen(prefix)).toEqual(pause);
    const lead = '$z^2$ and ';
    const withLead = seen(lead + prefix);
    expect(withLead.text.startsWith('z2')).toBe(true);
    expect(withLead.prose.startsWith(' and')).toBe(true);
    const words = seen(prefix + word.slice(0, 1));
    expect(words.count).toBe(0);
    expect(words.prose).toBe(prefix + word.slice(0, 1));
    expect(seen(prefix + word).prose).toBe(prefix + word);
    expect(seen(lead + prefix + word).text).toBe('z2');
    expect(seen(prefix + script.slice(0, 2)).count).toBe(1);
    expect(seen(prefix + script).text).toBe(formula);
    expect(seen(lead + prefix + script).text).toBe('z2' + formula);
  });
});

describe('the left side settles a pairing; the next character only waits', () => {
  const seen = (raw: string) => {
    const { text, tail } = frame(raw);
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return { text: body.text + open.text, count: body.count + open.count, prose: body.prose };
  };
  // Expectations come from each formula rendered alone and from literal
  // prose, never from the whole line under test.
  const alone = (tex: string) => render(preprocessAIMDFrame('$' + tex + '$').text).text;
  const squash = (s: string) => s.replace(/\s+/g, '');
  // A settled price keeps its dollar literal whatever the next formula
  // starts with: '|', a leading space, a minus or a letter.
  const prices = [
    'Total $5 + 5% tax. Use ',
    '$1+5% ',
    '满$100减',
    'USD $10 + S&H ',
    'Price: $10 + shipping & handling ',
    'USD $10 + shipping + tax ',
    'The price is $10 + shipping ',
    'USD $10 - discount ',
    'Total $50 - coupon ',
    'Price: $10 + delivery/handling ',
    'Pay $5 and ',
    'Tiers $1: basic, $1: pro ',
    'Total $5 + (shipping) ',
  ];
  const openers = ['$|x|$', '$ x_i $', '$-x$', '$x_i$'];
  test.each(prices.flatMap((price) => openers.map((formula) => [price, formula])))(
    'the price %s keeps its prose before %s',
    (price, formula) => {
      const tail = ' and $a+b$ here.';
      const raw = price + formula + tail;
      const want = [alone(formula.slice(1, -1)), alone('a+b')];
      const amount = /\$([\d.,]+)/.exec(price)![1];
      for (let i = price.length + 2; i <= raw.length; i++) {
        const prefix = raw.slice(0, i);
        const view = seen(prefix);
        expect(squash(view.prose).startsWith(squash(price)), prefix).toBe(true);
        expect(view.text.startsWith(amount), prefix).toBe(false);
        expect(view.count, prefix).toBeLessThanOrEqual(2);
      }
      const closed = seen(price + formula);
      expect(closed.text).toBe(want[0]);
      expect(closed.count).toBe(1);
      const done = seen(raw);
      expect(done.text).toBe(want.join(''));
      // Han text may gain typographic spaces next to Latin text.
      expect(squash(done.prose)).toBe(squash(price + ' and ' + ' here.'));
    }
  );
  // A complete formula keeps its real closer whatever joins the prose after
  // it, from the first character of the joiner on.
  const formulas = ['1:2', '10 cm', '3, 4, 5', '2.5 kg', '2 ab', '1:100', '0, 1', '2(x)'];
  const joiners = [
    '-scale model',
    '–',
    '—a right one',
    '’ and',
    '” today',
    '/h is slow',
    '(right) and',
    '×',
    '… and',
    '/',
  ];
  test.each(formulas.flatMap((formula) => joiners.map((joiner) => [formula, joiner])))(
    'the closed formula $%s$ stays before %s',
    (formula, joiner) => {
      const head = 'A $' + formula + '$' + joiner;
      for (const next of ['', ' $k_i$.', '$1:4$']) {
        const raw = head + next;
        const first = alone(formula);
        for (let i = head.length - joiner.length; i <= raw.length; i++) {
          const prefix = raw.slice(0, i);
          const view = seen(prefix);
          expect(view.text.startsWith(first), prefix).toBe(true);
          expect(view.prose.startsWith('A $'), prefix).toBe(false);
        }
        const done = seen(raw);
        const later = [...next.matchAll(/\$([^$]+)\$/g)].map((m) => alone(m[1])).join('');
        expect(done.text).toBe(first + later);
        expect(squash(done.prose)).toBe(squash('A ' + joiner + next.replace(/\$[^$]+\$/g, '')));
      }
    }
  );
  test.each([
    ['<span>$3, 4, 5$</span> and $x$', ['3, 4, 5', 'x'], ' and '],
    ['<em>$1:2$</em> is the ratio.', ['1:2'], ' is the ratio.'],
    ['尺寸为 $10 cm$×$20 cm$。', ['10 cm', '20 cm'], '尺寸为 ×。'],
  ] as const)('a closed formula next to markup stays in %s', (raw, parts, between) => {
    const closer = raw.indexOf('$', raw.indexOf('$') + 1) + 1;
    for (let i = closer; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      expect(seen(prefix).text.startsWith(alone(parts[0])), prefix).toBe(true);
    }
    const done = seen(raw);
    expect(done.text).toBe(parts.map(alone).join(''));
    expect(done.prose).toBe(between);
  });
  // A closer after a product, a group or an equation hands over at once,
  // while a parenthesized charge stays prose.
  test.each(['2(x)', '2(3)', '1+(xyz) ', '1 + 2 xy - 3 ', '2 + (xyz)^2 ', '2 + (xyz) = 3 ', '2(x)(y)', '4 pq - 1 '])(
    'the closed product $%s$ shows from its closer on',
    (tex) => {
      const raw = '$' + tex + '$';
      for (const next of ['', ' and $z$']) {
        for (let i = raw.length; i <= (raw + next).length; i++) {
          const prefix = (raw + next).slice(0, i);
          expect(seen(prefix).text.startsWith(alone(tex)), prefix).toBe(true);
        }
        expect(seen(raw + next).text).toBe(alone(tex) + (next ? 'z' : ''));
      }
    }
  );
  test.each(['Total $5 + (shipping) $y$', 'Only $9 + (handling) $y$', 'Total $5 + (fees) $y$'])(
    'a parenthesized charge stays prose in %s',
    (raw) => {
      for (let i = 1; i <= raw.length; i++) expect(seen(raw.slice(0, i)).text, raw.slice(0, i)).not.toMatch(/^\d/);
      expect(seen(raw).text).toBe('y');
    }
  );
  // A dollar right after a separator waits for the next character: a price
  // or a formula makes it an opener, and nothing is typeset meanwhile.
  test.each([
    'It costs $5-$10 per item.',
    'Budget: $1M-$2M this year.',
    'Plans are $5/$10 monthly.',
    'Between $5+$10 total.',
    '价格 $5-$8 不等。',
    'Tickets $15–$25 each.',
  ])('a compact range stays prose in every frame of %s', (raw) => {
    for (let i = 1; i <= raw.length; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
  });
  test.each([
    ['Pay $5 and $-2$ is negative', '−2', 'Pay $5 and  is negative'],
    ['USD $2 + 3 = 5$', '2+3=5', 'USD '],
    ['Price: $50$ flat', '50', 'Price:  flat'],
    ['$99 + VAT$', '99+VAT', ''],
    ['$2 + a + b$', '2+a+b', ''],
    ['$1+2 xy $ and $x$', '1+2xyx', ' and '],
  ])('a real formula after or beside an amount stays in %s', (raw, text, prose) => {
    const done = seen(raw);
    expect(done.text).toBe(text);
    expect(done.prose).toBe(prose);
  });
});

describe('progress through adjacent brackets and compact comparisons', () => {
  test.each(['$', '\\(', '$$\n', '\\[\n'])('two mhchem arrow conditions after %s', (open) => {
    const first = open + '\\ce{A ->[\\text{heat}]';
    const raw = first + '[\\text{cat}] B}';
    for (let i = first.length; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const output = progress(prefix);
      expect(output.text, prefix).toContain('Aheat');
      if (prefix.endsWith('cat}]')) expect(output.text, prefix).toContain('cat');
    }
    expect(progress(raw).text).toBe('AheatcatB');
  });

  test.each(['$', '\\('])('compact inline comparison after %s', (open) => {
    expect(progress(open + '\\text{for } 0<x \\text{ and } y>0').text).toBe('for0<xandy>0');
  });
  test.each(['$$\n', '\\[\n'])('compact comparisons after %s', (open) => {
    for (const [formula, seen, final] of [
      ['\\text{for } 0<x \\text{ and } y>0', '0<x', 'for0<xandy>0'],
      ['\\begin{aligned}\na<b \\\\\nc>d\n\\end{aligned}', 'a<b', 'a<bc>d'],
    ]) {
      const start = formula.indexOf(seen) + seen.length;
      for (let i = start; i <= formula.length; i++) {
        const prefix = open + formula.slice(0, i);
        expect(progress(prefix).text, prefix).toContain(seen);
      }
      expect(progress(open + formula).text).toBe(final);
    }
  });
});

describe('a weak pairing never overrides a settled formula, price or markup', () => {
  const seen = (raw: string) => {
    const { text, tail } = frame(raw);
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return { ...body, text: body.text + open.text, count: body.count + open.count };
  };
  // Expectations come from each formula rendered alone and from the
  // literal text rendered with every dollar escaped, never from the whole
  // line under test.
  const alone = (tex: string) => render(preprocessAIMDFrame('$' + tex + '$').text).text;
  const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
  const squash = (s: string) => s.replace(/\s+/g, '');

  // A closed formula with algebra in it, after a price word or before a
  // hyphen, hands over at its closer and keeps the joiner, the pause at
  // the second opener and the second formula.
  const algebra = [
    ['Price: ', '10 - 2x ', ' when ', 'x=3', '.'],
    ['The price is ', '10 + 2x ', ' for ', 'x=3', '.'],
    ['Total: ', '10 - 2x ', ' with ', 'x=1', '.'],
    ['Price: ', '10 + (xyz) ', ' when ', 'x=3', '.'],
    ['In a ', '2 + k ', '-dimensional space, ', 'k=1', '.'],
    ['The ', '2 + k ', '-th term is ', 'x_i', '.'],
    ['', '1 + 2 sinh(x) ', ' and ', 'z', ''],
    ['', '1 + 2 sqrt(x) ', ' and ', 'z', ''],
    ['', '1 + 2 cosh(x) ', ' and ', 'z', ''],
    ['USD ', '10 + 2 xy - 3 ', ' and ', 'z', ''],
  ];
  test.each([
    ...algebra,
    ...algebra.map(([lead, f, ...rest]) => [lead, f.trimEnd(), ...rest]),
    ['', '1 + 2 \\sinh(x) ', ' and ', 'z', ''],
    ['', '1 + 2 \\sqrt{x} ', ' and ', 'z', ''],
  ])('the closed formula in %s$%s$%s stays from its closer on', (lead, f, joiner, g, end) => {
    const head = lead + '$' + f + '$';
    const raw = head + joiner + '$' + g + '$' + end;
    const first = alone(f);
    for (let i = head.length; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.text.startsWith(first), prefix).toBe(true);
      expect(view.count, prefix).toBeLessThanOrEqual(2);
      const arrived = prefix.slice(head.length, head.length + joiner.length);
      expect(squash(view.prose).startsWith(squash(lead + arrived)), prefix).toBe(true);
    }
    const done = seen(raw);
    expect(done.text).toBe(first + alone(g));
    expect(done.count).toBe(2);
    expect(squash(done.prose)).toBe(squash(lead + joiner + end));
  });

  // An amount inside a link, emphasis, quotes, brackets or an HTML element
  // closes with that markup. Its dollar stays literal however the next
  // formula starts, and the link target and emphasis stay in every frame.
  const marked = [
    ['See [price $5](/buy), then ', 'x_i', '.'],
    ['Discount [tickets for $5](/buy). Let ', 'n', ' be the number sold.'],
    ['Tickets cost **$5**. Let ', 'n', ' be the number sold.'],
    ['Each costs **$3**, and ', 'n', ' of them.'],
    ['The total is **$45**, so ', 'x = 45 - 5 = 40', '.'],
    ['He said "$5" and ', 'x', ' more.'],
    ['Price *$5*, so ', 'x', ' here.'],
    ['Price ~~$5~~, so ', 'x', ' here.'],
    ['Price __$5/month__, so ', 'x', ' here.'],
    ['Price [$5], so ', 'x', ' here.'],
    ["Price '$5', so ", 'x', ' here.'],
    ['<b>$10</b> and ', 'x_i', ''],
    ['Pay <span>$5</span> and ', 'x_i', ''],
    ['Price <span>$5 + x</span> and ', 'a^2', '.'],
    ['Price <span>$5</span>. Let ', 'n', ' be the quantity.'],
    ['Price $5 — so ', 'x', ' here.'],
  ];
  test.each(marked.flatMap(([lead, g, end]) => ['$' + g + '$', '$|x|$', '$-2$', '$ x_i $'].map((f) => [lead, f, end])))(
    'the amount in %s stays prose before %s',
    (lead, formula, end) => {
      const raw = lead + formula + end;
      const want = literal(lead);
      const tex = formula.slice(1, -1);
      for (let i = lead.length + 1; i <= raw.length; i++) {
        const prefix = raw.slice(0, i);
        const view = seen(prefix);
        expect(squash(view.prose).startsWith(squash(want.prose)), prefix).toBe(true);
        expect(view.links, prefix).toEqual(want.links);
        expect(view.markup, prefix).toEqual(want.markup);
        expect(view.count, prefix).toBeLessThanOrEqual(1);
        if (i >= lead.length + formula.length) expect(view.text, prefix).toBe(alone(tex));
      }
      const done = seen(raw);
      const whole = literal(lead + end);
      expect(done.count).toBe(1);
      expect(squash(done.prose)).toBe(squash(whole.prose));
      expect(done.links).toEqual(whole.links);
      expect(done.markup).toEqual(whole.markup);
    }
  );

  // A charge decided by a word, a group or punctuation keeps its prose from
  // the second dollar on. A charge that only leans ($10 + tip $) is settled
  // when the next formula closes, and stays so afterwards.
  const charges = [
    'We paid $20 (tax) and ',
    'Costs: $100 (base) + $20 (tax) = ',
    'Price: $10 + 2 fee - discount ',
    'Total $10 + 2 mo - rebate ',
    'Price: $10 + 2 kg + shipping ',
    'USD $10 + 2 lb + shipping ',
    'Order: $30 + shipping (2-day) and ',
    'Price: $10 + shipping — ',
    'We paid $5 + shipping — ',
    'USD $10 + fees – ',
    'Price: $10 + shipping – see ',
    'Price: $10 + S\\&H ',
    'Total $10 + 5% tax, plus $.50 per item. and ',
    'Pay $10 plus $.50 per item. Let ',
  ];
  const leaning = [
    'A $10 + (fee) ',
    'A $10 + (tax) ',
    'Bill: $10 + tip ',
    'A $10 + fees ',
    'Rent: $1000 + utilities ',
    'Budget: $10 + fees ',
    'Total is $10 + shipping ',
  ];
  test.each([...charges, ...leaning].flatMap((lead) => ['$x_i$', '$ x_i $', '$|x|$', '$-2$'].map((f) => [lead, f])))(
    'the charge %s stays prose before %s',
    (lead, formula) => {
      const raw = lead + formula + ' and $a+b$.';
      const want = literal(lead);
      const tex = formula.slice(1, -1);
      const from = charges.includes(lead) ? lead.length + 1 : lead.length + formula.length;
      for (let i = from; i <= raw.length; i++) {
        const prefix = raw.slice(0, i);
        const view = seen(prefix);
        expect(squash(view.prose).startsWith(squash(want.prose)), prefix).toBe(true);
        expect(view.text.startsWith(i >= lead.length + formula.length ? alone(tex) : ''), prefix).toBe(true);
        expect(view.text, prefix).not.toMatch(/^[\d.]/);
      }
      const done = seen(raw);
      expect(done.text).toBe(alone(tex) + alone('a+b'));
      expect(squash(done.prose)).toBe(squash(want.prose + ' and .'));
    }
  );

  // Algebra with an escaped '&' or an environment stays one formula after
  // a price word, and the next formula keeps its own dollars.
  test.each([
    ['Price: ', '2 + \\text{R\\&D}'],
    ['USD ', '2 + \\begin{matrix}x&y\\\\z&w\\end{matrix}'],
    ['', '1+(xyz) '],
    ['Total ', '99 + VAT'],
  ])('the formula after %s keeps its closer: $%s$', (lead, tex) => {
    const head = lead + '$' + tex + '$';
    const raw = head + ' and $k_i$.';
    for (let i = head.length; i <= raw.length; i++)
      expect(seen(raw.slice(0, i)).text.startsWith(alone(tex)), raw.slice(0, i)).toBe(true);
    expect(seen(raw).text).toBe(alone(tex) + alone('k_i'));
  });

  test('a closing tag still being typed is not a comparison', () => {
    const raw = 'Price <span>$5 + 2</span> and $x$';
    const from = raw.indexOf('</');
    for (let i = from + 2; i < raw.length; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
    expect(seen(raw).text).toBe('x');
    expect(seen('$a<b').text).toBe('a<b');
  });
});

describe('earlier symbols and a seam never decide a later pairing', () => {
  const seen = (raw: string) => {
    const { text, tail } = frame(raw);
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return { ...body, text: body.text + open.text, count: body.count + open.count };
  };
  const alone = (tex: string) => render(preprocessAIMDFrame('$' + tex + '$').text).text;
  const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
  const squash = (s: string) => s.replace(/\s+/g, '');
  // «tex» is a formula written $tex$; everything else is literal text.
  const parse = (dsl: string) => {
    const parts = dsl.split(/«([^»]*)»/);
    let raw = '';
    let prose = '';
    const formulas: { tex: string; close: number; prose: string }[] = [];
    parts.forEach((part, k) => {
      if (k % 2) {
        raw += '$' + part + '$';
        formulas.push({ tex: part, close: raw.length, prose });
      } else {
        raw += part;
        prose += part;
      }
    });
    return { raw, prose, formulas };
  };
  const check = (dsl: string, from: (close: number[], raw: string) => number) => {
    const { raw, prose, formulas } = parse(dsl);
    const shown = formulas.map((f) => alone(f.tex));
    const start = from(
      formulas.map((f) => f.close),
      raw
    );
    for (let i = start; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      const closed = formulas.filter((f) => f.close <= i);
      expect(view.text.startsWith(shown.slice(0, closed.length).join('')), prefix).toBe(true);
      expect(view.count, prefix).toBeLessThanOrEqual(closed.length + 1);
      const last = closed.at(-1);
      if (last?.close === i) {
        const want = literal(last.prose);
        expect(squash(view.prose), prefix).toBe(squash(want.prose));
        expect(view.links, prefix).toEqual(want.links);
        expect(view.markup, prefix).toEqual(want.markup);
      }
    }
    const done = seen(raw);
    const whole = literal(prose);
    expect(done.text).toBe(shown.join(''));
    expect(done.count).toBe(formulas.length);
    expect(squash(done.prose)).toBe(squash(whole.prose));
    expect(done.links).toEqual(whole.links);
    expect(done.markup).toEqual(whole.markup);
  };

  // Every formula is shown from its own closer on. Balanced groups inside
  // it, closed markup, a word's apostrophe, an earlier subscript, code or a
  // link destination before it, and emphasis, a link or a table cell
  // boundary between two formulas are not structure the formula closes.
  test.each([
    '«1+2 » _or_ «x»',
    '«1+2 » _or_ «x» and «y»',
    'Compare «1+2 » _with_ «x_i».',
    'Use «1 + 2 » and _then_ «z».',
    'Given «x_i», compute «2+x_{i+1}».',
    'Given «x_i», compute «2+x_{i+1}» and «y».',
    'Use «x_1» and «3+\\sum_{i=1}^n x_i»',
    '(«2(x)»)',
    '(«2(x+1)»), then «y».',
    '(«2(x)» and «y»)',
    '«2[x+1](x-1)»',
    '(see «2(x+1)» below) and «y».',
    '(see [docs](/d) for «2(x+1)») and «y».',
    'Compute (e.g., «2(x+1)») and «x=3».',
    '(i.e., «1000(1+r)^n») after «n» years.',
    'Expand (that is, «2(x+3) = 2x + 6») first.',
    '(This is «10^{(n)}» here.)',
    '**Check** «2*(x+1)» and «y».',
    '**Step 1:** «2*(x+1)» and «x=3».',
    '*Note:* «2*(a+b)» and «x»',
    "Let «f'(x)» and «2+f'(x)».",
    "It's «5'» long and «x=1».",
    "It's «1'(x)» and «x».",
    'In _binary_, «10_{2}» equals «2».',
    'Convert my_val to «10_{2}» and «x».',
    'Use «1+2 » [see](/figure_1) «x_i».',
    'Use «1+2 » [see](/figure-1) «x_i».',
    'Given `x_i`, compute «2+x_{i+1}».',
    'Given `xi`, compute «2+x_{i+1}».',
    '| A | B |\n|---|---|\n| «1+2 » | «x_i» |',
    '| A | B |\n|---|---|\n| «2 + k » | «x_i» |',
    '| A | B |\n|---|---|\n| $5 | «x_i» |',
    'The total is «12 + 8 = 20 ».',
    'Price: «3 + 4 = 7 » here.',
    'The total is «10 - f(x) » if «x=1».',
    'The total is «10 - 2(x) » if «x=1».',
    'Price: «10 - 2f(x) » when «x=3».',
    'Price: «10 - 2(x+1) » when «x=3».',
    'Price: «10 - (x+1) » when «x=3».',
    '«1 + 2 sinh^2(x) » and «z»',
    '«1 + 2 cosh^2(x) » and «z»',
    '«1 + 2 max(ab, cd) » and «z»',
    'Price: __$5 + shipping__ and «x_i».',
    'Price: **$5 + shipping** and «t=rn».',
    '**$10 + shipping** and «ax + by = c»',
    '**$10 + shipping** and «xy»',
    'Price: $10 + (2-day) «x_i»',
    'See [price $5](/buy), then «x_i».',
    'The total is **$45**, so «x = 45 - 5 = 40».',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // A pairing with no evidence either way leans until the next pair or the
  // prose after it settles it, and stays settled.
  test.each([
    'A $10 + (fee) «t=rn».',
    'A $10 + (fee) «sin(x)»',
    'A $10 + (fee) «ax + by = c»',
    'Bill: $10 + tip « t=rn » and «a+b».',
    'Bill: $10 + tip « sin(x) »',
    'Cost: $10 + a fee «x» per item.',
    'Cost: $10 + a «x» each.',
    'Cost: $20 - a tax «x_i»',
    'Price: «10 + 2 » when «x=3».',
    'Price: «10 + 2 » and «x=3».',
    'Total: «5 + 3 » when «x=1».',
    'Price: «10 + tip » and «x_i».',
  ])('%s', (dsl) => check(dsl, (close) => close.at(-1)!));

  // The formal pairing is the display's unless the display can name what
  // is wrong with it: a formula that is not mathematics, or a last dollar
  // that has not closed anything. A comparison, a bar or brackets in a
  // closed formula, a tag, a reference, a footnote, an identifier, a URL or
  // a compound word between two formulas, and a script, prime or product
  // inside outer emphasis never overturn it.
  test.each([
    'Bill: $10 + tip «x<y» holds.',
    'Bill: $10 + tip «a<b_i» holds.',
    'USD $10 + fees «i<n» and «z».',
    'Price: $10 + shipping «x<y» and «a+b».',
    'Price: $10 + shipping «P(A | B)» and «a+b».',
    'Price: $10 + shipping «| x-y |» and «a+b».',
    'Price: $10 + shipping «x[x+1](x-1)» and «a+b».',
    'A $10 + (fee) «\\{x | x > 0\\}»',
    'Bill: $10 + tip « | x | »',
    'The cost is $10 + shipping «s<b» where «b=20». Use «x_i».',
    '«1+2 » <b>or</b> «x».',
    '«1 + 2 » <span>or</span> «x_i» and more.',
    '«1+2 » <sup>2</sup> then «x».',
    'Use «1+2 » [see][fig_1] «x_i».\n\n[fig_1]: /fig',
    '[eq-1]: /ref\n\nUse «1+2 » [see][eq-1] and «x_i».',
    '[^1]: Ref.\n\nUse «1+2 »[^1] and «x_i».',
    'Set «1+2 » as my_var and «x_i».',
    'Compute «1+2 » using user_id_1 and «x_i».',
    'Use «1+2 » see https://example.com/a_b for «x_i».',
    'Use «1+2 » and/or «x».',
    'Use «1+2 » non-zero «x».',
    '**Compute «2^*» and «y».**',
    '*Recall «1 + f^*» and «y».*',
    'Note (*): «2^*» and «y».',
    "'Use «5'» and «x=1».'",
    'He said "cut «5"» and «x=1»."',
    '**We know «2* x» and «y».**',
    'Compare «1+2 » with (2).',
    'We use «1+2 » for (a) and «2+3 » for (b).',
    'For «x_i», compare «1+2 » with (2) and «3+4».',
    'Use «1+2 » from (1) and «x_i».',
    'Compute «1+2 » for x=1 and «3+4» for x=2.',
    '| A | B |\n|---|---|\n|«1+2 »|x=«x_i»|',
    '| A | B |\n|---|---|\n|«1+2 »|a «x_i»|',
    'It costs $10. Example: «1+2 ».',
    'We paid $10 + a «15\\%» tip.',
    'Bill: $10 + a «p\\%» tip, so «T=10(1+p/100)».',
    'The bill is $10 + a «p\\%» tip.',
    'Bill: $10 + a « x_i » fee.',
    'Compute «10 + a » when «a=2».',
    'Total $10 + 5% tax, plus $.50 per item. and «k_i» here.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // A price with no formula after it is settled by the prose after it.
  test.each([
    ['Price: «10 + 2 » a day.', ' a day'],
    ['Price: «10 + 2 » per day.', ' per d'],
    ['Price: «10 + 2 » (per day).', ' (per '],
    ['Total: «5 + 3 » (net).', ' (net)'],
    ['Total: «5 + 3 » — see below.', ' —'],
    ['The total is «10 + 2 » I think.', ' I think'],
    ['Total: «5 + 3 » <span>ok</span>.', ' <span>'],
    // '$-d' may still open -d; '-di' is a compound word.
    ['In a «1 + 2 »-dimensional «x»', '-di'],
    ['A «1 + 2 »-way «x»', '-wa'],
  ])('%s', (dsl, settles) => check(dsl, (_, raw) => raw.indexOf(settles) + settles.length));
});

describe('a closed formula stands until evidence re-pairs its line', () => {
  const seen = (raw: string, latexPreprocessor?: (s: string) => string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return { ...body, text: body.text + open.text, count: body.count + open.count };
  };
  // Expectations come from each formula rendered alone and from the
  // literal text with every formula removed, never from the line under test.
  const alone = (tex: string, explicit: boolean) =>
    render(preprocessAIMDFrame(explicit ? '\\(' + tex + '\\)' : '$' + tex + '$').text).text;
  const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
  const squash = (s: string) => s.replace(/\s+/g, '');
  // «tex» is a formula written $tex$, ‹tex› one written \(tex\); everything
  // else is literal text.
  const parse = (dsl: string) => {
    let raw = '';
    let prose = '';
    const formulas: { shown: string; close: number; prose: string }[] = [];
    for (const part of dsl.split(/(«[^»]*»|‹[^›]*›)/)) {
      const explicit = part.startsWith('‹');
      if (part.startsWith('«') || explicit) {
        const tex = part.slice(1, -1);
        raw += explicit ? '\\(' + tex + '\\)' : '$' + tex + '$';
        formulas.push({ shown: alone(tex, explicit), close: raw.length, prose });
      } else {
        raw += part;
        prose += part;
      }
    }
    return { raw, prose, formulas };
  };
  const frameOf = (raw: string, latexPreprocessor?: (s: string) => string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
    return { text, guarded: tail?.guarded, tex: tail?.marker ? tail.tex : undefined };
  };
  // Every formula is shown from its own closer on, prose and cells too; an
  // incremental stream that freezes eagerly, rewinds to each closer and
  // sends the rest again agrees with a fresh frame at every point.
  const check = (dsl: string, from: (close: number[], raw: string) => number, cells?: string[]) => {
    const { raw, prose, formulas } = parse(dsl);
    const start = from(
      formulas.map((f) => f.close),
      raw
    );
    for (let i = start; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      const closed = formulas.filter((f) => f.close <= i);
      expect(view.text.startsWith(closed.map((f) => f.shown).join('')), prefix).toBe(true);
      expect(view.count, prefix).toBeLessThanOrEqual(closed.length + 1);
      const last = closed.at(-1);
      if (last?.close === i) {
        const want = literal(last.prose);
        expect(squash(view.prose), prefix).toBe(squash(want.prose));
        expect(view.links, prefix).toEqual(want.links);
        expect(view.markup, prefix).toEqual(want.markup);
      }
    }
    const done = seen(raw);
    const whole = literal(prose);
    expect(done.text).toBe(formulas.map((f) => f.shown).join(''));
    expect(done.count).toBe(formulas.length);
    expect(squash(done.prose)).toBe(squash(whole.prose));
    expect(done.links).toEqual(whole.links);
    expect(done.markup).toEqual(whole.markup);
    if (cells) expect(done.cells).toEqual(cells);
    const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let i = 1; i <= raw.length; i++) frameOf(raw.slice(0, i), latexPreprocessor);
    for (const close of formulas.map((f) => f.close).reverse())
      for (const i of [close - 1, close, raw.length])
        expect(frameOf(raw.slice(0, i), latexPreprocessor), raw.slice(0, i)).toEqual(frameOf(raw.slice(0, i)));
    expect(preprocessAIMDFrame(raw, { latexPreprocessor }).text).toBe(preprocessAIMDFrame(raw).text);
  };

  // A formula is no amount because it starts with a number, and what its
  // own groups hold (Han text, code, brackets, chemistry) or a lone word
  // says nothing about the Markdown around it.
  test.each([
    '值为 «2\\text{元}»。',
    '长度为 «2\\,\\text{米}»，宽为 «3\\,\\text{米}»。',
    '成本 «2 + 3 = 5\\text{ 元}»，则 «x=5»。',
    '速度为 «3\\,\\text{米/秒}»，加速度为 «a»。',
    '共 «3» 个苹果，总价为 «\\text{单价}\\times 3»。',
    '«2x+1» 中的 «\\text{常数项}» 是 1。',
    'Total «5\\text{元}» and «3\\text{元}».',
    'Step «2»: evaluate «{\x60}» and «z».',
    'Step «2»: evaluate «\\text{\x60\x60}» and «z».',
    'Pay $5 and evaluate «\\text{\x60\x60}» and «z».',
    'Use «2» loops and set «A[i][j] = 0».',
    'For «0 \\le i < 3», read «M[i][j]».',
    'Pay $5 and «dp[i][j]» stays.',
    'Use «2 [x+1](x-1)» and «z».',
    'Use «2[x+1][x-1]» and «z».',
    'Compute «2[x+1][x-1]=2x^2-2».',
    'See [price $5](/buy), then «2 [x+1](x-1)».',
    'Hire «2» workers at «rate» per hour.',
    'Use «1+2» and «xyz».',
    'For «1» item, «sum» is positive.',
    'It costs $5 and «xyz» is the factor.',
    'Use «1+2» and « xy ».',
    'Compute «2 + x sin (x) + y cos (x)» and «z».',
    'Compute «2 sin (x) cos (y)» and «z».',
    'Step «2»: evaluate «2 + x sin (x) + y cos (x)» and «z».',
    'In «1» step, «\\ce{A ->[a][b] B}».',
    'At «1» atm, «\\ce{CO2 (gas) + H2O (liquid)}».',
    'At «1» atm, «\\ce{A ->[room temp] B}».',
    'Mix «2» mL of «\\ce{H2O}» with «\\ce{NaCl}».',
    "'Use «5''» and «x=1».'",
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // Ordinary prose after a closed formula, a number, a unit, a tag or
  // emphasis included, never takes it back; only a price leans.
  test.each([
    'The value «2» is *even*.',
    'The value «2» is <em>even</em>.',
    'Given «2» items, «x» is *positive*.',
    'Given «2» items, «x» is <em>positive</em>.',
    'Given «2» items, «x» is *positive* and «y» is odd.',
    'The result «2+3» is *odd*.',
    'Evaluate «2+3» 10 times.',
    'Evaluate «2+3» 10 times, then «a+b».',
    'We get «1+2» 3 times.',
    'Pay $5 for «x+1» 2 times.',
    'Price: $10 + tip «x+1» 2 times.',
    'Speed is «10»m/s today.',
    'Speed is «10» m/s today.',
    'It is «2»D-space.',
    'Cost $5, «a+b» items - see note.',
    'Step «1»: «x+y» is - in fact - true.',
    'For «1» day, «x+y» km / h speed.',
    'Pay $5 for «x+1» foo(bar).',
    'Use «1+2 » as <code>sum</code>.',
    'Bill: $10 + tip «3x» more.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // A price with no formula after it is settled by a parenthesized note.
  test.each([
    ['Price: «10 + 2 » (in USD) per day.', ' (in USD)'],
    ['The total is «10 + 2 » (in USD), tax included. No further charges.', ' (in USD)'],
    ['Price: «2 + 2 » is *odd*.', ' is *o'],
    ['Price: «2 + 2 » 10 times.', ' 10 ti'],
    ['Price: «10 + 2 » is <em>net</em>.', ' is <e'],
  ])('%s', (dsl, settles) => check(dsl, (_, raw) => raw.indexOf(settles) + settles.length));

  // A closed explicit formula is its own region: the single dollars around
  // it keep every protection, before the next formula closes too.
  test.each([
    'Let ‹x=1›. Compare «2^n» with «a+b».',
    'Let ‹n=3›. Compare «2^n» with «x_i» and «y».',
    '设 ‹n=3›，比较 «2^n» 和 «x_i»，再计算 «x_i+2»。',
    'Use ‹n=2› samples. Mix «2» mL of «\\ce{H2O}» with «\\ce{NaCl}».',
    'Given ‹T=300›, combine «2» mol of «\\ce{H2}» and «\\ce{O2}».',
    'Recall ‹y=1›: «1+2 » _or_ «x».',
    'Recall ‹y=1›: Bill: $10 + tip «x_i».',
    'Use ‹a+b› and «1+2 » [see](/figure_1) «x_i».',
    '[p]: /figure_1\n\nUse ‹a+b› and «1+2 » [see][p] «x_i».',
    '[^1]: Ref.\n\nUse ‹a+b› and «1+2 »[^1] and «x_i».',
    'Use «1+2 » **_or_** «x_i».',
    'Use ‹a› and «1+2 » **_or_** «x_i».',
    'Given ‹n=2›, the price is $10 + shipping «x_i» and «y^2».',
    'Given ‹n=2›, Bill: $10 + a «p\\%» tip and «x_i».',
    'Price: ‹p› is $5 each, so «x=5».',
    'First «1+2 », then ‹y› and «z».',
    'Compare «2^n» with ‹a+b› and «c».',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  test('a pause after an explicit formula shows nothing red', () => {
    for (const raw of ['Recall \\(y=1\\): $1+2 $ _or_ $', 'Recall \\(y=1\\): Bill: $10 + tip $']) {
      const view = seen(raw);
      expect(view.text.startsWith('y=1'), raw).toBe(true);
      expect(view.text, raw).not.toMatch(/10/);
    }
    expect(seen('Recall \\(y=1\\): $1+2 $ _or_ $').markup).toEqual(['em']);
  });

  // A bar of a table row inside a formula's own brackets is the formula's;
  // one between cells is a cell boundary, before an amount too.
  const table = '| A | B |\n|---|---|\n';
  test.each([
    [table + '| «1» | «P(A | B)» |', ['', '', '1', 'P(A∣B)']],
    [table + '| $5 | «P(A | B)» |', ['', '', '', 'P(A∣B)']],
    [table + '| $5 | «P(A|B)» |', ['', '', '', 'P(A∣B)']],
    [table + '| $5 | «\\{x | x>0\\}» |', ['', '', '', '{x∣x>0}']],
    [table + '| «2 P(A | B)» | «x_i» |', ['', '', '2P(A∣B)', 'xi']],
    [table + '| $10 + shipping | «P(A | B)» |', ['', '', '', 'P(A∣B)']],
    [table + '| $5 | [see](/f_1) «P(A | B)» |', ['', '', '', 'P(A∣B)']],
    [table + '| «1+2 » | «P(A | B)» |', ['', '', '1+2', 'P(A∣B)']],
    [table + '| «x» | «| x-y |» |', ['', '', 'x', '∣x−y∣']],
    ['A | B\n---|---\n«1+2 » | «x»', ['', '', '1+2', 'x']],
    ['A | B\n---|---\n$5 | «P(A | B)»', ['', '', '', 'P(A∣B)']],
  ] as const)('%s', (dsl, cells) => check(dsl, (close) => close[0], [...cells]));
});

describe('a re-paired line keeps its formulas, cells and the next preview', () => {
  const unvert = (s: string) => s.replaceAll('\\vert{}', '|');
  const seen = (raw: string, latexPreprocessor?: (s: string) => string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
    const body = render(tail?.guarded ?? text);
    const open = probe(tail);
    return {
      ...body,
      text: body.text + open.text,
      count: body.count + open.count,
      notes: [...body.notes, ...open.notes].map(unvert),
      // The formulas the Markdown itself holds, and where the preview's own
      // formula starts in the source.
      body: { count: body.count, notes: body.notes.map(unvert) },
      cellNotes: body.cellNotes.map((notes) => notes.map(unvert)),
      previewAt: tail?.marker ? tail.start : undefined,
    };
  };
  // Expectations come from each formula rendered alone and from the literal
  // text with every formula removed, never from the line under test.
  type Delimiter = '$' | '\\(' | '$$';
  const closer = { $: '$', '\\(': '\\)', $$: '$$' } as const;
  const alone = (tex: string, open: Delimiter) => {
    const view = render(preprocessAIMDFrame(open + tex + closer[open]).text);
    return { shown: view.text, note: unvert(view.notes[0] ?? '') };
  };
  const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
  const squash = (s: string) => s.replace(/\s+/g, '');
  // «tex» is a formula written $tex$, ‹tex› one written \(tex\) and ⟦tex⟧
  // one written $$tex$$ on the line; «⁺tex» is one that has to be previewed
  // once all of its text has arrived, before its closer. Everything else is
  // literal text.
  const parse = (dsl: string) => {
    let raw = '';
    let prose = '';
    const formulas: {
      shown: string;
      note: string;
      open: number;
      close: number;
      prose: string;
      preview: boolean;
      delimiter: Delimiter;
    }[] = [];
    for (const part of dsl.split(/(«[^»]*»|‹[^›]*›|⟦[^⟧]*⟧)/)) {
      const delimiter: Delimiter | undefined = part.startsWith('«')
        ? '$'
        : part.startsWith('‹')
          ? '\\('
          : part.startsWith('⟦')
            ? '$$'
            : undefined;
      if (delimiter) {
        const preview = part[1] === '⁺';
        const tex = part.slice(preview ? 2 : 1, -1);
        const open = raw.length;
        raw += delimiter + tex + closer[delimiter];
        formulas.push({ ...alone(tex, delimiter), open, close: raw.length, prose, preview, delimiter });
      } else {
        raw += part;
        prose += part;
      }
    }
    return { raw, prose, formulas };
  };
  const frameOf = (raw: string, latexPreprocessor?: (s: string) => string) => {
    const { text, tail } = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
    return { text, guarded: tail?.guarded, tex: tail?.marker ? tail.tex : undefined };
  };
  // The cells of a table as the DSL writes them, never as the line under
  // test renders them: every bar outside a «formula» ends a cell. Each cell
  // has its formulas, the text around them and the frame at which its
  // closing bar, or the end of its row, has arrived.
  const layout = (dsl: string) => {
    const cells: { glyphs: string; notes: string[]; text: string; end: number }[] = [];
    const places: (readonly [number, string])[] = [];
    let at = 0;
    let line = '';
    let rows = 0;
    let cell: (typeof cells)[number] | undefined;
    const begin = () => (cell ??= cells[cells.push({ glyphs: '', notes: [], text: '', end: Infinity }) - 1]);
    const close = (end: number) => {
      if (cell) cell.end = end;
      cell = undefined;
    };
    for (const part of dsl.split(/(«[^»]*»|‹[^›]*›|⟦[^⟧]*⟧)/)) {
      const delimiter = ({ '«': '$', '‹': '\\(', '⟦': '$$' } as const)[part[0] as '«'];
      if (delimiter) {
        const tex = part.slice(part[1] === '⁺' ? 2 : 1, -1);
        at += delimiter.length + tex.length + closer[delimiter].length;
        line += '§';
        if (rows < 2) continue;
        const { shown, note } = alone(tex, delimiter);
        begin().glyphs += shown;
        cell!.notes.push(note);
        places.push([cells.length - 1, note]);
        continue;
      }
      for (const c of part) {
        at++;
        // The marker of a block quote before a row is not the row's text.
        if (!line && (c === '>' || c === ' ')) continue;
        if (c === '\n') {
          // Two rows above a body row: the header and its delimiter row. A
          // line without a bar is no header, and a blank line ends the table.
          rows = /\S/.test(line) && (rows > 0 || line.includes('|')) ? rows + 1 : 0;
          close(at - 1);
          line = '';
        } else if (c === '|' && rows >= 2) {
          // The bar that opens a row with outer bars starts its first cell;
          // any other bar ends a cell, an empty one too.
          if (/\S/.test(line)) begin();
          close(at);
          line += c;
        } else {
          if (rows >= 2 && /\S/.test(c)) begin();
          if (cell) cell.text += c;
          line += c;
        }
      }
    }
    close(at);
    return { cells, places };
  };
  // Each formula has one owner at every frame, from its opener through a
  // pause on it to its closer and what follows: the Markdown holds exactly
  // the closed formulas, in their own cells, and the preview, if any, is the
  // next formula's. The prose before a formula that is being typed is all
  // there, and so is every cell's text.
  const owned = (
    prefix: string,
    view: ReturnType<typeof seen>,
    formulas: ReturnType<typeof parse>['formulas'],
    places?: (readonly [number, string])[]
  ) => {
    const closed = formulas.filter((f) => f.close <= prefix.length);
    const next = formulas[closed.length];
    expect(view.body.count, prefix).toBeLessThanOrEqual(closed.length);
    expect(view.body.notes, prefix).toEqual(closed.map((f) => f.note).slice(0, view.body.count));
    if (view.previewAt !== undefined) expect(view.previewAt, prefix).toBe(next?.open);
    if (next && prefix.length > next.open)
      expect(squash(view.prose).startsWith(squash(literal(next.prose).prose)), prefix).toBe(true);
    if (places) {
      const shown = view.cellNotes.flatMap((notes, cell) => notes.map((note) => [cell, note] as const));
      expect(shown, prefix).toEqual(places.slice(0, shown.length));
    }
  };
  const check = (dsl: string, from: (close: number[], raw: string) => number, cells?: string[]) => {
    const { raw, prose, formulas } = parse(dsl);
    const start = from(
      formulas.map((f) => f.close),
      raw
    );
    const done = seen(raw);
    // Where each formula lives in the row, by the DSL: the header's cells
    // come first in the document.
    const table = cells ? layout(dsl) : undefined;
    const header = table ? cells!.length - table.cells.length : 0;
    const places = table?.places.map(([cell, note]) => [cell + header, note] as const);
    if (table) expect([header > 0, table.cells.map((c) => c.glyphs)], dsl).toEqual([true, cells!.slice(header)]);
    for (let i = 1; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      const closed = formulas.filter((f) => f.close <= i);
      // A cell whose closing bar has arrived has its own formulas, TeX and
      // text at every frame of the row, whichever formula is being typed.
      for (const [k, cell] of (table?.cells ?? []).entries()) {
        if (cell.end > i) continue;
        const shown = [view.cells[k + header], view.cellNotes[k + header], squash(view.cellProse[k + header] ?? '')];
        expect(shown, prefix).toEqual([cell.glyphs, cell.notes, squash(literal(cell.text).prose)]);
      }
      // An explicit formula marked for preview is the tail from its first
      // character on, and shows all of its text while its closer arrives.
      const typed = formulas[closed.length];
      if (typed?.preview && typed.delimiter !== '$' && i > typed.open + typed.delimiter.length) {
        expect(view.previewAt, prefix).toBe(typed.open);
        if (i >= typed.close - typed.delimiter.length)
          expect(view.text, prefix).toBe(closed.map((f) => f.shown).join('') + typed.shown);
      }
      if (i < start) continue;
      // Every closed formula stays, with its own TeX, from the next opener
      // to the next real closer.
      expect(view.text.startsWith(closed.map((f) => f.shown).join('')), prefix).toBe(true);
      expect(view.notes.slice(0, closed.length), prefix).toEqual(closed.map((f) => f.note));
      expect(view.count, prefix).toBeLessThanOrEqual(closed.length + 1);
      owned(prefix, view, formulas, places);
      // A formula whose text says it is one is previewed before its closer.
      const next = formulas[closed.length];
      if (next?.preview && next.close === i + 1) {
        expect(view.text, prefix).toBe(closed.map((f) => f.shown).join('') + next.shown);
        expect(view.count, prefix).toBe(closed.length + 1);
      }
      const last = closed.at(-1);
      if (last?.close === i) {
        const want = literal(last.prose);
        expect(squash(view.prose), prefix).toBe(squash(want.prose));
        expect(view.links, prefix).toEqual(want.links);
        expect(view.markup, prefix).toEqual(want.markup);
        // A row that has only begun has no cells in the literal text.
        expect(view.cellProse.filter(Boolean), prefix).toEqual(want.cellProse.filter(Boolean));
      }
    }
    const whole = literal(prose);
    expect(done.text).toBe(formulas.map((f) => f.shown).join(''));
    expect(done.count).toBe(formulas.length);
    expect(done.notes).toEqual(formulas.map((f) => f.note));
    expect(squash(done.prose)).toBe(squash(whole.prose));
    expect(done.links).toEqual(whole.links);
    expect(done.markup).toEqual(whole.markup);
    expect(done.cellProse).toEqual(whole.cellProse);
    if (cells) {
      expect(done.cells).toEqual(cells);
      // Each formula's TeX in the cell its glyphs are in.
      expect(places!.map(([cell]) => cells[cell] !== '')).not.toContain(false);
      expect(places!.map(([, note]) => note)).toEqual(formulas.map((f) => f.note).slice(0, places!.length));
    }
    const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let i = 1; i <= raw.length; i++) frameOf(raw.slice(0, i), latexPreprocessor);
    for (const close of formulas.map((f) => f.close).reverse())
      for (const i of [close - 1, close, raw.length])
        expect(frameOf(raw.slice(0, i), latexPreprocessor), raw.slice(0, i)).toEqual(frameOf(raw.slice(0, i)));
    expect(preprocessAIMDFrame(raw, { latexPreprocessor }).text).toBe(preprocessAIMDFrame(raw).text);
  };

  // A number, a count or a unit between two formulas is prose. The dollar
  // of the next formula flips the formal parity of the line; the formulas
  // already closed stay from that opener on, and the new one previews.
  test.each([
    'We get «2^n» in 3 steps: «⁺x_1 + x_2 + x_3».',
    'Take «2^n» for 2 cases, «⁺\\frac{a+b}{c}».',
    'Compare «2^n» with «⁺x_i» and 3 times «⁺y_i + \\frac{a+b}{c}».',
    'Compare «2^n» with 2 times «⁺x_i».',
    'Let ‹n=3›. Compare «2^n» with 2 times «⁺x_i».',
    'At «5\\%» for 3 years, «⁺A=P(1+r)^3».',
    'The value of «2^n» is 8 when «⁺n=3».',
    'Taking «2^n» mod 3 gives «⁺r=1».',
    'Repeat «2^n» 3 times; «⁺k=3».',
    'Use «2^n» in 3 steps: «⁺\\ce{H2O}».',
    'For «5\\%» in 2025, «⁺A=100».',
    'We get «10 + x » in 3 steps: «⁺x_i».',
    'We get «10 + x» in 3 steps: « x_i ».',
    'In «2^n» dimensions, consider « x_i ».',
    'We get «2^{10}» = 1024 bytes, «⁺0.5 \\cdot x» after 3 years: «⁺y_1».',
    'Use «0.5 \\cdot x» over 5 days: «⁺x_i» and (2 cases), «⁺y^2».',
    '设 «2^n» 共 3 项：«⁺x_i»。',
    // A closed explicit formula between two single-dollar ones is a region
    // of its own; a $$ closer that has only half arrived is still a closer.
    'Compare «2^n» with ‹x_i› and 3 times «⁺y_i + \\frac{a+b}{c}».',
    'Compare «2^n» with ⟦x_i⟧ and 3 times «⁺y_i + \\frac{a+b}{c}».',
    'Use «2» and ⟦⁺x_i⟧.',
    'Use «2^n» and ‹x_i› then ⟦⁺a+b⟧.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // The other way round: an amount the rule keeps literal stays literal, and
  // a formula set off by spaces after it ($ xy $, $ rate $) stays a formula.
  test.each([
    'It costs $5 if « xy » and «⁺x_i + y^2» are positive.',
    'Bill: $10 + tip « xy » is small.',
    'Price: $10 + tip « xy ».',
    'Recall ‹y=1›: Bill: $10 + tip « xy ».',
    'Bill: $10 + tip «x_i».',
    'Bill: $10 + (fee) «P(A | B)».',
    'We paid $10 + a «p\\%» tip.',
    'Bill: $10 + shipping « x_i ».',
    'Bill: $10 + a « x_i » fee.',
    'Pay $5 in 3 days: «T(n)» is linear.',
    'Pay $5 in 3 days: $10 total, so «⁺x_i».',
    'Price: $10 + tip «rate» per hour.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // A charge in its own words after a stated price (Price:, Bill:, Total,
  // It costs) is never put in a formula by the display's own choice: from
  // the dollar after it, through the words after that dollar, a pause on the
  // next one and its closer, the amount stays literal and the formula after
  // it is the formal pass's.
  test.each([
    'Price: $10 + tip « rate » per hour.',
    'Price: $10 + shipping « rate ».',
    'Bill: $10 + tip « rate », so «⁺x_i».',
    'Bill: $10 + (fee) « rate » per hour.',
    'Total $10 + fee « velocity » here.',
    'It costs $5 if « rate » and «⁺x_i».',
    'Fee $20 + shipping « cost » today.',
    '只要 $8 + tip « xy » 就行。',
  ])('%s', (dsl) => check(dsl, (_, raw) => raw.indexOf('$', raw.indexOf('$') + 1) + 1));
  // Without a stated price the same shape is algebra: a formula already
  // shown stays while the next one, set off by spaces, is typed, paused on
  // and closed. A space after a dollar says nothing about its role.
  test.each([
    'Compute «2 + xy » and « x_i + y^2 ».',
    'Compute «2 + xy » or « rate ».',
    'Compute «2 + xy » and « ab ».',
    'Choose «1 + abc » and « xy ».',
    'Choose «1 + abc » or « x_i ».',
    'Choose «1 + abc » and « rate ».',
  ])('%s', (dsl) => check(dsl, (close, raw) => raw.indexOf('$', close[0]) + 1));
  test('a dollar after a charge and a word opens a formula unless a price is stated', () => {
    for (const raw of ['$1 + abc $ and $', '$1 + abc $ and $z', 'Choose $1 + abc $ or $', 'Compute $2 + xy $ and $'])
      expect(seen(raw).text, raw).toBe(alone(raw.split('$')[1], '$').shown);
    for (const raw of [
      'Bill: $10 + tip $ xy $',
      'Price: $10 + tip $ rate $',
      'Bill: $10 + tip $ rate $',
      'Price: $10 + shipping $ rate $',
      'Total $10 + fee $ velocity $',
      'It costs $5 if $ rate $',
    ])
      expect(seen(raw).text, raw).toBe(alone(raw.split('$').at(-2)!, '$').shown);
  });

  // A unit or a note after a closed formula is prose: it never takes the
  // formula back, and a note that starts with a number closes a price.
  test.each([
    ['The speed is «2 + x » m/s for the next 10 seconds.', ''],
    ['The speed is «2 + x » m/s.', ''],
    ['Price: «10 + 2 » (2-day) shipping.', ' (2-day)'],
    ['Price: «10 + 2 » (10% off) today.', ' (10% off)'],
  ])('%s', (dsl, settles) => check(dsl, (close, raw) => (settles ? raw.indexOf(settles) + settles.length : close[0])));

  // Brackets inside a formula hold algebra unless they read as a link: TeX
  // commands, a quotient, a decimal or a ratio are not words or locations.
  // A real link, reference, code or short link keeps its role throughout.
  test.each([
    'Compute «2 [\\frac{a}{b}](x+1)».',
    'Compute «2 [\\alpha + 1](x-1)».',
    'Compute «2 [x+1](x/2)».',
    'Use «2 [x+1](x/2)» and «z».',
    'Use «2 [\\sin x](x-1)» and «z».',
    'Use «2 [\\alpha + 1](x-1)» and «z».',
    'Use «1» and «2 [x+1](0.5)».',
    'Recall ‹y=1›: Use «2 [\\sin x](x-1)» and «z».',
    'Compute «2 [xy](x-1)».',
    'Use «2 [xy](x-1)» and «z».',
    'Use «2 [pq](x/2)» and «z».',
    'Use «1+2 » [ab](cd) «⁺x_i».',
    'Use «1+2 » [go to](x) «⁺x_i».',
    'Use «1+2 » [a](b) «⁺x_i».',
    'Use «1+2 » [here](u) «⁺x_i».',
    'Use «1+2 » [1](#fn1) «⁺x_i».',
    'See [price $5](/buy), then «⁺x_i».',
    '[ref]: /r\n\nUse «1+2 » [docs][ref] «⁺x_i».',
    'Use «1+2 » `code` «⁺x_i».',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));

  // A backtick inside a closed formula is its TeX: the next formula still
  // previews. An unclosed code span, tag or comment keeps it hidden.
  test.each([
    'Step «2»: evaluate «\\text{\x60\x60}» and «⁺x_i».',
    'Step «2»: evaluate «{\\\x60{x}}» and «⁺x_i».',
    'Pay $5 and evaluate «\\text{\x60}» and «⁺x_i».',
    'Let ‹n=3›. Compare «2^n» with «\\text{\x60\x60}» and «⁺x_i».',
    'Step «2»: evaluate «\\text{\x60\x60}» and ‹⁺x_i + 1›.',
    'Step «2»: evaluate ‹\\text{\x60\x60}› and «⁺x_i + 1».',
    'Step «2»: evaluate ⟦\\text{\x60\x60}⟧ and «⁺x_i + 1».',
    'Step «2»: evaluate «\\text{\x60\x60}» and ⟦⁺x_i + 1⟧.',
    'Step «2»: evaluate «\\text{\x60\x60}».\nNext: «⁺x_i + 1».',
    'Step «2»: evaluate ‹\\text{\x60}›.\nNext: ‹⁺x_i + 1›.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));
  test.each([
    'Use $a$ \x60x $x_i',
    'Use \x60a $x_i',
    'Use $a \x60b$ and $x_i',
    'Use $\\text{a} \x60b$ and $x_i',
    'Use <span title="$a $x_i',
    'Use <!-- $x_i',
    'Use $a$ \x60x \\(x_i',
    'Use \x60a $$x_i',
    'Use $a \x60b$.\nNext: $x_i',
  ])('no preview past %s', (raw) => {
    for (let i = raw.lastIndexOf('$') + 1; i <= raw.length; i++)
      expect(probe(frame(raw.slice(0, i)).tail).count).toBe(0);
  });

  // A bar between two operands (divides, bra-ket, evaluation, condition) is
  // the formula's; one at a formula's edge is a cell boundary. Cells keep
  // their formulas, text and TeX with or without outer bars.
  const head = '| A | B |\n|---|---|\n';
  const bare = 'A | B\n---|---\n';
  test.each([
    [bare + '«4» | «2 | 4»', ['', '', '4', '2∣4']],
    [head + '| «4» | «2 | 4» |', ['', '', '4', '2∣4']],
    [head + '| «4» | «2|4» |', ['', '', '4', '2∣4']],
    [head + '| «1» | «2 | 6» |', ['', '', '1', '2∣6']],
    [head + '| «2 | 6» | «x_i» |', ['', '', '2∣6', 'xi']],
    [bare + '«2 | 6» | «x_i»', ['', '', '2∣6', 'xi']],
    [head + '| $5 | «a | b» |', ['', '', '', 'a∣b']],
    [bare + '$5 | «a | b»', ['', '', '', 'a∣b']],
    [head + '| $5 | «\\langle x | y \\rangle» |', ['', '', '', '⟨x∣y⟩']],
    [head + '| $5 | «\\left. x^2 \\right|_0^1» |', ['', '', '', 'x201']],
    [head + '| $5 | «f(x)\\big|_{x=0}» |', ['', '', '', 'f(x)x=0']],
    [head + '| $5 | «|x|» |', ['', '', '', '∣x∣']],
    [head + '| «x» | «|x| + 1» |', ['', '', 'x', '∣x∣+1']],
    [head + '| «x» | «1 + |x|» |', ['', '', 'x', '1+∣x∣']],
    [head + '| «1+2 » | «x | x > 0» |', ['', '', '1+2', 'x∣x>0']],
    ['| A | B | C |\n|---|---|---|\n| $5 | 3 | «x» |', ['', '', '', '', '', 'x']],
    [head + '|$5|«x_i»|', ['', '', '', 'xi']],
    [head + '|«1+2 »|«x_i»|', ['', '', '1+2', 'xi']],
    [head + '| «a» | «b» |\n\n«2 | 4» and «x»', ['', '', 'a', 'b']],
    // An absolute value pairs its own bars, spaced or not, wherever it
    // stands in the formula; the bars of the row around it still split.
    [head + '| «2 + | x - y |» | «x_i» |', ['', '', '2+∣x−y∣', 'xi']],
    [head + '| «4» | «2 + | x |» |', ['', '', '4', '2+∣x∣']],
    [bare + '«4» | «2 + | x |»', ['', '', '4', '2+∣x∣']],
    [head + '| «1 + | x |» | «y» |', ['', '', '1+∣x∣', 'y']],
    [head + '| «x» | « | x_i | » |', ['', '', 'x', '∣xi∣']],
    [head + '| $5 | «a + | x - y |» |', ['', '', '', 'a+∣x−y∣']],
    [head + '| $5 | « | x | » |', ['', '', '', '∣x∣']],
    [head + '| $5 | « | a + b | » |', ['', '', '', '∣a+b∣']],
    [head + '| $5 | « | x | + 1» |', ['', '', '', '∣x∣+1']],
    [head + '| $5 | «1 + | x |» |', ['', '', '', '1+∣x∣']],
    [bare + '$5 | « | x | »', ['', '', '', '∣x∣']],
    ['| A | B | C |\n|---|---|---|\n| $5 | b | «x» |', ['', '', '', '', '', 'x']],
    ['| A | B | C |\n|---|---|---|\n| «2 + | x |» | b | «y» |', ['', '', '', '2+∣x∣', '', 'y']],
  ] as const)('%s', (dsl, cells) => check(dsl, (close) => close[0], [...cells]));

  // The bars of an absolute value, a norm or a relation are the formula's
  // own after a coefficient, a command or another bar, spaced or not, in
  // the first, the last or a middle cell, with or without outer bars. Each
  // way of writing one is crossed with each place in the row; what a cell
  // must hold comes from the formula rendered alone.
  const wide = '| A | B | C |\n|---|---|---|\n';
  const bars = [
    '2|x|',
    '2 |x|',
    '2 | x |',
    '2 | x | ',
    '2 | 3 | ',
    '2|x-y|',
    '2|x|+3|y|',
    '2x|y|',
    '2(x+1)|x|',
    '2\\cdot |x|',
    '2\\times|x|',
    '2\\left|x\\right|',
    '2\\lvert x\\rvert',
    '2 + | x |',
    '2 | 6',
    '2 + |x| + 3|y|',
    '2|x| + 1',
    '|x|',
    '| x | + 1',
    '|x||y|',
    '2||x||',
    '2|x|^2',
    '2 + |1 - |x||',
    'a|x|',
    '3|x-y|',
    // What stands next to a bar is an operand by its place, not by a list of
    // characters: the argument of a script, a letter of any script, a sign.
    '2|x^*|',
    '2|f^+|',
    '2||x^*||',
    '2 + |x^-|',
    '2|x_*|',
    '2|x_i^*|',
    '2|α|',
    '2|β+γ|',
    '2|α + y|',
    '2|x−α|',
    '2|−x|',
    // A command or a sign after a script reads both ways; the reading that
    // pairs every bar is the formula's.
    '|a \\cdot |b||',
    '2|e^-|x||',
    '|\\left|x\\right||',
    // Each such bar has its own role: a command that is an operand next to
    // one that is an operator, a command next to a script.
    '2|a \\cdot |x^*||',
    '2|\\alpha| + |a \\cdot |b||',
    '2|a \\times |\\alpha||',
    '|a \\cdot |x^*||',
    '2|a\\cdot|\\beta||',
    '2|a \\cdot |x^-||',
  ];
  const rows: [string, (tex: string) => string, (string | undefined)[], number][] = [
    ['first', (t) => head + '| «' + t + '» | «⁺y_i» |', ['', '', undefined, 'yi'], 0],
    ['first, bare', (t) => bare + '«' + t + '» | «⁺y_i»', ['', '', undefined, 'yi'], 0],
    ['last', (t) => head + '| $5 | «' + t + '» |', ['', '', '', undefined], 0],
    ['middle', (t) => wide + '| «x_i» | «' + t + '» | «⁺z_i» |', ['', '', '', 'xi', undefined, 'zi'], 1],
    ['middle, before text', (t) => wide + '| «x_i» | «' + t + '» | yes |', ['', '', '', 'xi', undefined, ''], 1],
    // Three columns leave room for a price and two cells: the closing
    // dollar alone decides nothing, the space after it does.
    ['first of three', (t) => wide + '| «' + t + '» | b | «⁺y_i» |', ['', '', '', undefined, '', 'yi'], 0],
  ];
  test.each(bars.flatMap((tex) => rows.map(([place, row, cells, at]) => [tex, place, row, cells, at] as const)))(
    'a formula with bars $%s$ in the %s cell',
    (tex, place, row, cells, at) =>
      check(
        row(tex),
        (close) => close[at] + (place === 'first of three' ? 1 : 0),
        cells.map((glyphs) => glyphs ?? alone(tex, '$').shown)
      )
  );
  // The same text between two dollars is a price, a cell and the opener of
  // the next cell's formula when the row has a column for each. No frame
  // puts the price in a formula.
  test.each(['2 | x | ', '2 | 3 | ', '5 | 3 | ', '5 | b | ', '5 | 12 | ', '5 | 1 kg | ', '5|3|'])(
    'a price and a cell before a formula: $%s$y_i$',
    (cells) => check(wide + '| $' + cells + '«⁺y_i» |', () => wide.length, ['', '', '', '', '', 'yi'])
  );
  // A bar that touches the dollar after such cells opens an absolute value
  // in a row written with spaces; in a row whose bars touch its text it ends
  // the cell of the formula before it.
  test.each([
    [wide + '| $5 | 3 | «⁺|x-y| + 1» |', ['', '', '', '', '', '∣x−y∣+1'], 0],
    [wide + '| $5 | 3 | «|x|» |', ['', '', '', '', '', '∣x∣'], 0],
    ['A | B | C\n---|---|---\n$5 | 3 | «⁺|x-y| + 1»', ['', '', '', '', '', '∣x−y∣+1'], 0],
    ['|A|B|C|D|\n|---|---|---|---|\n|«2|x|»|b|c|d|', ['', '', '', '', '2∣x∣', '', '', ''], 1],
    ['|A|B|C|\n|---|---|---|\n|$5|3|«⁺x_i»|', ['', '', '', '', '', 'xi'], 0],
  ] as const)('%s', (dsl, cells, wait) =>
    check(dsl, (close, raw) => (wait ? close[0] + wait : raw.indexOf('\n', raw.indexOf('---')) + 1), [...cells])
  );
  // A charge in its own words that ends its cell is closed by the cell's
  // bar: the next cell's dollar pairs nothing across it.
  test.each([
    [head + '| Bill: «10 + tip » | see «⁺x_i» here |', ['', '', '10+tip', 'xi']],
    [head + '| Price: «10 + tip » | «⁺x_i» |', ['', '', '10+tip', 'xi']],
    [head + '| Total: «1 + abc » | «y» |', ['', '', '1+abc', 'y']],
    [head + '| Bill: $10 + tip « rate » | see «⁺x_i» |', ['', '', 'rate', 'xi']],
    // More text of the cell after the charge changes nothing: the bar still
    // ends the cell, and the next cell's dollar reaches nothing across it.
    [head + '| Bill: «10 + tip » total | see «⁺x_i» here |', ['', '', '10+tip', 'xi']],
    [head + '| Price: «10 + fees » each | «⁺x_i» |', ['', '', '10+fees', 'xi']],
    ['> | A | B |\n> |---|---|\n> | Bill: «10 + tip » | see «⁺x_i» here |', ['', '', '10+tip', 'xi']],
    ['> | A | B |\n> |---|---|\n> | Bill: «10 + tip » total | see «⁺x_i» |', ['', '', '10+tip', 'xi']],
  ] as const)('%s', (dsl, cells) => check(dsl, (close, raw) => raw.indexOf('|', close[0]) + 1, [...cells]));
  // A table inside a block quote or a list item is a table: its rows split
  // at the same bars, with the container's prefix before each row.
  const quote = '> | A | B | C |\n> |---|---|---|\n';
  test.each([
    [quote + '> | $5 | 3 | «⁺x_i» |', ['', '', '', '', '', 'xi'], 0],
    [quote + '> | $2 | x | «⁺y_i» |', ['', '', '', '', '', 'yi'], 0],
    [quote + '> | «x_i» | «2|x^*|» | yes |', ['', '', '', 'xi', '2∣x∗∣', ''], 1],
    [quote + '> | «x_i» | «2|α + y|» | «⁺z_i» |', ['', '', '', 'xi', '2∣α+y∣', 'zi'], 1],
    ['> | A | B |\n> |---|---|\n> | «2 | x | » | «⁺y_i» |', ['', '', '2∣x∣', 'yi'], 1],
    ['> > | A | B |\n> > |---|---|\n> > | $5 | «2|x|» |', ['', '', '', '2∣x∣'], 1],
    ['- item\n\n  | A | B |\n  |---|---|\n  | $5 | «2|f^+|» |', ['', '', '', '2∣f+∣'], 1],
    ['1. item\n\n   | A | B | C |\n   |---|---|---|\n   | $5 | 3 | «⁺x_i» |', ['', '', '', '', '', 'xi'], 0],
  ] as const)('%s', (dsl, cells, wait) =>
    check(dsl, (close, raw) => (wait ? close[0] : raw.indexOf('\n', raw.indexOf('---')) + 1), [...cells])
  );

  // An explicit formula typed after a price and the formulas before it:
  // the charge stays literal, a closed formula stays, and the explicit one
  // previews from its first character, through half of its closer, to its
  // real closer.
  test.each([
    'Price: $10 + tip «x_i», so ⟦⁺y_i⟧.',
    'Price: $10 + tip «x_i», so ⟦⁺y_i + \\frac{a+b}{c}⟧.',
    'Price: $10 + tip «x_i», so ‹⁺y_i + \\frac{a+b}{c}›.',
    'Price: $10 + tip «\\text{\x60\x60}» and ‹⁺x_i + 1›.',
    'Pay $5 and use «x_i» and ⟦⁺y_i⟧.',
    'Use «10 + x» and «x_i», so ⟦⁺y_i⟧.',
    'Compute «2 + xy » and ⟦⁺y_i⟧.',
    'Compute «2 + xy » and « x_i », so ‹⁺y_i›.',
    'Compare «2^n» with ‹x_i› [here](/doc_1), then ⟦⁺y_i⟧.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));
  test.each([
    'Bill: $10 + tip « rate », so ⟦⁺x_i⟧.',
    'Bill: $10 + tip « rate », so ‹⁺x_i›.',
    'It costs $5 if « rate » and ⟦⁺x_i + y^2⟧.',
  ])('%s', (dsl) => check(dsl, (_, raw) => raw.indexOf('$', raw.indexOf('$') + 1) + 1));
  test.each([
    'Price: $10 + tip ⟦⁺y_i⟧.',
    'Bei einem Stückpreis von 4\u00a0$ beträgt der **Gesamtpreis** mit Versand ‹⁺4n+3› Dollar.',
    '4\u202f$ pour ‹⁺2x› puis «⁺a=4».',
    'Price: $10 + tip ‹⁺y_i›.',
    'It costs $5 if ⟦⁺y_i⟧ holds.',
    'Bill: $10 + shipping ‹⁺y_i + \\frac{a+b}{c}›.',
    'Price: $10 + tip (⟦⁺y_i⟧).',
    'Price: $10 + tip:⟦⁺y_i⟧.',
    '价格 $10 + tip，⟦⁺y_i⟧。',
    // A dash, an opening quotation mark, or the end of a clause in Han text.
    'Price: $10 + tip—⟦⁺y_i⟧.',
    '总价 $10 + 运费。⟦⁺y_i⟧',
    '总价 $10 + 运费“⟦⁺y_i⟧”',
  ])('%s', (dsl) => check(dsl, () => 1));
  // Two dollars after a bracket that opens, a colon or a comma, of either
  // width, close nothing: they open the explicit formula, the formula
  // closed before them stays and the charge stays literal, while the
  // explicit one opens, while half of its closer has arrived, and after.
  const marks = ['(', ':', ',', ';', '[', '，', '：', '（', ' (', ', so (', ' — ', '—', '“'];
  test.each(
    marks.flatMap((mark) => [
      'Price: $10 + tip «x_i»' + mark + '⟦⁺y_i⟧.',
      'Price: $10 + tip «x_i»' + mark + '⟦⁺y_i + \\frac{a+b}{c}⟧ and «⁺z_i».',
      'See «x_i»' + mark + '⟦⁺y_i⟧.',
      'Bill: $10 + tip « rate »' + mark + '⟦⁺x_i⟧.',
    ])
  )('%s', (dsl) => check(dsl, (_, raw) => raw.indexOf('$', raw.indexOf('$', raw.indexOf('$') + 1) + 1) + 1));
  // Two dollars that touch the text of a formula still open may be its
  // closer and the next opener: side by side, two single-dollar formulas
  // stay with the formal reading, and no frame opens an explicit formula at
  // those two dollars.
  test.each([
    'Use $a$$b$ here.',
    'Use $2(x)$$y$ here.',
    'Use $|a|$$b$ here.',
    'Use $5\\%$$b$ here.',
    'Use $x_i$$y_i$ here.',
  ])('side by side: %s', (raw) => {
    const at = raw.indexOf('$$');
    for (let i = at + 2; i <= raw.length; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.previewAt, prefix).not.toBe(at);
      expect(frameOf(prefix).guarded, prefix).toBeUndefined();
    }
  });
  // One word between a charge and the dollar after it may be a formula's
  // text for the frame that dollar arrives in. Once the opener is whole the
  // charge is literal again and stays so.
  test('Price: $10 + tip $ and ⟦⁺y_i⟧.', () =>
    check('Price: $10 + tip $ and ⟦⁺y_i⟧.', (_, raw) => raw.indexOf('$$') + 2));
  test.each([
    'Price: $10 + tip $x_i$, so \x60a $$y_i',
    'Price: $10 + tip $x_i$, so <span title="$$y_i',
    'Price: $10 + tip <!-- $$y_i',
    'Price: $10 + tip \x60a \\(y_i',
    'Price: $10 + tip $x_i$ (\x60a $$y_i',
    'Price: $10 + tip $x_i$:<span title="($$y_i',
  ])('no preview past %s', (raw) => {
    for (let i = raw.lastIndexOf('$$') + 1; i <= raw.length; i++)
      expect(probe(frame(raw.slice(0, i)).tail).count).toBe(0);
  });

  // A stated price is no reason to hold back arithmetic: a product of
  // numbers or of short factors is a formula from its closer on, while a
  // charge in its own words stays literal in every frame.
  test.each([
    'The total is «1 + 2xy » per order.',
    'The total is «2 + xy » per unit.',
    'The total is «1+2 xy » units per box.',
    'The total is «2 + xy » when «⁺x=3».',
    'Price: «1+2 xy » for each.',
    'Price: «3 * 4 » per box.',
    'Bill: «3 * 4 ».',
    'Bill: «3 * 4 » for the four tickets.',
    'Bill: «1+2 xy » .',
    'Total: «3 \\times 4 » per shipment.',
    // The evidence is the whole expression: a product stays one before and
    // after a constant, and a quotient or a product of numbers is arithmetic.
    'The total is «1 + 2xy - 3 » per order.',
    'The total is «1 + 2xy - 3 » when ‹⁺x=1, y=2›.',
    'The total is «1 + 2xy - 3 » when ⟦⁺x=1, y=2⟧.',
    'The total is «1 + 2xy - 3 » when «⁺x=1, y=2».',
    'The total is «1+xy+3 » per order.',
    'The total is «2 xy + 1 » for each.',
    'The total is «1 + ab + 2 » for each.',
    'The total is «1 + 2xy + 2yz - 8 » when «⁺x=1».',
    'The total is «1 + 2xy + 3.5 ».',
    'The total is «12 / 4 ».',
    'Bill: «2 + 3xy - 4 » per item.',
    'Bill: «12 / 4 ».',
    'Bill: «3 × 4 ».',
    'Price: «3 * 4 = 12 » in all.',
    'Price: «3 * 4 + 2 » per item.',
    'Let «x=1» and «y=2». The total is «1 + 2xy - 3 » per order.',
    'The total is «1 + 2xy - 3 » when ‹x=1, y=2›. See [proof](/proof) ⟦⁺z_i⟧.',
  ])('%s', (dsl) => check(dsl, (close) => close[0]));
  // A unit of two letters (2 mo, 2 kg) has the shape of a factor (2 xy):
  // on the dollar after it nothing tells them apart, and no list of units is
  // kept to try. What follows that dollar does: a formula or an amount that
  // opens there leaves the charge literal once its own text says what it is.
  test.each(['Price: $10 + 2 mo «⁺x_i».', 'Total: $10 + 2 kg «⁺x_i + y^2» per box.', 'Price: $10 + 2 mo ‹⁺x_i›.'])(
    '%s',
    (dsl) => check(dsl, (_, raw) => raw.indexOf('_') + 1)
  );
  test('an amount after a unit of two letters keeps both prices literal', () => {
    const raw = 'Price: $10 + 2 mo $5 off.';
    for (let i = raw.lastIndexOf('$') + 2; i <= raw.length; i++)
      expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
  });
  // Arithmetic that goes on into prose is not complete: an equals sign, a
  // clause or a word before the next dollar leaves both amounts literal in
  // every frame, the one that stops on that dollar too.
  test.each([
    'Cost is $3 * 4 = $12, and «⁺k = 4».',
    'Each costs $3, so $3 * 4 = $12 for four.',
    'Pay $5 + $2 = $7 in all.',
    'Pay $3 * 4, then $2 more.',
    'Bill: $3 * 4 for «x_i» and ⟦⁺y_i⟧.',
    'Total: $12 / 4 each, then $3 more.',
  ])('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const first = formulas[0]?.open ?? raw.length;
    // No formula in the Markdown before the first real one opens, and the
    // text of the line is all there on each dollar.
    for (let i = 1; i <= first; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.body.count, prefix).toBe(0);
      if (prefix.endsWith('$')) expect([view.count, squash(view.prose)], prefix).toEqual([0, squash(prefix)]);
    }
    expect(seen(raw).count).toBe(formulas.length);
    if (formulas.length) check(dsl, () => first + 1);
  });
  // Emphasis after an amount is Markdown: the amount multiplies nothing,
  // while the span is typed and once it has closed. A product written with
  // spaces on both sides of its star, or with none, is still one.
  test.each([
    'Shipping is $4.99 *only* in the US;',
    'It is $5 *today* and *tomorrow* too.',
    'Now $3 **only** here.',
    'It is $5 _only_ now.',
    'It costs $5 *off* = a deal.',
    'Price: $10 *today* for delivery.',
    // A short word between stars is still a word when no factor and operator
    // follow it.
    'It costs $5 *or* more to ship.',
    'Pay $5 *or* $10 today.',
    'From $5 *to* $10 per item.',
    'It is $20 *an* hour here.',
    'Pay $10 *now* - 5 days left.',
    'That is $5 *or* a bit more.',
    'Cost is $3 *pq* r today.',
    // A word between the stars is emphasis whatever algebra follows it.
    'Tip $5 *extra* y + 3 = 5 today.',
    // So is a short one before parentheses that hold words, before an
    // article after an equals sign, or before an operator with no operand.
    'Pay $5 *or* (more) = fine today.',
    'It costs $5 *or* = a deal.',
    'Pay $5 *or* (to go) + tip.',
    'It costs $5 *or* + tax here.',
    'Sale: $10 *now* (z + 3) = 5 items.',
    // Words in parentheses after the stars, inside a closed pair.
    'Pay $5 *or* (more)$ for it.',
  ])('emphasis after an amount: %s', (raw) => {
    for (let i = 1; i <= raw.length; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
    expect(seen(raw).markup.length).toBeGreaterThan(0);
  });
  // Checked from the first frame: the preview of the first formula too.
  test.each([
    'Compute «⁺2 * x * 3» here.',
    'Compute «⁺4.99 * n + 1» and «⁺x_i».',
    'Compute «⁺2*x*y» here.',
    // A star with a space before it only ($2 *x) is a product once the text
    // after it is mathematics, and a span of two stars inside a formula that
    // has TeX in it is two products.
    'Solve «⁺2 *x + 3 = 7».',
    'Solve «⁺2 *x + \\frac{a+b}{c+d} = 5».',
    'Solve «⁺2 *x^2 + 3*x = 5».',
    'Solve «⁺2 *x* 3 + x^2 = 18».',
    'Solve «⁺2 *abc + 1 = 3».',
    'Solve «⁺4.99 *n + 1 = 7» and «⁺x_i».',
    'Solve «⁺2 *x + \\ce{H2O}».',
    'Solve «⁺x^2 + 2 *xy* z + 3 = 5».',
    'Then «⁺y = a *x_i + b_j» holds.',
    'Since «u^2», solve «⁺x^2 + 2 *xy* z + 3 = 5».',
    'Compare «2^n» with 2 times «⁺2 *x + \\frac{a+b}{c+d} = 5».',
  ])('%s', (dsl) => check(dsl, () => 1));
  // Stars around factors after a number are products by the expression they
  // stand in: an operator and its operand or a relation after the next
  // factor, a subscript, or an equation read before them. The formula
  // previews from there, is taken over on its closer, and stays through the
  // text and the formula after it.
  test.each([
    'Solve «⁺2 *xy* z + 3 = 5».',
    'Solve «⁺2 *x_i* y + 3 = 5».',
    'Solve «⁺2 *xy* z = 6» now.',
    '«⁺2 *x_i* y + 3 = 5»',
    'Mix «⁺5 *x_i* + 1» and «⁺y_i».',
    'So «3 *pq* r» is it.',
    'Use «x *ab* y» here.',
    'Take «⁺a = 2 *xy* z + 3» now.',
    'Solve «⁺2 *xy* z + 3 = 5» when «⁺x=1».',
    'Solve «⁺2 *xy* z + 3 = 5» and [check](/doc) «⁺x_i».',
    'Solve «⁺2 *x_i* y + 3 = 5» and [check](/doc) «⁺x_i».',
    '化简 «⁺2 *ab* c + 1 = 7» 即可。',
    '先算 «⁺2 *xy* z + 3 = 5»，再求 «⁺x_i»。',
    'Resuelve «⁺2 *xy* z + 3 = 5», ¿y luego «⁺x_i»?',
    'Löse «⁺2 *xy* z + 3 = 5» für die Größe «⁺x_i».',
    'On résout\u00a0: «⁺2 *xy* z + 3 = 5» puis «⁺x_i».',
    'Solve «⁺2 *xy* z + 3 = 5», deinde quaere «⁺x_i» in āreā.',
    '先算 «⁺2 *xy* z + 3 = 5»，再求 «⁺x_i»。'.replace('先算', '先計算'),
    '次に «⁺2 *xy* z + 3 = 5» を解き、«⁺x_i» を求めます。',
    '먼저 «⁺2 *xy* z + 3 = 5» 를 풀고 «⁺x_i» 를 구합니다.',
    // The factor after the stars stands in parentheses, alone, after a plain
    // one or nested; or there is none and an equation goes on from them.
    'Solve «⁺2 *xy* (z + 3) = 5».',
    'Solve «⁺2 *xy* (z + 3) = 5» and [check](/doc) «⁺y_i».',
    'Solve «⁺2 *xy* (z-3) = 5» and [check](/doc) «⁺y_i».',
    'Solve «⁺2 *xy* (a+b)(c+d) = 5» and [check](/doc) «⁺y_i».',
    'Solve «⁺2 *xy* (1 + (z-3)) = 5» and [check](/doc) «⁺y_i».',
    'Solve «⁺2 *xy* (x) = 5» and [check](/doc) «⁺y_i».',
    'Solve «⁺2 *xy* z(a + 1) = 5» now.',
    'Solve «⁺2 *xy* + 3 = 5».',
    'Solve «⁺2 *xy* = 10».',
    'Solve «⁺2 *ab* + c = 5» and [check](/doc) «⁺y_i».',
    'So «3 *pq* (r + 1)» is it.',
    'So «2 *xy* + 3» is it.',
    '化简 «⁺2 *ab* (c + 1) = 7»，得到 «⁺c_i»。',
    'Résolvez «⁺2 *xy* (z + 3) = 5» puis «⁺y_i».',
    'Löse «⁺2 *xy* + 3 = 5» für die Größe «⁺y_i».',
    'Resuelve «⁺2 *xy* (z + 3) = 5», ¿y luego «⁺y_i»?',
    'Solve «⁺2 *xy* (z + 3) = 5», deinde quaere «⁺y_i» in āreā.',
    'Solve «⁺2 *xy* (z + 3) = 5», deinde quaere «⁺y_i» in a\u0304rea\u0304.',
    '先計算 «⁺2 *xy* (z + 3) = 5»，再求 «⁺y_i»。',
    '次に «⁺2 *xy* + 3 = 5» を解き、«⁺y_i» を求めます。',
    '먼저 «⁺2 *xy* (z + 3) = 5» 를 풀고 «⁺y_i» 를 구합니다.',
  ])('%s', (dsl) => check(dsl, () => 1));
  // A product has a left operand: stars that start the text between two
  // formulas are emphasis, and that text is never a formula.
  test.each([
    'Use «1+2 » *ab* y «⁺x_i».',
    'We get «10 + x » *ab* c «⁺x_i» here.',
    'Take «2^n» *ab* c and 3 times «⁺y_i».',
  ])('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const notes = formulas.map((f) => f.note);
    for (let i = 1; i <= raw.length; i++)
      for (const note of seen(raw.slice(0, i)).notes) if (note) expect(notes, raw.slice(0, i)).toContain(note);
    expect(seen(raw).markup).toContain('em');
    check(dsl, (close) => close[0]);
  });
  test.each(['Use $*x_i*', 'Use $ *x_i* ', 'Mix $, *x_i* and'])(
    'stars with no operand before them multiply nothing in %s',
    (raw) => expect([seen(raw).count, seen(raw).markup]).toEqual([0, ['em']])
  );
  // Until that evidence has arrived a span of factors after an amount shows
  // nothing: it may be an emphasized word.
  test.each([
    ['Solve $2 *xy* z + 3 = 5$.', 'z +'],
    ['Solve $2 *ab* c = 12$.', ' c'],
    ['So $3 *pq* r$ is it.', ' r'],
    ['Solve $2 *xy* (z + 3) = 5$.', '(z + 3)'],
    ['Solve $2 *xy* + 3 = 5$.', '+ 3 ='],
    ['Solve $2 *xy* = 10$.', '* ='],
    ['So $2 *xy* + 3$ is it.', '+ 3'],
  ])('the stars of %s wait for what follows them', (raw, upto) => {
    for (let i = 1; i <= raw.indexOf(upto) + upto.length; i++)
      expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
    expect(seen(raw).count).toBe(1);
  });
  // The same formulas frame by frame, with the glyphs written out by hand:
  // each part shows as it arrives, and what has been shown is never taken
  // back before the closer.
  test.each([
    [
      'Solve $2 *x + \\frac{a+b}{c+d} = 5$. Then $k_i$.',
      [
        ['\\frac{a', '2∗x+a'],
        ['\\frac{a+b', '2∗x+a+b'],
        ['{c', '2∗x+ca+b'],
        ['{c+d', '2∗x+c+da+b'],
        ['= 5', '2∗x+c+da+b=5'],
        ['= 5$', '2∗x+c+da+b=5'],
        ['$k_i', '2∗x+c+da+b=5ki'],
        ['$k_i$.', '2∗x+c+da+b=5ki'],
      ],
    ],
    [
      'Solve $x^2 + 2 *xy* z + 3 = 5$. Then $k_i$.',
      [
        ['2 *xy', 'x2+2∗xy'],
        ['*xy*', 'x2+2∗xy∗'],
        ['* z', 'x2+2∗xy∗z'],
        ['= 5', 'x2+2∗xy∗z+3=5'],
        ['= 5$', 'x2+2∗xy∗z+3=5'],
        ['$k_i', 'x2+2∗xy∗z+3=5ki'],
      ],
    ],
    [
      'Then $y = a *x_i + b_j$ holds.',
      [
        ['x_i', 'y=a∗xi'],
        ['+ b_', 'y=a∗xi+b'],
        ['b_j', 'y=a∗xi+bj'],
        ['b_j$', 'y=a∗xi+bj'],
      ],
    ],
    [
      'Solve $2 *x* 3 + x^2 = 18$.',
      [
        ['* 3', '2∗x∗3'],
        ['x^2', '2∗x∗3+x2'],
        ['= 18', '2∗x∗3+x2=18'],
      ],
    ],
    [
      'Since $u^2$, solve $x^2 + 2 *xy* z + 3 = 5$.',
      [
        ['2 *xy', 'u2x2+2∗xy'],
        ['*xy*', 'u2x2+2∗xy∗'],
        ['= 5', 'u2x2+2∗xy∗z+3=5'],
      ],
    ],
    [
      'Solve $2 *xy* z + 3 = 5$. Then $k_i$.',
      [
        ['z + 3', '2∗xy∗z+3'],
        ['3 =', '2∗xy∗z+3='],
        ['= 5', '2∗xy∗z+3=5'],
        ['= 5$', '2∗xy∗z+3=5'],
        ['= 5$.', '2∗xy∗z+3=5'],
        ['$k_i', '2∗xy∗z+3=5ki'],
        ['$k_i$.', '2∗xy∗z+3=5ki'],
      ],
    ],
    [
      'Solve $2 *xy* (z + 3) = 5$ and [check](/doc) $k_i$.',
      [
        ['3) =', '2∗xy∗(z+3)='],
        ['= 5', '2∗xy∗(z+3)=5'],
        ['= 5$', '2∗xy∗(z+3)=5'],
        ['= 5$ and', '2∗xy∗(z+3)=5'],
        ['$k_i', '2∗xy∗(z+3)=5ki'],
        ['$k_i$.', '2∗xy∗(z+3)=5ki'],
      ],
    ],
    [
      'Solve $2 *xy* + 3 = 5$. Then $k_i$.',
      [
        ['= 5', '2∗xy∗+3=5'],
        ['= 5$', '2∗xy∗+3=5'],
        ['= 5$.', '2∗xy∗+3=5'],
        ['$k_i', '2∗xy∗+3=5ki'],
      ],
    ],
    [
      '已知：$1米 + 2米 = 3米$',
      [
        ['= 3', '1米+2米=3'],
        ['= 3米', '1米+2米=3米'],
        ['3米$', '1米+2米=3米'],
      ],
    ],
    [
      'Solve $2 *x_i* y + 3 = 5$ when $x=1$.',
      [
        // The letter after the stars may start a word until a space follows.
        ['x_i* y ', '2∗xi∗y'],
        ['y + 3', '2∗xi∗y+3'],
        ['= 5', '2∗xi∗y+3=5'],
        ['= 5$', '2∗xi∗y+3=5'],
        ['$x=1', '2∗xi∗y+3=5x=1'],
      ],
    ],
    [
      'Solve $a = 2 *xy* z + 3$ for z.',
      [
        ['2 *xy', 'a=2∗xy'],
        ['*xy*', 'a=2∗xy∗'],
        ['* z', 'a=2∗xy∗z'],
        ['+ 3', 'a=2∗xy∗z+3'],
        ['+ 3$', 'a=2∗xy∗z+3'],
      ],
    ],
    [
      'Mix $5 *x_i* + 1$ and $y_i$.',
      [
        ['+ 1', '5∗xi∗+1'],
        ['+ 1$', '5∗xi∗+1'],
        ['$y_i', '5∗xi∗+1yi'],
      ],
    ],
    [
      '化简 $2 *ab* c + 1 = 7$ 即可。',
      [
        ['c + 1', '2∗ab∗c+1'],
        ['= 7', '2∗ab∗c+1=7'],
        ['= 7$', '2∗ab∗c+1=7'],
      ],
    ],
    // An equation of quantities shows from the number after its equals
    // sign, or from the command there, whatever unit stands before it.
    [
      '已知 $1米=\\frac{1}{1000}千米$，所以 $x=0.001$。',
      [
        ['=\\frac{1', '1米=1'],
        ['{1000', '1米=10001'],
        ['}千', '1米=10001千'],
        ['千米', '1米=10001千米'],
        ['千米$', '1米=10001千米'],
        ['$x=0', '1米=10001千米x=0'],
      ],
    ],
    [
      '计算 $1米 + \\frac{a}{b} = 2米$。',
      [
        ['\\frac{a', '1米+a'],
        ['{b', '1米+ba'],
        ['= 2米', '1米+ba=2米'],
        ['2米$', '1米+ba=2米'],
      ],
    ],
    [
      '若 $1米=100厘米$，则成立。',
      [
        ['=1', '1米=1'],
        ['100厘', '1米=100厘'],
        ['厘米', '1米=100厘米'],
        ['厘米$', '1米=100厘米'],
      ],
    ],
    [
      'Given $1m=100cm$. Then $k_i$.',
      [
        ['=1', '1m=1'],
        ['100cm', '1m=100cm'],
        ['cm$', '1m=100cm'],
        ['$k_i', '1m=100cmki'],
      ],
    ],
    [
      'Given $1 m = 100 cm$ exactly.',
      [
        ['= 1', '1m=1'],
        ['100 cm', '1m=100cm'],
        ['cm$', '1m=100cm'],
      ],
    ],
    [
      '例えば $1メートル=100センチメートル$ です。',
      [
        ['=1', '1メートル=1'],
        ['センチメートル', '1メートル=100センチメートル'],
        ['センチメートル$', '1メートル=100センチメートル'],
      ],
    ],
    [
      '길이는 $1미터=100센티미터$입니다.',
      [
        ['=1', '1미터=1'],
        ['센티미터', '1미터=100센티미터'],
        ['센티미터$', '1미터=100센티미터'],
      ],
    ],
  ] as const)('the parts of %s as they arrive', (raw, frames) => {
    const end = (text: string) => raw.indexOf(text) + text.length;
    for (const [upto, glyphs] of frames) expect(seen(raw.slice(0, end(upto))).text, upto).toBe(glyphs);
    // From the first part to its closer the formula is shown at every frame:
    // what has arrived is never taken back.
    const open = raw.lastIndexOf('$', end(frames[0][0]) - 1);
    const before = [...raw.slice(0, open).matchAll(/\$/g)].length / 2;
    for (let i = end(frames[0][0]); i <= raw.length; i++)
      expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBeGreaterThanOrEqual(before + 1);
  });
  // Real emphasis after an amount keeps its price, its words and its link
  // while the formula after it previews and closes.
  test.each([
    ['Shipping is $4.99 *only* in the US; see [fees](/fees) «⁺x_i».', ['/fees']],
    ['It is $5 _only_ now, and «⁺x_i» later.', []],
    ['It costs $5 *off* = a deal, so «⁺k = 4».', []],
    ['Save $10 *now* - 5 days left, with «⁺x_i».', []],
  ] as const)('%s', (dsl, links) => {
    const { raw, formulas } = parse(dsl);
    for (let i = 1; i <= formulas[0].open; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
    const done = seen(raw);
    expect([done.count, done.markup.includes('em'), done.links]).toEqual([1, true, links]);
    check(dsl, () => formulas[0].open + 1);
  });
  test.each([
    'Price: $10 + tip $ and more.',
    'Bill: $10 + fees $ for each.',
    'Price: $10 + (fee) $ and more.',
    'Bill: $10 + tip $ for each',
  ])('a charge in its own words stays literal in every frame of %s', (raw) => {
    for (let i = 1; i <= raw.length; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
  });
  // A clause between a quoted charge and the next dollar is prose: a pause
  // on that dollar shows no formula, and the charge and the formula after it
  // follow once it opens one.
  test.each(['Price: $10 + tip $ and see $', 'Total: $10 + fees $ and then $', 'Bill: $1 + abc $ so we get $'])(
    'a pause on %s',
    (raw) => {
      const view = seen(raw);
      expect([view.count, squash(view.prose)]).toEqual([0, squash(raw)]);
    }
  );
  test.each(['Price: «10 + tip » and see «⁺x_i» here.', 'Total: «10 + fees » and then «⁺y_i + \\frac{a+b}{c}».'])(
    '%s',
    (dsl) => check(dsl, (close, raw) => raw.indexOf('$', close[0]) + 2)
  );

  // A number with a unit or a name in Han text between two dollars is a
  // formula like one with a Latin unit: it is taken over when its closer
  // arrives, stays while the next formula is typed, and no frame pairs the
  // prose between two formulas into one. The same holds in kana and hangul
  // and for Han text mixed with them.
  test.each([
    '边长为 «10米» 的正方形，面积为 «⁺S=10^2=100» 平方米。',
    '邊長為 «10公尺» 的正方形，面積為 «⁺A=10^2=100»。',
    '小明有 «10个» 苹果，吃掉 «x» 个，还剩 «10-x» 个。',
    '若 «10米=1000厘米»，则 «1米=100厘米»。',
    '三角形的底为 «10厘米»，高为 «6厘米»，面积为 «⁺S=30» 平方厘米。',
    '设本金为 «100元»，年利率为 «⁺r=0.05»。',
    '在 «10 + x元» 的情况下，计算 «⁺x_i^2 = 4» 成立。',
    '有 «10 个» 苹果，求 «⁺x_i^2 = 4» 成立。',
    '成本为 «10 + 税»，利润为 «⁺x_i^2 = 4» 成立。',
    '元金が «100円» で、年利率は «⁺r=0.05» です。',
    'りんごが «10個» あります。«x» 個食べました。',
    '一辺が «10メートル毎秒» のとき «⁺v=10» です。',
    '一辺が «10メートル» の正方形の面積は «⁺S=10^2=100» です。',
    '한 변의 길이가 «10米»인 정사각형의 넓이는 «⁺S=10^2=100»입니다.',
    '한 변의 길이가 «10미터»인 정사각형의 넓이는 «⁺S=10^2=100»입니다.',
    '길이는 «10米터»이고 넓이는 «⁺S=10^2=100»입니다.',
    '边长为 «10米» 的正方形，面积为 ‹S=10^2=100› 平方米，体积为 ⟦⁺V=10^3⟧。',
    '水是 «⁺\\ce{H2O}»，共 «10升»，密度为 «⁺\\rho=1»。',
  ])('%s', (dsl) => check(dsl, () => 1));
  // A quantity set equal to a number, a fraction or a command is an equation
  // in every script: it previews before its closer and is taken over on it,
  // also where it touches the text before it.
  test.each([
    '若 «⁺1米=100厘米»，则成立。',
    '若 «⁺10米=1000厘米»，则 «⁺1米=100厘米»。',
    '已知 «⁺1米=\\frac{1}{1000}千米»，所以 «⁺x=0.001»。',
    '已知 «⁺1米=\\frac{a+b}{c+d}厘米»。',
    '已知：«⁺1米=100厘米»。',
    '已知«⁺1米=100厘米»，所以对。',
    '换算：«⁺1米=\\frac{1}{1000}千米»',
    '換算時 «⁺1公尺=100公分»。',
    '換算すると «⁺1円=100銭» です。',
    '例えば «⁺1メートル=100センチメートル» です。',
    '길이는 «⁺1미터=100센티미터»입니다.',
    'Given «⁺1m=100cm».',
    'Given «⁺1 m = 100 cm» exactly.',
    'Given «⁺1 km = 1000 m» exactly.',
    'Note «⁺1米\\approx 3尺» here.',
    '计算 «⁺1米 + \\frac{a}{b} = 2米»。',
    'Then «⁺10米\\times 2 = 20米» holds, and «⁺x_i».',
    'Se sabe que «⁺1m=100cm», ¿y «⁺x_i»?',
    'Es gilt «⁺1m=100cm» für die Größe «⁺x_i».',
    'On sait que «⁺1m=100cm» et «⁺x_i».',
    'Sī «⁺1m=100cm», tum ārea est «⁺A=a^2».',
    '价格为 $10，运费为 $5，总费用为 «⁺1米=100厘米»。',
    // More quantities before the equals sign, also where the formula
    // touches the text before it or ends the stream.
    '已知：«⁺1米 + 2米 = 3米»',
    '已知：«⁺1米 + 2米 = 3米»。',
    '计算 «⁺1米 + 2米 = 3米»。',
    '已知«⁺1米+2米=3米»，所以对。',
    '已知：«⁺3米 - 1米 = 2米»，另有 «⁺x_i»。',
    '已知：«⁺2米 × 3 = 6米»',
    '已知：«⁺1公尺 + 2公尺 = 3公尺»',
    '例えば «⁺1メートル + 2メートル = 3メートル» です。',
    '길이는 «⁺1미터 + 2미터 = 3미터»입니다.',
    'Given «⁺1 m + 2 m = 3 m» exactly.',
    'Given «⁺1m + 2m = 3m».',
    'On sait que «⁺1m + 2m = 3m» et «⁺x_i».',
    'Se sabe que «⁺1m + 2m = 3m», ¿y «⁺x_i»?',
    'Es gilt «⁺1m + 2m = 3m» für die Größe «⁺x_i».',
    'Sī «⁺1m + 2m = 3m», tum ārea est «⁺A=a^2».',
  ])('%s', (dsl) => check(dsl, () => 1));
  // A magnitude, a unit or an equals sign alone is not that equation: the
  // amount stays text at every frame.
  test.each([
    'We raised $1m in June.',
    'The company raised $1M and spent $5k.',
    'Revenue was $5k = good news.',
    'Total $5k = $5000 today.',
    'It costs $5 off = a deal.',
    '商品 $10元，运费 $5元。',
    '费用为 $10元=运费加税。',
    '边长为 $10米',
    'Given $1m=',
    '若 $1米=',
    '满$100减$20，再减 $5元。',
    // A term without a number, or an amount on each side, is no equation.
    '费用为 $10元 + 运费 = 合计。',
    '费用为 $10元 + 运费 = 15元。',
    'Total $5k + $3k = $8k today.',
    'Budget $1m + extras = done.',
    '已知：$1米 + 2米 =',
  ])('no equation of quantities in %s', (raw) => {
    for (let i = 1; i <= raw.length; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
  });
  // Prose after such an equation, with no closer, is read as after any
  // amount: the preview ends there.
  test.each([
    ['I have $1 m = 100 cm of rope left.', ' of '],
    ['Rate: $1米=100厘米，那么继续。', '，'],
    ['It is $1m=100cm at 5% off today.', ' at '],
  ])('prose ends the preview of the equation in %s', (raw, at) => {
    expect(seen(raw.slice(0, raw.indexOf(at))).count).toBe(1);
    for (let i = raw.indexOf(at) + at.length; i <= raw.length; i++)
      expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
  });
  // Written without spaces the pair touches the text before it, as a price
  // does (满$100减$20): it is a formula once what follows its closer is not
  // the start of another amount.
  test.each([
    ['边长为«10米»的正方形，面积为«⁺S=10^2=100»平方米。', '的'],
    ['已知«10元»，令«⁺x=1»。', '，'],
    ['買い物は«100円»と聞き、«⁺x=1»です。', 'と'],
    ['길이가«10米»인 정사각형의 넓이는 «⁺S=100»입니다.', '인'],
  ])('%s', (dsl, settles) => check(dsl, (_, raw) => raw.indexOf(settles) + settles.length));
  // A charge in Han text before a dollar that follows a space is a formula
  // when the line is complete, as the formal pass reads it. Until the next
  // formula closes it waits as text; from then on both are shown, and at no
  // frame is the prose between them a formula.
  test.each([
    '总价为 «10 + 运费 »，而公式 «⁺x_i^2 = 4» 成立。',
    '费用是 «10 + 税 » 左右，而 «⁺x_i^2 = 4» 成立。',
    '合计 «10 + 小费 » 以及 «⁺x_i^2 = 4» 成立。',
  ])('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const notes = formulas.map((f) => f.note);
    for (let i = 1; i <= raw.length; i++) {
      const view = seen(raw.slice(0, i));
      for (const note of view.body.notes) expect(notes, raw.slice(0, i)).toContain(note);
      if (i > formulas[1].open + 4 && i < formulas[1].close)
        expect(view.previewAt, raw.slice(0, i)).toBe(formulas[1].open);
    }
    check(dsl, (close) => close[1]);
  });
  // Prices in the prose of each language stay text on every dollar, and the
  // formula after them previews and closes: a clause between two amounts is
  // words in any script, with or without spaces around the dollars.
  test.each([
    '价格为 $10，运费为 $5，总费用为 «⁺C=10+5»。',
    '价格为$10，运费为$5，总费用为«⁺C=10+5»。',
    '價格為 $10，運費為 $5，總費用為 «⁺C=10+5»。',
    '满$100减$20，再满$200减$50，记 «⁺x_i»。',
    '原价$100现价$80，折扣率为 «⁺r=0.2»。',
    '価格は $10、送料は $5、合計は «⁺C=10+5» です。',
    '価格は$10で、送料は$5です。合計は«⁺C=10+5»です。',
    '가격은 $10, 배송비는 $5, 총액은 «⁺C=10+5»입니다.',
    '가격은 $10.50이고 배송비는 $2입니다. 합계는 «⁺C=12.5»입니다.',
    '가격은 $10입니다. 할인율은 «⁺r=0.1»입니다.',
    'The price is $10, shipping is $5, and the total is «⁺C=10+5».',
    'El precio es $10, el envío cuesta $5 y el total es «⁺C=10+5».',
    'El precio es de $10 más $2 de envío, así que «⁺C=12».',
    'Der Preis beträgt $10, der Versand $5, insgesamt also «⁺C=10+5».',
    'Der Preis beträgt $10 zuzüglich $2 Versand, also «⁺C=12».',
    'Le prix est de $10, la livraison coûte $5 et le total est de «⁺C=10+5».',
    'Coût : $5 à l’unité, soit «⁺t=5n».',
    'Pretium est $10, vectūra $5, summa igitur «⁺C=10+5».',
    'Pretium est $10 sine vectūrā et $2 pro vectūrā, ergo «⁺C=12».',
    // The sign after its amount and a no-break space, as French writes it.
    'Le prix est de 10,50\u00a0$ et le taux est «⁺r=0{,}05».',
    'Le prix est de 10,50\u202f$ et le taux est «⁺r=0{,}05».',
    'Le prix est de 10,50\u00a0$ plus 2\u00a0$ de frais de port. Le total est «⁺C=12{,}50».',
    'Le prix est de 10,50\u202f$ plus 2\u202f$ de frais de port. Le total est «⁺C=12{,}50».',
    'Le prix est de 10,50\u202f$. Le taux est «⁺r=0{,}05».',
    'Coût : 10,50\u00a0$ à l’unité, soit «⁺t=5n».',
    'Le prix est de 10,50\u00a0$ et le taux est [ici](/doc)\u00a0: «⁺r=0{,}05».',
    'Le prix est de 1\u202f000,50\u202f$ (voir [ici](/doc?a=1_b)) et «⁺x_i».',
    'Der Preis ist 10,50\u00a0$ und der Satz ist «⁺r=0{,}05».',
    'El precio es 10,50\u00a0$ y la tasa es «⁺r=0{,}05».',
    // After a space, before a word that starts with a letter outside ASCII.
    'Le prix est de 10,50 $ été comme hiver, soit «⁺r=0{,}05».',
    'Coût : 10,50 $ à l’unité, soit «⁺t=5n».',
  ])('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const first = formulas[0].open;
    for (let i = 1; i <= first; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.body.count, prefix).toBe(0);
      if (prefix.endsWith('$')) expect([view.count, squash(view.prose)], prefix).toEqual([0, squash(prefix)]);
    }
    check(dsl, () => first + 1);
  });
  // A formula in the prose of each language: its parts preview from the
  // first frame and it is taken over on its closer, next to accented
  // letters, an inverted question mark, a no-break space or a long vowel.
  test.each([
    'Si el lado mide «⁺10\\,\\mathrm{m}», ¿cuánto vale «⁺A=10^2»?',
    'Für die Größe gilt «⁺x_i^2=4», also «⁺A=\\frac{a+b}{c+d}».',
    'On obtient\u00a0: «⁺x_i^2=4» et l’équation «⁺2 *x + 3 = 7».',
    'Sī latus est «⁺10\\,\\mathrm{m}», ārea eius est «⁺A=10^2=100».',
    'Löse «⁺2 *x + 3 = 7» für die Größe «⁺x_i».',
    'Agua: «⁺\\ce{H2O}»; résolvez «⁺\\frac{a+b}{c+d}=1».',
  ])('%s', (dsl) => check(dsl, () => 1));
  // A dollar after a number and a no-break space still opens and closes
  // formulas: before a variable, around a formula set off by spaces, and at
  // the end of one.
  test.each(
    ['\u00a0', '\u202f'].flatMap((nb) => [
      'Exercice 2' + nb + '« x_i=5 » et «⁺a=4».',
      'La mesure 10,50' + nb + '« x_i=5 » et «⁺a=4».',
      'Exercice 2' + nb + '«⁺x_i=5» et «⁺a=4».',
      'On a «⁺x = 2' + nb + '» et «⁺a=4».',
      'Exercice 2' + nb + '« x » et « y ».',
      'Exercice 2' + nb + '« \\alpha » et «⁺b_i».',
      'Exercice 2' + nb + '« α » et «⁺b_i».',
      // A formula that starts with a point is not previewed, as after any text.
      'Facteur 2' + nb + '«.5 + x» et «⁺b_i».',
    ])
  )('%s', (dsl) => check(dsl, () => 1));

  // What a line is once its stream has ended, against the same hand-written
  // expectation: each formula alone and the literal text without them. A
  // stream's last frame is checked above; this is the text with no stream.
  const still = (dsl: string, cells?: string[]) => {
    const { raw, prose, formulas } = parse(dsl);
    const whole = literal(prose);
    for (const latexPreprocessor of [
      undefined,
      createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false }),
    ]) {
      if (latexPreprocessor)
        for (let i = 1; i <= raw.length; i++)
          preprocessAIMDFrame(raw.slice(0, i), { streaming: true, latexPreprocessor });
      const frame = preprocessAIMDFrame(raw, { latexPreprocessor });
      expect(frame.tail, dsl).toBeUndefined();
      const view = render(frame.text);
      expect(view.text, dsl).toBe(formulas.map((f) => f.shown).join(''));
      expect(view.notes.map(unvert), dsl).toEqual(formulas.map((f) => f.note));
      expect(squash(view.prose), dsl).toBe(squash(whole.prose));
      expect(view.links, dsl).toEqual(whole.links);
      expect(view.markup, dsl).toEqual(whole.markup);
      expect(view.cellProse, dsl).toEqual(whole.cellProse);
      if (cells) expect(view.cells, dsl).toEqual(cells);
    }
  };
  const nbs = ['\u00a0', '\u202f'];
  const sp3 = ['\u00a0', '\u202f', ' '];
  const link = ' puis [vérifiez](/doc) «⁺a=4».';

  // A pair set off by spaces after a number and a no-break space, with an
  // operator between its operands or TeX in it, is a formula from the frame
  // its closer arrives: the link and the formula after it are the line's own.
  test.each(
    nbs.flatMap((nb) => [
      ...['xy - z', 'AB / CD', 'xy + z', 'xy − z', 'xy × z', 'xy ÷ z', 'AB · CD', 'AB = CD', 'AB - CD', 'xy - 1'].map(
        (tex) => 'Exercice 2' + nb + '« ' + tex + ' »' + link
      ),
      ...['(x + 3) / y', 'xy(z - 1)', 'P(A)', 'x y', '-x', '2x', 'f(x) dx'].map(
        (tex) => 'Exercice 2' + nb + '« ' + tex + ' »' + link
      ),
      ...['Ejercicio 2', 'Aufgabe 2', 'Exercitium 2', 'Exercise 2', '练习 2', '練習 2', '演習 2', '연습 2'].map(
        (heading) => heading + nb + '« xy - z »' + link
      ),
      'Capitulum secūndum 2' + nb + '« xy - z »' + link,
      'Capitulum secu\u0304ndum 2' + nb + '« xy - z »' + link,
      'Exercice 2' + nb + '« xy - z » et «⁺a=4».',
      'Exercice 2' + nb + '« xy - z ».',
      'Exercice 2' + nb + '« xy - z »',
      'Exercice 2' + nb + '« xy - z » coûte 3' + nb + '$.',
      'Le prix est de 10' + nb + '$ pour le calcul « x + y ».',
    ])
  )('%s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });
  test.each([
    'Exercice 2 « x_i=5 » et «⁺a=4».',
    'Soit 2 « x + 1 » et «⁺a=4».',
    'Exercice 2 « sin(x)=1 » et «⁺a=4».',
    'Exercise 2 « - 2 + 3 = 1 ».',
    'Exercise 2 « cos(3) + sin(2x) = 1 »' + link,
    'Exercise 2 « sin(2x) + cos(3) = 1 »' + link,
    'Pay 10 $ + 2 = 12 $ [a](/doc) «⁺b=1».',
    'Pay 10\u00a0$ fee(2) + tax(5)\u00a0$ later.',
    '| 10\u00a0$ | A | -2\u00a0$ |',
    'Exercise 2 « - x + 3 = 0 ».',
    'Exercice 2\u00a0« | x | = 2 »' + link,
    'Exercise 2 « sin(x) + cos(x) = 1 » and [check](/doc) «⁺a=4».',
    'Le prix est de 10\u00a0$ - 2\u00a0$ de remise. Total\u00a0: «⁺C=8».',
    'Exercice 2\u00a0« sin(2x) » et «⁺a=4».',
    'Exercise 2 « log(10) » and [check](/doc) «⁺a=4».',
    'Exercise 2 « f(x, y) » and «⁺a=4».',
    '練習 2 « cos(x + 1) »，再算 «⁺a=4»。',
    'Pay 10 $ fee(2) and «⁺a=4».',
    'Le prix est de 10\u00a0$ taxe(20%) et «⁺a=4».',
    'Pay 10 $ fee(2) + 5 $ later.',
    'Exercise 2 « - x » and [check](/doc) «⁺a=4».',
    'Exercise 2 « | x | » and [check](/doc) «⁺a=4».',
    'Pay 10 $ «sin(2x)» and «⁺a=4».',
    'Exercise 2 « sin(2x) + cos(2x) » and [check](/doc) «⁺a=4».',
    'Pay 10 $ fee(2) + tax(5) = 20 $ later.',
    'Pay 5 $ each (x) = 10 $ later.',
    '練習 2 « xy - z »' + link,
    '练习 2 « x_i=5 »和«⁺a=4»。',
    'Pay 5 $ now and 10 $ later.',
    'Pay 5 $ now + 10 $ later, then «⁺r=3».',
    'Pay 5 $ for [Basic](/plans?q=1_2) or 10 $ for **Pro**, then «⁺x_i».',
    'Pay 5 $ or **x_i** and 10 $ later.',
    '5 $ or [x_i](/doc?q=1) and 10 $ later.',
    'Exercise 2 $ text only.',
  ])('distinguishes a numbered exercise from a price in %s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });
  test.each(sp3)('keeps paired unit prices literal with a %j gap', (gap) => {
    for (const dsl of ['10~$ CAD / 8~$ USD.', 'It is 10~$ CAD / 8~$ USD. «⁺a=4».', '5~$ US / 8~$ CA.']) {
      const line = dsl.replaceAll('~', gap);
      const second = line.indexOf('$', line.indexOf('$') + 1);
      // Until the second code starts, a no-break gap also fits a fraction.
      if (gap !== ' ') {
        const fraction = line
          .slice(0, second + 1)
          .replace('$', '«')
          .replace('$', '»');
        check(fraction + ' ', () => 1);
      }
      check(line, () => (gap === ' ' ? 1 : second + 3));
      still(line);
    }
  });
  test.each(nbs)('keeps formula operands after a %j gap', (gap) => {
    for (const suffix of ['', ' «⁺a=4».']) {
      const dsl = 'Exercice 2' + gap + '« AB / 8' + gap + '»' + suffix;
      check(dsl, () => 1);
      still(dsl);
    }
    for (const tex of [' AB / CD ', ' xy - 1 ', ' AB / 8 ', 'AB / 8', ' xy / 8' + gap]) {
      const dsl = 'Exercice 2' + gap + '«' + tex + '» «⁺a=4».';
      check(dsl, () => 1);
      still(dsl);
    }
  });

  // A compact term after a number can still be an amount followed by
  // prose. Never show the connective in its place while the pair settles.
  test.each([
    ['Exercise 2 « x » and [check](/doc) «⁺a=4».', ']('],
    ['练习 2 « n »，计算 «⁺a=4»。', '，'],
    ['Soit 2 « xy » et «⁺a=4».', '$a'],
    ['Soit 2 « xy » et « xy + z ».', '+ z'],
    ['Aufgabe 2 « f(x) » und «⁺a=4».', '$a'],
    ['Ejercicio 2 « x » y «⁺a=4».', '$a'],
    ['练习 2 « sin(x) »和«⁺a=4»。', '和'],
  ])('settles a symmetric pair before the next formula in %s', (dsl, evidence) => {
    const { raw, formulas } = parse(dsl);
    const start = raw.indexOf(evidence) + evidence.length;
    for (let i = formulas[0].close; i < start; i++) {
      const prefix = raw.slice(0, i);
      const notes = seen(prefix).notes;
      expect(notes, prefix).toEqual(notes.length ? [formulas[0].note] : []);
    }
    check(dsl + '\n', () => start);
    still(dsl);
    still(dsl + '\n');
  });
  test.each([
    '10 $ et « xy + z ».',
    '5 $ US / 8 $ et «⁺a=4».',
    '5 $ a b et «⁺y_i».',
    'Pay 5 $ ea + 8 $ shipping, then «⁺a=4».',
  ])('does not pair a price word in %s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });
  test('keeps a price label as text once the next pair closes', () => {
    // Until the last dollar, fee(2) has the same shape as log(10).
    const dsl = 'Pay 10 $ fee(2) « x ».';
    check(dsl, (close) => close[0]);
    still(dsl);
  });
  test('keeps the price before two formulas when the next dollar opens', () => {
    const dsl = '10 $ et « xy » a «⁺x_i».';
    check(dsl, (_, raw) => raw.indexOf('$x_i') + 2);
    still(dsl);
  });
  // One word alone between the dollars is a formula once the text after its
  // closer says that it closed: punctuation, an operator, a word. Until
  // then that dollar may still open the formula after an amount (10 $ pour
  // $x$, 10 $ pour $ x + y $): the display shows the dollars as text for
  // those frames, three at most here, and the formula from then on.
  test.each(
    nbs.flatMap((nb) => [
      ...['xy', 'AB', 'dx', 'ab', 'sin(x)', 'AB/CD', 'AB-CD', 'xy: z'].map(
        (tex) => 'Exercice 2' + nb + '« ' + tex + ' »' + link
      ),
      'Soit 2' + nb + '« xy » et «⁺a=4».',
      'On note 2' + nb + '« ab ».',
      'Exercice 2' + nb + '« xy » et ‹⁺2x›.',
      'Exercice 2' + nb + '« xy » et « ab ».',
      'Exercice 2' + nb + '« xy » et « x ».',
      'Exercice 2' + nb + '« xy » + « ab » = « c ».',
      '- Exercice 2' + nb + '« xy - z »\n- Exercice 3' + nb + '« AB »\n',
    ])
  )('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const held = formulas.filter(
      (f) =>
        /\d[\u00a0\u202f]$/.test(raw.slice(0, f.open)) &&
        /^\$ (?:[A-Za-z]+(?:[-/][A-Za-z]+|\(x\)|: z)?) \$$/.test(raw.slice(f.open, f.close))
    );
    expect(held.length).toBeGreaterThan(0);
    for (const f of held) {
      const before = formulas.filter((g) => g.close < f.close).length;
      const at = seen(raw.slice(0, f.close));
      expect([at.count, squash(at.prose).endsWith(squash(literal(raw.slice(f.open, f.close)).prose))], dsl).toEqual([
        before,
        true,
      ]);
      expect(seen(raw.slice(0, Math.min(raw.length, f.close + 4))).body.count, dsl).toBe(before + 1);
    }
    // From there on every frame is checked.
    check(dsl, () => Math.min(raw.length, Math.max(...held.map((f) => f.close)) + 4));
    still(dsl);
  });

  test.each(nbs)('settles a spaced word as soon as the next word is clear (%j)', (nb) => {
    const pair = 'Soit 2' + nb + '$ xy $';
    const price = '10' + nb + '$ et $';
    for (const prefix of [pair + ' ', pair + ' e', price + ' ', price + ' x', price + ' x ']) {
      const view = seen(prefix);
      expect([view.count, squash(view.prose)], prefix).toEqual([0, squash(prefix)]);
    }
    const closed = seen(pair + ' et');
    expect([closed.body.count, closed.text]).toEqual([1, 'xy']);
    const opened = seen(price + ' x + y $');
    expect([opened.body.count, opened.text, squash(opened.prose)]).toEqual([1, 'x+y', '10$et']);
  });

  // Only one word alone waits. A formula after an amount and a space that
  // starts with a number or a bracket is there from its closing dollar on.
  test.each([
    '$10 «2(x+1)» and more.',
    'Price: $10 «2(x+1)» then «y».',
    'Bill: $10 «2(x+1)» [ref](/r_1).',
    'I paid $1,000 «2(x+1)» and more.',
    '$5 + $3 «2(x+1)» and more.',
    'Given «x_i», $10 «(x+1)^2» and more.',
  ])('shows the formula after an amount from its closer on in %j', (dsl) => {
    check(dsl, (close) => close[0]);
  });

  // The same word before a dollar that opens is the prose after an amount:
  // no frame shows it as a formula.
  test.each(
    sp3.flatMap((nb) => [
      'Le prix est de 10' + nb + '$ pour «⁺5 + x» articles.',
      'Le prix est de 10,50' + nb + '$ et «⁺r=0{,}05».',
      'Le prix est de 10' + nb + '$ ou «⁺x_i» au choix.',
      // The formula after the word is set off by spaces too.
      'Le prix est de 10' + nb + '$ et « x + y ».',
      'Le prix est de 10' + nb + '$ ou « x » au choix.',
      'Total : 10,50' + nb + '$ (TTC). On a « x_i=5 ».',
    ])
  )('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    for (let i = 1; i <= formulas[0].open + 1; i++) expect(seen(raw.slice(0, i)).count, raw.slice(0, i)).toBe(0);
    check(dsl, () => 1);
    still(dsl);
  });

  // A trailing amount in French prose, with either no-break space or a
  // plain one: before punctuation with or without a space, an operator set
  // off from the next amount, marks of emphasis, an elision or a compound.
  // The sign is text at every frame, emphasis and links are the line's own,
  // and the formula after it previews and closes.
  test.each(
    sp3.flatMap((nb) =>
      [
        'Le prix est de 10,50~$. Le taux est «⁺r=0{,}05».',
        'Prix : 10~$, 20~$ ou 30~$, soit «⁺p_i».',
        'Prix unitaire : 8,29~$ ; pour «⁺n = 4», le total est de 33,16~$.',
        'Le prix est de 10,50~$ : «⁺x_i=5».',
        'Le prix est de 10~$ ! Le taux est «⁺r=0{,}05».',
        'Le prix est de 10,50~$ — soit «⁺r=0{,}05».',
        'Le forfait est de 10~$ / mois et «⁺r=0{,}05».',
        'Le prix est de 10~$ + 2~$ de livraison. Le total est «⁺C=12».',
        'Le prix est de 10~$ plus 2~$ de livraison. Le taux est [ici](/doc) : «⁺r=0{,}05».',
        'Le prix est de 10~$ (TTC) et «⁺r=0{,}05».',
        'Le prix est de **10,50~$**, et le taux est «⁺r=0{,}05».',
        'Le prix est de 10,50~$, *hors taxes*, et le taux est «⁺r=0{,}05».',
        'Le prix est de 10,50~$ **TTC** et «⁺r=0{,}05».',
        'Le prix est de 10,50~$ *fixe* et «⁺r=0{,}05».',
        'Le prix est de 10~$ hors **taxes**. Le taux est [ici](/doc) : «⁺r=0{,}05».',
        "Le prix est de 10,50~$ l'unité et le taux est «⁺r=0{,}05».",
        'Le prix est de 10,50~$ l’unité, c’est «⁺r=0{,}05».',
        'Les frais sont de 5~$ d’envoi et «⁺r=0{,}05».',
        'Le prix est de 10~$ peut-être, voir «⁺r_i».',
        'Entre 10~$ et 20~$, on paie «⁺p \\le 20».',
        'Le livre coûte 10~$ US et le stylo 2~$ US, soit «⁺t_i».',
      ].map((dsl) => dsl.replaceAll('~', nb))
    )
  )('%s', (dsl) => {
    const { raw, formulas } = parse(dsl);
    const first = formulas[0].open;
    for (let i = 1; i <= first; i++) {
      const prefix = raw.slice(0, i);
      const view = seen(prefix);
      expect(view.count, prefix).toBe(0);
      if (prefix.endsWith('$')) expect(squash(view.prose), prefix).toBe(squash(literal(prefix).prose));
    }
    check(dsl, () => first + 1);
    still(dsl);
  });

  test.each([
    'Il coûte US$5 [en ligne](/web) ou 7\u00a0$ CA en magasin.',
    'Il coûte US$5 [en ligne](/web) pour ‹⁺2x› ou 7\u00a0$ CA en magasin.',
    '$5 pour «2x» ou 7\u202f$.',
    'Il coûte $5 en ligne ou **7\u202f$** en boutique.',
    'Pour «⁺x_i», on paie $5 en ligne et pour «⁺y=3», on paie 7 $.',
  ])('keeps the text between a leading and a trailing price in %s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
    check(dsl + '\n', () => 1);
  });
  test('a unit before a spaced closer keeps the prose between two formulas', () => {
    const dsl = '有 «10 个 »苹果，求 «x_i^2 = 4» 成立。';
    check(dsl, (close) => close[1]);
    still(dsl);
  });
  test('a word before the last operand is not enough to infer two prices', () => {
    const dsl = 'Evaluate «2 sin 3» and «2 sin 3 + cos 4».';
    check(dsl, () => 1);
    still(dsl);
  });
  // A formula that starts with a number, then a trailing amount on its
  // line: the formula stays when the amount's sign arrives and when the
  // stream ends, where the opener's count once took that sign for a
  // delimiter.
  test.each(
    [...sp3, ''].flatMap((nb) =>
      [
        'Pour «⁺5 + x» articles, le prix est de 10~$.',
        'Le calcul est «⁺8.29 \\times 4» et le total est de 33,16~$.',
        // An amount and a percent sign read as a rate until the closer.
        'Avec «100\\%» de remise, le prix est 0~$.',
        'Pour «⁺3 \\times 5» euros ou 15~$, c’est pareil.',
        'Si «⁺x = 10» et «⁺y = 5», le coût est 15~$.',
      ].map((dsl) => dsl.replaceAll('~', nb))
    )
  )('%s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });
  test.each([
    '若 «⁺2 + 3 = 5»成立，则返还 10\u00a0$。',
    '买 «⁺2 + 3»件，见[说明](/doc)，每件 10\u00a0$。',
    'Pour «5» articles, voir [tarifs](/doc)\u00a0: 10\u00a0$.',
    'Exercice 2\u00a0« sin(2x) » $ [taxes](/doc), et non 40 $.',
    'Soit «x» « - x »kg et 10 $.',
    'On paie «⁺3 \\times 12 = 36» $ au total.',
    'On paie ‹⁺3 \\times 12 = 36›\u202f$ [taxes incluses](/doc), et non 40 $.',
    'On a «⁺T = 36» $, soit 40 $ avec taxes.',
    'On a «⁺3 \\times 12 = 36» «x» et « y ».',
    '若 «x» « xy »成立，见[说明](/doc)。',
    'On paie «⁺3 \\times 12 = 36» $ [taxes](/doc), soit «⁺T=40» $.',
  ])('keeps a suffix after a formula distinct from the next opener in %s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
    check(dsl + '\n', () => 1);
  });
  test('waiting on a short word preserves the equation before it', () => {
    const dsl = '例 1 是 «2+3=5 »，例 2 «xy»。';
    const { raw, formulas } = parse(dsl);
    for (let i = formulas[0].close; i <= formulas[1].close; i++)
      expect(seen(raw.slice(0, i)).body.notes, raw.slice(0, i)).toEqual([formulas[0].note]);
    check(dsl, () => raw.length);
    still(dsl);
  });
  test.each([
    '算式 «⁺2+3=5 »，共 5 $。',
    'At $3 each, the calculation is «⁺6 = 3 + 3 ».',
    'Le prix est de 2\u202f$ et on a «⁺2 = 2\u00a0».',
  ])('keeps a closed equation next to a price in %s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });
  // A sign that closes is still a delimiter, in prose and in a cell.
  test.each(
    sp3.flatMap((nb) => [
      'On a «⁺2 = 2' + nb + '» et «⁺a=4».',
      'On a «⁺x = 2' + nb + '» et «⁺a=4».',
      'Soit «⁺x = 2' + nb + '», puis «⁺y = 3' + nb + '»; alors «⁺z_i».',
    ])
  )('%s', (dsl) => {
    check(dsl, () => 1);
    still(dsl);
  });

  test.each(
    ['«x» ', '2 ', 'Exercice 2\u00a0'].flatMap((lead) =>
      ['+ 1', '- 2', '\\le 2', '+ 1 = 2'].map((tail) => lead + '« | x | ' + tail + ' »')
    )
  )('keeps both bars of %s inside the formula', (pair) => {
    check(pair + link, () => 1);
    still(pair + link);
    const row = '| A | B |\n|---|---|\n| ' + pair + ' | [A](/doc) |';
    const glyphs = parse(pair)
      .formulas.map((f) => f.shown)
      .join('');
    const cells = ['', '', glyphs, ''];
    check(row, () => 1, cells);
    still(row, cells);
  });

  // At the closer the three pieces might fit as prices. A following
  // cell can settle that reading, wherever the expression is in the row.
  test.each(['2 « | x | + 1 »', '«x» « | x | +1 »', '2 « | x | + | y | »'])('fits the entire row around %s', (pair) => {
    const glyphs = parse(pair)
      .formulas.map((f) => f.shown)
      .join('');
    for (const col of [0, 1, 2]) {
      const row = ['0', '[A](/doc)'];
      row.splice(col, 0, pair);
      const dsl = wide + '| ' + row.join(' | ') + ' |';
      const cells = ['', '', '', '', '', ''];
      cells[3 + col] = glyphs;
      const { raw } = parse(dsl);
      for (const end of [raw.slice(0, -1), raw, raw + '\n']) expect(seen(end).cells, end).toEqual(cells);
      still(dsl, cells);
    }
  });
  test.each([
    [wide + '| 10 $|A|-2 $ |', ['10$', 'A', '-2$']],
    [wide + '| 10 $ | A\\|B | -2 $ |', ['10$', 'A|B', '-2$']],
    ['A | B | C | D | E\n---|---|---|---|---\n10 $ | A | -2 $ | B | + 3 $', ['10$', 'A', '-2$', 'B', '+3$']],
    ['| A | B | C | D |\n|---|---|---|---|\n| 10 $ | A | - 2 $ | «|z|» |', ['10$', 'A', '-2$', '']],
  ] as const)('counts only the separators between prices in %s', (dsl, words) => {
    const { raw } = parse(dsl);
    expect(seen(raw).cellProse.slice(-words.length).map(squash)).toEqual(words);
    still(dsl);
  });

  test.each(['B', 'Notes', 'Test case', '数据'])(
    'keeps the trailing cell %s after a formula and an amount',
    (label) => {
      const dsl = '| A | B | C | D |\n|---|---|---|---|\n| 2 « | x | + 1 » | 10 $ | ' + label + ' |';
      const { raw } = parse(dsl);
      for (const line of [raw.slice(0, -2), raw, raw + '\n', raw + '\n| a | b | c | d |']) {
        const view = seen(line);
        expect(
          view.cellProse.slice(4, 8).map((s) => s.trim()),
          line
        ).toEqual(['2', '10 $', label, '']);
        expect(view.cells.slice(4, 8), line).toEqual(['∣x∣+1', '', '', '']);
      }
      still(dsl);
    }
  );

  test.each(['+', '+ 1 '])('keeps the open tail through %s at a stop', (end) => {
    const raw = '| A | B | C | D | E |\n|---|---|---|---|---|\n| 10 $ | A | - 2 $ | 2 $ | x | ' + end;
    for (const frame of [seen(raw), render(preprocessAIMDFrame(raw).text)]) {
      expect(frame.notes).toEqual([]);
      expect(frame.cellProse.slice(-5).map((s) => s.trim())).toEqual([
        '10 $',
        'A',
        '- 2 $',
        '2 $ | x | ' + end.trim(),
        '',
      ]);
    }
  });

  test('keeps the link after a formula when later prices could also open a formula', () => {
    const dsl = '| A | B | C | D | E |\n|---|---|---|---|---|\n| 2 « | x | + 1 » | [A](/doc) | 10 $ | B |';
    const view = seen(parse(dsl).raw);
    expect(view.cellProse.slice(-5).map(squash)).toEqual(['2', 'A', '10$', 'B', '']);
    still(dsl);
  });

  test.each([
    '| A | B | C | D | E |\n|---|---|---|---|---|\n| 10 $ | A | - 2 $ | 2 « | x | + 1 » | [A](/doc) |',
    '| A | B | C | D |\n|---|---|---|---|\n| 10 $ | A | -2 $ | « | x | + 1 » |',
    '| A | B | C | D | E |\n|---|---|---|---|---|\n| 10 $ | A | -2 $ | [A](/doc) | « | x | + 1 » |',
    '| A | B | C | D | E | F |\n|---|---|---|---|---|---|\n| 10 $ | A | -2 $ | `z` | 2 « | x | + 1 » | [A](/doc) |',
    '| A | B | C | D |\n|---|---|---|---|\n| 10 $ | A | -2 $ | «⁺|x|+1» |',
  ])('keeps the three price cells through every prefix of %s', (dsl) => {
    check(dsl + '\n', () => 1);
    still(dsl);
  });

  test.each(sp3)('a detached sign stays in the discount cell after 10%s$', (space) => {
    const row = '| HT | Code | Remise |\n|---|---|---|\n| 10' + space + '$ | A | - 2' + space + '$ |';
    // Read the minus in the row. On its own, "- 2" would start a list.
    expect(seen(row).cellProse.slice(-3).map(squash)).toEqual(['10$', 'A', '-2$']);
    check(row, () => 1);
    still(row);
  });

  // The cells of a price table, cell by cell: an amount ends its cell, a
  // formula is in its own, and no cell is lost when the stream ends.
  const prices = '| Article | HT | TTC |\n|---|---|---|\n';
  test.each(
    sp3.flatMap((nb) =>
      (
        [
          ['| HT | Code | Remise |\n|---|---|---|\n| 10~$ | A | -2~$ |', ['', '', '', '', '', '']],
          ['| HT | Code | Remise |\n|---|---|---|\n| «T=36»~$ | A | -2~$ |', ['', '', '', 'T=36', '', '']],
          ['| HT | Code | Remise |\n|---|---|---|\n| -10~$ | A | +2~$ |', ['', '', '', '', '', '']],
          ['| HT | Code | Remise |\n|---|---|---|\n| Total 10~$ | A | -2~$ |', ['', '', '', '', '', '']],
          [prices + '| Livre | 10,50~$ | 12,07~$ |', ['', '', '', '', '', '']],
          [prices + '| Livre | 10,50~$ | «⁺p=12» |', ['', '', '', '', '', 'p=12']],
          [prices + '| Livre | «⁺5 + x» | 12,07~$ |', ['', '', '', '', '5+x', '']],
          [prices + '| Livre | «⁺x = 2~» | «⁺a=4» |', ['', '', '', '', 'x=2', 'a=4']],
          [prices + '| Livre | 10,50~$ | 12,07~$ |\n| Cahier | 7~$ | 8~$ |', ['', '', '', '', '', '', '', '', '']],
          [prices + '| Livre | **10,50~$** | «⁺r=0{,}05» |', ['', '', '', '', '', 'r=0,05']],
          [prices + '| Livre | «⁺a | b» | 12,07~$ |', ['', '', '', '', 'a∣b', '']],
        ] as const
      ).map(([dsl, cells]) => [dsl.replaceAll('~', nb), [...cells]] as const)
    )
  )('%s', (dsl, cells) => {
    check(dsl, () => 1, [...cells]);
    still(dsl, [...cells]);
  });

  // A table row reads the same whether its header was frozen or not. The
  // window may start before the paragraph, at the header or after the
  // delimiter row; a blank line ends the table.
  const pre = 'See $u^2$. ' + 'These are the possible outcomes. '.repeat(16).trimEnd() + '\n\n';
  // Each table with the glyphs of its cells and of the whole frame once it
  // has all arrived: reading the same in every history is not enough.
  test.each([
    [
      '| A | B | C | D | E |\n|---|---|---|---|---|\n| 10 $ | A | - 2 $ | 2 $ | x | + 1 $ | [A](/doc) |',
      ['', '', '', '', '', '', '', '', '∣x∣+1', ''],
      'u2∣x∣+1',
    ],
    [wide + '| 0 | 2 $ | x | + 1 $ | [A](/doc) |', ['', '', '', '', '∣x∣+1', ''], 'u2∣x∣+1'],
    [wide + '| 10 $ | A | - 2 $ |', ['', '', '', '', '', ''], 'u2'],
    ['A | B\n---|---\n$1+2 $ | 3', ['', '', '1+2', ''], 'u21+2'],
    ['A | B\n---|---\n$4$ | $2 | 4$', ['', '', '4', '2∣4'], 'u242∣4'],
    ['A | B\n---|---\n$2 + x $ | sum', ['', '', '2+x', ''], 'u22+x'],
    ['A | B\n---|---\n$4$ | $P(A | B)$', ['', '', '4', 'P(A∣B)'], 'u24P(A∣B)'],
    ['A | B\n---|---\n$5 | $a | b$', ['', '', '', 'a∣b'], 'u2a∣b'],
    ['| A | B |\n|---|---|\n| $1+2 $ | 3 |', ['', '', '1+2', ''], 'u21+2'],
    ['| A | B |\n|---|---|\n| $4$ | $2 | 4$ |', ['', '', '4', '2∣4'], 'u242∣4'],
    ['A | B\n---|---\n$1$ | 2\n\nNext $1+2 $ | 3 and $x_i$', ['', '', '1', ''], 'u211+2xi'],
    ['A | B\n---|---\n$1$ | 2\n\nNext $2 | 4$ and $5 | $x_i$', ['', '', '1', ''], 'u212∣4xi'],
    ['A | B\n---|---\n$2 + | x - y |$ | $x_i$', ['', '', '2+∣x−y∣', 'xi'], 'u22+∣x−y∣xi'],
    ['| A | B |\n|---|---|\n| $5 | $ | x | $ |', ['', '', '', '∣x∣'], 'u2∣x∣'],
    ['A | B\n---|---\n$2|x|$ | $y_i$', ['', '', '2∣x∣', 'yi'], 'u22∣x∣yi'],
    ['A | B\n---|---\n$2 | x | $ | $y_i$', ['', '', '2∣x∣', 'yi'], 'u22∣x∣yi'],
    ['| A | B | C |\n|---|---|---|\n| $x_i$ | $2|x|$ | $z_i$ |', ['', '', '', 'xi', '2∣x∣', 'zi'], 'u2xi2∣x∣zi'],
    ['| A | B | C |\n|---|---|---|\n| $2 | x | $y_i$ |', ['', '', '', '', '', 'yi'], 'u2yi'],
    ['| A | B |\n|---|---|\n| $5 | $2|x|$ |', ['', '', '', '2∣x∣'], 'u22∣x∣'],
    ['| A | B |\n|---|---|\n| $2|x^*|$ | $y_i$ |', ['', '', '2∣x∗∣', 'yi'], 'u22∣x∗∣yi'],
    ['| A | B | C |\n|---|---|---|\n| $x_i$ | $2|α + y|$ | yes |', ['', '', '', 'xi', '2∣α+y∣', ''], 'u2xi2∣α+y∣'],
    ['> | A | B | C |\n> |---|---|---|\n> | $x_i$ | $2|x^*|$ | yes |', ['', '', '', 'xi', '2∣x∗∣', ''], 'u2xi2∣x∗∣'],
    ['> | A | B | C |\n> |---|---|---|\n> | $5 | 3 | $x_i$ |', ['', '', '', '', '', 'xi'], 'u2xi'],
    ['> A | B | C\n> ---|---|---\n> $2|x|$ | b | $y_i$', ['', '', '', '2∣x∣', '', 'yi'], 'u22∣x∣yi'],
    ['> A | B\n> ---|---\n> $5 | $2|x^*|$', ['', '', '', '2∣x∗∣'], 'u22∣x∗∣'],
    ['- item\n\n  A | B | C\n  ---|---|---\n  $2|x|$ | b | $y_i$', ['', '', '', '2∣x∣', '', 'yi'], 'u22∣x∣yi'],
    ['| A | B |\n|---|---|\n| Bill: $10 + tip $ total | see $x_i$ |', ['', '', '10+tip', 'xi'], 'u210+tipxi'],
    [
      '| A | B | C |\n|---|---|---|\n| $x_i$ | $2|a \\cdot |x^*||$ | yes |',
      ['', '', '', 'xi', '2∣a⋅∣x∗∣∣', ''],
      'u2xi2∣a⋅∣x∗∣∣',
    ],
    [
      '> | A | B |\n> |---|---|\n> | $5 | $2|\\alpha| + |a \\cdot |b||$ |',
      ['', '', '', '2∣α∣+∣a⋅∣b∣∣'],
      'u22∣α∣+∣a⋅∣b∣∣',
    ],
    [
      'A | B | C\n---|---|---\n$x_i$ | $2|a \\times |\\alpha||$ | yes',
      ['', '', '', 'xi', '2∣a×∣α∣∣', ''],
      'u2xi2∣a×∣α∣∣',
    ],
    // A unit in Han text in a cell, and after a long text before the table.
    ['| A | B |\n|---|---|\n| $10米$ | $S=10^2$ |', ['', '', '10米', 'S=102'], 'u210米S=102'],
  ] as const)('%s', (table, cells, glyphs) => {
    const raw = pre + table;
    const fresh = (s: string) => {
      const view = seen(s);
      return [frameOf(s), view.text, view.count, view.cells, view.cellProse, view.notes, view.links];
    };
    const delimiter = raw.indexOf('\n', raw.indexOf('---')) + 1;
    const cuts = [
      pre.length - 2,
      pre.length,
      pre.indexOf('\n', pre.length) + 1,
      delimiter - 1,
      delimiter,
      delimiter + 1,
    ];
    const frozen = new Set<number>();
    for (const threshold of [undefined, 0]) {
      // Sent whole, after a cut, typed on, rewound and sent again.
      for (const cut of [raw.length, ...cuts]) {
        let total = 0;
        const latexPreprocessor = createIncrementalLatexPreprocessor({
          freezeThreshold: threshold,
          onAttempt: ({ frozenBytes }) => frozen.add((total += frozenBytes)),
        });
        const send = (s: string) => {
          if (!raw.startsWith(s) || s.length < total) total = 0;
          const view = seen(s, latexPreprocessor);
          return [
            frameOf(s, latexPreprocessor),
            view.text,
            view.count,
            view.cells,
            view.cellProse,
            view.notes,
            view.links,
          ];
        };
        send(raw.slice(0, cut));
        for (let i = Math.max(cut, delimiter); i <= raw.length; i++)
          expect(send(raw.slice(0, i)), `${threshold}/${cut}/${i}`).toEqual(fresh(raw.slice(0, i)));
        for (const back of [delimiter, pre.length, raw.length])
          expect(send(raw.slice(0, back)), `${threshold}/${cut}/back ${back}`).toEqual(fresh(raw.slice(0, back)));
      }
    }
    const end = seen(raw);
    expect([end.cells, end.text]).toEqual([cells, glyphs]);
    // The default threshold freezes before and after the delimiter row.
    expect([...frozen].some((n) => n >= delimiter)).toBe(true);
    expect([...frozen].some((n) => n > 0 && n < delimiter)).toBe(true);
  });
});
