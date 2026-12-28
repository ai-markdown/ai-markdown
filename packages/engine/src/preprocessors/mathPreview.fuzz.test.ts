import fc from 'fast-check';
import { failCoverage, soakParams, soakTimeout } from '../components/incrementalParse/soakTelemetry';
import { describe, expect, test } from 'vitest';
import { testEnv } from '../components/incrementalParse/spliceArbiterHarness';
import { soakBeat } from '../components/incrementalParse/soakHeartbeat';
import { createIncrementalLatexPreprocessor } from './latex';
import { preprocessAIMDFrame } from './index';
import { probe, renderer, sameFormula, sameFrame, sameMarkup } from './mathPreviewProbe';

const runs = Number(testEnv('FUZZ_RUNS') ?? 200);
const seed = Number(testEnv('FUZZ_SEED') ?? 20261218);
const seeds = { positive: seed, negative: seed ^ 0x3344 };
type Group = keyof typeof seeds;
const timeout = soakTimeout(Math.max(180_000, runs * 100));
const render = renderer();
const empty = probe(undefined);
const wrappers = [
  ['$', '$'],
  ['\\(', '\\)'],
  ['$$', '$$'],
  ['\\[', '\\]'],
  ['$$\n', '\n$$'],
  ['\\[\n', '\n\\]'],
  ['\x60\x60\x60math\n', '\n\x60\x60\x60'],
];
const shapes = [
  'fraction',
  'root',
  'bracket',
  'index',
  'matrix',
  'reaction',
  'conditions',
  'comparison',
  'sum',
  'interval',
  'product',
] as const;
// A product of variables after a number reads like a word until a later
// character decides. Its letters avoid the checkpoint operands below.
// A two-letter product after a coefficient ("2 qx") may still be a word
// until a script arrives; only that window may hide the preview.
const continuations = [
  'sum',
  'power',
  'equation',
  'command',
  'paren',
  'factor',
  'call',
  'fn',
  'group',
  'square',
  'minus',
  'triple',
] as const;
const sample = fc.record({
  index: fc.integer({ min: 0, max: wrappers.length - 1 }),
  head: fc.constantFrom('', '解释：\n\n', 'report '.repeat(80) + '\n\n'),
  a: fc.constantFrom('a', 'b', 'c', 'x', 'y'),
  b: fc.constantFrom('p', 'q', 'r', 'z', 'k'),
  n: fc.integer({ min: 2, max: 999 }),
  inner: fc.array(fc.constantFrom('sqrt', 'index', 'fraction'), { maxLength: 2 }),
  word: fc.stringMatching(/^[abcdmns]{2,4}$/),
  continuation: fc.constantFrom(...continuations),
  pad: fc.boolean(),
  shape: fc.constantFrom(...shapes),
  sizes: fc.array(fc.integer({ min: 1, max: 11 }), { minLength: 1, maxLength: 8 }),
  rewind: fc.boolean(),
  freezeThreshold: fc.constantFrom(0, 512),
  // A closed formula with algebra after a price word or before a hyphen,
  // sampled independently of the shapes above.
  algebra: fc.record({
    lead: fc.integer({ min: 0, max: 5 }),
    minus: fc.boolean(),
    term: fc.integer({ min: 0, max: 8 }),
    spaced: fc.boolean(),
    seam: fc.integer({ min: 0, max: 6 }),
    // Independent of the formula: unrelated text before it (closed markup,
    // an earlier subscript, an apostrophe, code, an open parenthesis) and
    // the form of the second formula.
    context: fc.integer({ min: 0, max: 6 }),
    second: fc.integer({ min: 0, max: 3 }),
  }),
  // Independent of everything above: a charge or a number before a closed
  // formula, the seam after it, the form of the formula that follows, outer
  // emphasis, and the prose after a price with no formula.
  pairing: fc.record({
    kind: fc.integer({ min: 0, max: 3 }),
    lead: fc.integer({ min: 0, max: 4 }),
    seam: fc.integer({ min: 0, max: 12 }),
    formula: fc.integer({ min: 0, max: 8 }),
    wrap: fc.integer({ min: 0, max: 2 }),
    tail: fc.integer({ min: 0, max: 8 }),
  }),
  // Independent of everything above: what comes before a closed formula
  // (a number-led formula, an amount, an explicit formula, Han text), the
  // formula itself (number-led, Han or code in a group, brackets, a spaced
  // call, a lone word, chemistry) and what follows it (prose with a number,
  // a unit, a tag or emphasis, or a later formula after a seam), or the two
  // cells of a table row.
  context: fc.record({
    table: fc.boolean(),
    lead: fc.integer({ min: 0, max: 5 }),
    body: fc.integer({ min: 0, max: 13 }),
    follow: fc.integer({ min: 0, max: 11 }),
  }),
  // Independent of everything above: a line the next opener re-pairs. A
  // number-led formula, a seam with a count and a later formula (two or
  // three); an amount before a formula set off by spaces; a unit after a
  // loosely closed sum; a table row whose bars divide, condition, bound an
  // absolute value or a cell, with or without outer bars and with its header
  // frozen or not; brackets of algebra or a short link; a backtick held by
  // TeX before a formula with any delimiter; algebra before a formula set
  // off by spaces; explicit formulas between single dollars; a product
  // written with a space before its star only, or emphasis after an amount;
  // a number with a unit in Han text, kana or hangul, or prices in the prose
  // of several languages, before a formula; stars around factors or an
  // equation of quantities in the prose of eight languages, or the dollar
  // sign after an amount and a no-break space, before a formula or around
  // one; a pair set off by spaces after a numbered heading, a trailing
  // amount among punctuation and emphasis, a formula that starts with a
  // number before one, stars before a factor in parentheses or an equation,
  // or a sum of quantities. `alt` picks a
  // second ingredient independently of `first` (the charge and the word
  // after it, the two delimiters around a backtick).
  chain: fc.record({
    kind: fc.integer({ min: 0, max: 14 }),
    first: fc.integer({ min: 0, max: 4 }),
    alt: fc.integer({ min: 0, max: 5 }),
    seam: fc.integer({ min: 0, max: 11 }),
    later: fc.integer({ min: 0, max: 5 }),
    third: fc.boolean(),
    bars: fc.boolean(),
    long: fc.boolean(),
  }),
});

// Each case names independently known visible operands and the exact
// boundary between them. In particular, a chunk must not skip }{, & or ][.
function examples({
  a,
  b,
  n,
  inner,
  word,
  continuation,
  shape,
}: {
  a: string;
  b: string;
  n: number;
  inner: string[];
  word: string;
  continuation: (typeof continuations)[number];
  shape: (typeof shapes)[number];
}) {
  let left = a;
  for (const op of inner) {
    if (op === 'sqrt') left = '\\sqrt{' + left + '}';
    else if (op === 'index') left = '{' + left + '}_{' + n + '}';
    else left = '\\frac{' + left + '}{' + n + '}';
  }
  const right = b + '+' + n;
  switch (shape) {
    case 'fraction':
      return ['\\frac{' + left, '}{', right, '}', a, b];
    case 'root':
      return ['\\sqrt{' + left, '+', right, '}', a, b];
    case 'bracket':
      return ['\\left(' + left, '+', right, '\\right)', a, b];
    case 'index':
      return [inner.length ? 'x_{' + left + '}' : a + '_i', '+', right, '', a, b];
    case 'matrix':
      return ['\\begin{matrix}' + left, '&', right, '\\end{matrix}', a, b];
    case 'reaction':
      return ['\\ce{' + n + 'H2O', ' + ', 'CO2', '}', 'H', 'C'];
    case 'conditions':
      return ['\\ce{A ->[\\text{' + a + n + '}]', '[', '\\text{' + b + '}] B', '}', a, b];
    case 'comparison':
      return [a + '<x', ' \\text{ and } ', b + '>' + n, '', a, b];
    case 'sum':
      return ['2 + ' + a, ' + ', right, '', a, b];
    case 'product': {
      const first = n + ' + ' + word;
      return {
        sum: [first, ' + ', b + word, '', word, b],
        power: [first, '^', '{' + b + '}', '', word, b],
        equation: [first, ' = ', b + '+' + n, '', word, b],
        command: [first, ' + \\sqrt{', b + n, '}', word, b],
        paren: [first, ' - (', b + '+' + n, ')', word, b],
        // A coefficient, a space and a variable is a product, not a word.
        factor: [first, ' + ' + n + ' ', b + ' = ' + n, '', word, b],
        call: [first, ' + ' + word + ' (', b + ')', '', word, b],
        // A function call or a group holding a two-letter product.
        fn: [first, ' + f(', b + 'x)', '', word, b],
        group: [first, ' + (', b + 'x) = ' + n, '', word, b],
        square: [first, ' + ' + n + ' ', b + 'x^2 = ' + n, '', word, b],
        // A short product decided by a later difference, and a group of
        // three letters decided by a script.
        minus: [first, ' + ' + n + ' ', b + 'x - ' + n, '', word, b],
        triple: [first, ' + (', b + 'xy)^2', '', word, b],
      }[continuation];
    }
    case 'interval':
      return ['0<' + a, '<', String(n), '', '0', String(n)];
  }
}

// Preserve independent negative streams but report the seed expected by the
// runner as well as the internal fast-check seed, path and shrunk example.
function check<T>(kind: Group, arb: fc.Arbitrary<T>, readMetrics: () => object, run: (data: T) => void) {
  const fcSeed = seeds[kind];
  const result = fc.check(fc.property(arb, run), soakParams(kind, { numRuns: runs, seed: fcSeed }, readMetrics));
  if (result.failed) {
    const title = kind === 'negative' ? 'protected text' : 'visible checkpoints';
    const replay = [
      'cd packages/engine &&',
      'FUZZ_SEED=' + seed,
      'FUZZ_RUNS=' + runs,
      'node ../../node_modules/vitest/vitest.mjs run src/preprocessors/mathPreview.fuzz.test.ts -t',
      '"' + title + '"',
    ];
    throw new Error(
      'Replay from workspace root\n' +
        replay.join(' ') +
        '\n' +
        JSON.stringify({
          seed: result.seed,
          path: result.counterexamplePath,
          shrinks: result.numShrinks,
          example: result.counterexample,
        }),
      { cause: result.errorInstance }
    );
  }
  expect(result.numRuns).toBe(runs);
  return fcSeed;
}

