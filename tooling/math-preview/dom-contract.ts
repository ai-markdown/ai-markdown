import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

export interface Input {
  content: string;
  streaming: boolean;
  blockMemo: boolean;
  math?: boolean;
  incrementalParse?: boolean;
  contentPreprocessors?: ((content: string) => string)[];
  documentId?: string | undefined;
  preserveOrphanReferences?: boolean;
  accessibilityLabels?: { footnote?: (number: number) => string };
}

export interface RenderOptions {
  /** Two chunks with the same input inside one documents wrapper, each in
   * its own `[data-chunk]` element. The wrapper receives the orphan policy. */
  documents?: boolean;
  /** Inspect the server HTML before hydration. */
  server?: (host: HTMLElement) => void;
}

export interface Adapter {
  render(input: Input, hydrate?: boolean, sibling?: boolean, options?: RenderOptions): Promise<void>;
  tick(): Promise<void>;
  unmount(): Promise<void>;
}

// Only the visible half of KaTeX counts as progress. An annotation can
// contain the entire input even when no glyph made it onto the page.
const labels = (host: Element) =>
  Array.from(host.querySelectorAll('.katex-html'), (node) => {
    // mhchem anchors indices on transparent X phantoms.
    const copy = node.cloneNode(true) as Element;
    for (const span of copy.querySelectorAll('span')) {
      if (span.style.color === 'transparent') span.remove();
    }
    return copy.textContent.replace(/[\s\u200b]/g, '');
  });

export function mathPreviewContract(create: (host: HTMLElement) => Adapter) {
  describe.each([true, false])('raw stream with blockMemo=%s', (blockMemo) => {
    let host: HTMLElement;
    let app: Adapter;
    const input = (content: string, rest: Partial<Input> = {}): Input => ({
      content,
      streaming: true,
      blockMemo,
      ...rest,
    });
    const render = async (content: string, rest?: Partial<Input>) => app.render(input(content, rest));
    const visible = () => labels(host);
    const settled = async (content: string, rest?: Partial<Input>) => {
      await render(content, rest);
      await app.tick();
      expect(host.querySelector('.katex-error'), content).toBeNull();
      return visible();
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
      host = document.createElement('main');
      document.body.appendChild(host);
      app = create(host);
    });
    afterEach(async () => {
      await app.unmount();
      host.remove();
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    // When KaTeX emits a negative size, assigning it to a reused DOM element
    // leaves its old value in place. A fresh element has no such declaration.
    const array = (gap: number) => `\\begin{array}{c|c}a&b\\\\[${gap}em]c&d\\end{array}`;
    test.each([
      ['.msupsub .vlist', 'x_i', 'x_{}', ['height']],
      ['.vertical-separator', array(0), array(-5), ['height']],
      ['.katex-rule', '\\rule{2em}{0.5em}', '\\rule{-2em}{-0.5em}', ['borderRightWidth', 'borderTopWidth']],
    ] as const)('clears stale KaTeX sizes on %s after an edit', async (selector, before, after, sizes) => {
      const read = async (tex: string) => {
        await settled(`$${tex}$`);
        const box = host.querySelector<HTMLElement>('.katex-html ' + selector)!;
        if (selector === '.msupsub .vlist') expect(parseFloat(box.querySelector('span')!.style.top)).toBeLessThan(0);
        if (selector === '.vertical-separator') expect(parseFloat(box.style.marginLeft)).toBeLessThan(0);
        if (selector === '.katex-rule') expect(parseFloat(box.style.bottom)).toBe(0);
        return sizes.map((name) => box.style[name]);
      };
      const fresh = await read(after);
      expect(fresh).toEqual(sizes.map(() => ''));
      const valid = await read(before);
      for (const value of valid) expect(parseFloat(value)).toBeGreaterThan(0);
      expect(await read(after)).toEqual(fresh);
      expect(await read(before)).toEqual(valid);
    });

    test.each([
      ['text $', '$', false],
      ['text \\(', '\\)', false],
      ['$$', '$$', false],
      ['$$\n', '\n$$', true],
      ['\\[\n', '\n\\]', true],
      ['```math\n', '\n```', true],
    ] as const)('shows both halves before closing %s', async (open, close, display) => {
      const first = open + '\\frac{a+b';
      const last = first + '}{c+d}';
      const numerator = await settled(first);
      expect(numerator).toHaveLength(1);
      expect(numerator[0]).toContain('a+b');
      expect(numerator[0]).not.toContain('c');
      expect(host.querySelector('annotation')).toBeNull();
      expect(host.querySelector('.katex-html')?.getAttribute('aria-hidden')).toBe('true');
      expect(host.querySelector('.katex-display') !== null).toBe(display);
      expect(await settled(first + '}{')).toEqual(numerator);
      const full = await settled(last);
      expect(full).toHaveLength(1);
      expect(full[0]).toContain('a+b');
      expect(full[0]).toContain('c+d');
      await render(last + close);
      expect(visible()).toEqual(full);
      expect(host.querySelectorAll('annotation')).toHaveLength(1);
      await render(last + close, { streaming: false });
      expect(visible()).toEqual(full);
      await app.tick();
      expect(visible()).toEqual(full);
    });

    test.each([
      ['$50 is $', false],
      ['满$100减$x_i', true],
      ['> $$\n> x_i', true],
      ['- $$\n  x_i', true],
      ['```math\n\\frac{a', true],
    ] as const)('hydrates protected content for %s before rendering a preview', async (source, progress) => {
      const error = vi.spyOn(console, 'error');
      const warn = vi.spyOn(console, 'warn');
      await app.render(input(source), true);
      expect(visible()).toEqual([]);
      expect(host.querySelector('.katex-error')).toBeNull();
      await app.tick();
      expect(visible()).toHaveLength(progress ? 1 : 0);
      expect(host.querySelector('.katex-error')).toBeNull();
      expect([...error.mock.calls, ...warn.mock.calls].flat().join(' ')).not.toMatch(/hydrat|mismatch/i);
    });

    test('previews a fence moved before an open HTML table without losing the table', async () => {
      const first = '<table><tr><td>A</td></tr>\n\n```math\n\\frac{a';
      await render(first);
      expect(host.querySelector('.katex-error, .katex')).toBeNull();
      expect(host.textContent).toContain('\\frac{a');
      await app.tick();
      expect(visible()).toEqual(['a']);
      const last = first + '}{b}';
      const full = await settled(last);
      expect(full).toHaveLength(1);
      expect(full[0]).toContain('b');
      expect(host.querySelector('.katex-mathml')).toBeNull();
      expect(host.querySelector('td')?.textContent).toBe('A');
      await render(last + '\n```');
      expect(visible()).toEqual(full);
      expect(host.querySelectorAll('.katex-mathml')).toHaveLength(1);
    });

    test('protects raw currency pairs during first commit, waiting and failure', async () => {
      for (const source of ['$50 is $20 + $30', '满$100送$', '$120k+', '$(pwd).', '`$x_i`', '\\$2^n']) {
        for (let i = 1; i <= source.length; i++) {
          const prefix = source.slice(0, i);
          await render(prefix);
          expect(visible(), prefix).toEqual([]);
          await app.tick();
          expect(visible(), prefix).toEqual([]);
        }
      }
      expect(await settled('满$100减$x_i')).toEqual(['xi']);
      const first = '满$100减$x_i$';
      for (const suffix of ['', ' 后 $', ' 后 $a+b', ' 后 $a+b$']) {
        await render(first + suffix);
        expect(visible()[0], suffix).toBe('xi');
        await app.tick();
        expect(host.textContent).toContain('$100');
        expect(visible()).toEqual(suffix.includes('a+b') ? ['xi', 'a+b'] : ['xi']);
      }
      await settled(first + ' 后 $\\notacommand{}');
      expect(visible()).toEqual(['xi']);
      expect(host.textContent).toContain('$100');
    });

    test.each([
      'Only $99 + VAT today',
      'Total $1,000 + tax is due.',
      'Total $99 + 5% tax. Delivery tomorrow.',
      'Total $99 + tax (5%) due tomorrow.',
      'Only $99 + VAT (5%) today.',
      'Total $5 + (shipping)',
      '$5 + (shipping) today',
      '总计 $99 + 5% 税费',
      'Only $99 + fees',
      'Total: $99 + shipping',
      'Save $20 off $100+ orders today',
      '$3+ tips are welcome',
      'Offers for $40,000+ salary roles',
      '$1st place wins',
      'costs $1e6 total',
    ])('keeps price prose literal throughout %s without suppressing algebra', async (source) => {
      for (let i = 1; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        expect(visible(), raw).toEqual([]);
        await app.tick();
        expect(visible(), raw).toEqual([]);
        expect(host.textContent).toContain(raw.trimEnd());
      }
      expect(await settled(source + ' $x_i')).toEqual(['xi']);
      expect(host.textContent).toContain(source);
    });

    test('retains algebraic evidence after a leading number', async () => {
      expect(await settled('若 $0<x<1')).toEqual(['0<x<1']);
      expect(await settled('Only $2 + x')).toEqual(['2+x']);
      expect(await settled('$2 + xy')).toEqual(['2+xy']);
      expect(await settled('$2 + sin(x)')).toEqual(['2+sin(x)']);
      expect(await settled('$2 + x$')).toEqual(['2+x']);
    });

    test.each(['$1 + ax + bx^2$', '$2 + ab = c$', '$2 + sin x$', '$3 - bc + 1$', '$1+2 x $', '$2 + sin (x) $'])(
      'keeps a product visible once shown in %s',
      async (source) => {
        let seen = false;
        for (let i = 1; i <= source.length; i++) {
          const raw = source.slice(0, i);
          await render(raw);
          expect(host.querySelector('.katex-error'), raw).toBeNull();
          await app.tick();
          const labels = visible();
          if (seen) expect(labels, raw).toHaveLength(1);
          seen ||= labels.length > 0;
        }
        expect(seen).toBe(true);
        const final = visible();
        await render(source, { streaming: false });
        expect(visible()).toEqual(final);
      }
    );

    test.each([
      ['$1+5% _t_', '$1+5% ', 't'],
      ['Total $99 + 5% tax. _Delivery tomorrow._', 'Total $99 + 5% tax. ', 'Delivery tomorrow.'],
      ['Total $1 + tax (5%) _due_', 'Total $1 + tax (5%) ', 'due'],
      ['Total $99 + tax (5%) due. See order_id.', 'Total $99 + tax (5%) due. See ', 'order_id.'],
    ] as const)('keeps Markdown after a decided charge as prose in %s', async (source, quote, rest) => {
      const from = source.indexOf('%') + 1;
      for (let i = from; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        expect(visible(), raw).toEqual([]);
        await app.tick();
        expect(visible(), raw).toEqual([]);
        expect(host.textContent, raw).toContain(quote.slice(0, i).trimEnd());
      }
      expect(host.textContent).toContain(rest);
      for (const suffix of [' $', ' $x_i']) {
        await render(source + suffix);
        await app.tick();
        expect(host.textContent, suffix).toContain(quote.trimEnd());
        expect(host.textContent, suffix).toContain(rest);
      }
      expect(await settled(source + ' $x_i$')).toEqual(['xi']);
      expect(host.textContent).toContain(quote.trimEnd());
      expect(host.textContent).toContain(rest);
      await render(source + ' $x_i$', { streaming: false });
      expect(visible()).toEqual(['xi']);
    });

    test.each([
      ['$2+ab+1 $ and $x_i$', '2+ab+1', 'xi', 'and'],
      ['若 $2 + ab + c = 5 $，则 $a+b$', '2+ab+c=5', 'a+b', '，则'],
      ['$1+2 x $ and $y$', '1+2x', 'y', 'and'],
      ['若 $1+2 x $，则 $a+b$', '1+2x', 'a+b', '，则'],
      ['若 $2 + x + 2 y = 5 $，则 $a+b$', '2+x+2y=5', 'a+b', '，则'],
      ['若 $2 + sin (x) $，则 $a+b$', '2+sin(x)', 'a+b', '，则'],
      ['$1+f(xy) $ and $z$', '1+f(xy)', 'z', 'and'],
      ['$1+2 xy^2 $，则 $a+b$', '1+2xy2', 'a+b', '，则'],
      ['Sides $3, 4, 5$ form a triangle and $x_i$', '3,4,5', 'xi', 'form a triangle'],
      ['The ratio is $1:2$ overall, so $y$', '1:2', 'y', 'overall, so'],
      // A joiner right after a closed formula is prose, not a new opener.
      ['A $1:2$-scale model and $k_i$', '1:2', 'ki', '-scale model and'],
      ['尺寸为 $10 cm$×$20 cm$。', '10cm', '20cm', '×'],
      ['A $5 mm$-thick sheet, then $y$.', '5mm', 'y', '-thick sheet, then'],
      ['$2(x)$ and $y$', '2(x)', 'y', 'and'],
      ['$1 + 2 xy - 3 $ and $z$', '1+2xy−3', 'z', 'and'],
      // Algebra after a price word, before a hyphen or with a call.
      ['Price: $10 - 2x $ when $x=3$.', '10−2x', 'x=3', 'when'],
      ['In a $2 + k $-dimensional space, $k=1$.', '2+k', 'k=1', '-dimensional space,'],
      ['$1 + 2 sinh(x) $ and $z$', '1+2sinh(x)', 'z', 'and'],
      // Earlier symbols, groups inside the formula and seams of markup never
      // decide a later pairing.
      ['$1+2 $ _or_ $x$', '1+2', 'x', 'or'],
      ['(see $2(x+1)$ below) and $y$.', '2(x+1)', 'y', 'below) and'],
      ['**Step 1:** $2*(x+1)$ and $x=3$.', '2∗(x+1)', 'x=3', 'and'],
      ['Given $x_i$, compute $2+x_{i+1}$.', 'xi', '2+xi+1', ', compute'],
      ['Use $1+2 $ [see](/figure_1) $x_i$.', '1+2', 'xi', 'see'],
      ['The total is $10 - f(x) $ if $x=1$.', '10−f(x)', 'x=1', 'if'],
      ['$1 + 2 sinh^2(x) $ and $z$', '1+2sinh2(x)', 'z', 'and'],
      // A tag, an identifier, a URL, a compound word, a reference, a
      // footnote, a table label or plain prose between two formulas, and a
      // script or prime inside outer markup, never overturn a closed pair.
      ['$1+2 $ <b>or</b> $x$.', '1+2', 'x', 'or'],
      ['Set $1+2 $ as my_var and $x_i$.', '1+2', 'xi', 'as my_var and'],
      ['Use $1+2 $ see https://example.com/a_b for $x_i$.', '1+2', 'xi', 'for'],
      ['Use $1+2 $ and/or $x$.', '1+2', 'x', 'and/or'],
      ['Compare $1+2 $ with (2) and $x_i$.', '1+2', 'xi', 'with (2) and'],
      ['Compute $1+2 $ for x=1 and $3+4$ for x=2.', '1+2', '3+4', 'for x=1 and'],
      ['[eq-1]: /ref\n\nUse $1+2 $ [see][eq-1] and $x_i$.', '1+2', 'xi', 'see'],
      ['[^1]: Ref.\n\nUse $1+2 $[^1] and $x_i$.', '1+2', 'xi', 'and'],
      ['| A | B |\n|---|---|\n|$1+2 $|x=$x_i$|', '1+2', 'xi', 'x='],
      ['**Compute $2^*$ and $y$.**', '2∗', 'y', 'and'],
      ["'Use $5'$ and $x=1$.'", '5′', 'x=1', 'and'],
    ] as const)('hands a real closer in %s to the formal parser', async (source, first, second, between) => {
      const from = source.indexOf('$', source.indexOf('$') + 1) + 1;
      for (let i = from; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        expect(visible()[0], raw).toBe(first);
        await app.tick();
        expect(visible()[0], raw).toBe(first);
        if (raw.includes(between)) expect(host.textContent, raw).toContain(between);
      }
      expect(visible()).toEqual([first, second]);
      await render(source, { streaming: false });
      expect(visible()).toEqual([first, second]);
      expect(host.textContent).toContain(between);
    });

    // «tex» is a formula written $tex$ and ‹tex› one written \(tex\). A
    // closed formula keeps its glyphs and its own cell from its closer on,
    // whatever number, amount or explicit formula came before it and
    // whatever prose follows; the stopped stream agrees.
    const table = '| A | B |\n|---|---|\n';
    const wide = '| A | B | C |\n|---|---|---|\n';
    test.each([
      ['值为 «2\\text{元}»。', ['2元'], '值为', undefined],
      ['Use «2» loops and set «A[i][j] = 0».', ['2', 'A[i][j]=0'], 'loops and set', undefined],
      ['Pay $5 and «dp[i][j]» stays.', ['dp[i][j]'], 'Pay $5 and', undefined],
      ['Use «2 [x+1](x-1)» and «z».', ['2[x+1](x−1)', 'z'], 'and', undefined],
      ['Hire «2» workers at «rate» per hour.', ['2', 'rate'], 'workers at', undefined],
      ['Compute «2 + x sin (x) + y cos (x)» and «z».', ['2+xsin(x)+ycos(x)', 'z'], 'and', undefined],
      ['In «1» step, «\\ce{A ->[a][b] B}».', ['1', 'AabB'], 'step,', undefined],
      ['Step «2»: evaluate «{\x60}» and «z».', ['2', '‘', 'z'], 'evaluate', undefined],
      ["'Use «5''» and «x=1».'", ['5′′', 'x=1'], 'and', undefined],
      ['The value «2» is *even*.', ['2'], 'is even', undefined],
      ['Given «2» items, «x» is <em>positive</em>.', ['2', 'x'], 'is positive', undefined],
      ['Evaluate «2+3» 10 times.', ['2+3'], '10 times', undefined],
      ['Speed is «10» m/s today.', ['10'], 'm/s today', undefined],
      ['Pay $5 for «x+1» foo(bar).', ['x+1'], 'foo(bar)', undefined],
      ['Let ‹x=1›. Compare «2^n» with «a+b».', ['x=1', '2n', 'a+b'], 'Compare', undefined],
      ['Use ‹n=2› samples. Mix «2» mL of «\\ce{H2O}».', ['n=2', '2', 'H2O'], 'mL of', undefined],
      ['Recall ‹y=1›: «1+2 » _or_ «x».', ['y=1', '1+2', 'x'], 'or', undefined],
      ['Use ‹a+b› and «1+2 » [see](/figure_1) «x_i».', ['a+b', '1+2', 'xi'], 'see', undefined],
      ['Use «1+2 » **_or_** «x_i».', ['1+2', 'xi'], 'or', undefined],
      [table + '| «1» | «P(A | B)» |', ['1', 'P(A∣B)'], 'A', ['1', 'P(A∣B)']],
      [table + '| $5 | «P(A | B)» |', ['P(A∣B)'], '$5', ['', 'P(A∣B)']],
      [table + '| «2 P(A | B)» | «x_i» |', ['2P(A∣B)', 'xi'], 'A', ['2P(A∣B)', 'xi']],
      ['A | B\n---|---\n«1+2 » | «x»', ['1+2', 'x'], 'A', ['1+2', 'x']],
    ] as const)('keeps every closed formula and its cell in %s', async (dsl, formulas, prose, cells) => {
      let source = '';
      const closes: number[] = [];
      for (const part of dsl.split(/(«[^»]*»|‹[^›]*›)/)) {
        if (part.startsWith('«')) source += '$' + part.slice(1, -1) + '$';
        else if (part.startsWith('‹')) source += '\\(' + part.slice(1, -1) + '\\)';
        else source += part;
        if (/^[«‹]/.test(part)) closes.push(source.length);
      }
      const row = () => Array.from(host.querySelectorAll('tbody td'), (cell) => labels(cell).join(''));
      for (let i = closes[0]; i <= source.length; i++) {
        const raw = source.slice(0, i);
        const closed = closes.filter((at) => at <= i).length;
        await render(raw);
        for (const tick of [false, true]) {
          if (tick) await app.tick();
          expect(visible().slice(0, closed), raw).toEqual(formulas.slice(0, closed));
          expect(visible().length, raw).toBeLessThanOrEqual(closed + 1);
          expect(host.querySelector('.katex-error'), raw).toBeNull();
        }
      }
      expect(visible()).toEqual(formulas);
      expect(host.textContent).toContain(prose);
      if (cells) expect(row()).toEqual(cells);
      await render(source, { streaming: false });
      expect(visible()).toEqual(formulas);
      if (cells) expect(row()).toEqual(cells);
    });

    // The next opener may flip the formal parity of a line. Closed formulas
    // keep their glyphs and TeX from that opener on, a formula marked «⁺…»
    // previews once its text has arrived, an amount before a formula set
    // off by spaces stays literal, and each cell keeps its formulas, text
    // and TeX.
    const notes = (root: Element) =>
      Array.from(root.querySelectorAll('.katex-mathml annotation'), (node) =>
        node.textContent.replaceAll('\\vert{}', '|').trim()
      );
    test.each([
      ['We get «2^n» in 3 steps: «⁺x_1 + x_2 + x_3».', ['2n', 'x1+x2+x3'], 'in 3 steps:', undefined],
      [
        'Compare «2^n» with «⁺x_i» and 3 times «⁺y_i + \\frac{a+b}{c}».',
        ['2n', 'xi', 'yi+ca+b'],
        'and 3 times',
        undefined,
      ],
      ['At «5\\%» for 3 years, «⁺A=P(1+r)^3».', ['5%', 'A=P(1+r)3'], 'for 3 years,', undefined],
      ['We get «10 + x » in 3 steps: «⁺x_i».', ['10+x', 'xi'], 'in 3 steps:', undefined],
      ['It costs $5 if « xy » and «⁺x_i + y^2» are positive.', ['xy', 'xi+y2'], 'It costs $5 if', undefined],
      ['Price: $10 + tip « xy » per hour.', ['xy'], 'Price: $10 + tip', undefined],
      ['Bill: $10 + tip « xy » is small.', ['xy'], 'Bill: $10 + tip', undefined],
      ['The speed is «2 + x » m/s for the next 10 seconds.', ['2+x'], 'm/s for the next', undefined],
      ['Use «2 [\\sin x](x-1)» and «z».', ['2[sinx](x−1)', 'z'], 'and', undefined],
      ['Use «1» and «2 [x+1](0.5)».', ['1', '2[x+1](0.5)'], 'and', undefined],
      ['Use «1+2 » [a](b) «⁺x_i».', ['1+2', 'xi'], 'a', undefined],
      ['Step «2»: evaluate «\\text{\x60\x60}» and «⁺x_i».', ['2', '“', 'xi'], 'evaluate', undefined],
      ['A | B\n---|---\n«4» | «2 | 4»', ['4', '2∣4'], 'A', ['4', '2∣4']],
      [table + '| «4» | «2 | 4» |', ['4', '2∣4'], 'A', ['4', '2∣4']],
      [table + '| «2 | 6» | «x_i» |', ['2∣6', 'xi'], 'A', ['2∣6', 'xi']],
      [table + '| $5 | «\\langle x | y \\rangle» |', ['⟨x∣y⟩'], '$5', ['', '⟨x∣y⟩']],
      [table + '| $5 | «a | b» |', ['a∣b'], '$5', ['', 'a∣b']],
      // An absolute value keeps its bars, spaced or not, in its own cell.
      [table + '| «2 + | x - y |» | «x_i» |', ['2+∣x−y∣', 'xi'], 'A', ['2+∣x−y∣', 'xi']],
      [table + '| «1 + | x |» | «y» |', ['1+∣x∣', 'y'], 'A', ['1+∣x∣', 'y']],
      [table + '| $5 | « | x | » |', ['∣x∣'], '$5', ['', '∣x∣']],
      ['A | B\n---|---\n«4» | «2 + | x |»', ['4', '2+∣x∣'], 'A', ['4', '2+∣x∣']],
      // Algebra stays while the next formula, set off by spaces, arrives;
      // a charge after a stated price stays literal from the dollar after it.
      ['Compute «2 + xy » and « x_i + y^2 ».', ['2+xy', 'xi+y2'], 'and', undefined],
      ['Choose «1 + abc » and « xy ».', ['1+abc', 'xy'], 'and', undefined, 'next'],
      ['Price: $10 + tip « rate » per hour.', ['rate'], 'Price: $10 + tip', undefined, 'charge'],
      ['Bill: $10 + tip « rate », so «⁺x_i».', ['rate', 'xi'], 'Bill: $10 + tip', undefined, 'charge'],
      // Explicit formulas between single dollars, a $$ closer that arrives
      // one dollar at a time, and a backtick a closed formula holds.
      [
        'Compare «2^n» with ‹x_i› and 3 times «⁺y_i + \\frac{a+b}{c}».',
        ['2n', 'xi', 'yi+ca+b'],
        'and 3 times',
        undefined,
      ],
      ['Use «2» and ⟦⁺x_i⟧.', ['2', 'xi'], 'and', undefined],
      ['Step «2»: evaluate «\\text{\x60\x60}» and ‹⁺x_i + 1›.', ['2', '“', 'xi+1'], 'evaluate', undefined],
      ['Step «2»: evaluate «\\text{\x60\x60}».\nNext: «⁺x_i + 1».', ['2', '“', 'xi+1'], 'Next:', undefined],
      // Brackets of algebra are not a link.
      ['Use «2 [xy](x-1)» and «z».', ['2[xy](x−1)', 'z'], 'and', undefined],
      // The bars of an absolute value or a norm after a coefficient, a
      // command or another bar are the formula's own, in any cell.
      [table + '| «2|x|» | «⁺y_i» |', ['2∣x∣', 'yi'], 'A', ['2∣x∣', 'yi']],
      [table + '| «2 | x | » | «⁺y_i» |', ['2∣x∣', 'yi'], 'A', ['2∣x∣', 'yi']],
      ['A | B\n---|---\n«2\\cdot |x|» | «⁺y_i»', ['2⋅∣x∣', 'yi'], 'A', ['2⋅∣x∣', 'yi']],
      [table + '| $5 | «2|x|» |', ['2∣x∣'], '$5', ['', '2∣x∣']],
      [table + '| «2 + |1 - |x||» | «y» |', ['2+∣1−∣x∣∣', 'y'], 'A', ['2+∣1−∣x∣∣', 'y']],
      [table + '| «2||x||» | «y» |', ['2∣∣x∣∣', 'y'], 'A', ['2∣∣x∣∣', 'y']],
      [wide + '| «x_i» | «2|x|» | yes |', ['xi', '2∣x∣'], 'yes', ['xi', '2∣x∣', '']],
      [wide + '| «2\\left|x\\right|» | b | «⁺z_i» |', ['2∣x∣', 'zi'], 'b', ['2∣x∣', '', 'zi'], 'cell'],
      // The same bars are cells after a price when the row has the columns.
      [wide + '| $2 | x | «⁺y_i» |', ['yi'], '$2', ['', '', 'yi']],
      [wide + '| $5 | 3 | «⁺y_i» |', ['yi'], '$5', ['', '', 'yi']],
      // The bar of its cell closes a charge in its own words; the dollar of
      // the next cell pairs nothing across that bar.
      [table + '| Bill: «10 + tip » | see «⁺x_i» here |', ['10+tip', 'xi'], 'Bill:', ['10+tip', 'xi'], 'cell'],
      // An explicit formula typed after a price and the formula before it.
      ['Price: $10 + tip «x_i», so ⟦⁺y_i⟧.', ['xi', 'yi'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip «x_i», so ‹⁺y_i + \\frac{a+b}{c}›.', ['xi', 'yi+ca+b'], 'Price: $10 + tip', undefined],
      ['Bill: $10 + tip « rate », so ⟦⁺x_i⟧.', ['rate', 'xi'], 'Bill: $10 + tip', undefined, 'charge'],
      ['Price: $10 + tip ⟦⁺y_i⟧.', ['yi'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip ‹⁺y_i›.', ['yi'], 'Price: $10 + tip', undefined],
      ['Compare «2^n» with ‹x_i› [here](/doc_1), then ⟦⁺y_i⟧.', ['2n', 'xi', 'yi'], 'here', undefined],
      // Arithmetic after a stated price is a formula from its closer on.
      ['The total is «1 + 2xy » per order.', ['1+2xy'], 'per order', undefined],
      ['Price: «1+2 xy » for each.', ['1+2xy'], 'for each', undefined],
      ['Bill: «3 * 4 ».', ['3∗4'], 'Bill:', undefined],
      // The product stands between constants or first, or the arithmetic
      // divides or multiplies numbers: a formula from its closer on, while
      // the next formula is typed with any delimiter.
      ['The total is «1 + 2xy - 3 » when ‹⁺x=1, y=2›.', ['1+2xy−3', 'x=1,y=2'], 'when', undefined],
      ['The total is «1+xy+3 » when «⁺x=1».', ['1+xy+3', 'x=1'], 'when', undefined],
      ['The total is «2 xy + 1 » for each.', ['2xy+1'], 'for each', undefined],
      ['Bill: «12 / 4 ».', ['12/4'], 'Bill:', undefined],
      ['Bill: «3 × 4 ».', ['3×4'], 'Bill:', undefined],
      // Next to a bar an operand is the argument of a script, a letter of
      // any script or a sign: the bars stay the formula's own.
      [table + '| «2|x^*|» | «⁺y_i» |', ['2∣x∗∣', 'yi'], 'A', ['2∣x∗∣', 'yi']],
      [table + '| «2|f^+|» | «y» |', ['2∣f+∣', 'y'], 'A', ['2∣f+∣', 'y']],
      [table + '| $5 | «2||x^*||» |', ['2∣∣x∗∣∣'], '$5', ['', '2∣∣x∗∣∣']],
      [wide + '| «x_i» | «2|x_i^*|» | yes |', ['xi', '2∣xi∗∣'], 'yes', ['xi', '2∣xi∗∣', '']],
      [wide + '| «x_i» | «2|α + y|» | yes |', ['xi', '2∣α+y∣'], 'yes', ['xi', '2∣α+y∣', '']],
      [table + '| «2|α|» | «⁺y_i» |', ['2∣α∣', 'yi'], 'A', ['2∣α∣', 'yi']],
      // A table in a block quote splits at the same bars, and more text of
      // a cell after a charge leaves the cell's bar where it is.
      ['> | A | B | C |\n> |---|---|---|\n> | $5 | 3 | «⁺x_i» |', ['xi'], '$5', ['', '', 'xi']],
      [
        '> | A | B |\n> |---|---|\n> | Bill: «10 + tip » | see «⁺x_i» |',
        ['10+tip', 'xi'],
        'Bill:',
        ['10+tip', 'xi'],
        'cell',
      ],
      [table + '| Bill: «10 + tip » total | see «⁺x_i» here |', ['10+tip', 'xi'], 'total', ['10+tip', 'xi'], 'cell'],
      // Punctuation that touches an explicit opener after a price and a
      // formula: the formula stays and the explicit one previews through
      // half of its closer.
      ['Price: $10 + tip «x_i» (⟦⁺y_i⟧).', ['xi', 'yi'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip «x_i»:⟦⁺y_i⟧.', ['xi', 'yi'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip «x_i»，⟦⁺y_i⟧。', ['xi', 'yi'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip «x_i»（‹⁺y_i + \\frac{a+b}{c}›）.', ['xi', 'yi+ca+b'], 'Price: $10 + tip', undefined],
      ['Price: $10 + tip (⟦⁺y_i⟧).', ['yi'], 'Price: $10 + tip (', undefined],
      // A product with a space before its star only, alone and after a
      // formula; two such stars are not a span of emphasis.
      ['Solve «⁺2 *x + 3 = 7».', ['2∗x+3=7'], 'Solve', undefined],
      ['Solve «⁺2 *x + \\frac{a+b}{c+d} = 5».', ['2∗x+c+da+b=5'], 'Solve', undefined],
      ['Solve «⁺x^2 + 2 *xy* z + 3 = 5».', ['x2+2∗xy∗z+3=5'], 'Solve', undefined],
      ['Since «u^2», solve «⁺x^2 + 2 *xy* z + 3 = 5».', ['u2', 'x2+2∗xy∗z+3=5'], 'solve', undefined],
      ['Then «⁺y = a *x_i + b_j» holds.', ['y=a∗xi+bj'], 'holds', undefined],
      // Stars around factors after a number are products once the text
      // after them says so, and from the closer's first commit on.
      ['Solve «⁺2 *xy* z + 3 = 5».', ['2∗xy∗z+3=5'], 'Solve', undefined],
      ['Solve «⁺2 *xy* z + 3 = 5» when «⁺x=1».', ['2∗xy∗z+3=5', 'x=1'], 'when', undefined],
      ['Solve «⁺2 *x_i* y + 3 = 5» and [check](/doc) «⁺x_i».', ['2∗xi∗y+3=5', 'xi'], 'check', undefined],
      ['Mix «⁺5 *x_i* + 1» and «⁺y_i».', ['5∗xi∗+1', 'yi'], 'and', undefined],
      ['So «3 *pq* r» is it.', ['3∗pq∗r'], 'is it', undefined],
      ['化简 «⁺2 *ab* c + 1 = 7» 即可。', ['2∗ab∗c+1=7'], '即可', undefined],
      ['Take «⁺a = 2 *xy* z + 3» now.', ['a=2∗xy∗z+3'], 'now', undefined],
      // An equation of quantities previews before its closer in every
      // script, also where it touches the text before it.
      ['已知 «⁺1米=\\frac{1}{1000}千米»，所以 «⁺x=0.001»。', ['1米=10001千米', 'x=0.001'], '，所以', undefined],
      ['已知：«⁺1米=100厘米»。', ['1米=100厘米'], '已知：', undefined],
      ['已知«⁺1米=100厘米»，所以对。', ['1米=100厘米'], '，所以对', undefined],
      ['換算時 «⁺1公尺=100公分»。', ['1公尺=100公分'], '換算時', undefined],
      ['例えば «⁺1メートル=100センチメートル» です。', ['1メートル=100センチメートル'], 'です', undefined],
      ['길이는 «⁺1미터=100센티미터»입니다.', ['1미터=100센티미터'], '입니다', undefined],
      ['Given «⁺1m=100cm».', ['1m=100cm'], 'Given', undefined],
      ['Given «⁺1 m = 100 cm» exactly.', ['1m=100cm'], 'exactly', undefined],
      ['计算 «⁺1米 + \\frac{a}{b} = 2米»。', ['1米+ba=2米'], '计算', undefined],
      // The dollar sign after an amount and a no-break space is text; the
      // link and the formula after it are kept. After the same space a
      // dollar still opens a formula.
      [
        'Le prix est de 10,50\u00a0$ et le taux est [ici](/doc)\u00a0: «⁺r=0{,}05».',
        ['r=0,05'],
        'Le prix est de 10,50\u00a0$ et le taux est',
        undefined,
      ],
      [
        'Le prix est de 10,50\u202f$ plus 2\u202f$ de frais de port. Le total est «⁺C=12{,}50».',
        ['C=12,50'],
        'plus 2\u202f$ de frais de port.',
        undefined,
      ],
      ['Le prix est de 10,50\u00a0$. Le taux est «⁺r=0{,}05».', ['r=0,05'], '10,50\u00a0$. Le taux est', undefined],
      ['Le prix est de 10,50 $ été comme hiver, soit «⁺r=0{,}05».', ['r=0,05'], '10,50 $ été comme hiver', undefined],
      ['Exercice 2\u00a0« x_i=5 » et «⁺a=4».', ['xi=5', 'a=4'], 'et', undefined],
      ['On a «⁺x = 2\u202f» et «⁺a=4».', ['x=2', 'a=4'], 'et', undefined],
      // A pair set off by spaces after a number and a no-break space is a
      // formula from its closer's first commit on; the link and the formula
      // after it are the line's own. One word alone waits for the text
      // after its closer.
      [
        'Exercise 2 « cos(3) + sin(2x) = 1 » and [check](/doc) «⁺a=4».',
        ['cos(3)+sin(2x)=1', 'a=4'],
        'check',
        undefined,
      ],
      [
        'Exercise 2 « sin(2x) + cos(3) = 1 » and [check](/doc) «⁺a=4».',
        ['sin(2x)+cos(3)=1', 'a=4'],
        'check',
        undefined,
      ],
      ['Exercice 2\u00a0« xy - z » puis [vérifiez](/doc) «⁺a=4».', ['xy−z', 'a=4'], 'puis', undefined],
      ['Exercice 2\u202f« AB / CD » puis [vérifiez](/doc) «⁺a=4».', ['AB/CD', 'a=4'], 'puis', undefined],
      ['练习 2\u00a0« xy × z » et «⁺a=4».', ['xy×z', 'a=4'], 'et', undefined],
      ['Exercice 2\u00a0« xy - 1 » et «⁺a=4».', ['xy−1', 'a=4'], 'et', undefined],
      ['Soit 2\u00a0« xy » et «⁺a=4».', ['xy', 'a=4'], 'et', undefined, 'next'],
      ['Exercice 2\u202f« sin(x) » puis [vérifiez](/doc) «⁺a=4».', ['sin(x)', 'a=4'], 'puis', undefined, 'next'],
      // A formula that starts with a number stays when a trailing amount
      // arrives after it, in prose and in a cell.
      ['Pour «⁺5 + x» articles, le prix est de 10\u00a0$.', ['5+x'], 'articles, le prix est de 10\u00a0$.', undefined],
      ['Pour «⁺5 + x» articles, le prix est de 10 $.', ['5+x'], 'articles, le prix est de 10 $.', undefined],
      [
        'Le calcul est «⁺8.29 \\times 4» et le total est de 33,16\u202f$.',
        ['8.29×4'],
        'et le total est de 33,16\u202f$.',
        undefined,
      ],
      [wide + '| Livre | «⁺5 + x» | 12,07\u00a0$ |', ['5+x'], 'Livre', ['', '5+x', '']],
      [wide + '| Livre | 10,50\u00a0$ | «⁺p=12» |', ['p=12'], 'Livre', ['', '', 'p=12']],
      [wide + '| Livre | 10,50 $ | «⁺p=12» |', ['p=12'], 'Livre', ['', '', 'p=12']],
      [wide + '| Livre | «⁺x = 2\u00a0» | «⁺a=4» |', ['x=2', 'a=4'], 'Livre', ['', 'x=2', 'a=4']],
      // Stars around factors before a factor in parentheses, or before an
      // equation with no factor after them.
      ['Solve «⁺2 *xy* (z + 3) = 5» and [check](/doc) «⁺y_i».', ['2∗xy∗(z+3)=5', 'yi'], 'check', undefined],
      ['Solve «⁺2 *xy* (a+b)(c+d) = 5».', ['2∗xy∗(a+b)(c+d)=5'], 'Solve', undefined],
      ['Solve «⁺2 *xy* + 3 = 5».', ['2∗xy∗+3=5'], 'Solve', undefined],
      ['Solve «⁺2 *xy* = 10».', ['2∗xy∗=10'], 'Solve', undefined],
      // A sum of quantities set equal to one, also at the end of the stream.
      ['已知：«⁺1米 + 2米 = 3米»', ['1米+2米=3米'], '已知：', undefined],
      ['计算 «⁺1米 + 2米 = 3米»。', ['1米+2米=3米'], '计算', undefined],
      ['Given «⁺1 m + 2 m = 3 m» exactly.', ['1m+2m=3m'], 'exactly', undefined],
      // A number with a unit in Han text, alone or mixed with kana or
      // hangul, is a formula from its closer on, and the next one previews.
      ['边长为 «10米» 的正方形，面积为 «⁺S=10^2=100» 平方米。', ['10米', 'S=102=100'], '的正方形，面积为', undefined],
      ['小明有 «10个» 苹果，吃掉 «x» 个，还剩 «10-x» 个。', ['10个', 'x', '10−x'], '苹果，吃掉', undefined],
      ['若 «10米=1000厘米»，则 «1米=100厘米»。', ['10米=1000厘米', '1米=100厘米'], '，则', undefined],
      ['元金が «100円» で、年利率は «⁺r=0.05» です。', ['100円', 'r=0.05'], 'で、年利率は', undefined],
      [
        '한 변의 길이가 «10米»인 정사각형의 넓이는 «⁺S=10^2=100»입니다.',
        ['10米', 'S=102=100'],
        '인 정사각형의 넓이는',
        undefined,
      ],
      // A charge in Han text before a spaced dollar waits as text until the
      // next formula closes: the prose between them is never a formula.
      ['总价为 «10 + 运费 »，而公式 «⁺x_i^2 = 4» 成立。', ['10+运费', 'xi2=4'], '，而公式', undefined, 'second'],
      // Two bars that read both ways, each with its own role, in a middle
      // cell and after a price.
      [wide + '| «x_i» | «2|a \\cdot |x^*||» | yes |', ['xi', '2∣a⋅∣x∗∣∣'], 'yes', ['xi', '2∣a⋅∣x∗∣∣', '']],
      [
        wide + '| «x_i» | «2|\\alpha| + |a \\cdot |b||» | yes |',
        ['xi', '2∣α∣+∣a⋅∣b∣∣'],
        'yes',
        ['xi', '2∣α∣+∣a⋅∣b∣∣', ''],
      ],
      [wide + '| «x_i» | «2|a \\times |\\alpha||» | yes |', ['xi', '2∣a×∣α∣∣'], 'yes', ['xi', '2∣a×∣α∣∣', '']],
      [table + '| $5 | «|a \\cdot |x^*||» |', ['∣a⋅∣x∗∣∣'], '$5', ['', '∣a⋅∣x∗∣∣']],
    ] as const)(
      'keeps a re-paired line in %s',
      async (dsl, formulas, prose, cells, wait?: 'next' | 'charge' | 'cell' | 'second') => {
        let source = '';
        const opens: number[] = [];
        const closes: number[] = [];
        const widths: number[] = [];
        const previews = new Set<number>();
        const tex: string[] = [];
        // The body cells of the row as the DSL writes them, never as the page
        // shows them: every bar outside a «formula» ends a cell. Each has its
        // formulas, the text around them and the frame at which its closing
        // bar has arrived. The targets of the prose's own links likewise.
        const plan: { formulas: number[]; text: string; end: number }[] = [];
        const targets: { href: string; end: number }[] = [];
        let cellNow: (typeof plan)[number] | undefined;
        let line = '';
        let rows = 0;
        const begin = () => (cellNow ??= plan[plan.push({ formulas: [], text: '', end: Infinity }) - 1]);
        const end = (at: number) => {
          if (cellNow) cellNow.end = at;
          cellNow = undefined;
        };
        for (const part of dsl.split(/(«[^»]*»|‹[^›]*›|⟦[^⟧]*⟧)/)) {
          const open = { '«': '$', '‹': '\\(', '⟦': '$$' }[part[0]];
          if (open) {
            const preview = part[1] === '⁺';
            const body = part.slice(preview ? 2 : 1, -1);
            tex.push(body.trim());
            opens.push(source.length);
            source += open + body + { $: '$', '\\(': '\\)', $$: '$$' }[open];
            if (preview) previews.add(closes.length);
            if (rows >= 2) begin().formulas.push(closes.length);
            closes.push(source.length);
            widths.push(open.length);
            line += '§';
            continue;
          }
          for (const link of part.matchAll(/\]\(([^)\s]*)\)/g))
            targets.push({ href: link[1], end: source.length + link.index + link[0].length });
          for (const c of part) {
            source += c;
            // The marker of a block quote before a row is not the row's text.
            if (!line && (c === '>' || c === ' ')) continue;
            if (c === '\n') {
              rows = /\S/.test(line) && (rows > 0 || line.includes('|')) ? rows + 1 : 0;
              end(source.length - 1);
              line = '';
              continue;
            }
            if (c === '|' && rows >= 2) {
              // The bar that opens a row with outer bars starts its first cell.
              if (/\S/.test(line)) begin();
              end(source.length);
            } else if (rows >= 2) {
              if (/\S/.test(c)) begin();
              if (cellNow) cellNow.text += c;
            }
            line += c;
          }
        }
        end(source.length);
        const links = dsl.replace(/«[^»]*»|‹[^›]*›|⟦[^⟧]*⟧/g, '').split('](').length - 1;
        // Each formula's own cell: one formula to a cell.
        const homes = cells?.flatMap((glyphs, cell) => (glyphs ? [cell] : []));
        const row = () => Array.from(host.querySelectorAll('tbody td'), (cell) => labels(cell).join(''));
        const words = () =>
          Array.from(host.querySelectorAll('tbody td'), (cell) => {
            const copy = cell.cloneNode(true) as Element;
            for (const math of copy.querySelectorAll('.katex')) math.remove();
            return copy.textContent.trim();
          });
        const from =
          wait === 'charge'
            ? source.indexOf('$', source.indexOf('$') + 1) + 1
            : wait === 'next'
              ? opens[1] + 1
              : wait === 'cell'
                ? source.indexOf('|', closes[0]) + 1
                : wait === 'second'
                  ? closes[1]
                  : closes[0];
        const cellsNow = () => Array.from(host.querySelectorAll('tbody td'));
        if (cells) expect(plan.length, dsl).toBe(cells.length);
        // From the line's start: the page holds only closed formulas (a
        // preview has no TeX), each in its own cell, and no link that the
        // finished line does not have. From `from` on every closed formula is
        // there.
        for (let i = 1; i <= source.length; i++) {
          const raw = source.slice(0, i);
          const closed = closes.filter((at) => at <= i).length;
          await render(raw);
          for (const tick of [false, true]) {
            if (tick) await app.tick();
            const held = notes(host);
            expect(held, raw).toEqual(tex.slice(0, held.length));
            expect(held.length, raw).toBeLessThanOrEqual(closed);
            // Markdown may read brackets of a formula still open as a link
            // (Use $2 [xy](x-1)); once it closes, only the prose's own remain.
            if (!opens.some((at, k) => at < i && i < closes[k] && tex[k].includes('](')))
              expect(host.querySelectorAll('a').length, raw).toBeLessThanOrEqual(links);
            // Every link of the prose that has all arrived points where the
            // source says, in order.
            const hrefs = Array.from(host.querySelectorAll('a'), (a) => a.getAttribute('href'));
            const arrived = targets.filter((target) => target.end <= i).map((target) => target.href);
            expect(hrefs.slice(0, arrived.length), raw).toEqual(arrived);
            if (homes) {
              const now = row();
              for (const [k, cell] of homes.entries())
                if (k < closed && (i >= from || held.length > k)) expect(now[cell], raw).toBe(cells![cell]);
              for (const [cell, glyphs] of cells!.entries()) if (!glyphs) expect(now[cell] ?? '', raw).toBe('');
              // A cell whose closing bar has arrived holds its own glyphs, TeX
              // and text at every frame, whichever formula is being typed; and
              // no cell shows a formula, closed or previewed, that has not
              // opened in it.
              const text = words();
              for (const [c, cell] of plan.entries()) {
                const element = cellsNow()[c];
                if (cell.end <= i)
                  expect([now[c], notes(element), text[c].replace(/\s+/g, ' ')], raw).toEqual([
                    cells![c],
                    cell.formulas.map((k) => tex[k]),
                    cell.text.trim().replace(/\s+/g, ' '),
                  ]);
                if (element)
                  expect(element.querySelectorAll('.katex-html').length, raw).toBeLessThanOrEqual(
                    cell.formulas.filter((k) => opens[k] < i).length
                  );
              }
            }
            expect(host.querySelector('.katex-error'), raw).toBeNull();
            // A first formula marked for preview is checked while it is typed.
            if (i < from && !(closed === 0 && previews.has(0))) continue;
            expect(visible().slice(0, closed), raw).toEqual(formulas.slice(0, closed));
            expect(held, raw).toEqual(tex.slice(0, closed));
            expect(visible().length, raw).toBeLessThanOrEqual(closed + 1);
            // A formula marked for preview shows all of its text while its
            // closer arrives, half of an explicit closer included, in the cell
            // it belongs to.
            if (tick && previews.has(closed) && i >= closes[closed] - widths[closed] && i < closes[closed]) {
              expect(visible(), raw).toEqual(formulas.slice(0, closed + 1));
              const home = plan.findIndex((cell) => cell.formulas.includes(closed));
              if (home >= 0) expect(labels(cellsNow()[home]).at(-1), raw).toBe(formulas[closed]);
            }
          }
        }
        expect(visible()).toEqual(formulas);
        expect(notes(host)).toEqual(tex);
        expect(host.textContent).toContain(prose);
        if (cells) expect(row()).toEqual(cells);
        const text = cells && words();
        await render(source, { streaming: false });
        expect(visible()).toEqual(formulas);
        if (cells) expect([row(), words()]).toEqual([cells, text]);
      }
    );

    test('keeps a spaced absolute value and a link in their own cells', async () => {
      const equation = table + '| Exercice 2\u00a0$ | x | = 2 $';
      const row = equation + ' | [Aide](/doc) |';
      for (const [content, streaming] of [
        [equation, true],
        [row, true],
        [row, false],
      ] as const) {
        await render(content, { streaming });
        const cells = host.querySelectorAll('tbody td');
        expect(cells).toHaveLength(2);
        expect(labels(cells[0])).toEqual(['∣x∣=2']);
        expect(notes(cells[0])).toEqual(['| x | = 2']);
        if (content === row) expect(cells[1].querySelector('a')?.getAttribute('href')).toBe('/doc');
      }
    });

    test.each([
      ['$x$ $ | x | \\le 2 $', ['x', '∣x∣≤2'], ['x', '| x | \\le 2']],
      ['2 $ | x | + 1 $', ['∣x∣+1'], ['| x | + 1']],
      ['$x$ $ | x | + | y | $', ['x', '∣x∣+∣y∣'], ['x', '| x | + | y |']],
    ] as const)('keeps %s in the first cell as the link arrives', async (pair, glyphs, tex) => {
      const start = table + '| ' + pair;
      const link = start + ' | [A](/doc)';
      const row = link + ' |';
      for (const [content, streaming] of [
        [start, true],
        [link, true],
        [row, true],
        [row + '\n', true],
        [row + '\n', false],
      ] as const) {
        await render(content, { streaming });
        const cells = host.querySelectorAll('tbody td');
        expect(cells).toHaveLength(2);
        expect(labels(cells[0])).toEqual(glyphs);
        expect(notes(cells[0])).toEqual(tex);
        if (content !== start) {
          const a = cells[1].querySelector('a');
          expect([a?.textContent, a?.getAttribute('href')]).toEqual(['A', '/doc']);
        }
      }
    });

    test.each([
      ['0 | 2 $ | x | + 1 $', 1, ['∣x∣+1']],
      ['1 | $x$ $ | x | +1 $', 1, ['x', '∣x∣+1']],
      ['2 $ | x | + 1 $', 0, ['∣x∣+1']],
    ] as const)('fits %s and its link in a three-column row', async (pair, col, glyphs) => {
      const start = '| A | B | C |\n|---|---|---|\n| ' + pair;
      const link = start + ' | [A](/doc)';
      const row = link + (col ? ' |' : ' | tail |');
      await render(start);
      for (const [content, streaming] of [
        [link, true],
        [row, true],
        [row + '\n', true],
        [row, false],
      ] as const) {
        await render(content, { streaming });
        const cells = host.querySelectorAll('tbody td');
        expect(cells).toHaveLength(3);
        expect(labels(cells[col])).toEqual(glyphs);
        const a = cells[col + 1].querySelector('a');
        expect([a?.textContent, a?.getAttribute('href')]).toEqual(['A', '/doc']);
        if (!col && content !== link) expect(cells[2].textContent).toBe('tail');
      }
    });

    test.each([
      [['10 $', 'A', '- 2 $'], '2 ', ' | [A](/doc)'],
      [['10 $', 'A', '-2 $'], '', ''],
      [['10 $', 'A', '- 2 $'], '', ''],
      [['0'], '', ''],
    ] as const)('keeps open bars in their own cell after %j', async (before, lead, link) => {
      const col = before.length;
      const width = col + (link ? 2 : 1);
      const start = '|' + ' A |'.repeat(width) + '\n|' + '---|'.repeat(width) + '\n| ' + before.join(' | ');
      const closed = start + ' | ' + lead + '$ | x | + 1 $';
      const row = closed + link + ' |';
      const tail = start + ' | ';
      const check = (raw: string) => {
        const cells = Array.from(host.querySelectorAll('tbody td'));
        expect(
          cells.slice(0, col).map((cell) => cell.textContent.trim()),
          raw
        ).toEqual(before);
        expect(cells.slice(0, col).flatMap(labels), raw).toEqual([]);
        expect(notes(host), raw).toEqual(raw.length < closed.length ? [] : ['| x | + 1']);
        if (raw.length < closed.length) {
          expect(host.textContent, raw).not.toContain('\\vert{}');
          if (raw.endsWith('+') || raw.length === closed.length - 1)
            expect(cells[col].textContent.trim(), raw).toBe(raw.slice(tail.length).trim());
        } else expect(labels(cells[col]), raw).toEqual(['∣x∣+1']);
        if (link && raw.length >= closed.length + link.length)
          expect(cells[col + 1].querySelector('a')?.getAttribute('href'), raw).toBe('/doc');
      };
      for (let i = start.length; i <= row.length + 1; i++) {
        const raw = (row + '\n').slice(0, i);
        await render(raw);
        check(raw);
        await app.tick();
        check(raw);
      }
      await render(row + '\n', { streaming: false });
      check(row + '\n');
      await app.unmount();
      host.replaceChildren();
      app = create(host);
      await render(row, { streaming: false });
      check(row);
    });

    test.each(['B', '数据'])('keeps the trailing cell %s after a formula and an amount', async (label) => {
      const start = '| A | B | C | D |\n|---|---|---|---|\n| 2 $ | x | + 1 $ | 10 $ | ';
      const row = start + label + ' |';
      const check = (text: string) => {
        const cells = Array.from(host.querySelectorAll('tbody tr:first-child td'));
        expect(notes(host)).toEqual(['| x | + 1']);
        expect(labels(cells[0])).toEqual(['∣x∣+1']);
        expect(cells.slice(1).map((cell) => cell.textContent.trim())).toEqual(['10 $', text, '']);
      };
      for (let i = 1; i <= label.length; i++) {
        await render(start + label.slice(0, i));
        check(label.slice(0, i));
      }
      for (const raw of [row, row + '\n', row + '\n| a | b | c | d |']) {
        await render(raw);
        check(label);
        await app.tick();
        check(label);
      }
      await render(row, { streaming: false });
      check(label);
      await app.unmount();
      host.replaceChildren();
      app = create(host);
      await render(row, { streaming: false });
      check(label);
    });

    // A table row reads the same whether the stream froze its header or not.
    const pre = 'See $u^2$. ' + 'These are the possible outcomes. '.repeat(16).trimEnd() + '\n\n';
    test.each([
      ['A | B\n---|---\n$1+2 $ | 3', ['u2', '1+2'], ['1+2', '']],
      ['A | B\n---|---\n$4$ | $2 | 4$', ['u2', '4', '2∣4'], ['4', '2∣4']],
      ['| A | B |\n|---|---|\n| $1+2 $ | 3 |', ['u2', '1+2'], ['1+2', '']],
      ['A | B\n---|---\n$2 + | x - y |$ | $x_i$', ['u2', '2+∣x−y∣', 'xi'], ['2+∣x−y∣', 'xi']],
      ['| A | B |\n|---|---|\n| $5 | $ | x | $ |', ['u2', '∣x∣'], ['', '∣x∣']],
      ['A | B\n---|---\n$2|x|$ | $y_i$', ['u2', '2∣x∣', 'yi'], ['2∣x∣', 'yi']],
      ['| A | B | C |\n|---|---|---|\n| $x_i$ | $2|x|$ | $z_i$ |', ['u2', 'xi', '2∣x∣', 'zi'], ['xi', '2∣x∣', 'zi']],
      ['| A | B | C |\n|---|---|---|\n| $2 | x | $y_i$ |', ['u2', 'yi'], ['', '', 'yi']],
      ['| A | B |\n|---|---|\n| $2|x^*|$ | $y_i$ |', ['u2', '2∣x∗∣', 'yi'], ['2∣x∗∣', 'yi']],
      ['> | A | B | C |\n> |---|---|---|\n> | $x_i$ | $2|α|$ | yes |', ['u2', 'xi', '2∣α∣'], ['xi', '2∣α∣', '']],
      ['> | A | B | C |\n> |---|---|---|\n> | $5 | 3 | $x_i$ |', ['u2', 'xi'], ['', '', 'xi']],
      [
        '| A | B | C |\n|---|---|---|\n| $x_i$ | $2|a \\cdot |x^*||$ | yes |',
        ['u2', 'xi', '2∣a⋅∣x∗∣∣'],
        ['xi', '2∣a⋅∣x∗∣∣', ''],
      ],
      ['> | A | B |\n> |---|---|\n> | $5 | $|a \\cdot |x^*||$ |', ['u2', '∣a⋅∣x∗∣∣'], ['', '∣a⋅∣x∗∣∣']],
    ] as const)('reads a table after a frozen header: %s', async (table, formulas, cells) => {
      const source = pre + table;
      const delimiter = source.indexOf('\n', source.indexOf('---')) + 1;
      const row = () => Array.from(host.querySelectorAll('tbody td'), (cell) => labels(cell).join(''));
      for (const cut of [pre.length - 2, pre.length, delimiter, source.length]) {
        await app.unmount();
        host.replaceChildren();
        app = create(host);
        await render(source.slice(0, cut));
        await app.tick();
        for (let i = Math.max(cut, delimiter); i <= source.length; i++) await render(source.slice(0, i));
        await app.tick();
        expect([visible(), row()], `cut ${cut}`).toEqual([formulas, cells]);
      }
    });

    test.each([
      ['Price: $10 + shipping $x_i$', 'Price: $10 + shipping', ['xi']],
      ['USD $1 + fees $x$', 'USD $1 + fees', ['x']],
      ['Price: $10 + shipping $x_i$ and $a+b$', 'Price: $10 + shipping', ['xi', 'a+b']],
      // A settled price before a formula that starts with a space or a sign.
      ['Total $5 + 5% tax. Use $ x_i $ and $a+b$ here.', 'Total $5 + 5% tax. Use', ['xi', 'a+b']],
      ['USD $10 + S&H $x_i$', 'USD $10 + S&H', ['xi']],
      ['USD $10 - discount $-x$', 'USD $10 - discount', ['−x']],
      // A charge decided by a note, a dash or a word after its count.
      ['We paid $20 (tax) and $y$.', 'We paid $20 (tax) and', ['y']],
      ['Price: $10 + 2 fee - discount $x_i$', 'Price: $10 + 2 fee - discount', ['xi']],
      ['Order: $30 + shipping (2-day) and $t = 2$.', 'Order: $30 + shipping (2-day) and', ['t=2']],
      ['Price: $10 + shipping — $x_i$ and $a+b$.', 'Price: $10 + shipping —', ['xi', 'a+b']],
      ['Cost: $10 + a fee $x$ per item.', 'Cost: $10 + a fee', ['x']],
      ['Price: $10 + (2-day) $x_i$', 'Price: $10 + (2-day)', ['xi']],
      // A comparison, a bar or brackets in the formula after a charge.
      ['Price: $10 + tip $x<y$ holds.', 'Price: $10 + tip', ['x<y']],
      ['USD $10 + fees $i<n$ and $z$.', 'USD $10 + fees', ['i<n', 'z']],
      ['Price: $10 + shipping $P(A | B)$ and $a+b$.', 'Price: $10 + shipping', ['P(A∣B)', 'a+b']],
      ['A $10 + (fee) $\\{x | x > 0\\}$', 'A $10 + (fee)', ['{x∣x>0}']],
      ['Price: $10 + shipping $x[x+1](x-1)$ and $a+b$.', 'Price: $10 + shipping', ['x[x+1](x−1)', 'a+b']],
    ] as const)('keeps a stated price out of the next formula in %s', async (source, charge, formulas) => {
      for (let i = charge.length; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        expect(
          visible().filter((label) => /^\d/.test(label)),
          raw
        ).toEqual([]);
        await app.tick();
        expect(
          visible().filter((label) => /^\d/.test(label)),
          raw
        ).toEqual([]);
        expect(host.textContent, raw).toContain(charge);
      }
      expect(visible()).toEqual(formulas);
      await render(source, { streaming: false });
      expect(visible()).toEqual(formulas);
      expect(host.textContent).toContain(charge);
    });

    // A charge in its own words after a stated price stays literal in every
    // frame, and a clause between it and the next dollar is never a formula.
    test.each([
      'Price: $10 + tip $ and more.',
      'Bill: $10 + fees $ for each.',
      // Arithmetic that goes on into a clause between two prices.
      'Pay $3 * 4, then $2 more.',
    ])('keeps the charge of %s literal while it streams', async (source) => {
      for (let i = 1; i <= source.length; i++) {
        await render(source.slice(0, i));
        expect(visible(), source.slice(0, i)).toEqual([]);
        await app.tick();
        expect(visible(), source.slice(0, i)).toEqual([]);
        expect(host.textContent, source.slice(0, i)).toContain(source.slice(0, i).trimEnd());
      }
    });
    // An unfinished equation or a word between two amounts leaves both
    // literal on the second dollar, and emphasis after an amount is Markdown.
    test.each([
      ['Cost is $3 * 4 = $12, and $k = 4$.', ['k=4']],
      ['Bill: $3 * 4 for $x_i$ and $$y_i$$.', ['xi', 'yi']],
    ] as const)('shows no formula on the second dollar of %s', async (source, formulas) => {
      const pause = source.indexOf('$', source.indexOf('$') + 1) + 1;
      expect(await settled(source.slice(0, pause))).toEqual([]);
      expect(host.textContent).toContain(source.slice(0, pause));
      await render(source.slice(0, pause));
      expect(await settled(source.slice(0, pause))).toEqual([]);
      for (let i = pause + 1; i <= source.length; i++) await render(source.slice(0, i));
      expect(await settled(source)).toEqual(formulas);
      expect(host.textContent).toContain(source.slice(0, pause - 1));
    });
    test.each([
      ['Shipping is $4.99 *only* in the US; then $x_i$.', 'only', 'Shipping is $4.99 only in the US'],
      ['It is $5 _only_ now; then $x_i$.', 'only', 'It is $5 only now'],
      ['It costs $5 *off* = a deal; then $x_i$.', 'off', 'It costs $5 off = a deal'],
      ['It costs $5 *or* more to ship; then $x_i$.', 'or', 'It costs $5 or more to ship'],
      ['Pay $10 *now* - 5 days left; then $x_i$.', 'now', 'Pay $10 now - 5 days left'],
      ['Pay $5 *or* (more) = fine; then $x_i$.', 'or', 'Pay $5 or (more) = fine'],
      ['It costs $5 *or* = a deal; then $x_i$.', 'or', 'It costs $5 or = a deal'],
    ])('keeps emphasis after an amount out of a formula in %s', async (source, word, text) => {
      const end = source.indexOf('; then');
      for (let i = 1; i <= end; i++) {
        await render(source.slice(0, i));
        expect(visible(), source.slice(0, i)).toEqual([]);
        await app.tick();
        expect(visible(), source.slice(0, i)).toEqual([]);
      }
      expect(host.querySelector('em')?.textContent).toBe(word);
      for (let i = end + 1; i <= source.length; i++) await render(source.slice(0, i));
      expect(await settled(source)).toEqual(['xi']);
      expect(host.textContent).toContain(text);
    });
    // A product written with a space before its star only: each part shows as
    // it arrives, nothing shown is taken back before the closer and its stars
    // never become emphasis, through a pause, a rewind and the same frame
    // sent again.
    test.each([
      [
        'Solve $2 *x + \\frac{a+b}{c+d} = 5$.',
        [
          ['\\frac{a', '2∗x+a'],
          ['\\frac{a+b', '2∗x+a+b'],
          ['{c', '2∗x+ca+b'],
          ['{c+d', '2∗x+c+da+b'],
          ['= 5', '2∗x+c+da+b=5'],
          ['= 5$', '2∗x+c+da+b=5'],
        ],
      ],
      [
        'Solve $x^2 + 2 *xy* z + 3 = 5$.',
        [
          ['2 *xy', 'x2+2∗xy'],
          ['*xy*', 'x2+2∗xy∗'],
          ['* z', 'x2+2∗xy∗z'],
          ['= 5', 'x2+2∗xy∗z+3=5'],
          ['= 5$', 'x2+2∗xy∗z+3=5'],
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
        'Solve $2 *xy* z + 3 = 5$.',
        [
          ['z + 3', '2∗xy∗z+3'],
          ['3 =', '2∗xy∗z+3='],
          ['= 5', '2∗xy∗z+3=5'],
          ['= 5$', '2∗xy∗z+3=5'],
          ['= 5$.', '2∗xy∗z+3=5'],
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
        '已知 $1米=\\frac{1}{1000}千米$。',
        [
          ['=\\frac{1', '1米=1'],
          ['{1000', '1米=10001'],
          ['千米', '1米=10001千米'],
          ['千米$', '1米=10001千米'],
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
    ] as const)('shows the parts of %s as they arrive', async (source, frames) => {
      const end = (text: string) => source.indexOf(text) + text.length;
      const first = end(frames[0][0]);
      for (let i = 1; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        await app.tick();
        const key = frames.find(([upto]) => end(upto) === i);
        if (key) expect(visible(), raw).toEqual([key[1]]);
        if (i >= first) expect([visible().length, host.querySelector('em')], raw).toEqual([1, null]);
        expect(host.querySelector('.katex-error'), raw).toBeNull();
      }
      // Back to a frame in the middle, held there and sent again.
      const [upto, glyphs] = frames[1];
      const middle = source.slice(0, end(upto));
      expect(await settled(middle)).toEqual([glyphs]);
      await render(middle);
      expect(await settled(middle)).toEqual([glyphs]);
      expect(host.querySelector('em')).toBeNull();
      for (let i = middle.length + 1; i <= source.length; i++) await render(source.slice(0, i));
      const whole = frames.at(-1)![1];
      expect(await settled(source)).toEqual([whole]);
      expect(notes(host).length).toBe(1);
      await render(source, { streaming: false });
      expect(visible()).toEqual([whole]);
    });
    // Two prices in a sentence of each language stay text on every dollar,
    // with or without spaces around the dollars; the formula after them
    // previews and closes.
    test.each([
      ['价格为 $10，运费为 $5，总费用为 $C=10+5$。', ['C=10+5']],
      ['价格为$10，运费为$5，总费用为$C=10+5$。', ['C=10+5']],
      ['满$100减$20，再满$200减$50，记 $x_i$。', ['xi']],
      ['価格は$10で、送料は$5です。合計は$C=10+5$です。', ['C=10+5']],
      ['가격은 $10.50이고 배송비는 $2입니다. 합계는 $C=12.5$입니다.', ['C=12.5']],
      ['El precio es de $10 más $2 de envío, así que $C=12$.', ['C=12']],
      ['Der Preis beträgt $10 zuzüglich $2 Versand, also $C=12$.', ['C=12']],
      ['Coût : $5 à l’unité, soit $t=5n$.', ['t=5n']],
      ['Pretium est $10 sine vectūrā et $2 pro vectūrā, ergo $C=12$.', ['C=12']],
      ['Le prix est de 10,50\u00a0$ plus 2\u00a0$ de frais de port. Le total est $C=12{,}50$.', ['C=12,50']],
      ['Le prix est de 10,50\u202f$ et le taux est $r=0{,}05$.', ['r=0,05']],
    ] as const)('keeps the prices of %s literal', async (source, formulas) => {
      const open = source.lastIndexOf('$', source.lastIndexOf('$') - 1);
      for (let i = 1; i <= source.length; i++) {
        const raw = source.slice(0, i);
        for (const step of ['commit', 'tick']) {
          if (step === 'commit') await render(raw);
          else await app.tick();
          const shown = visible();
          expect(i <= open ? shown : shown.filter((label) => !formulas[0].startsWith(label)), raw + ' ' + step).toEqual(
            []
          );
          expect(host.querySelector('.katex-error'), raw).toBeNull();
          expect(host.textContent.replace(/\s+/g, ''), raw).toContain(
            source.slice(0, Math.min(i, open)).replace(/\s+/g, '')
          );
        }
      }
      expect(visible()).toEqual(formulas);
      await render(source, { streaming: false });
      expect(visible()).toEqual(formulas);
    });
    test.each(['\u00a0', '\u202f'])('keeps paired unit prices with %j once the second unit starts', async (gap) => {
      const pair = '10' + gap + '$ CAD / 8' + gap + '$';
      const price = pair + ' USD.';
      const source = price + ' $a=4$.';
      const check = (raw: string) => {
        const fraction = raw === pair || raw === pair + ' ';
        const closed = raw.includes('$a=4$');
        expect(notes(host), raw).toEqual(fraction ? ['CAD / 8'] : closed ? ['a=4'] : []);
        expect(host.querySelector('.katex-error'), raw).toBeNull();
        if (raw.length > pair.length + 1) expect(host.textContent, raw).toContain(raw.slice(0, price.length));
      };
      for (let i = 1; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        check(raw);
        await app.tick();
        check(raw);
      }
      await render(source, { streaming: false });
      check(source);
      await app.unmount();
      host.replaceChildren();
      app = create(host);
      await render(source, { streaming: false });
      check(source);
    });

    // What the author wrote, read off the page at the end of the stream,
    // once the stream has stopped and on a page that never streamed: the
    // TeX of each formula, the text of each cell, emphasis and links. No
    // frame holds a formula the line does not have. The last frame of a
    // stream says nothing about the page after it.
    const prices = '| Article | HT | TTC |\n|---|---|---|\n| Livre | ';
    test.each(
      (
        [
          ['Exercice 2~$ xy - z $ puis [vérifiez](/doc) $a=4$.', ['xy - z', 'a=4'], { hrefs: ['/doc'] }],
          ['Soit 2~$ xy $ et $a=4$.', ['xy', 'a=4'], {}],
          ['Pour $5 + x$ articles, le prix est de 10~$.', ['5 + x'], {}, 'a'],
          ['Le calcul est $8.29 \\times 4$ et le total est de 33,16~$.', ['8.29 \\times 4'], {}, 'a'],
          ['Avec $100\\%$ de remise, le prix est 0~$.', ['100\\%'], {}, 'a'],
          ['Le prix est de 10~$ + 2~$ de livraison. Le total est $C=12$.', ['C=12'], {}, 'a'],
          [
            'Le prix est de 10~$ hors **taxes**. Le taux est [ici](/doc) : $r=0{,}05$.',
            ['r=0{,}05'],
            { strong: ['taxes'], hrefs: ['/doc'] },
            'a',
          ],
          ['Le prix est de **10,50~$**, et le taux est $r=0{,}05$.', ['r=0{,}05'], { strong: ['10,50~$'] }, 'a'],
          [
            'Le prix est de 10,50~$, *hors taxes*, et le taux est $r=0{,}05$.',
            ['r=0{,}05'],
            { em: ['hors taxes'] },
            'a',
          ],
          ['Le prix est de 10,50~$ **TTC** et $r=0{,}05$.', ['r=0{,}05'], { strong: ['TTC'] }, 'a'],
          ['Prix unitaire : 8,29~$ ; pour $n = 4$, le total est de 33,16~$.', ['n = 4'], {}, 'a'],
          ['10 $ CAD / 8 $ USD. $a=4$.', ['a=4'], {}],
          ['Exercice 2~$ AB / 8~$', ['AB / 8'], {}],
          ['Prix : 10~$, 20~$ ou 30~$.', [], {}, 'a'],
          ["Le prix est de 10,50~$ l'unité et le taux est $r=0{,}05$.", ['r=0{,}05'], {}, 'a'],
          ['Les frais sont de 5~$ d’envoi, c’est $r=0{,}05$.', ['r=0{,}05'], {}, 'a'],
          [prices + '10,50~$ | 12,07~$ |', [], { cells: ['Livre', '10,50~$', '12,07~$'] }, 'a'],
          [prices + '10,50~$ | $p=12$ |', ['p=12'], { cells: ['Livre', '10,50~$', '§'] }, 'a'],
          [prices + '$5 + x$ | 12,07~$ |', ['5 + x'], { cells: ['Livre', '§', '12,07~$'] }, 'a'],
          [prices + '$x = 2~$ | $a=4$ |', ['x = 2', 'a=4'], { cells: ['Livre', '§', '§'] }, 'a'],
          [
            prices + '10,50~$ | 12,07~$ |\n| Cahier | 7~$ | 8~$ |',
            [],
            { cells: ['Livre', '10,50~$', '12,07~$', 'Cahier', '7~$', '8~$'] },
            'a',
          ],
          ['Solve $2 *xy* (z + 3) = 5$ and [check](/doc) $y_i$.', ['2 *xy* (z + 3) = 5', 'y_i'], { hrefs: ['/doc'] }],
          ['Solve $2 *xy* + 3 = 5$.', ['2 *xy* + 3 = 5'], {}],
          ['Sale: $5 *off* = a deal', [], { em: ['off'] }],
          ['Pay $5 *or* (more) = fine', [], { em: ['or'] }],
          ['已知：$1米 + 2米 = 3米$', ['1米 + 2米 = 3米'], {}],
        ] as [string, string[], { strong?: string[]; em?: string[]; hrefs?: string[]; cells?: string[] }, 'a'?][]
      ).flatMap(([pattern, tex, rest, ascii]) =>
        (pattern.includes('~') ? (ascii ? ['\u00a0', '\u202f', ' '] : ['\u00a0', '\u202f']) : ['']).map((space) => {
          const sub = (text: string) => text.replaceAll('~', space);
          return [
            sub(pattern),
            {
              tex: tex.map((t) => sub(t).trim()),
              strong: (rest.strong ?? []).map(sub),
              em: (rest.em ?? []).map(sub),
              hrefs: rest.hrefs ?? [],
              cells: (rest.cells ?? []).map(sub),
            },
          ] as const;
        })
      )
    )('reads %j as its author wrote it during, at the end of and after the stream', async (source, want) => {
      const text = (node: Element) => {
        const copy = node.cloneNode(true) as Element;
        for (const math of copy.querySelectorAll('.katex')) math.replaceWith('§');
        return copy.textContent.trim();
      };
      const read = () => ({
        tex: notes(host),
        strong: Array.from(host.querySelectorAll('strong'), text),
        em: Array.from(host.querySelectorAll('em'), text),
        hrefs: Array.from(host.querySelectorAll('a'), (a) => a.getAttribute('href')),
        cells: Array.from(host.querySelectorAll('tbody td'), text),
      });
      // The frame each formula's closing dollar arrives, by the source.
      const closes: number[] = [];
      let at = 0;
      for (const formula of want.tex) {
        const found = source.indexOf(formula, at);
        expect(found, formula).toBeGreaterThan(0);
        at = source.indexOf('$', found + formula.length) + 1;
        closes.push(at);
      }
      const amounts = source.split('$').length - 1 - 2 * want.tex.length;
      for (let i = 1; i <= source.length; i++) {
        const raw = source.slice(0, i);
        await render(raw);
        for (const tick of [false, true]) {
          if (tick) await app.tick();
          const held = notes(host);
          expect(held, raw).toEqual(want.tex.slice(0, held.length));
          expect(host.querySelector('.katex-error'), raw).toBeNull();
          // Each formula is there once the text after its closing dollar
          // says that it closed, three frames later at most, on the commit
          // and after it, and is never taken back.
          expect(held.length, raw).toBeGreaterThanOrEqual(closes.filter((close) => close + 3 < i).length);
        }
      }
      await app.tick();
      expect(read(), 'end of the stream').toEqual(want);
      expect(host.textContent.split('$').length - 1, 'end of the stream').toBe(amounts);
      await render(source, { streaming: false });
      await app.tick();
      expect(read(), 'after the stream').toEqual(want);
      expect(host.textContent.split('$').length - 1, 'after the stream').toBe(amounts);
      await app.unmount();
      host.replaceChildren();
      app = create(host);
      await render(source, { streaming: false });
      await app.tick();
      expect(read(), 'no stream').toEqual(want);
      expect(host.textContent.split('$').length - 1, 'no stream').toBe(amounts);
    });
    test('shows no formula on a dollar after a charge and a clause', async () => {
      const source = 'Price: $10 + tip $ and see $x_i$ here.';
      const pause = source.indexOf('$x_i') + 1;
      expect(await settled(source.slice(0, pause))).toEqual([]);
      expect(host.textContent).toContain('Price: $10 + tip $ and see $');
      for (let i = pause + 1; i <= source.length; i++) await render(source.slice(0, i));
      expect(await settled(source)).toEqual(['10+tip', 'xi']);
      expect(host.textContent).toContain('and see');
    });

    test.each([
      ['See [price $5](/buy), then $x_i$.', 'a[href="/buy"]', 'See price $5, then', ['xi'], true],
      ['Tickets cost **$5**. Let $n$ be the number sold.', 'strong', 'Let', ['n'], true],
      ['Price <span>$5 + x</span> and $a^2$.', '', 'Price $5 + x and', ['a2'], true],
      ['<b>$10</b> and $x_i$', '', '$10 and', ['xi'], true],
      ['Price: __$5 + shipping__ and $x_i$.', 'strong', 'Price: $5 + shipping and', ['xi'], true],
      ['**$10 + shipping** and $xy$', 'strong', '$10 + shipping and', ['xy'], true],
      // The static parser misreads "$.50" at the end of the stream; while
      // streaming the second amount stays prose and the formula is kept.
      ['Total $10 + 5% tax, plus $.50 per item. and $k_i$', '', 'plus $.50 per item. and', ['ki'], false],
    ] as const)('keeps markup and prose around the amount in %s', async (source, selector, quote, formulas, stop) => {
      // From the opener of the last formula on.
      const from = source.lastIndexOf('$', source.lastIndexOf('$') - 1) + 1;
      for (let i = from; i <= source.length; i++) {
        const raw = source.slice(0, i);
        for (const step of ['commit', 'tick']) {
          if (step === 'commit') await render(raw);
          else await app.tick();
          const at = raw + ' ' + step;
          expect(
            visible().filter((label) => !formulas.some((f) => f.startsWith(label))),
            at
          ).toEqual([]);
          if (selector) expect(host.querySelector(selector), at).not.toBeNull();
          expect(host.textContent.replace(/\s+/g, ' '), at).toContain(quote);
        }
      }
      expect(visible()).toEqual(formulas);
      if (!stop) return;
      await render(source, { streaming: false });
      expect(visible()).toEqual(formulas);
    });

    test.each(['Plans: $5, $10, and $20.', 'Tiers $5: basic, $10: pro.', 'It costs $5-$10 per item.'])(
      'keeps the price list %s as prose',
      async (source) => {
        for (let i = 1; i <= source.length; i++) {
          const raw = source.slice(0, i);
          await render(raw);
          expect(visible(), raw).toEqual([]);
          await app.tick();
          expect(visible(), raw).toEqual([]);
        }
        expect(host.textContent).toContain(source);
        expect(await settled(source + ' Then $x_i$')).toEqual(['xi']);
      }
    );

    test.each([
      ['$30 + 20 p', 'e', '^2$', '30+20p2'],
      ['Tickets are $10 + 2 f', 'o', '^2$', '10+2f2'],
    ])('resolves the ambiguous prefix %s on the next character', async (prefix, letter, script, formula) => {
      const first = await settled('$z^2$ and ' + prefix);
      expect(first[0]).toBe('z2');
      expect(await settled('$z^2$ and ' + prefix)).toEqual(first);
      expect(await settled('$z^2$ and ' + prefix + letter)).toEqual(['z2']);
      expect(host.textContent).toContain(prefix + letter);
      expect(await settled('$z^2$ and ' + prefix + script)).toEqual(['z2', formula]);
    });

    test.each([
      ['> words $x_i', 'blockquote p'],
      ['- [ ] task $x_i', 'li'],
      ['x $x_i < y', 'p'],
      ['1. abc\n\n   $$\n   x+1', 'ol li'],
      ['- 题\n\n  $$\n  x+1', 'ul li'],
      ['| A | B |\n|---|---|\n| [link](/keep) | \\(P(A | B', 'tbody td:nth-child(2)'],
    ])('previews at the authored location in %s', async (source, selector) => {
      await render(source, { streaming: false });
      const label = host.querySelector('input')?.getAttribute('aria-label');
      const href = host.querySelector('a')?.getAttribute('href');
      expect(await settled(source)).toHaveLength(1);
      expect(host.querySelector(selector + ' .katex-html')).not.toBeNull();
      expect(host.querySelector('input')?.getAttribute('aria-label')).toBe(label);
      expect(host.querySelector('a')?.getAttribute('href')).toBe(href);
      expect(host.innerHTML).not.toContain('AimdMathPreview');
    });

    test('preserves columns at matrix separators', async () => {
      const start = '$$\n\\begin{pmatrix} a';
      expect(await settled(start)).toEqual(['(a)']);
      expect(await settled(start + ' &')).toEqual(['(a)']);
      expect(await settled(start + ' & b')).toEqual(['(ab)']);
    });
    test('retains the raw dollar at the end of streaming code', async () => {
      // The Mantine highlighter coalesces appends for 50 ms by default.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
      const code = 'const amount = $';
      for (let i = 1; i <= code.length; i++) {
        const prefix = code.slice(0, i);
        const raw = '~~~js\n' + prefix;
        expect(await settled(raw)).toEqual([]);
        for (let frame = 0; frame < 3; frame++) await app.tick();
        expect(host.querySelector('code')?.textContent.trimEnd(), raw).toBe(prefix.trimEnd());
      }
    });

    test('keeps loose list paragraphs, completed math and links while the last item grows', async () => {
      const source = '- $a$\n- [题](/keep)\n\n  $$\n  x+1';
      expect(await settled(source)).toEqual(['a', 'x+1']);
      expect(host.querySelectorAll('li > p')).toHaveLength(2);
      expect(host.querySelector('li:last-child > p > a')?.getAttribute('href')).toBe('/keep');
      expect(host.querySelector('li:last-child > .katex-display')).not.toBeNull();
      expect(await settled(source + '\n  $$')).toEqual(['a', 'x+1']);
    });

    test('stops at the end of the authored container and retains following siblings', async () => {
      expect(await settled('> $$\n> x_i')).toEqual(['xi']);
      expect(await settled('> $$\n> x_i\n\n[A](/url)')).toEqual(['xi']);
      expect(host.querySelector('a')?.getAttribute('href')).toBe('/url');
      expect(host.querySelector('blockquote a')).toBeNull();
      expect(await settled('- $$\n  x_i')).toEqual(['xi']);
      expect(await settled('- $$\n  x_i\n- text')).toEqual(['xi']);
      expect(host.querySelectorAll('li')).toHaveLength(2);
      expect(host.querySelector('li:last-child')?.textContent.trim()).toBe('text');
    });

    test.each([
      ['x $x_i', ' <!--secretEquationPayload-->', ''],
      ['x $x_i', ' <script>hiddenEquationPayload</script>', ''],
      ['$$\nx_i', ' <span title="a>EquationPayload">', ''],
      ['x $x_i', ' https://abc.com', 'a[href]'],
      ['[ref]: /z\n\nx $x_i', ' [ext][ref]', 'a[href="/z"]'],
      ['[^n]: Foot\n\nx $x_i', ' [^n]', 'sup a'],
    ])('retains sanitized Markdown after %s%s', async (prefix, suffix, selector) => {
      expect(await settled(prefix)).toEqual(['xi']);
      await render(prefix + suffix);
      const safe = host.innerHTML;
      await app.tick();
      expect(visible()).toEqual([]);
      expect(host.innerHTML).toBe(safe);
      expect(host.textContent).not.toContain('EquationPayload');
      if (selector) expect(host.querySelector(selector)).not.toBeNull();
    });

    test('does not swallow a resolved reference that looks like a pair of reaction labels', async () => {
      const prefix = '[cat]: /ref\n\n$\\ce{A ->[heat]';
      expect(await settled(prefix)).toHaveLength(1);
      const open = prefix + '[cat] B}';
      expect(await settled(open)).toEqual([]);
      expect(host.querySelector('a[href="/ref"]')?.textContent).toBe('heat');
      expect(await settled(open + '$')).toHaveLength(1);
      expect(host.querySelector('a[href="/ref"]')).toBeNull();
      expect(host.querySelector('annotation')).not.toBeNull();
    });

    test('keeps unrenderable math fences protected until a real closing delimiter', async () => {
      const open = '```math\n\\notacommand{}';
      await render(open);
      expect(host.textContent).toContain('notacommand');
      expect(await settled(open)).toEqual([]);
      expect(host.textContent).toContain('notacommand');
      await render(open + '\n```');
      expect(host.querySelector('.katex-error,.katex')).not.toBeNull();
    });

    test('retains the preview while only half the closing delimiter has arrived', async () => {
      const source = '$$\nx+1\n';
      expect(await settled(source)).toEqual(['x+1']);
      expect(await settled(source + '$')).toEqual(['x+1']);
      await render(source + '$$');
      expect(visible()).toEqual(['x+1']);
      expect(host.querySelector('annotation')).not.toBeNull();
    });

    test('keeps sibling formatting and ignores errors outside the target', async () => {
      await settled('**前$x_i**', { streaming: false });
      const baseline = host.querySelector('strong')?.textContent;
      expect(baseline).toContain('$x_i');
      await settled('**前$x_i**');
      expect(host.querySelector('strong')?.textContent).toBe(baseline);
      await settled('[a$x_i](url)');
      expect(host.querySelector('a[href="url"]')?.textContent).toBe('a$x_i');
      expect(await settled('**解释** $x_i')).toEqual(['xi']);
      expect(host.querySelector('strong')?.textContent).toBe('解释');
      expect(await settled('katex-error $x_i')).toEqual(['xi']);
      await render('$\\frac{a}$ then $x_i');
      await app.tick();
      expect(visible().at(-1)).toBe('xi');
      const red = await settled('$\\color{red}x');
      expect(red).toEqual(['x']);
      await settled('$x+\\notacommand{}');
      expect(visible().join('')).not.toContain('notacommand');
    });

    test('never displays an intermediate control word or a red auto-closed math fence', async () => {
      for (const part of ['\\in', '\\inf', '\\inft', '\\infty', '\\infty+1']) {
        const value = '```math\nx+' + part;
        await render(value);
        expect(host.querySelector('.katex-error')).toBeNull();
        expect(visible().join('')).not.toMatch(/∈|inf/);
        await app.tick();
        expect(visible().join('')).not.toMatch(/∈|inf/);
      }
      expect(visible()).toEqual(['x+∞+1']);
    });

    test('renders chemical structure and units before the delimiter arrives', async () => {
      expect((await settled('$\\ce{H2O'))[0]).toContain('H2O');
      expect(host.querySelectorAll('.katex-html .msupsub').length).toBeGreaterThan(0);
      expect((await settled('$\\ce{H2O + CO2'))[0]).toContain('CO2');
      expect((await settled('$\\pu{285.8 kJ'))[0]).toContain('kJ');
      const units = await settled('$\\pu{285.8 kJ//mol');
      expect(units[0]).toContain('mol');
      expect(host.querySelector('.katex-html .mfrac')).not.toBeNull();
    });

    test.each([
      ['$', '\\ce{A ->[\\text{heat}][\\text{cat}] B}', '$', 'AheatcatB'],
      ['$$\n', '\\ce{A ->[\\text{heat}][\\text{cat}] B}', '\n$$', 'AheatcatB'],
      ['$', '\\text{for } 0<x \\text{ and } y>0', '$', 'for0<xandy>0'],
      ['\\[\n', '\\begin{aligned}\na<b \\\\\nc>d\n\\end{aligned}', '\n\\]', 'a<bc>d'],
    ])('retains existing glyphs as %s%s streams through Markdown punctuation', async (open, tex, close, expected) => {
      const source = open + tex + close;
      let previous = '';
      for (let i = 1; i < source.length; ++i) {
        const raw = source.slice(0, i);
        await render(raw);
        if (previous) expect(visible(), raw).toHaveLength(1);
        await app.tick();
        const current = visible()[0] ?? '';
        expect(host.querySelector('.katex-error, annotation'), raw).toBeNull();
        if (previous) expect(current, raw).not.toBe('');
        if (previous.includes('heat')) expect(current, raw).toContain('heat');
        if (i === open.length + tex.length) expect(current, raw).toBe(expected);
        previous = current;
      }
      expect(previous).toBe(expected);
      if (tex.startsWith('\\ce')) expect(host.querySelector('.katex-html svg')).not.toBeNull();
      expect(await settled(source)).toEqual([expected]);
      expect(host.querySelector('annotation')).not.toBeNull();
      expect(await settled(source, { streaming: false })).toEqual([expected]);
    });

    test('invalidates queued work, follows rewinds and isolates other components', async () => {
      const source = 'before\n\n$$\nx_i';
      await render(source);
      await render(source, { math: false });
      await app.tick();
      expect(visible()).toEqual([]);
      expect(host.textContent).toContain('x_i');
      await app.render(input(source), false, true);
      await app.tick();
      expect(visible()).toEqual(['xi']);
      expect(host.querySelector('aside')?.textContent).toContain('x_i');
      expect(await settled(source, { streaming: false })).toEqual([]);
      expect(await settled(source)).toEqual(['xi']);
      await render(source + '+a');
      await render(source + '+a+b');
      await app.tick();
      expect(visible()).toEqual(['xi+a+b']);
      expect(await settled(source)).toEqual(['xi']);
      await render('$$\nq^n');
      await render('new text');
      await app.tick();
      expect(visible()).toEqual([]);
      expect(host.textContent).toContain('new text');
    });

    test('agrees at the same checkpoint after a replay with another chunking', async () => {
      const source = 'before $x_i+\\frac{a+b}{c';
      const expected = await settled(source, { incrementalParse: false });
      expect(expected).toHaveLength(1);
      await render('');
      for (let i = 1; i < source.length; i += 3) await render(source.slice(0, i));
      expect(await settled(source, { incrementalParse: true })).toEqual(expected);
    });

    // Price protection re-pairs the dollars after the first changed one.
    // Every reference shown there must be the formal one (custom label,
    // chunk-scoped ID, return link); a reference only the protection exposes
    // has no target yet and stays text.
    // Only the block renderers give sibling chunks local anchor scopes.
    describe.each(
      [
        [false, false],
        [false, true],
        [true, false],
        [true, true],
      ].filter(([documents]) => blockMemo || !documents)
    )('footnotes around a price correction (documents=%s, hydrate=%s)', (documents, hydrate) => {
      const copies = documents ? 2 : 1;
      const paired = (root: HTMLElement, refs: number, chunked: boolean) => {
        const marks = Array.from(root.querySelectorAll('a[data-footnote-ref]'));
        expect(marks, root.innerHTML).toHaveLength(refs);
        for (const mark of marks) expect(mark.getAttribute('aria-label')).toBe('Local-1');
        expect(root.querySelectorAll('[data-footnote-backref]')).toHaveLength(refs);
        if (!refs) expect(root.querySelector('[data-footnotes], .footnotes')).toBeNull();
        const ids = Array.from(root.querySelectorAll('[id]'), (node) => node.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const link of root.querySelectorAll('a[href^="#"]')) {
          const target = root.querySelector(`[id="${CSS.escape(link.getAttribute('href')!.slice(1))}"]`);
          expect(target, link.outerHTML).not.toBeNull();
          if (chunked) expect(target!.closest('[data-chunk]')).toBe(link.closest('[data-chunk]'));
        }
      };
      const frame = async (content: string, refs: number, preview: string[], literal: boolean, first = false) => {
        const footnote = vi.fn((n: number) => `Local-${n}`);
        const options = {
          documents,
          server: (html: HTMLElement) => {
            paired(html, refs, documents);
            expect(html.querySelector('.katex, .katex-error')).toBeNull();
          },
        };
        const value = input(content, {
          documentId: documents ? 'bill' : undefined,
          preserveOrphanReferences: false,
          accessibilityLabels: { footnote },
        });
        await app.render(value, first && hydrate, false, options);
        paired(host, refs, false);
        expect(host.textContent.includes('[^n]')).toBe(literal);
        await app.tick();
        paired(host, refs, false);
        expect(host.textContent.includes('[^n]')).toBe(literal);
        expect(visible()).toEqual(Array.from({ length: copies }, () => preview).flat());
        expect(host.querySelector('.katex-error')).toBeNull();
      };

      test('keeps the formal reference after the first changed dollar', async () => {
        await frame('[^n]: Shipping\n\nPrice $5 + $.95 [^n]', copies, [], false, true);
        expect(host.textContent).toContain('$5 + $.95');
      });

      test('shows a reference the formal pairing hides only once it has a target', async () => {
        const open = '[^n]: Policy\n\nPrice $5 [^n] and $x_i';
        await frame(open, 0, ['xi'], true, true);
        expect(host.textContent).toContain('$5');
        await frame(open + '$', copies, ['xi'], false);
        await frame(open, 0, ['xi'], true);
        // An earlier occurrence stays linked while the hidden one is text.
        const cited = open.replace('Price', 'See [^n]. Price');
        await frame(cited, copies, ['xi'], true);
        await frame(cited + '$', 2 * copies, ['xi'], false);
        await frame(cited, copies, ['xi'], true);
      });
    });

    test.each([
      ['clip', (value: string) => value.split('\n')[0], /Title\s*$/],
      ['rewrite', (value: string) => value.replace('Draft', 'Public'), /Public/],
    ] as const)('discards a queued preview after a %s on unchanged input', async (_, transform, result) => {
      const open = 'Title\n\n$x_i+\\text{Draft}';
      const appended = open + '+y';
      const identity = vi.fn((value: string) => value);
      const options = { contentPreprocessors: [identity] };
      expect(await settled(open, options)).toEqual(['xi+Draft']);
      await render(appended, options);
      expect(vi.getTimerCount()).toBeGreaterThan(0);

      const edit = vi.fn(transform);
      const edited = { contentPreprocessors: [edit] };
      for (const raw of [appended, appended + '$', open]) {
        await render(raw, edited);
        for (const tick of [false, true]) {
          if (tick) await app.tick();
          expect(host.textContent, raw).not.toContain('Draft');
          expect(host.textContent, raw).toMatch(result);
        }
      }
      expect(identity.mock.calls).toEqual([[open], [appended]]);
      expect(edit.mock.calls).toEqual([[appended], ['Title\n\n$$x_i+\\text{Draft}+y$$'], [open]]);
    });

    test('distinguishes a truncated display tail from text removed in the current frame', async () => {
      const identity = vi.fn((value: string) => value);
      expect(await settled('$$\nx_i', { contentPreprocessors: [identity] })).toEqual(['xi']);
      expect(identity).toHaveBeenCalledExactlyOnceWith('');

      const firstLine = vi.fn((value: string) => value.split('\n')[0]);
      const options = { contentPreprocessors: [firstLine] };
      const frame = async (raw: string, formal: string) => {
        firstLine.mockClear();
        await render(raw, options);
        for (const tick of [false, true]) {
          if (tick) await app.tick();
          expect(host.textContent).toContain('Title');
          // On rewind the callback sees only the prefix, so the tail may be previewed.
          if (formal.includes('Draft')) expect(host.textContent).not.toContain('Draft');
        }
        expect(firstLine).toHaveBeenCalledExactlyOnceWith(formal);
      };
      const open = 'Title\n\n$$\n\\text{Draft}';
      const closed = open + '\n$$';
      await frame(open, 'Title');
      await frame(closed, closed);
      await frame(open, 'Title');
      await frame(closed + '\n\n$$\n\\text{Other}', closed);
    });

    test('does not replay user preprocessing, restore removed content or replace earlier math', async () => {
      const wrap = vi.fn((value: string) => '`' + value + '`');
      expect(await settled('a $x_i', { contentPreprocessors: [wrap] })).toEqual([]);
      expect(wrap).toHaveBeenCalledTimes(1);
      expect(host.querySelector('code')?.textContent).toBe('a $x_i');
      const replace = vi.fn(() => 'safe');
      expect(await settled('$$\nx_i', { contentPreprocessors: [replace] })).toEqual([]);
      expect(replace).toHaveBeenCalledTimes(1);
      expect(host.textContent).not.toContain('x_i');
      expect(await settled('first $x_i$\n\n$$\ny_i')).toEqual(['xi', 'yi']);
      const completed = host.querySelector('.katex');
      expect(await settled('first $x_i$\n\n$$\ny_i+1')).toEqual(['xi', 'yi+1']);
      if (blockMemo) expect(host.querySelector('.katex') === completed).toBe(true);
    });
  });
}