function report(label: string, data: object) {
  if (testEnv('SOAK_TASK') || testEnv('FUZZ_RUNS')) {
    const out = (process as unknown as { stdout: { write(line: string): void } }).stdout;
    out.write('math preview ' + label + ' ' + JSON.stringify(data) + '\n');
  }
}

function floor(group: Group, label: string, count: number, minimum: number) {
  if (count >= minimum) return;
  failCoverage(
    group,
    seeds[group],
    `math preview ${group} coverage: ${label}=${count}, minimum=${minimum} (FUZZ_SEED=${seed} FUZZ_RUNS=${runs})`
  );
}

function coverage(group: Group, labels: readonly string[], counts: number[], distinct: number) {
  expect(counts.reduce((sum, n) => sum + n, 0)).toBe(runs);
  if (runs < 200) return;
  expect(counts).toHaveLength(labels.length);
  // Keep the per-branch floor and reject a stream that only varies chunk
  // sizes or headings for a handful of identical formulas.
  labels.forEach((label, i) => floor(group, label, counts[i], Math.floor(runs / 40)));
  floor(group, 'distinct', distinct, Math.min(1000, Math.floor(runs / 2)));
}

describe('math preview (runs=' + runs + ' seed=' + seed + ')', () => {
  test('visible checkpoints and stable streaming prefixes', { timeout }, () => {
    const beat = soakBeat('positive', runs);
    const subscript = render(preprocessAIMDFrame('$x_i$').text);
    const counts = wrappers.map(() => 0);
    const families = new Map<string, number>();
    const distinct = new Set<string>();
    const metrics = {
      frames: 0,
      probes: 0,
      visible: 0,
      changes: 0,
      advances: 0,
      retained: 0,
      nested: 0,
      rewinds: 0,
      replacements: 0,
      closed: 0,
      frozen: 0,
      followed: 0,
      ambiguous: 0,
      numeric: 0,
      seams: 0,
      pairings: 0,
      contexts: 0,
      chains: 0,
      previews: 0,
    };
    const readMetrics = () => ({ ...metrics, distinct: distinct.size, counts, families: Object.fromEntries(families) });
    check('positive', sample, readMetrics, (data) => {
      beat.tick();
      const { head, index, sizes, rewind, freezeThreshold } = data;
      const [open, close] = wrappers[index];
      const [first, bridge, rest, end, a, b] = examples(data);
      const second = first + bridge + rest;
      // A space before the closer must not turn a finished formula into a price.
      const body = second + end + (data.pad ? ' ' : '');
      let frozen = false;
      const latexPreprocessor = createIncrementalLatexPreprocessor({
        freezeThreshold,
        backoff: false,
        onAttempt: ({ frozenBytes }) => {
          if (frozenBytes) frozen = true;
        },
      });
      function frame(raw: string) {
        const actual = preprocessAIMDFrame(raw, { streaming: true, latexPreprocessor });
        const expected = preprocessAIMDFrame(raw, { streaming: true });
        if (!sameFrame(actual, expected)) throw new Error(JSON.stringify({ raw, actual, expected }));
        metrics.frames++;
        return actual;
      }
      function read(raw: string, start: number, display: boolean) {
        const { tail } = frame(raw);
        if (!tail?.marker) return empty;
        if (tail.start !== start || tail.end !== raw.length || tail.source !== raw.slice(start))
          throw new Error(JSON.stringify({ raw, tail }));
        metrics.probes++;
        const observed = probe(tail);
        if (!observed.text) return observed;
        if (observed.count !== 1 || observed.displays !== Number(display))
          throw new Error(JSON.stringify({ raw, observed }));
        metrics.visible++;
        return observed;
      }
      const base = head + open;
      const visible = (tex: string) => read(base + tex, head.length, index >= 4);
      let pos = 0;
      let step = 0;
      let last = empty;
      // "n qx" before its script or difference is the one ambiguous window.
      const decider =
        data.shape === 'product' ? { square: /\^/, minus: /-\s*\d/ }[data.continuation as string] : undefined;
      const word = decider ? first.length + bridge.length : -1;
      // Append to the same stream. Only an explicit edit may discard a
      // previously visible operand. The full frame comparison is independent
      // of these visibility and preservation assertions.
      function advance(target: string) {
        while (pos < target.length) {
          pos = Math.min(target.length, pos + sizes[step++ % sizes.length]);
          const prefix = target.slice(0, pos);
          const current = visible(prefix);
          const { text } = current;
          if (word >= 0 && pos > word && !decider!.test(prefix.slice(word))) {
            if (text) last = current;
            else metrics.ambiguous++;
            continue;
          }
          if (
            (last.text && !text) ||
            (pos >= first.length && !text.includes(a)) ||
            (pos >= second.length && !text.includes(b))
          )
            throw new Error(JSON.stringify({ prefix, last: last.text, text, a, b }));
          if (last.text && text !== last.text) metrics.changes++;
          last = current;
        }
        return last;
      }
      const start = advance(first).text;
      if (start.includes(b)) throw new Error(JSON.stringify({ first, start, b }));
      const between = advance(first + bridge).text;
      if (!between.includes(start)) throw new Error(JSON.stringify({ first, bridge, start, between }));
      metrics.retained++;
      const next = advance(second).text;
      if (next === start) throw new Error(JSON.stringify({ body, start, next, b }));
      metrics.advances++;
      const preview = advance(body);
      const complete = preview.text;
      if (rewind) {
        if (visible(first).text !== start) throw new Error('rewind ' + first);
        metrics.rewinds++;
        const replacement = read('replaced $x_i', 'replaced '.length, false);
        if (replacement.text !== 'xi' || !sameFormula(replacement, subscript)) throw new Error('replace ' + body);
        metrics.replacements++;
        const reset = frame(head);
        if (reset.tail || reset.text !== head || !sameFormula(visible(body), preview))
          throw new Error(JSON.stringify({ head, body, reset }));
      }
      const raw = base + body + close;
      const final = frame(raw);
      if (final.tail || final.text !== preprocessAIMDFrame(raw).text) throw new Error(JSON.stringify({ raw, final }));
      const rendered = render(final.text);
      metrics.closed++;
      if (rendered.count !== 1 || !sameFormula(preview, rendered) || !complete.includes(a) || !complete.includes(b))
        throw new Error(
          JSON.stringify({
            raw,
            rendered,
            complete,
            openScriptRows: preview.scriptRows,
            openClasses: [...preview.classes],
            closedClasses: [...rendered.classes],
          })
        );
      if (index < 4) {
        // A closed first formula keeps its pairing while a second one
        // starts, grows and closes, and the prose between them stays text.
        const next = ' and $k_i$';
        for (let j = 1; j <= next.length; j++) {
          const prefix = raw + next.slice(0, j);
          const { text, tail } = frame(prefix);
          const shown = render(tail?.guarded ?? text);
          if (
            !shown.text.startsWith(complete) ||
            (j >= 4 && !shown.prose.includes('and')) ||
            (j === next.length && (shown.count !== 2 || shown.text !== complete + 'ki'))
          )
            throw new Error(JSON.stringify({ prefix, shown, complete }));
        }
        metrics.followed++;
        // A closed numeric formula is the formal pair as soon as the next
        // character cannot open a formula, and stays so for the rest of the
        // line, a later formula and the end of the stream.
        const tuple =
          String(data.n) +
          [', ' + (data.n + 1), ':' + data.inner.length + 1, ' cm', ' ' + b + 'x', '(' + b + ')'][data.n % 5];
        const shown = render(preprocessAIMDFrame('$' + tuple + '$').text).text;
        // Joiners after the closer: words, dashes, quotes, slashes, markup and
        // a second formula right after a sign.
        const joiner = [
          ' form',
          '.',
          '，则',
          ' and $k_i$',
          '-scale',
          '/h',
          '—a',
          '” and $k_i$',
          '×$20 cm$',
          '(right)',
          '</em> and',
        ][(data.n >> 3) % 11];
        const line = head + (joiner.startsWith('</') ? '<em>' : '') + 'Take $' + tuple + '$' + joiner + ' now';
        const closer = line.indexOf('$', line.indexOf('Take $') + 6) + 1;
        for (let j = closer; j <= line.length; j++) {
          const prefix = line.slice(0, j);
          const { text, tail } = frame(prefix);
          const view = render(tail?.guarded ?? text);
          if (!view.text.startsWith(shown) || view.prose.includes('$' + tuple))
            throw new Error(JSON.stringify({ prefix, view, shown }));
        }
        const formal = render(preprocessAIMDFrame(line).text);
        const last = frame(line);
        const view = render(last.tail?.guarded ?? last.text);
        if (formal.text !== render(last.text).text || view.text !== formal.text || view.prose !== formal.prose)
          throw new Error(JSON.stringify({ line, formal, view }));
        metrics.numeric++;
      }
      {
        // A closed formula that only algebra explains ($10 - 2x $, $2 + k $,
        // $1 + 2 sinh(x) $) is the formal pair from its closer on, after a
        // price word too. The seam, the second opener's pause and the second
        // formula never move it.
        const { lead, minus, term, spaced, seam, context, second } = data.algebra;
        const v = data.b;
        const k = (data.n % 8) + 2;
        const tex =
          data.n +
          (minus ? ' - ' : ' + ') +
          [
            k + v,
            v,
            k + ' sinh(' + v + ')',
            k + ' sqrt(' + v + ')',
            '(x' + v + ')',
            'f(' + v + ')',
            k + '(' + v + '+1)',
            k + ' sinh^2(' + v + ')',
            k + ' max(' + v + 'b, cd)',
          ][term] +
          (spaced ? ' ' : '');
        const prior = ['', '**Step 1:** ', 'Given $x_i$, ', "It's ", 'Use \x60a_b\x60 and ', '(see ', 'In _binary_, '][
          context
        ];
        const before = prior + ['', 'Price: ', 'The price is ', 'Total: ', 'In a ', 'USD '][lead];
        const joiner = [' when ', '-dimensional ', ' and ', '-th term is ', ', so ', ' _or_ ', ' [see](/f_1) '][seam];
        const next = [v + '=' + data.n, 't=rn', 'sin(' + v + ')', 'a' + v + ' + b = c'][second];
        const earlier = context === 2 ? subscript.text : '';
        const shown = earlier + render(preprocessAIMDFrame('$' + tex + '$').text).text;
        const after = render(preprocessAIMDFrame('$' + next + '$').text).text;
        const opened = before + '$' + tex + '$';
        const line = opened + joiner + '$' + next + '$.';
        const most = earlier ? 3 : 2;
        // Check the words as they arrive. Once the seam is complete, ordinary
        // operands give an independent reference for its links and emphasis.
        const reference = render(before + 'A' + joiner + 'B.');
        const words = (s: string) => s.replace(/\]\(.*$/, '').replace(/[_*[\]]/g, '');
        for (let j = opened.length; j <= line.length; j++) {
          const prefix = line.slice(0, j);
          const { text, tail } = frame(prefix);
          const view = render(tail?.guarded ?? text);
          const arrived = words(joiner.slice(0, j - opened.length).trim());
          if (
            !view.text.startsWith(shown) ||
            view.count > most ||
            !view.prose.includes(arrived) ||
            (j >= opened.length + joiner.length && !sameMarkup(view, reference))
          )
            throw new Error(JSON.stringify({ prefix, view, shown, reference }));
        }
        const last = frame(line);
        const view = render(last.tail?.guarded ?? last.text);
        if (
          view.text !== shown + after ||
          view.count !== most ||
          !view.prose.includes(words(joiner.trim())) ||
          !sameMarkup(view, reference)
        )
          throw new Error(JSON.stringify({ line, view, shown, after, reference }));
        metrics.seams++;
      }
      {
        // The formal pairing stands once a formula has closed. The display
        // overturns it only for a formula that is not mathematics or for a
        // last dollar that has not closed anything yet. Each frame from the
        // first closer on keeps the closed formulas; at the end prose, links
        // and emphasis equal those of the text with every dollar literal.
        const { kind, lead, seam, formula, wrap, tail } = data.pairing;
        const n = data.n;
        const v = data.b;
        const later = [
          v + '<y',
          'P(A | B)',
          '\\{' + v + ' | ' + v + ' > 0\\}',
          '| ' + v + '-y |',
          v + '[' + v + '+1](' + v + '-1)',
          v + '_i',
          'a<b_i',
          n + '^*',
          v + '=' + n,
        ][formula];
        const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
        const iso = (tex: string) => render(preprocessAIMDFrame('$' + tex + '$').text).text;
        let line: string;
        let texts: string[];
        let from: number;
        let prose: string;
        if (kind === 0) {
          // A charge, then a formula right after its dollar.
          const charge = [
            'Bill: $' + n + ' + tip ',
            'Price: $' + n + ' + shipping ',
            'A $' + n + ' + (fee) ',
            'USD $' + n + ' + fees ',
            'The cost is $' + n + ' + shipping ',
          ][lead];
          texts = [later];
          const end = [' holds.', ' and $z$.'][tail % 2];
          line = charge + '$' + later + '$' + end;
          prose = charge + end.replace('$z$', '');
          if (tail % 2) texts.push('z');
          from = charge.length + later.length + 2;
        } else if (kind === 1) {
          // A number closed after a space, a seam, then a second formula.
          const first = [n + '+2 ', n + ' + 2 ', '1+' + n + ' '][lead % 3];
          const joint = [
            ' <b>or</b> ',
            ' <span>and</span> ',
            ' as my_var and ',
            ' using user_id_1 and ',
            ' see https://example.com/a_b for ',
            ' and/or ',
            ' non-zero ',
            '-dimensional ',
            ' with (2) and ',
            ' for (a) and ',
            ' from (1) and ',
            ' [see][r_1] ',
            ' for x=1 and ',
          ][seam];
          texts = [first, later];
          line = 'Use $' + first + '$' + joint + '$' + later + '$.';
          prose = 'Use ' + joint + '.';
          // '$-d' may still open a formula; '-di' is a compound word.
          from = 'Use $'.length + first.length + 1 + (joint.startsWith('-') ? 3 : 0);
        } else if (kind === 2) {
          // Outer emphasis around a script, a prime or a product.
          const mark = ['**', '*', '__'][wrap];
          const inner = [n + '^*', '1 + f^*', n + "'", n + '* ' + v][lead % 4];
          texts = [inner, later];
          line = mark + 'Compute $' + inner + '$ and $' + later + '$.' + mark;
          prose = mark + 'Compute  and .' + mark;
          from = mark.length + 'Compute $'.length + inner.length + 1;
        } else {
          // A price with prose and no formula after it.
          const price = ['Price: $' + n + ' + 2 $', 'Total: $' + n + ' + 3 $', 'The total is $' + n + ' + 2 $'][
            lead % 3
          ];
          const after = [
            ' a day.',
            ' (net).',
            ' \u2014 see below.',
            ' <span>ok</span>.',
            ' I think.',
            ' per day.',
            ' is *odd*.',
            ' 10 times.',
            ' (in USD) per day.',
          ][tail];
          texts = [price.slice(price.indexOf('$') + 1, -1)];
          line = price + after;
          prose = price.slice(0, price.indexOf('$')) + after;
          from = line.length - 1;
        }
        const shown = texts.map(iso);
        for (let j = from; j <= line.length; j++) {
          const prefix = line.slice(0, j);
          const { text, tail: t } = frame(prefix);
          const view = render(t?.guarded ?? text);
          const open = probe(t);
          if (!(view.text + open.text).startsWith(shown[0]) || view.count + open.count > texts.length)
            throw new Error(JSON.stringify({ prefix, view, shown }));
        }
        const last = frame(line);
        const view = render(last.tail?.guarded ?? last.text);
        const want = literal(prose);
        const squash = (s: string) => s.replace(/\s+/g, '');
        if (view.text !== shown.join('') || squash(view.prose) !== squash(want.prose) || !sameMarkup(view, want))
          throw new Error(JSON.stringify({ line, view, shown, want }));
        metrics.pairings++;
      }
      {
        // A closed formula keeps its place from its closer on, whatever
        // number, amount or explicit formula came before it and whatever
        // prose follows. Expectations come from each formula alone and from
        // the text with every formula removed.
        const { table, lead, body, follow } = data.context;
        const n = data.n;
        const iso = (tex: string, explicit = false) =>
          render(preprocessAIMDFrame(explicit ? '\\(' + tex + '\\)' : '$' + tex + '$').text).text;
        const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
        const squash = (s: string) => s.replace(/\s+/g, '');
        // Parts: source text, with the TeX of a formula and whether it is
        // written \\(…\\).
        type Part = { source: string; tex?: string; explicit?: boolean };
        const text = (source: string): Part => ({ source });
        const math = (tex: string, explicit = false): Part => ({
          source: explicit ? '\\(' + tex + '\\)' : '$' + tex + '$',
          tex,
          explicit,
        });
        let parts: Part[];
        let cells: string[] | undefined;
        if (table) {
          const first = [math(String(n)), text('$5'), math(n + ' P(A | B)'), math('1+2 '), text('$10 + shipping')][
            lead % 5
          ];
          const second = ['P(A | B)', '\\{x | x > 0\\}', '| x-y |', 'x_i', 'P(A|B)'][body % 5];
          const link = follow % 2 ? '[see](/f_1) ' : '';
          parts = [text('| A | B |\n|---|---|\n| '), first, text(' | ' + link), math(second), text(' |')];
          cells = ['', '', first.tex === undefined ? '' : iso(first.tex), iso(second)];
        } else {
          const before = [
            [text('')],
            [text('Step '), math(String(n)), text(': ')],
            [text('Pay $' + n + ' and ')],
            [text('Let '), math('x=1', true), text('. ')],
            [text('Given '), math('n=2', true), text(', we have '), math(String(n)), text(' items and ')],
            [text('设 '), math(String(n)), text(' 个，')],
          ][lead];
          const tex = [
            n + '\\,\\text{米}',
            '\\text{单价}\\times ' + n,
            '{\x60}',
            'A[i][j] = ' + n,
            n + ' [x+1](x-1)',
            n + '[x+1][x-1]',
            n + ' + x sin (x) + y cos (x)',
            'rate',
            'xyz',
            '\\ce{A ->[a][b] B}',
            '\\ce{CO2 (gas) + H2O (liquid)}',
            n + "''",
            n + ' \\times 10^3',
            '2^' + data.b,
          ][body];
          const after = [
            [text('.')],
            [text(' is *even*.')],
            [text(' is <em>even</em>.')],
            [text(' ' + n + ' times.')],
            [text(' m/s today.')],
            [text('m/s today.')],
            [text(' items - see note.')],
            [text(' foo(bar).')],
            [text(', then '), math('z'), text('.')],
            [text(' **_or_** '), math('z'), text('.')],
            [text(' [see](/f_1) '), math('z'), text('.')],
            [text(' (in USD).')],
          ][follow];
          parts = [...before, math(tex), ...after];
        }
        let line = '';
        let prose = '';
        const closes: { at: number; shown: string }[] = [];
        for (const { source, tex, explicit } of parts) {
          line += source;
          if (tex === undefined) prose += source;
          else closes.push({ at: line.length, shown: iso(tex, explicit) });
        }
        for (let j = closes[0].at; j <= line.length; j++) {
          const prefix = line.slice(0, j);
          const { text, tail: t } = frame(prefix);
          const view = render(t?.guarded ?? text);
          const open = probe(t);
          const closed = closes.filter((c) => c.at <= j);
          if (
            !(view.text + open.text).startsWith(closed.map((c) => c.shown).join('')) ||
            view.count + open.count > closed.length + 1
          )
            throw new Error(JSON.stringify({ prefix, view, closed }));
        }
        const last = frame(line);
        const view = render(last.tail?.guarded ?? last.text);
        const want = literal(prose);
        if (
          view.text !== closes.map((c) => c.shown).join('') ||
          view.count !== closes.length ||
          squash(view.prose) !== squash(want.prose) ||
          !sameMarkup(view, want) ||
          (cells && JSON.stringify(view.cells) !== JSON.stringify(cells))
        )
          throw new Error(JSON.stringify({ line, view, closes, want, cells }));
        metrics.contexts++;
      }
      {
        // The next opener may flip the formal parity of the line. Every
        // closed formula stays with its own TeX from that opener on, the next
        // one previews as soon as its text says it is a formula, cells keep
        // their formulas and text, and a frozen header changes nothing.
        const { kind, first, alt, seam, later, third, bars, long } = data.chain;
        const n = data.n;
        const unvert = (s: string) => s.replaceAll('\\vert{}', '|');
        type Delimiter = '$' | '\\(' | '$$';
        const closer = { $: '$', '\\(': '\\)', $$: '$$' } as const;
        const alone = (tex: string, open: Delimiter = '$') => {
          const view = render(preprocessAIMDFrame(open + tex + closer[open]).text);
          return { shown: view.text, note: unvert(view.notes[0] ?? '') };
        };
        const literal = (s: string) => render(preprocessAIMDFrame(s.replaceAll('$', '\\$')).text);
        const squash = (s: string) => s.replace(/\s+/g, '');
        type Part = { source: string; tex?: string; delimiter?: Delimiter; preview?: boolean };
        const text = (source: string): Part => ({ source });
        // `preview`: the formula's own text is evidence once it has arrived.
        const math = (tex: string, preview = false, delimiter: Delimiter = '$'): Part => ({
          source: delimiter + tex + closer[delimiter],
          tex,
          delimiter,
          preview,
        });
        const laters = ['x_i', 'y_i + \\frac{a+b}{c}', '\\ce{H2O}', 'n=3', 'A=P(1+r)^3', 'x_1 + x_2'];
        let parts: Part[];
        let lead = '';
        let header = '';
        let quote = '';
        // Where the per-frame checks start, when not at the first closer.
        let wait: ((own: { open: number; at: number }[]) => number) | undefined;
        // `strict`: no amount of the line previews, whatever follows it.
        // `kept`: a preview that has started stays until its closer.
        // `waiting`: a charge may stay text until the formula after it closes.
        let strict = false;
        let kept = false;
        let waiting = false;
        if (kind === 0) {
          const firsts = ['2^n', '5\\%', '10 + x ', '2^{10}', '0.5 \\cdot x'];
          const seams = [
            ' with ' + n + ' times ',
            ' in ' + n + ' steps: ',
            ' for ' + n + ' days, ',
            ' (' + n + ' cases), ',
            ' = ' + n + ' bytes, ',
            ' ' + n + ' times; ',
            ' is ' + n + ' when ',
            ' mod ' + n + ' gives ',
          ];
          parts = [
            ...[[text('Compare ')], [text('We get ')], [text('Let '), math('k=1', false, '\\('), text('. Take ')]][
              seam % 3
            ],
            math(firsts[first]),
          ];
          parts.push(text(seams[seam % 8]), math(laters[later], true));
          if (third) parts.push(text(seams[(seam + 3) % 8]), math(laters[(later + 1) % 6], true));
          parts.push(text('.'));
        } else if (kind === 1) {
          // A charge after a stated price stays literal from the dollar after
          // it on, whatever the word set off after that dollar.
          const loose = [' xy ', ' rate ', ' ab ', ' x_i ', ' cost ', ' or '][alt];
          parts = [
            [
              text('It costs $' + n + ' if '),
              text('Price: $10 + tip '),
              text('Bill: $' + n + ' + shipping '),
              text('Pay $' + n + ' in 3 days: '),
              text(third ? 'Total $10 + (fee) ' : 'Bill: $10 + (fee) '),
            ][first],
            math(loose),
            text([' and ', ' per hour, so ', ' is small; '][seam % 3]),
            math(laters[later], true),
            text('.'),
          ];
        } else if (kind === 2) {
          parts = [
            text(['The speed is ', 'We get ', 'Then '][later % 3]),
            math(n + [' + x ', ' - y ', ' + 2x '][first % 3]),
            text([' m/s.', ' m/s for the next 10 seconds.', ' km/h today.', ' kg / day, so '][seam % 4]),
          ];
          if (seam % 4 === 3) parts.push(math(laters[later], true), text('.'));
        } else if (kind === 3) {
          const cell = [
            math(String(n)),
            text('$5'),
            math('1+2 '),
            math('2 + x '),
            text('$10 + shipping'),
            math(n + ' + | x - y |'),
          ][alt];
          const second = [
            n + ' | 4',
            'a | b',
            '\\langle x | y \\rangle',
            '\\left. x^2 \\right|_0^1',
            'f(x)\\big|_{x=0}',
            'P(A | B)',
            '|x| + 1',
            'x_i',
            ' | x | ',
            ' | x | + 1',
            '1 + | x |',
            n + ' + | a - b |',
          ][seam];
          header = bars ? '| A | B |\n|---|---|\n' : 'A | B\n---|---\n';
          parts = [text(header + (bars ? '| ' : '')), cell, text(' | '), math(second), text(bars ? ' |' : '')];
          if (third) parts.push(text('\n\nNext '), math(n + ' | 4'), text(' and '), math('x_i', true), text('.'));
          if (long) lead = 'See $u^2$. ' + 'These are the possible outcomes. '.repeat(16).trimEnd() + '\n\n';
        } else if (kind === 4) {
          parts = third
            ? [
                text('Use '),
                math('1+2 '),
                text([' [a](b) ', ' [here](u) ', ' [1](#fn1) ', ' `code` ', ' [ab](cd) ', ' [go to](x) '][alt]),
                math(laters[later], true),
                text('.'),
              ]
            : [
                text('Use '),
                math(
                  n +
                    [
                      ' [\\frac{a}{b}](x+1)',
                      ' [x+1](x/2)',
                      ' [\\sin x](x-1)',
                      ' [x+1](0.5)',
                      ' [\\alpha + 1](x-1)',
                      ' [xy](x-1)',
                      ' [pq](x/2)',
                    ][(first + alt) % 7]
                ),
                text(' and '),
                math(laters[later], true),
                text('.'),
              ];
        } else if (kind === 5) {
          // The formula holding the backtick and the next one each written
          // with any delimiter, on one line or across a line break.
          const delimiters: Delimiter[] = ['$', '\\(', '$$'];
          parts = [
            text(['Step ', 'Pay $5 and '][seam % 2]),
            ...(seam % 2 ? [] : [math(String(n)), text(': evaluate ')]),
            math(
              ['\\text{\x60\x60}', '{\\\x60{x}}', '\\text{\x60}', '\\text{a\x60}'][first % 4],
              false,
              delimiters[alt % 3]
            ),
            text(third ? '.\nNext: ' : ' and '),
            math(laters[later], true, delimiters[Math.floor(alt / 2) % 3]),
            text('.'),
          ];
        } else if (kind === 6) {
          // Algebra without a stated price: the first formula stays while
          // the next one, set off by spaces, is typed, paused on and closed.
          parts = [
            text(['Compute ', 'Choose ', 'Let ', 'Then '][seam % 4]),
            math(['2 + xy ', '1 + abc ', '2 + x ', '1 + 2 ', 'a + bcd '][first]),
            text([' and ', ' or ', ' so '][later % 3]),
            math([' xy ', ' rate ', ' ab ', ' x_i ', ' x_i + y^2 ', ' n '][alt]),
            text('.'),
          ];
        } else if (kind === 8) {
          // A formula whose own bars follow a coefficient, a command or
          // another bar, crossed with its place in the row, the number of
          // columns, outer bars and a frozen header. Next to it a formula,
          // a price or text; or the same bars as cells after a price.
          const own = [
            n + '|x|',
            n + ' |x|',
            n + ' | x |',
            n + ' | x | ',
            n + ' | 3 | ',
            n + '|x-y|',
            n + '|x|+3|y|',
            n + 'x|y|',
            n + '(x+1)|x|',
            n + '\\cdot |x|',
            n + '\\times|x|',
            n + '\\left|x\\right|',
            n + '||x||',
            n + ' + |1 - |x||',
            n + '|x|^2',
            '|x||y|',
            'a|x|',
            n + ' | 6',
            // Next to a bar: the argument of a script, a letter of another
            // script, a sign; a command or a sign that reads both ways.
            n + '|x^*|',
            n + '|f^+|',
            n + '||x^*||',
            n + ' + |x^-|',
            n + '|x_i^*|',
            n + '|x_*|',
            n + '|α|',
            n + '|α + y|',
            n + '|β+γ|',
            n + '|x−α|',
            '|a \\cdot |b||',
            n + '|e^-|x||',
            // Two bars that read both ways, each with its own role.
            n + '|a \\cdot |x^*||',
            n + '|\\alpha| + |a \\cdot |b||',
            n + '|a \\times |\\alpha||',
            '|a \\cdot |x^*||',
            n + '|a\\cdot|\\beta||',
            n + '|a \\cdot |x^-||',
          ][(seam + 6 * first) % 36];
          const place = later % 3;
          const columns = place === 2 || third ? 3 : 2;
          const titles = ['A', 'B', 'C'].slice(0, columns);
          // The same table inside a block quote: each row after its marker.
          quote = later >= 3 ? '> ' : '';
          header = bars
            ? quote + '| ' + titles.join(' | ') + ' |\n' + quote + '|' + '---|'.repeat(columns) + '\n'
            : quote + titles.join(' | ') + '\n' + quote + titles.map(() => '---').join('|') + '\n';
          const other = [math('x_i'), text('$5'), text('yes'), math('y_i', true)][alt % 4];
          const cellsOf =
            alt === 5
              ? // The bars are cells: a price, a cell, a formula.
                [text('$' + n), text(['x', '3', 'b', '1 kg'][first % 4]), math('y_i', true)]
              : place === 0
                ? [math(own), ...(columns === 3 ? [text('b')] : []), math('y_i', true)]
                : place === 1
                  ? [...(columns === 3 ? [text('b')] : []), other.tex === undefined ? other : math('x_i'), math(own)]
                  : [math('x_i'), math(own), other];
          if (alt === 5)
            header = bars
              ? quote + '| A | B | C |\n' + quote + '|---|---|---|\n'
              : quote + 'A | B | C\n' + quote + '---|---|---\n';
          parts = [text(header + quote + (bars ? '| ' : ''))];
          for (const [k, cell] of cellsOf.entries()) parts.push(...(k ? [text(' | ')] : []), cell);
          if (bars) parts.push(text(' |'));
          if (long) lead = 'See $u^2$. ' + 'These are the possible outcomes. '.repeat(16).trimEnd() + '\n\n';
          // Three columns leave room for a price and two cells: the closing
          // dollar alone decides nothing there, the space after it does.
          wait = (own) => (alt === 5 ? header.length + lead.length : own[0].at + (columns === 3 ? 1 : 0));
        } else if (kind === 9) {
          // An explicit formula typed after a stated price, with or without
          // a formula between them: the charge stays literal, a closed
          // formula stays, and the explicit one previews from its opener
          // through half of its closer.
          const delimiter: Delimiter = third ? '$$' : '\\(';
          // What touches the explicit opener: a space, or punctuation of
          // either width right after the formula before it or after a word.
          const mark = ['', '(', ':', ',', '，', '（', ';', '：', '['][seam % 9];
          const word = (s: string) => (mark ? (long ? '' : s.trimEnd() + ' ') + mark : s);
          const between = [
            [text(mark)],
            [math('x_i'), text(word(', so '))],
            [math(' rate '), text(word(', so '))],
            [math('\\text{\x60\x60}'), text(word(' and '))],
            [math('x_i', false, '\\('), text(word(' then '))],
            [math(' xy '), text(word(' and '))],
          ][alt];
          parts = [
            [
              text('Price: $10 + tip '),
              text('Bill: $' + n + ' + shipping '),
              text('It costs $' + n + ' if '),
              text('Total $10 + (fee) '),
              text('Pay $' + n + ' in 3 days: '),
            ][first],
            ...between,
            math(laters[later], true, delimiter),
            text('.'),
          ];
          wait = (own) => own[0].open + 1;
        } else if (kind === 10) {
          // After a stated price: arithmetic is a formula from its closer
          // on; a charge in its own words that its cell's bar closes is
          // one from that bar on; a clause after a charge is never one.
          const stated = ['The total is ', 'Price: ', 'Bill: ', 'Total: '][seam % 4];
          if (first < 3) {
            // The product stands last, between constants or first; or the
            // arithmetic multiplies or divides numbers. What follows is
            // prose, or a formula written with any delimiter.
            const sums = [
              ['1 + 2xy ', '2 + xy ', '1+2 xy ', n + ' * 4 ', n + ' + 2x ', '3 * 4 = 12 '],
              ['1 + 2xy - 3 ', '1+xy+3 ', '1 + 2 xy - 3 ', '1 + 2xy + 2yz - 8 ', n + ' + 3ab - 4 ', '1 + 2xy / 3 '],
              ['2 xy + 1 ', '2xy + ' + n + ' ', '12 / 4 ', '3 × 4 ', n + ' + 3.5 * 2 ', '1 + 3 - 2xy '],
            ][first][alt];
            const delimiter = (['$', '\\(', '$$'] as const)[Math.floor(seam / 4)];
            parts = [
              text(stated),
              math(sums),
              ...(third
                ? [text(' when '), math('x=1, y=2', true, delimiter), text('.')]
                : [text([' per order.', ' for each.', '.', ' units per box.', ' .', ' is positive.'][later])]),
            ];
          } else if (first === 3) {
            // More text of the cell may follow the charge, and the table may
            // stand in a block quote: the cell's bar closes the charge.
            quote = bars ? '> ' : '';
            header = quote + '| A | B |\n' + quote + '|---|---|\n';
            const more = third ? ' total' : '';
            parts = [
              text(header + quote + '| ' + stated.trim() + ' '),
              math(['10 + tip ', '10 + fees ', '1 + abc '][alt % 3]),
              text(more + ' | ' + ['see ', '', 'so '][later % 3]),
              math(laters[seam % 6], true),
              text(' |'),
            ];
            wait = (own) => own[0].at + more.length + 2;
          } else if (alt >= 3) {
            // Arithmetic that goes on into an equation, a clause or a word
            // before the next dollar is not complete: both amounts are
            // prices, in every frame.
            parts = [
              text(stated + '$' + n + ' * 4' + [' = $12, and ', ', then $2 more, so ', ' for $5 or '][alt - 3]),
              math(laters[later], true),
              text('.'),
            ];
            wait = () => 1;
          } else {
            parts = [
              text(stated),
              math(['10 + tip ', '10 + fees ', '1 + abc '][alt % 3]),
              text([' and see ', ' and then ', ' so we get '][later % 3]),
              math(laters[seam % 6], true),
              text(' here.'),
            ];
            wait = (own) => own[1].open + 2;
          }
        } else if (kind === 11) {
          if (first < 3) {
            // A product with a space before its star only: the formula
            // previews once the text after the star is mathematics, alone or
            // after another formula, and is never taken back before its
            // closer, also when two stars look like a span.
            const product = [
              n + ' *x + 3 = 7',
              '2 *x + \\frac{a+b}{c+d} = ' + n,
              'x^2 + ' + n + ' *xy* z + 3 = 5',
              n + ' *x^2 + 3*x = 5',
              '2 *x* 3 + x^2 = ' + n,
              'y = a *x_i + b_j',
            ][alt];
            parts = [
              ...[
                [text('Solve ')],
                [text('Since '), math('u^2'), text(', solve ')],
                [text('Compare '), math('2^n'), text(' with ' + n + ' times ')],
              ][first],
              math(product, true),
              ...(third ? [text([' and ', ', then ', '; so '][seam % 3]), math(laters[later], true)] : []),
              text('.'),
            ];
            kept = true;
          } else {
            // Emphasis after an amount is Markdown in every frame; the
            // formula after it previews and closes.
            parts = [
              text(
                [
                  'Shipping is $4.99 *only* in the US; ',
                  'It is $' + n + ' *today* and *tomorrow* too, ',
                  'Price: $10 *now*, or $' + n + ' _later_; ',
                  'Pay $' + n + ' *or* $6, ',
                ][seam % 4] + ['then ', 'see [fees](/fees) ', 'so '][later % 3]
              ),
              math(laters[alt], true),
              text('.'),
            ];
            strict = true;
          }
          wait = () => 1;
        } else if (kind === 12) {
          if (first < 2) {
            // A number with a unit between two dollars, in Han text, kana,
            // hangul or a mix of them, in the prose of a language: a formula
            // from its closer on when the pair is set off by spaces, and
            // from the character after its closer when it touches the text.
            const unit = [
              '10米',
              '10 个',
              '100元',
              n + '公尺',
              '100円',
              '10米=1000厘米',
              n + ' + x元',
              '10メートル',
              '10미터',
              '10米터',
              n + '個',
              '10\\,\\mathrm{m}',
            ][seam];
            const around = [
              ['边长为 ', ' 的正方形，面积为 ', ' 平方米。'],
              ['一辺が ', ' の正方形の面積は ', ' です。'],
              ['한 변의 길이가 ', ' 인 정사각형의 넓이는 ', ' 입니다.'],
              ['邊長為 ', '，面積為 ', '。'],
              ['For a side of ', ', the area is ', '.'],
              ['Si el lado mide ', ', el área es ', '.'],
            ][alt];
            const touching = first === 1 && alt < 4;
            const side = (s: string) => (touching ? s.trim() : s);
            parts = [
              text(side(around[0])),
              math(unit),
              text(side(around[1])),
              math(laters[later], true),
              text(side(around[2])),
            ];
            wait = (own) => (touching ? own[0].at + 1 : 1);
          } else if (first < 4) {
            // Two prices in a sentence of each language, with or without
            // spaces around the dollars: text on every dollar.
            const prices = [
              '价格为 $10，运费为 $' + n + '，总费用为 ',
              '价格为$10，运费为$' + n + '，总费用为',
              '满$100减$20，再满$200减$' + n + '，记 ',
              '価格は $10、送料は $' + n + '、合計は ',
              '価格は$10で、送料は$' + n + 'です。合計は',
              '가격은 $10.50이고 배송비는 $' + n + '입니다. 합계는 ',
              'El precio es de $10 más $' + n + ' de envío, así que ',
              'Der Preis beträgt $10 zuzüglich $' + n + ' Versand, also ',
              'Le prix est de $10, la livraison coûte $' + n + ' et le total est de ',
              'Pretium est $10 sine vectūrā et $' + n + ' pro vectūrā, ergo ',
              'Coût : $' + n + ' à l’unité, soit ',
              'The price is $10, shipping is $' + n + ', and the total is ',
            ][seam];
            parts = [text(prices), math(laters[later], true), text('.')];
            strict = true;
            wait = () => 1;
          } else {
            // A charge in Han text before a spaced dollar is a formula once
            // the line is complete. Until the next formula closes, the prose
            // between them is never one.
            parts = [
              text(['总价为 ', '费用是 ', '合计 '][alt % 3]),
              math(['10 + 运费 ', n + ' + 税 ', '10 + 小费 '][seam % 3]),
              text(['，而公式 ', ' 左右，而 ', ' 以及 '][later % 3]),
              math(laters[later], true),
              text(' 成立。'),
            ];
            waiting = true;
            wait = (own) => own[1].at;
          }
        } else if (kind === 13) {
          const nb = bars ? '\u00a0' : '\u202f';
          if (first < 2) {
            // Stars around factors, or a quantity set equal to something,
            // after a number: the formula previews once its own text says
            // so, is never taken back, is taken over on its closer and stays
            // while the next one is typed, in the prose of each language,
            // composed or decomposed.
            const formula = (
              first === 0
                ? [
                    n + ' *xy* z + 3 = 5',
                    '2 *x_i* y + 3 = ' + n,
                    'a = ' + n + ' *xy* z + 3',
                    n + ' *ab* c = 12',
                    '5 *x_i* + ' + n,
                    n + ' *pq* r + 1 = 7',
                  ]
                : [
                    '1米=' + n + '00厘米',
                    n + '米=\\frac{' + n + '}{1000}千米',
                    n + 'm=' + n + '00cm',
                    '1 m = ' + n + '00 cm',
                    '1メートル=100センチメートル',
                    n + '미터=' + n + '00센티미터',
                    n + '米 + \\frac{a}{b} = 2米',
                  ]
            )[(alt + (first && seam % 2 ? 6 : 0)) % (first ? 7 : 6)];
            const around = [
              ['Solve ', ' and then ', '.'],
              ['Resuelve ', ', ¿y luego ', '?'],
              ['Löse ', ' für die Größe ', '.'],
              ['On résout' + nb + ': ', ' puis ', '.'],
              ['Sī ', ', tum ārea est ', '.'],
              ['已知 ', '，再代入 ', '。'],
              ['已知：', '，再代入', '。'],
              ['換算時 ', '，再求 ', '。'],
              ['例えば ', ' を解き、', ' を求めます。'],
              ['먼저 ', ' 를 풀고 ', ' 를 구합니다.'],
              ['Given ', '; so ', '.'],
              ['Mit ', ', also ', '.'],
            ][seam].map((s) => s.normalize(long ? 'NFD' : 'NFC'));
            parts = [
              text(around[0]),
              math(formula, true),
              ...(third ? [text(around[1]), math(laters[later], true)] : []),
              text(around[2]),
            ];
            kept = true;
          } else if (first < 4) {
            // The sign after an amount and a no-break space is text on
            // every frame; the link and the formula after it are kept.
            const prices = [
              'Le prix est de 10,50' + nb + '$ et le taux est ',
              'Le prix est de 10,50' + nb + '$ plus ' + n + nb + '$ de frais de port. Le total est ',
              'Le prix est de ' + n + nb + '$. Le taux est ',
              'Coût : ' + n + ',50' + (seam % 2 ? ' ' : nb) + '$ à l’unité, soit ',
              'Le prix est de 10,50' + nb + '$ et le taux est [ici](/doc)' + nb + ': ',
              'Le prix est de 1' + nb + '000,50' + nb + '$ (voir [ici](/doc?a=' + n + '_b)) et ',
            ][alt].normalize(long ? 'NFD' : 'NFC');
            parts = [text(prices), math(laters[later], true), text('.')];
            strict = true;
          } else {
            // After the same number and space a dollar still opens a
            // formula, set off by spaces or not, and closes one.
            parts =
              alt < 3
                ? [
                    text(['Exercice ' + n, 'La mesure 10,50', 'Exercice 2'][alt] + nb),
                    math([' x_i=5 ', 'x_i=5', ' x ', ' \\alpha '][seam % 4], seam % 4 === 1),
                    text(' et '),
                    math(laters[later], true),
                    text('.'),
                  ]
                : [text('On a '), math('x = ' + n + nb, true), text(' et '), math(laters[later], true), text('.')];
          }
          wait = () => 1;
        } else if (kind === 14) {
          const nb = bars ? '\u00a0' : '\u202f';
          // Before a trailing sign: either no-break space, or a plain one.
          const sp = [nb, nb, ' '][seam % 3];
          const around = [
            ['Solve ', ' and then ', '.'],
            ['Resuelve ', ', ¿y luego ', '?'],
            ['Löse ', ' für die Größe ', '.'],
            ['On résout' + nb + ': ', ' puis ', '.'],
            ['Sī ', ', tum ārea est ', '.'],
            ['已知 ', '，再代入 ', '。'],
            ['已知：', '，再代入', '。'],
            ['換算時 ', '，再求 ', '。'],
            ['例えば ', ' を解き、', ' を求めます。'],
            ['먼저 ', ' 를 풀고 ', ' 를 구합니다.'],
            ['Given ', '; so ', '.'],
            ['Mit ', ', also ', '.'],
          ][seam].map((s) => s.normalize(long ? 'NFD' : 'NFC'));
          if (first === 0) {
            // A pair set off by spaces after a numbered heading, with an
            // operator between its operands: a formula from its closer on,
            // and the link and the formula after it are the line's own.
            const heading = [
              'Exercice',
              'Ejercicio',
              'Aufgabe',
              'Exercitium',
              'Exercise',
              '练习',
              '練習',
              '演習',
              '연습',
              'Capitulum secūndum',
              'Übung',
              'Leçon',
            ][seam].normalize(long ? 'NFD' : 'NFC');
            const pair = ['xy - z', 'AB / CD', 'xy × z', 'AB · CD', 'xy - ' + n, '(x + ' + n + ') / y'][alt];
            parts = [
              text(heading + ' ' + n + nb),
              math(' ' + pair + ' '),
              text(third ? ' puis [vérifiez](/doc) ' : ' et '),
              math(laters[later], true),
              text('.'),
            ];
            // Keep the original pair when the next heading introduces
            // a detached sign, an absolute value or a function call.
            const next = ['- x + 3 = 0', '| x | = ' + n, 'sin(' + n + 'x)', 'log(' + n + ')', 'f(x, y)', 'cos(x + 1)'][
              alt
            ];
            parts.push(text(' ' + heading + ' ' + n + sp), math(' ' + next + ' '), text(' [check](/doc).'));
            // Vary call order and the tail of an absolute value, both
            // beside a formula and after a number, in prose or in a row.
            const calls = ['cos(' + n + ')', 'sin(2x)'];
            const sum = (bars ? calls : calls.reverse()).join(' + ');
            const tail = ['+ ' + n, '- ' + n, '\\le ' + n, '+ 1 = ' + n][seam % 4];
            const expr = [sum, sum + ' = 1', '- 2 + 3 = 1', '| x | ' + tail][alt % 4];
            if (long) {
              header = '| A | B |\n|---|---|\n';
              parts.push(text('\n\n'), text(header + '| '));
            } else parts.push(text(' '));
            if (third) parts.push(text(heading + ' ' + n + sp));
            else parts.push(math('x'), text(' '));
            parts.push(math(' ' + expr + ' '));
            if (long) parts.push(text(' ' + n + sp), math(' | x | + | y | '));
            parts.push(text(long ? ' | [A](/doc) |' : ' [next](/doc).'));
          } else if (first === 1) {
            // A trailing amount is text on every frame among punctuation,
            // emphasis, an elision or another amount; emphasis, the link
            // and the formula after it are kept.
            const prices = [
              'Le prix est de 10,50~$, *hors taxes*, et le taux est ',
              'Le prix est de **' + n + ',50~$**, et le taux est ',
              'Le prix est de ' + n + '~$ + 2~$ de livraison. Le total est ',
              'Prix : ' + n + '~$, 20~$ ou 30~$ ; le taux est ',
              'Le prix est de ' + n + '~$ l’unité, c’est ',
              'Le prix est de ' + n + '~$ hors **taxes**. Le taux est [ici](/doc) : ',
            ][alt]
              .replaceAll('~', sp)
              .normalize(long ? 'NFD' : 'NFC');
            parts = [text(prices), math(laters[later], true), text('.')];
            strict = true;
          } else if (first === 2) {
            // A formula that starts with a number keeps its opener when a
            // trailing amount follows its closer.
            const formula = ['5 + x', '8.29 \\times ' + n, n + ' \\times 5', n + ' + x', '5 - y', n + '0 \\div 2'][alt];
            parts = [
              text('Pour '),
              math(formula, true),
              text(' articles, le prix est de ' + n + sp + '$' + (third ? ' ; on pose ' : '.')),
              ...(third ? [math(laters[later], true), text('.')] : []),
            ];
            // A computed amount ends with the same currency sign.
            parts.push(
              text(' Total : '),
              math(n + ' \\times 2 = ' + n * 2, true, bars ? '$' : '\\('),
              text(sp + '$ [TTC](/doc).')
            );
          } else {
            // Stars around factors before a factor in parentheses or an
            // equation, or a sum of quantities set equal to one: previewed
            // once its own text says so, taken over on its closer, kept.
            const formula = (
              first === 3
                ? [
                    n + ' *xy* (z + 3) = 5',
                    '2 *xy* (z-' + n + ') = 5',
                    n + ' *xy* (a+b)(c+d) = 5',
                    n + ' *xy* + 3 = 5',
                    '2 *ab* = 1' + n,
                    n + ' *xy* (1 + (z-3)) = 5',
                  ]
                : [
                    '1米 + ' + n + '米 = 9米',
                    n + 'm + 2m = 9m',
                    '1 m + ' + n + ' m = 9 m',
                    '1メートル + 2メートル = 3メートル',
                    n + '미터 + 2미터 = 9미터',
                    n + '公尺 + 2公尺 = 9公尺',
                  ]
            )[alt];
            parts = [
              text(around[0]),
              math(formula, true),
              ...(third ? [text(around[1]), math(laters[later], true)] : []),
              text(around[2]),
            ];
            kept = true;
          }
          wait = () => 1;
        } else {
          // An explicit formula between single dollars, and a $$ closer that
          // arrives one dollar at a time.
          const delimiters: Delimiter[] = ['\\(', '$$'];
          parts = third
            ? [
                text('Compare '),
                math(['2^n', '5\\%', '0.5 \\cdot x', '2^{10}', 'k=1'][first]),
                text(' with '),
                math(laters[(later + 1) % 6], false, delimiters[alt % 2]),
                text(' and ' + n + ' times '),
                math(laters[later], true),
                text('.'),
              ]
            : [
                text('Use '),
                math(['2', '2^n', 'x', '5\\%', 'k=1'][first]),
                ...(alt % 2 ? [text(' and '), math('y_i', false, '\\(')] : []),
                text(' then '),
                math(laters[later], true, '$$'),
                text('.'),
              ];
        }
        let line = lead;
        let prose = lead.replace(/\$u\^2\$/, '');
        const closes: {
          open: number;
          at: number;
          prose: string;
          shown: string;
          note: string;
          preview: boolean;
          delimiter: Delimiter;
        }[] = [];
        if (lead) {
          const open = lead.indexOf('$u^2$');
          closes.push({
            open,
            at: open + 5,
            prose: lead.slice(0, open),
            ...alone('u^2'),
            preview: false,
            delimiter: '$',
          });
        }
        for (const part of parts) {
          const open = line.length;
          line += part.source;
          if (part.tex === undefined) prose += part.source;
          else
            closes.push({
              open,
              at: line.length,
              prose,
              ...alone(part.tex, part.delimiter),
              preview: !!part.preview,
              delimiter: part.delimiter ?? '$',
            });
        }
        const look = (prefix: string, latexPreprocessor?: (s: string) => string) => {
          const { text: formal, tail: t } = preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor });
          const body = render(t?.guarded ?? formal);
          const open = probe(t);
          return {
            ...body,
            formal,
            guarded: t?.guarded,
            tex: t?.marker ? t.tex : undefined,
            text: body.text + open.text,
            count: body.count + open.count,
            notes: [...body.notes, ...open.notes].map(unvert),
            body: { count: body.count, notes: body.notes.map(unvert) },
            cellNotes: body.cellNotes.map((notes) => notes.map(unvert)),
            previewAt: t?.marker ? t.start : undefined,
          };
        };
        const done = look(line);
        // The cells of the table's body row as the parts write them, never
        // as the line under test renders them: a bar in a text part ends a
        // cell. Each has its formulas, its text and the frame at which its
        // closing bar has arrived; the header's cells come first.
        const columns = header ? header.split('\n')[1].split('-|-').length : 0;
        const wanted: { glyphs: string; notes: string[]; text: string; end: number }[] = [];
        {
          let at = lead.length;
          let cell: (typeof wanted)[number] | undefined;
          let row = false;
          const begin = () => (cell ??= wanted[wanted.push({ glyphs: '', notes: [], text: '', end: Infinity }) - 1]);
          const end = (at: number) => {
            if (cell) cell.end = at;
            cell = undefined;
          };
          for (const part of header ? parts : []) {
            if (part.tex !== undefined) {
              at += part.source.length;
              if (!row) continue;
              const formula = alone(part.tex, part.delimiter);
              begin().glyphs += formula.shown;
              cell!.notes.push(formula.note);
              continue;
            }
            let body = part.source;
            if (body.startsWith(header)) {
              at += header.length;
              body = body.slice(header.length);
              row = true;
              if (quote && body.startsWith(quote)) {
                at += quote.length;
                body = body.slice(quote.length);
              }
              // The bar that opens a row with outer bars starts its first cell.
              if (/^\|/.test(body)) {
                at++;
                body = body.slice(1);
              }
            }
            for (const c of body) {
              at++;
              if (c === '\n') {
                end(at - 1);
                row = false;
              } else if (row && c === '|') {
                begin();
                end(at);
              } else if (row) {
                if (/\S/.test(c)) begin();
                if (cell) cell.text += c;
              }
            }
          }
          end(at);
        }
        // Each formula's TeX in the cell it belongs to.
        const places = wanted.flatMap((cell, k) => cell.notes.map((note) => [k + columns, note] as const));
        // A charge after a stated price, or algebra, may wait for the dollar
        // after it; from there on, and for every frame of the line, each
        // formula has one owner: the Markdown holds only closed formulas, in
        // their own cells; a preview is the next formula's; the prose before
        // a formula being typed is all there.
        const own = closes.slice(lead ? 1 : 0);
        const from = wait ? wait(own) : kind === 1 ? own[0].open + 1 : kind === 6 ? own[1].open + 1 : own[0].at;
        const pause = kind === 10 && first === 4 && alt < 3 ? own[1].open + 1 : -1;
        let held = -1;
        const before = new Map<string, string>();
        const proseBefore = (s: string) => {
          if (!before.has(s)) before.set(s, squash(literal(s).prose));
          return before.get(s)!;
        };
        for (let j = 1; j <= line.length; j++) {
          const prefix = line.slice(0, j);
          const view = look(prefix);
          const closed = closes.filter((c) => c.at <= j);
          const next = closes[closed.length];
          const shown = closed.map((c) => c.shown).join('');
          const cells = view.cellNotes.flatMap((notes, cell) => notes.map((note) => [cell, note] as const));
          const taken = kept && !!next && held === next.open && view.previewAt !== next.open;
          if (next && view.previewAt === next.open) held = next.open;
          const stray =
            taken ||
            (strict && view.previewAt !== undefined && view.previewAt !== next?.open) ||
            view.body.count > closed.length ||
            JSON.stringify(view.body.notes) !== JSON.stringify(closed.map((c) => c.note).slice(0, view.body.count)) ||
            // An amount still open with an operator after it ($10 + s) may be
            // algebra until a word shows: its tail is the only other preview.
            (view.previewAt !== undefined &&
              view.previewAt !== next?.open &&
              (closes.some((c) => c.open === view.previewAt) || !/^\$\d/.test(line.slice(view.previewAt)))) ||
            (pause === j
              ? // A pause on the dollar after a charge and a clause: nothing
                // is a formula, and all of the line is there as text.
                view.count > 0 || squash(view.prose) !== squash(prefix)
              : !!next &&
                j > next.open &&
                !squash(view.prose).startsWith(proseBefore(next.prose)) &&
                !(waiting && squash(view.prose).startsWith(proseBefore(line.slice(0, next.open))))) ||
            JSON.stringify(cells) !== JSON.stringify(places.slice(0, cells.length)) ||
            // A cell whose closing bar has arrived holds its own formulas,
            // TeX and text, whichever formula is being typed.
            wanted.some(
              (cell, k) =>
                cell.end <= j &&
                JSON.stringify([
                  view.cells[k + columns],
                  view.cellNotes[k + columns],
                  squash(view.cellProse[k + columns] ?? ''),
                ]) !== JSON.stringify([cell.glyphs, cell.notes, squash(literal(cell.text).prose)])
            ) ||
            // An explicit formula marked for preview is the tail from its
            // first character on and shows all its text while its closer
            // arrives.
            (!!next?.preview &&
              next.delimiter !== '$' &&
              j > next.open + next.delimiter.length &&
              (view.previewAt !== next.open ||
                (j >= next.at - next.delimiter.length &&
                  (view.text !== shown + next.shown || view.count !== closed.length + 1))));
          const failed =
            stray ||
            (j >= from &&
              (!view.text.startsWith(shown) ||
                view.count > closed.length + 1 ||
                JSON.stringify(view.notes.slice(0, closed.length)) !== JSON.stringify(closed.map((c) => c.note)) ||
                (next?.preview &&
                  next.at === j + 1 &&
                  (view.text !== shown + next.shown || view.count !== closed.length + 1))));
          if (failed) throw new Error(JSON.stringify({ prefix, view, closed, next, stray }));
          if (j >= from && next?.preview && next.at === j + 1) metrics.previews++;
        }
        const want = literal(prose);
        // Every body cell of the row, padded to the table's columns.
        const cellsWanted = header
          ? [
              ...Array.from({ length: columns }, () => ''),
              ...Array.from({ length: columns }, (_, k) => wanted[k]?.glyphs ?? ''),
            ]
          : undefined;
        if (
          done.text !== closes.map((c) => c.shown).join('') ||
          done.count !== closes.length ||
          JSON.stringify(done.notes) !== JSON.stringify(closes.map((c) => c.note)) ||
          squash(done.prose) !== squash(want.prose) ||
          !sameMarkup(done, want) ||
          // The literal text of a row that starts with a formula and has no
          // outer bars loses its first, empty cell: there the text of each
          // cell was checked above against the parts.
          ((kind !== 8 || bars) && JSON.stringify(done.cellProse) !== JSON.stringify(want.cellProse)) ||
          (cellsWanted && JSON.stringify(done.cells.slice(0, 2 * columns)) !== JSON.stringify(cellsWanted))
        )
          throw new Error(JSON.stringify({ line, done, closes, want, cellsWanted }));
        if (kind >= 13) {
          // The line with no stream is the same line: the last frame of a
          // stream says nothing about what a trailing amount does once the
          // stream has ended.
          const still = render(preprocessAIMDFrame(line).text);
          if (
            still.text !== closes.map((c) => c.shown).join('') ||
            JSON.stringify(still.notes.map(unvert)) !== JSON.stringify(closes.map((c) => c.note)) ||
            squash(still.prose) !== squash(want.prose) ||
            !sameMarkup(still, want)
          )
            throw new Error(JSON.stringify({ line, still, closes, want }));
        }
        if (lead) {
          // The header frozen before, at or after its delimiter row, with
          // the default threshold, reads as a fresh frame at every closer.
          const delimiter = line.indexOf('\n', line.indexOf('---')) + 1;
          const same = (a: ReturnType<typeof look>, b: ReturnType<typeof look>) =>
            JSON.stringify([a.formal, a.guarded, a.tex, a.text, a.cells, a.cellProse, a.notes]) ===
            JSON.stringify([b.formal, b.guarded, b.tex, b.text, b.cells, b.cellProse, b.notes]);
          for (const cut of [lead.length - 2, lead.length, delimiter, line.length]) {
            const latexPreprocessor = createIncrementalLatexPreprocessor();
            look(line.slice(0, cut), latexPreprocessor);
            for (const j of [...closes.map((c) => c.at).filter((at) => at >= cut), line.length]) {
              const prefix = line.slice(0, j);
              const a = look(prefix, latexPreprocessor);
              if (!same(a, look(prefix))) throw new Error(JSON.stringify({ cut, prefix, a }));
            }
          }
        }
        metrics.chains++;
      }
      if (preprocessAIMDFrame(raw, { math: false, streaming: true, latexPreprocessor }).text !== raw)
        throw new Error(raw);
      if (frozen) metrics.frozen++;
      if (data.inner.length && ['fraction', 'index', 'root', 'bracket', 'matrix'].includes(data.shape))
        metrics.nested++;
      counts[index]++;
      families.set(data.shape, (families.get(data.shape) ?? 0) + 1);
      distinct.add(body);
    });
    beat.finish();
    report('counts', {
      seed,
      runs,
      counts,
      families: Object.fromEntries(families),
      metrics: { ...metrics, distinctTex: distinct.size },
    });
    coverage(
      'positive',
      wrappers.map(([open]) => JSON.stringify(open)),
      counts,
      distinct.size
    );
    coverage(
      'positive',
      shapes,
      shapes.map((shape) => families.get(shape) ?? 0),
      distinct.size
    );
    expect(metrics.advances).toBe(runs);
    expect(metrics.retained).toBe(runs);
    expect(metrics.closed).toBe(runs);
    expect(metrics.seams).toBe(runs);
    expect(metrics.pairings).toBe(runs);
    expect(metrics.contexts).toBe(runs);
    expect(metrics.chains).toBe(runs);
    if (runs >= 200) {
      floor('positive', 'previews', metrics.previews, runs / 4);
      for (const label of ['rewinds', 'replacements', 'frozen', 'nested', 'numeric'] as const)
        floor('positive', label, metrics[label], runs / 40);
    }
  });

  test('protected text and code at every prefix', { timeout }, () => {
    const beat = soakBeat('negative', runs);
    const contexts = [
      'price',
      'code',
      'escaped',
      'literal',
      'range',
      'vat',
      'tax',
      'fee',
      'percent',
      'offer',
      'ordinal',
      'exponent',
      'paren',
      'count',
      'markdown',
      'shipping',
    ] as const;
    const counts = new Map<string, number>();
    const distinct = new Set<string>();
    const metrics = { prefixes: 0, renders: 0, guards: 0, probes: 0, projections: 0, following: 0, openers: 0 };
    const negative = fc.record({
      value: fc.integer({ min: 1, max: 99999 }),
      extra: fc.integer({ min: 1, max: 25 }),
      context: fc.constantFrom(...contexts),
      alt: fc.boolean(),
      // Independent of value: the stated price before a charge, the form of
      // the next formula, the markup or charge, and the joining words.
      lead: fc.integer({ min: 0, max: 5 }),
      start: fc.integer({ min: 0, max: 2 }),
      shape: fc.integer({ min: 0, max: 9 }),
      joint: fc.integer({ min: 0, max: 3 }),
      // Markup around the amount for 'markdown', a decided charge for 'fee'.
      variant: fc.boolean(),
      // A charge in words inside the markup (**$5 + shipping**).
      worded: fc.boolean(),
    });
    const negativeSeed = check(
      'negative',
      negative,
      () => ({ ...metrics, distinct: distinct.size, counts: Object.fromEntries(counts) }),
      ({ value, extra, context, alt, lead, start, shape, joint, variant, worded }) => {
        beat.tick();
        const amount = '$' + value.toLocaleString('en-US');
        const payload = '$' + value + ' and $x_i';
        const raw = {
          price: alt
            ? ['Plans: $', 'Tiers $'][value % 2] +
              value +
              [', $', ': basic, $'][value % 2] +
              extra +
              [', and $30', ': pro'][value % 2]
            : '$' + value + ' is $' + extra + ' + $30',
          code: '\x60\x60\x60js\n' + payload + '\n\x60\x60\x60',
          escaped: '\\$' + value + '^n',
          literal: '<code>' + payload + '</code>',
          // A compact range repeats the dollar right after its sign.
          range: alt ? '$' + value + ['-', '/', '+', '–'][extra % 4] + '$' + (value + extra) : '$' + value + '-20',
          vat: 'Only $' + value + ' + VAT today',
          tax: 'Total ' + amount + ' + tax is due.',
          // Stated prices, compound charges and discounts.
          // A charge decided by a word, a group or punctuation. A number
          // before a word is open algebra without a stated price ($3 + 2 m),
          // so only a parenthesized note follows a bare amount.
          fee: variant
            ? alt
              ? ['', 'We paid '][lead % 2] + amount + [' (tax) and', ' (VAT) and', ' (tip) and'][shape % 3]
              : ['Price: ', 'Total ', 'USD ', 'Total: ', 'Only ', 'The price is '][lead] +
                amount +
                [
                  ' (tax) and',
                  ' + 2 fee - discount',
                  ' + 2 kg + shipping',
                  ' + shipping (2-day) and',
                  ' + shipping \u2014',
                  ' + fees \u2013',
                  ' + 5% tax, plus $.50 per item. and',
                  ' + 2 mo - rebate',
                  ' + a fee',
                  ' + (2-day)',
                ][shape]
            : ['Total: ', 'Only ', 'Price: ', 'USD ', 'The price is ', 'Subtotal: '][lead] +
              amount +
              [
                ' + fees',
                ' + shipping',
                ' + S&H',
                ' + shipping & handling',
                ' + shipping + tax',
                ' - discount',
                ' + e-fee',
              ][extra % 7],
          percent: (alt ? '总计 ' : 'Total ') + amount + ' + ' + extra + (alt ? '% 税费' : '% tax. Delivery tomorrow.'),
          offer:
            (alt ? 'Save $' + extra + ' off ' : 'Offers for ') + amount + (alt ? '+ orders today' : '+ salary roles'),
          ordinal: '$' + ['1st', '2nd', '3rd', '4th'][extra % 4] + ' place wins ' + value,
          exponent: 'costs $' + value + 'e' + extra + ' total',
          // A rate in parentheses or a count of items is prose, never TeX.
          paren:
            (alt ? 'Total ' : 'Only ') +
            amount +
            ' + ' +
            ['tax', 'VAT', 'fees', 'shipping'][extra % 4] +
            ' (' +
            extra +
            '%) ' +
            (alt ? 'due tomorrow.' : 'today.'),
          count: 'Total ' + amount + ' + ' + extra + ' ' + ['items', 'more', 'for parking', 'percent tip'][value % 4],
          // Scripts or groups after a decided charge belong to the prose.
          // An amount that closes a link, emphasis, quotes, brackets or an
          // element before its sentence goes on.
          markdown: variant
            ? 'Price ' +
              [
                ['**', '**'],
                ['*', '*'],
                ['~~', '~~'],
                ['"', '"'],
                ['\u201c', '\u201d'],
                ["'", "'"],
                ['[', ']'],
                ['<b>', '</b>'],
                ['<span>', '</span>'],
                ['[price ', '](/buy)'],
              ][shape].join(amount + (worded ? ' + shipping' : alt ? '' : '/month')) +
              [', so', ' and', '. Then', ' \u2014 so'][joint]
            : (alt ? 'Total ' : 'Only ') +
              amount +
              ' + ' +
              (alt ? 'tax (' + extra + '%)' : extra + '%') +
              ' ' +
              ['_due_', 'tax. _Delivery tomorrow._', 'see order_id.', '**now**'][value % 4],
          shipping:
            (alt ? 'Total ' : '') + amount + ' + (' + ['shipping', 'handling', 'fees', 'tips'][extra % 4] + ') today',
        }[context];
        const literal = context === 'code' || context === 'literal';
        // Markdown emphasis changes the visible text; compare with the same
        // source rendered with every raw dollar escaped.
        const rendered = context === 'markdown' || (context === 'fee' && variant);
        const escaped = (prefix: string) => render(preprocessAIMDFrame(prefix.replaceAll('$', '\\$')).text);
        const plain = (prefix: string) => (rendered ? escaped(prefix).prose : prefix.replaceAll('\\$', '$').trimEnd());
        // Link targets and emphasis stay as the literal text has them.
        const structure = (prefix: string, observed: ReturnType<typeof render>) =>
          !rendered || sameMarkup(observed, escaped(prefix));
        const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0 });
        const frame = (prefix: string) => preprocessAIMDFrame(prefix, { streaming: true, latexPreprocessor });
        function checkProse(prefix: string) {
          const { text, tail } = frame(prefix);
          const actual = tail?.guarded ?? text;
          metrics.prefixes++;
          if (tail?.guarded) metrics.guards++;
          const observed = render(actual);
          metrics.renders++;
          // Literal regions may be incomplete Markdown, so require exact
          // source bytes. For prices check the visible body after escaping.
          const intact = literal
            ? actual === prefix && (prefix !== raw || observed.prose.trimEnd() === payload)
            : observed.prose === plain(prefix);
          if (tail?.marker || observed.count || !intact || !structure(prefix, observed))
            throw new Error(JSON.stringify({ prefix, text, tail, observed }));
        }
        for (let i = 1; i <= raw.length; i++) checkProse(raw.slice(0, i));
        if (
          ['tax', 'vat', 'percent', 'fee', 'offer', 'paren', 'count', 'markdown', 'shipping'].includes(context) ||
          (context === 'price' && alt)
        ) {
          const prefix = raw + ' ';
          // The pending opener must not first complete an equation with
          // the price. Once the subscript is clear, only the formula changes.
          checkProse(prefix + '$');
          checkProse(prefix + '$x');
          const candidate = frame(prefix + '$x_i').tail;
          if (!candidate?.marker || candidate.start !== prefix.length)
            throw new Error(JSON.stringify({ raw, candidate }));
          const projected = render(candidate.projection);
          metrics.projections++;
          const observed = probe(candidate);
          metrics.probes++;
          const closed = frame(prefix + '$x_i$');
          const final = render(closed.tail?.guarded ?? closed.text);
          const before = rendered
            ? render(preprocessAIMDFrame(prefix.replaceAll('$', '\\$') + '$x_i$').text).prose
            : prefix;
          if (
            projected.count !== 1 ||
            projected.prose !== before ||
            !sameFormula(observed, final) ||
            closed.tail?.marker ||
            final.count !== 1 ||
            final.text !== 'xi' ||
            final.prose !== before
          )
            throw new Error(JSON.stringify({ raw, projected, observed, final }));
          metrics.following++;
          // The next formula may start with '|', a space or a sign. Its
          // dollars stay its own, and the price stays prose meanwhile.
          // The static rule reads "30 $ x" as a trailing currency sign, so a
          // spaced formula follows only words.
          const formula = ['$|x|$', /\d$/.test(raw) ? '$x_i$' : '$ x_i $', '$-x$'][start];
          const tex = formula.slice(1, -1);
          for (let j = 1; j < formula.length; j++) {
            const open = frame(prefix + formula.slice(0, j));
            const shown = render(open.tail?.guarded ?? open.text);
            if (shown.count || !shown.prose.startsWith(before.trimEnd()) || !structure(prefix, shown))
              throw new Error(JSON.stringify({ raw, formula, j, shown }));
          }
          // From the closing frame on, only the formula is typeset, through
          // the prose and the second formula after it.
          const alone = render(preprocessAIMDFrame('$' + tex + '$').text).text;
          const seam = ' and $a+b$';
          for (let j = 0; j < seam.length; j++) {
            const open = frame(prefix + formula + seam.slice(0, j));
            const shown = render(open.tail?.guarded ?? open.text);
            if (
              !shown.text.startsWith(alone) ||
              shown.count > 2 ||
              !shown.prose.startsWith(before.trimEnd()) ||
              !structure(prefix, shown)
            )
              throw new Error(JSON.stringify({ raw, formula, j, shown }));
          }
          const other = frame(prefix + formula + ' and $a+b$');
          const done = render(other.tail?.guarded ?? other.text);
          const want = alone + 'a+b';
          if (other.tail?.marker || done.count !== 2 || done.text !== want || done.prose !== before + ' and ')
            throw new Error(JSON.stringify({ raw, formula, done, want }));
          metrics.openers++;
        }
        counts.set(context, (counts.get(context) ?? 0) + 1);
        distinct.add(raw);
      }
    );
    beat.finish();
    report('negatives', {
      seed: negativeSeed,
      fuzzSeed: seed,
      runs,
      counts: Object.fromEntries(counts),
      metrics: { ...metrics, distinctInputs: distinct.size },
    });
    coverage(
      'negative',
      contexts,
      contexts.map((context) => counts.get(context) ?? 0),
      distinct.size
    );
    expect(metrics.renders).toBe(metrics.prefixes);
    if (runs >= 200) floor('negative', 'following', metrics.following, runs / 40);
    expect(metrics.openers).toBe(metrics.following);
  });
});
