/**
 * Incremental LaTeX preprocessor: the whole contract is BYTE-EQUALITY with
 * `preprocessLaTeX(full)` at every append — including the original's
 * whole-string early-exit quirks. Pinned counterexamples come from the
 * design review (B1–B5); the property suite replays seeded random streams
 * with 1-char chunking that splits every straddle-able token.
 */
import { expectLinearGrowth } from '../expectLinearGrowth';
import { describe, expect, test } from 'vitest';
import { preprocessAIMDFrame } from './index';
import { preprocessLaTeX, createIncrementalLatexPreprocessor } from './latex';
import { scheduleSnapshots } from '../components/incrementalParse/fuzzGenerators';
import { testEnv } from '../components/incrementalParse/spliceArbiterHarness';

/** Replay `chunks` as an append stream, asserting byte-equality per step.
 *  `freezeThreshold: 0` forces a freeze attempt on EVERY call — without it,
 *  short counterexamples never leave the full-reprocess fallback and the
 *  pins pass vacuously; `backoff: false` for the same reason (a failed
 *  attempt would otherwise skip the next ones and 1-char chunkings would
 *  stop exercising the cut rules). Backoff can only freeze LESS, so passing
 *  here implies passing with it on — the P2-3 suite covers the on-state. */
function replay(chunks: string[]): void {
  const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  let acc = '';
  for (const chunk of chunks) {
    acc += chunk;
    expect(incremental(acc)).toBe(preprocessLaTeX(acc));
  }
}

/** Replay a full document split into fixed-size chunks. */
function replaySized(doc: string, size: number): void {
  const chunks: string[] = [];
  for (let i = 0; i < doc.length; i += size) chunks.push(doc.slice(i, i + size));
  replay(chunks);
}

describe('createIncrementalLatexPreprocessor — pinned counterexamples', () => {
  test.each(['\n', '\r\n', '\r'])('a rejected closer before a new paragraph never hides that paragraph (%j)', (nl) => {
    const head = ['Intro', '', '$$'].join(nl) + nl;
    const tail = ['', '', 'ImportantResult', '', '## NextHeading', '', '| a | b |'].join(nl);
    for (const [body, normalized] of [
      ['    x = 1' + nl + '    $$', '    x = 1' + nl + '$$'],
      ['r = 50% $$', 'r = 50\\%' + nl + '$$'],
      ['r = 50% \\times y $$', 'r = 50\\% \\times y' + nl + '$$'],
      ['x % $$', 'x % ' + nl + '$$'],
      ['x % energy $$', 'x % energy ' + nl + '$$'],
    ]) {
      expect(preprocessLaTeX(head + body + tail)).toBe(head + normalized + tail);
      const late = head + body + nl + nl + 'y' + nl + '$$' + tail;
      expect(preprocessLaTeX(late)).toBe(late);
      replaySized(late, 1);
      replaySized(head + body + tail, 1);
    }
    expect(preprocessLaTeX(head + 'x % not a closer' + tail)).toBe('Intro');
  });

  test.each(['\n', '\r\n', '\r'])('recovers display endings without consuming a later formula (%j)', (nl) => {
    const head = 'Intro' + nl.repeat(2) + '$$' + nl;
    for (const [body, normalized] of [
      ['    x = 1' + nl + '    $$', '    x = 1' + nl + '$$'],
      ['r = 100% $$', 'r = 100\\%' + nl + '$$'],
      ['r = 50% \\times y $$', 'r = 50\\% \\times y' + nl + '$$'],
      ['r = 100\\% $$', 'r = 100\\%' + nl + '$$'],
      ['x=1$$', 'x=1' + nl + '$$'],
    ]) {
      for (const tail of [
        '',
        '\ntext',
        '\n- item',
        '\n| a | b |\n| - | - |',
        '\n\nResult\n\n$$\ny=2\n$$\n\n## End',
        '\nResult\n$$\ny=2\n$$\n## End',
        '\n$$\ny=2\n$$\nAfter',
        '\n\\[\ny=2\n\\]\nAfter',
        '\n\n$$\ny=2\n\nz=3\n$$\n\n## End',
        '\n\nVisible\n\n$$\n\ny=2\n$$\n\n## End',
        '\n\nVisible\n\n\\[\n\n    y=2\n\n\\]\n\n## End',
        '\nResult\n\n\\[\ny=2\n\\]\n\n## End',
      ]) {
        const input = head + body + tail.replaceAll('\n', nl);
        const expected = head + normalized + tail.replaceAll('\n', nl).replace(/\\[[\]]/g, () => '$$');
        expect(preprocessLaTeX(input)).toBe(expected);
        replaySized(input, 1);
      }
      // Only rejected markers are tentative. A mid-line closer the
      // scanner already accepted is final once its line is complete.
      if (body.includes('\\%') || body === 'x=1$$') continue;
      const paired = head + body + '\n\ny\n$$\nResult\n\n$$\nz=3\n$$\n\nEnd'.replaceAll('\n', nl);
      expect(preprocessLaTeX(paired)).toBe(paired);
      replaySized(paired, 1);
      for (const gap of [nl, nl + 'y' + nl, nl.repeat(2) + 'y' + nl.repeat(2)]) {
        const late = head + body + gap + '$$' + nl.repeat(2) + 'End';
        expect(preprocessLaTeX(late)).toBe(late);
        replaySized(late, 1);
      }
    }
    expect(preprocessLaTeX(head + 'r = 100% still typing')).toBe('Intro');
  });

  test.each(['\n', '\r\n', '\r'])('a genuine closer protects prose while the next display streams (%j)', (nl) => {
    for (const body of ['a % $$', 'a\n    $$', 'r = 50% $$']) {
      const prefix = ['$$', body, '$$', 'prose one', '', '## H'].join('\n').replaceAll('\n', nl);
      const next = prefix + nl.repeat(2) + '$$' + nl + 'b';
      expect(preprocessLaTeX(next)).toBe(prefix);
      expect(preprocessLaTeX(next + nl + '$$')).toBe(next + nl + '$$');
      replaySized(next + nl + '$$', 1);
    }
  });

  test.each(['\n', '\r\n', '\r'])(
    'a real closer after continued math remains final across later displays (%j)',
    (nl) => {
      for (const body of ['b % $$\n+c', 'r = 50% $$\n+c', 'x\n    $$\ny']) {
        for (const [open, close] of [
          ['$$', '$$'],
          ['\\[', '\\]'],
        ]) {
          const display = [open, body, close].join('\n');
          for (const after of ['\nResult', '\n\n## Answer', '\n\nProof\n\n$$\na\n$$\n\n## Summary']) {
            const prefix = (display + after).replaceAll('\n', nl);
            const partial = prefix + nl.repeat(2) + '$$' + nl + 'E=mc';
            const expected = ['$$', body, '$$'].join('\n') + after;
            expect(preprocessLaTeX(partial)).toBe(expected.replaceAll('\n', nl));
            replaySized(partial + nl + '$$', 1);
          }
        }
      }
      const bracket = ['\\[', 'x % $$', 'y', '\\]', 'Result', '$$', 'z'].join(nl);
      expect(preprocessLaTeX(bracket)).toBe(['$$', 'x % $$', 'y', '$$', 'Result'].join(nl));
    }
  );

  test.each(['\n', '\r\n', '\r'])('recovers display punctuation only at line end (%j)', (nl) => {
    for (const raw of ['$$\na\n$$.', '\\[x\n+y\\]，', '$$\\begin{aligned}\nx &= y\n\\end{aligned}$$!']) {
      const source = (raw + '\nAfter\n\n[link](/$a/$b)\n\n$$\ny\n$$').replaceAll('\n', nl);
      replaySized(source, 1);
    }
    for (const literal of ['text $$a\nb$$.', '$$a\nb$$', '$$\nx\n$$. prose', '```tex\n$$\nx\n$$.\n```']) {
      const source = literal.replaceAll('\n', nl);
      expect(preprocessLaTeX(source)).toBe(source);
    }
  });

  test('appending tentative comment closers avoids a full rescan per frame', () => {
    const small = '$$\nx % $$\n'.repeat(600);
    expectLinearGrowth('tentative displays', small, small.repeat(4), (doc) => {
      const stream = createIncrementalLatexPreprocessor();
      for (let end = 60; end <= doc.length; end += 60) stream(doc.slice(0, end));
    });
  });

  test.each([1, 37, 60, 64])('tentative displays can change pairing on every append at stride %i', (step) => {
    const unit = '$$\nx % $$\n';
    const source = unit.repeat(90);
    const stream = createIncrementalLatexPreprocessor();
    for (let i = step; i < source.length + step; i += step) {
      const frame = source.slice(0, i);
      expect(stream(frame)).toBe(preprocessLaTeX(frame));
    }
    expect(stream(source)).toBe('$$\nx % \n$$\n'.repeat(90));
    expect(stream(source + '$$\nAfter')).toBe(source + '$$\nAfter');
    expect(stream(unit.repeat(2))).toBe(unit.repeat(2));
    const mixed = '$$\r\na + b % $$\r\n$$\nx % $$\n'.repeat(32);
    expect(stream(mixed)).toBe(preprocessLaTeX(mixed));
    const tail = mixed + '$$\nSave 20% $$\nAfter\n\n[link](/$a/$b)';
    expect(stream(tail)).toBe(preprocessLaTeX(tail));
  });

  test('a new pairing discards repairs made under the old pairing', () => {
    const source = '$$\na % $$\n$$\nb\n$$\nprose costs x $$\n$$\nc';
    expect(preprocessLaTeX(source)).toBe('$$\na % \n$$\n$$\nb\n$$\nprose costs x $$\n$$\nc');
    replaySized(source, 1);
  });

  test.each(['\n', '\r\n', '\r'])('a multiline bracket display never turns its first line into metadata (%j)', (nl) => {
    const source = '\\[x = 1' + nl + '+ 2\\]' + nl + 'after';
    expect(preprocessLaTeX(source)).toBe(['$$', 'x = 1', '+ 2', '$$', 'after'].join(nl));
    expect(preprocessLaTeX('\\[x=1\\]')).toBe('$$x=1$$');
    expect(preprocessLaTeX('text ' + source)).toBe('text $$x = 1' + nl + '+ 2$$' + nl + 'after');
    replaySized(source, 1);
  });

  test.each(['\n', '\r\n'])('formula text on a display opener line moves the same on every append (%j)', (nl) => {
    for (const lines of [
      ['$$\\frac{a}{b}', '\\cdot c', '$$', '', 'after $x$'],
      ['- item', '  $$ E = mc^2', '  \\quad c', '  $$', '- next'],
      ['$$ label', 'x', '$$', '', '$$\\sum_i i', '= n', '$$'],
    ]) {
      replaySized(lines.join(nl), 1);
      replaySized(lines.join(nl), 7);
    }
  });

  test('moving a closing fence must not leave a list marker at the frozen boundary', () => {
    for (const first of ['\\[x = 1\n+ 2\\]', '\\[\nx = 1\n+ 2\\]', '$$\nx = 1\n+ 2 $$']) {
      for (const nl of ['\n', '\r\n']) {
        const prefix = (first + '\n').replaceAll('\n', nl);
        replay([prefix, '  $$' + nl, 'a', nl + '$$' + nl + 'after']);
        const pair = prefix + ['  x', '  $$', '$$', ''].join(nl);
        expect(preprocessLaTeX(pair + 'r=50% $$')).toBe(preprocessLaTeX(pair) + 'r=50% $$');
        replay([pair, 'r=50% $$']);
      }
    }
  });

  test('successive bracket percentages do not capture their surrounding text', () => {
    const source = '\\[\na = 50% \\]\n\nB:\n\n\\[\nb = 20% \\]\n\ntext';
    expect(preprocessLaTeX(source)).toBe('$$\na = 50\\%\n$$\n\nB:\n\n$$\nb = 20\\%\n$$\n\ntext');
    replaySized(source, 1);
  });

  test('an explicit bracket closer after a percentage settles the display before the next opener', () => {
    const tail = '\n\nMiddle\n\n$$\nz\n$$\n\nEnd';
    const source = '\\[a = b\n+ 50% \\times c\\]' + tail;
    expect(preprocessLaTeX(source)).toBe('$$\na = b\n+ 50\\% \\times c\n$$' + tail);
    replaySized(source, 1);
    for (const comment of ['% price \\$$', '% see $$x$$', '% $$ ignored']) {
      expect(preprocessLaTeX('Intro\n\n$$\nx ' + comment)).toBe('Intro');
    }
  });

  test('a run of malformed displays and a list dedent keep each paragraph outside math', () => {
    const list = '- A\n\n  $$\n  x=10% $$\n  Other\n\nAfter';
    expect(preprocessLaTeX(list)).toBe('- A\n\n  $$\n  x=10\\%\n  $$\n  Other\n\nAfter');
    replaySized(list, 1);
    const bodies = ['x=1', 'y=2', 'z=3', 't=4'];
    const source = bodies.map((body) => '$$\n' + body + '% $$\n\nResult').join('\n\n');
    expect(preprocessLaTeX(source)).toBe(bodies.map((body) => '$$\n' + body + '\\%\n$$\n\nResult').join('\n\n'));
    replaySized(source, 1);
  });

  test('an indented marker does not hide a complete display directly below it', () => {
    const source = 'intro\n\n    $$\n$$\nx=1\n$$\n\nafter';
    expect(preprocessLaTeX(source)).toBe(source);
    replaySized(source, 1);
  });

  test.each(['\n', '\r\n', '\r'])(
    'indentation follows repaired displays without absorbing adjacent code (%j)',
    (nl) => {
      const code = '\n\n    $literal$\n\n';
      for (const [first, normalized] of [
        ['$$\na = b $$', '$$\na = b\n$$'],
        ['$$\na = b\n    $$', '$$\na = b\n$$'],
        ['$$\na = b\n\t$$', '$$\na = b\n$$'],
        ['$$\na = 50% \\times b $$', '$$\na = 50\\% \\times b\n$$'],
      ]) {
        for (const body of ['    c = d', 'x\n\n    y', '\t\\begin{aligned}\n\tc &= d\n\t\\end{aligned}']) {
          const tail = '\n\nText\n\n$$\n' + body + '\n$$' + code + 'End';
          const source = (first + tail).replaceAll('\n', nl);
          expect(preprocessLaTeX(source)).toBe((normalized + tail).replaceAll('\n', nl));
          replaySized(source, 1);
        }
      }
      const html = '<div>X</div>\n$$\na\n\n    b\n$$\n> q\n\nEnd'.replaceAll('\n', nl);
      expect(preprocessLaTeX(html)).toBe(html.replace('</div>', '</div>' + nl));
      replaySized(html, 1);
    }
  );

  test.each(['\n', '\r\n'])('a tentative display repair can still expose indented code (seed 1331400402, %j)', (nl) => {
    const line = 'settled prose with $x^2$ and \\(y\\) inline, nothing open.' + nl;
    const seam = ['\t $$', '<b>$$x</b>', '$$', '     $$', ' \t<b>x</b>', '$$', ''].join(nl);
    const row = '| a | b |' + nl;
    const end = '$$' + nl;
    const escaped = '\\vert{} a \\vert{} b \\vert{}' + nl;
    const doc = line + seam + row + end;
    expect(preprocessLaTeX(doc)).toBe(preprocessLaTeX(line) + seam + escaped + end);

    function stream(options: { freezeThreshold?: number; backoff?: boolean } = {}) {
      let frozen = 0;
      const incremental = createIncrementalLatexPreprocessor({
        ...options,
        onAttempt: ({ frozenBytes }) => (frozen += frozenBytes),
      });
      return (source: string, streaming = true) => {
        const frame = preprocessAIMDFrame(source, { streaming, latexPreprocessor: incremental });
        expect(frame).toEqual(preprocessAIMDFrame(source, { streaming }));
        return frozen;
      };
    }

    for (const sizes of [[25, 3, 2, 3], [1]]) {
      const check = stream({ freezeThreshold: 0, backoff: false });
      for (const snapshot of scheduleSnapshots(doc, sizes)) check(snapshot);
      check(line + seam + row);
      check(doc);
      check(doc + 'more' + nl + end);
    }

    // Freeze a settled prefix, then exceed the production threshold again.
    // Probe both a complete final line and a shorter cut before a partial row.
    const head = line.repeat(10);
    const prefix = head + head + seam;
    const table = ['', '| h | i |', '|---|---|', '| 1 | 2 |', ''].join(nl);
    const more = prefix + row + end + nl + 'Next paragraph with $z$.' + nl + table;
    expect(preprocessLaTeX(more)).toBe(
      preprocessLaTeX(head + head) + seam + escaped + end + nl + 'Next paragraph with $$z$$.' + nl + table
    );
    for (const extra of ['', '|']) {
      const check = stream();
      expect(check(head)).toBe(head.length);
      check(prefix + extra);
      check(prefix + row + end);
      check(more);
      check(more, false);
    }

    // A pair inside the HTML scope leaves the indentation stable.
    const paired = head + seam.replace('$$x', () => '$$x$$');
    const stable = stream();
    expect(stable(paired)).toBe(paired.length);
    stable(paired + row + end);
  });

  test.each([
    ['- <i title="> [l](/$a$)"', 'e>'],
    ['- $$">[l](/$a$)', '\\(x'],
  ])('a list can interrupt a quoted HTML attribute (seed 3000011, %j)', (item, append) => {
    for (const nl of ['\n', '\r\n']) {
      const pad = 'a'.repeat(512) + nl;
      const start = '<span title="multi' + nl + item + nl;
      const stage = createIncrementalLatexPreprocessor();
      for (const input of [pad + start, pad + start + append]) {
        const streamed = preprocessAIMDFrame(input, { streaming: true, latexPreprocessor: stage });
        const full = preprocessAIMDFrame(input, { streaming: true });
        expect(streamed.text).toBe(full.text);
        expect(streamed.tail?.source).toBe(full.tail?.source);
      }
      replay([start, append]);
      replaySized(start + append, 1);
    }
  });

  test.each(['\n', '\r\n'])('an inline span changes the protected split across a cut (seed 1331600405, %j)', (nl) => {
    const line = 'settled prose with $x^2$ and \\(y\\) inline, nothing open.';
    const doc = [line, '$$', '\t$$', ' \t`', '$$ E = mc^2', '`', '', ''].join(nl);
    for (const sizes of [[2, 2, 1, 2], [1]]) {
      const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
      for (const snapshot of scheduleSnapshots(doc, sizes)) {
        expect(preprocessAIMDFrame(snapshot, { streaming: true, latexPreprocessor })).toEqual(
          preprocessAIMDFrame(snapshot, { streaming: true })
        );
      }
    }
  });

  test.each(['\n', '\r\n'])(
    'the indentation scan retains its own open regions across a cut (seed 1334200407, %j)',
    (nl) => {
      const line = 'settled prose with $x^2$ and \\(y\\) inline, nothing open.' + nl;
      const tail = ['$$ E = mc^2', '  \t  $$', ' \t<b><i>$x$</i></b>', ''].join(nl);
      for (const marker of [' \t```', '    ~~~', '\t<pre>']) {
        // Markdown sees a single indented code line after the display.
        // The preliminary display scan still sees an open fence or tag.
        const seam = ['$$', '$$', marker, 'fenced $f', ''].join(nl);
        const doc = line + seam + tail;
        expect(preprocessLaTeX(doc)).toContain('<b><i>$$x$$</i></b>');
        for (const sizes of [[2, 2, 1, 1], [1]]) {
          const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
          for (const snapshot of scheduleSnapshots(doc, sizes)) {
            expect(preprocessAIMDFrame(snapshot, { streaming: true, latexPreprocessor })).toEqual(
              preprocessAIMDFrame(snapshot, { streaming: true })
            );
          }
        }

        const head = line.repeat(10) + seam;
        const incremental = createIncrementalLatexPreprocessor();
        expect(incremental(head)).toBe(preprocessLaTeX(head));
        expect(incremental(head + tail)).toBe(preprocessLaTeX(head + tail));
      }
    }
  );

  test.each([
    ['`', '`'],
    ['<span class="', '">'],
  ])('a protected %s span crossing a cut cannot hide the following paragraph', (open, close) => {
    // Reach the default threshold on the first snapshot. The span's last
    // line changes the indentation of its first line before the cut.
    const code = '\t' + open + 'a'.repeat(490);
    const source = ['$$', '\t$$', code, '$$ E = mc^2', close].join('\n');
    const expected = preprocessAIMDFrame(source, { streaming: true });
    expect(expected.tail?.source).toBe('$$ E = mc^2\n' + close);
    const latexPreprocessor = createIncrementalLatexPreprocessor();
    expect(preprocessAIMDFrame(source, { streaming: true, latexPreprocessor })).toEqual(expected);
    const closed = source + '\n$$\n\nEND_UNIQUE';
    expect(preprocessLaTeX(closed)).toMatch(/END_UNIQUE$/);
    for (const streaming of [true, false]) {
      expect(preprocessAIMDFrame(closed, { streaming, latexPreprocessor })).toEqual(
        preprocessAIMDFrame(closed, { streaming })
      );
    }

    // With an ordinary closer and a complete second display, the same
    // indented line stays protected and the prefix can still freeze.
    const stable = ['$$', '$$', code, '$$ E = mc^2', close, '$$', '', 'safe $a$', ''].join('\n');
    let frozen = 0;
    const check = createIncrementalLatexPreprocessor({ onAttempt: ({ frozenBytes }) => (frozen += frozenBytes) });
    expect(check(stable + 'last')).toBe(preprocessLaTeX(stable + 'last'));
    expect(frozen).toBe(stable.length);
  });

  test('a later closer can turn an already transformed formula back into literal code', () => {
    for (const marker of ['    $$', '\t$$', 'x % $$']) {
      const before = ['prose', '    $$', '<b>$$x</b>', '$$', marker, '    $w$', '$$', ''].join('\n');
      const tail = '| a | b |\n$$\n';
      expect(preprocessLaTeX(before)).toContain('    $$w$$');
      expect(preprocessLaTeX(before + tail)).toContain('    $w$');
      replay([before, tail]);
      replaySized(before + tail, 1);
    }
  });

  test('literal openers inside indented code cannot hide the next display (soak seed 2026122008)', () => {
    const display = '\n$$ E = mc^2\n  \t  $$';
    const tail = '\n\n    prose text with $x^2$ inline';
    const source = '\t<pre>$p' + display + tail;
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (const snapshot of scheduleSnapshots(source, [9, 2, 1, 25])) {
      expect(incremental(snapshot)).toBe(preprocessLaTeX(snapshot));
    }
    for (const code of ['\t<pre>$p', '    <code>', '    ~~~', '    ```', '    example\n    <svg>']) {
      expect(preprocessLaTeX(code + display + tail)).toBe(code + '\n$$ E = mc^2\n$$' + tail);
      replaySized(code + display + tail, 1);
      const html = code + '\n\n<div>Body</div>\n$$\nx\n\n    y\n$$' + tail;
      expect(preprocessLaTeX(html)).toBe(html.replace('</div>', '</div>\n'));
      replaySized(html, 1);
    }
  });

  test('an indented literal tag closer still ends an existing region after a blank line', () => {
    const before = '<pre>\n\n    </pre>\n$$ E = mc^2\n';
    const tail = '\n\n    $literal$';
    const source = before + '    $$' + tail;
    expect(preprocessLaTeX(source)).toBe(before + '$$' + tail);
    replaySized(source, 1);
  });

  test('dollars anywhere in preceding indented code stay out of display recovery', () => {
    for (const code of ['    print("$$")', '    code\n    $$', '\tfoo\n\tcost = "$$"']) {
      const first = code + '\n$$\nx=1';
      const rest = '\n\n$$\n    y\n$$\n\n    $literal$\n\nEnd';
      const input = first + ' $$' + rest;
      expect(preprocessLaTeX(input)).toBe(first + '\n$$' + rest);
      replaySized(input, 1);
      replaySized('Start $z$\n\n' + input, 1);
    }
    replaySized('    y$$\n$$\n$$\n$$\n$$\n\t$$\n|\n    $$\n$$', 1);
  });

  test('a preceding repair or literal dollar pair does not hide a display after HTML', () => {
    const html = '\n\n<div>Body</div>\n';
    const tail = '$$\ny\n\n    z\n$$\n\n    $literal$\n\nEnd';
    for (const [first, normalized] of [
      ['$$\n\\verb!$$!\n$$', '$$\n\\verb!$$!\n$$'],
      ['$$\nx % units $$', '$$\nx % units \n$$'],
      ['$$\nx\n    $$', '$$\nx\n$$'],
    ]) {
      const source = first + html + tail;
      expect(preprocessLaTeX(source)).toBe(normalized + html + '\n' + tail);
      replaySized(source, 1);
    }
  });

  test('literal markers and HTML next to a display cannot change the role of its fences', () => {
    const first = '    $$\n$$\nx=1';
    const next = '\n\n$$\n    y\n$$\nEnd';
    expect(preprocessLaTeX(first + ' $$' + next)).toBe(first + '\n$$' + next);
    replaySized(first + ' $$' + next, 1);
    for (const source of ['$$\n<div>X</div>\n$$', '<span>X</span>\n$$\nx\n$$', '~~~\n<div>X</div>\n$$\nx\n$$\n~~~']) {
      expect(preprocessLaTeX(source)).toBe(source);
      replaySized(source, 1);
    }
  });

  test('only a paired bracket display takes precedence over interior indentation', () => {
    const body = '\n\n    x = 1\n\n';
    const display = '\\[' + body + '\\]';
    const code = '    \\[' + body + '    \\]';
    const after = '\n\n    $code$\n\nMath $z$';
    expect(preprocessLaTeX(display + after)).toBe('$$' + body + '$$\n\n    $code$\n\nMath $$z$$');
    for (const nl of ['\n', '\r\n', '\r']) {
      for (const expression of ['x < y', 'x<y', 'x<y + z', '0<a + b', 'a<b>c', '0<a x>y']) {
        const comparison = nl.repeat(2) + '    ' + expression + nl.repeat(2);
        expect(preprocessLaTeX('\\[' + comparison + '\\]')).toBe('$$' + comparison + '$$');
        replaySized('\\[' + comparison + '\\]', 1);
      }
    }
    for (const literal of [
      code,
      '~~~\n' + display + '\n~~~',
      '\\[\n\n    $code$\n\n',
      '\\[\n\n    $code$\n\n~~~\n\\]\n~~~',
      '\\[\n\n    $code$\n\n<code>\n\\]\n</code>',
    ]) {
      expect(preprocessLaTeX(literal)).toBe(literal);
    }
    replaySized(display + after, 1);
  });

  test('a stray inline display marker cannot hide subsequent table math from pipe escaping', () => {
    const prefix = 'The plan costs $$100 per month.\n\n| item | value |\n|---|---|\n| abs | ';
    const tail = ' |\n\n$$\ny=1\n$$';
    const source = prefix + '$|x|$' + tail;
    expect(preprocessLaTeX(source)).toBe(prefix + '$$\\vert{}x\\vert{}$$' + tail);
    replaySized(source, 1);
  });

  test('single-column table cells with optional separators keep their verbatim math', () => {
    const head = '| A |\n| --- |\n';
    for (const row of ['$\\verb|x|$', '$\\verb!x|y!$', '| $\\verb||$ |', '| $\\verb|ab!cd|_2$ |']) {
      const input = head + 'first\n' + row + '\n\nprose $\\verb|x|$';
      replaySized(head + '`code`\n' + row + '\n\nprose $\\verb|x|$', 1);
      replaySized(input, 1);
      expect(preprocessLaTeX(input)).toContain('prose $$\\verb|x|$$');
    }
  });

  test('table context reaches verbatim math inside paired tags without changing prose', () => {
    const cell = '<b><i>$\\verb|x|$</i></b>';
    const prose = 'prose ' + cell;
    const input = '| A |\n| --- |\n' + cell + '\n\n' + prose;
    expect(preprocessLaTeX(input)).toBe(
      '| A |\n| --- |\n<b><i>$$\\verb!x!$$</i></b>\n\nprose <b><i>$$\\verb|x|$$</i></b>'
    );
    replaySized(input, 1);
  });

  test('a table divider inside math cannot change later prose across a frozen cut', () => {
    const input = '$$\n| A |\n| --- |\n$$\n$\\verb|x|$\n';
    expect(preprocessLaTeX(input)).toContain('$$\\verb|x|$$');
    replaySized(input, 1);
  });

  test('verbatim pipes in table math stay local to the row across appends', () => {
    replaySized('| a | b |\n| - | - |\n| $\\verb|x|$ | $|y|$ |\n\nnext', 1);
    const text = 'In prose $\\verb|x|$ and \\verb|y|.';
    expect(preprocessLaTeX(text)).toBe('In prose $$\\verb|x|$$ and \\verb|y|.');
  });

  test.each(['\n', '\r\n'])('a literal $$ in a formula cannot swallow prose before indented code (%j)', (nl) => {
    for (const body of ['\\verb+$$+', '\\verb*|a $$ <b> $x$ |', '    $$', 'x % $$']) {
      const first = ['a'.repeat(512), '', '$$', body, 'y', '$$', '', 'KEEP', '', '    $$', ''].join(nl);
      const chunks = [first, '    print(', '1)' + nl, '    $z$' + nl, nl, 'end'];
      for (const options of [{}, { freezeThreshold: 0, backoff: false }]) {
        const stream = createIncrementalLatexPreprocessor(options);
        let source = '';
        for (const chunk of chunks) {
          source += chunk;
          expect(preprocessLaTeX(source)).toBe(source);
          expect(stream(source)).toBe(source);
        }
      }
      replaySized(chunks.join('').slice(512), 1);
    }
  });

  test('a code marker cannot close a preceding flow or change a frozen paragraph', () => {
    const prefix = 'intro $x$.\n\n'.repeat(45);
    for (const text of ['    $$\n', '    $$ \n\n', '\t$$\r\n']) {
      replay([prefix + '$$\nX$$\n$$\n\nKEEP\n\n', text, '    code\n', 'after']);
      replay([prefix, text, 'x+y\n', '$$\n', 'after']);
    }
  });

  test('an apparent fence and the following code marker have independent boundaries', () => {
    const doc = '   $x$\r\n    ~~~\n\n    $$\ny\n$$\n';
    replaySized(doc, 1);
    expect(preprocessLaTeX(doc)).toBe('   $$x$$\r\n    ~~~\n\n    $$\ny\n$$\n');
  });

  test.each(['~', '`'])('a long %s fence skips literal runs and resumes math after its closer', (marker) => {
    const fence = marker.repeat(4);
    const lines = [
      fence + 'txt',
      '    $x$'.repeat(100),
      '    ' + fence,
      'suffix ' + fence,
      marker.repeat(3),
      fence + ' trailing text',
      '    $y$',
      '   ' + marker.repeat(5),
    ];
    const code = lines.join('\r\n');
    const source = 'before $a$\r\n' + code + '\r\nafter $b$';
    expect(preprocessLaTeX(source)).toBe('before $$a$$\r\n' + code + '\r\nafter $$b$$');
    replaySized(source, 13);
  });

  test('B1: latent multi-line html tag — `>` arriving later protects a $ before the cut', () => {
    // The tag's attribute spans lines; before `>` arrives the `$5` is
    // currency-escaped, after it arrives the whole tag region is protected
    // and `$5` stays raw. A cut between the two frames would freeze the
    // escaped form. (`$x$` gives the stream a trigger so the gate is open.)
    replay(['$x$ math\nx\n<span title="a $5\n', 'ok">y $1 tail\n']);
  });

  test('B2: a lone `$` on a finished line is settled — the next line freezes past it', () => {
    // The scan used to toggle across newlines, so the lone `$` made the NEXT
    // line's pipe part of an unclosed tail (`\vert{}`) and the counterexample
    // was that a raw per-line cut disagreed. A single `$` is line-local now
    // (findUnclosedDelimiter), so both sides leave the pipe alone; the
    // replay still owes byte-equality, and the pipe must really survive.
    replay(['price $ one\n', 'a | b\n']);
    expect(preprocessLaTeX('price $ one\na | b\n')).toBe('price $ one\na | b\n');
  });

  test('B5: currency escaping rewrites the `$` token stream', () => {
    // Raw text has two `$` (looks paired); the transform escapes `$1`
    // (currency) leaving ONE live `$` — the active pipe is inside the
    // unclosed tail in the full run.
    replay(['$1\nx$ y\n', 'a | b\n']);
  });

  test('B3: truncateUnclosedLatexBlock trimEnd crosses the seam', () => {
    // Full run: `hello\n$$\nx` → truncate strips the unclosed `$$` AND
    // trimEnd()s the segment → `hello`. A frozen `hello\n` must be trimmed
    // at COMPOSE time only — the block closes later and the untrimmed
    // frozen bytes become correct again.
    replay(['hello\n', '$$\nx', '\n$$\ntail $z$\n']);
  });

  test('a truncation across frozen slices stops at trailing whitespace inside code', () => {
    const code = '    echo "$x$"  \t';
    const prefix = 'prose $z$\n\n' + code;
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (const frame of [prefix + '\n', prefix + '\n\n', prefix + '\n\n$$\ny']) incremental(frame);
    expect(incremental(prefix + '\n\n$$\ny')).toBe('prose $$z$$\n\n' + code);
    expect(incremental(prefix + '\n\n$$\ny\n$$')).toBe('prose $$z$$\n\n' + code + '\n\n$$\ny\n$$');
    expect(incremental('- list\n\n    $x$')).toBe('- list\n\n    $$x$$');
  });

  test('a lone $$ in a continued code block cannot pair with later prose after a freeze', () => {
    const code = '    $x$\n\n    $$\n';
    const tail = '$y\n    | a |\r\n';
    for (const prefix of ['', 'prose $x$.\n\n'.repeat(60)]) {
      replay([prefix + '    $x$\n\n', '    $$\n', tail]);
      expect(preprocessLaTeX(prefix + code + tail)).toBe(preprocessLaTeX(prefix) + code + tail);
    }
  });

  test('an apparent fence closer inside indented code stays literal (smoke seed 9210900)', () => {
    // The first tick run continues the paragraph. After the blank line the
    // second run and the line below it form one indented code block.
    const first = 'prose $x$\n        ```\n\n';
    const block = '  \t  ```\n  \t  $y$\n\n';
    const doc = first + block + 'after $z$';
    expect(preprocessLaTeX(doc)).toBe('prose $$x$$\n        ```\n\n' + block + 'after $$z$$');
    replay([first, block.slice(0, 9), block.slice(9), 'after $z$']);
    replaySized(doc, 1);
  });

  test('B4: late trigger — a `$` arriving after bare \\text{a_b} transforms the prefix', () => {
    // While the accumulated string has no trigger, the original early-exits
    // with the identity (underscore NOT escaped). The first `$` flips the
    // whole document into the transform regime retroactively.
    replay(['\\text{a_b}\n', 'plain prose\n', 'now $x$\n']);
  });

  test('dangling backtick run pairs with a later run and re-segments the past', () => {
    // The lone backtick's span, once closed frames later, swallows the `$`
    // that was previously transformed as math.
    replay(['use ` for $x$\n', 'more prose\n', 'and close `\n']);
  });

  test('late-closing \\[ and \\text{', () => {
    replay(['before $a$\n\\[x\n', 'y\\]\nafter $b$\n']);
    replay(['before $a$\n\\text{foo\n', 'bar}\nafter $b$\n']);
  });

  test('split closing </code> tag keeps the literal region protected', () => {
    replay(['<code>$not math$</co', 'de> after $real$\n']);
  });

  test('image-form ![x] does not count as a convertible bracket', () => {
    replay(['see !\\[img\\] and $m$\n\n', 'tail $n$\n']);
  });

  test('CRLF variants of the seam-sensitive cases', () => {
    replay(['price $ one\r\n', 'a | b\r\n']);
    replay(['hello\r\n', '$$\r\nx', '\r\n$$\r\n']);
    replay(['$x$ math\r\nx\r\n<span title="a $5\r\n', 'ok">y\r\n']);
  });

  test('unclosed fence and unclosed literal tag degrade gracefully', () => {
    replay(['$a$\n\n```\ncode $x\n', 'more $y\n', '```\n\n$b$\n']);
    replay(['$a$\n\n<pre>$not\n', 'math\n', '</pre>\n$b$\n']);
  });

  test('identical input replays the cached output (StrictMode idempotence)', () => {
    const incremental = createIncrementalLatexPreprocessor();
    const doc = 'x $a$\n\ny $4.2M z\n';
    const first = incremental(doc);
    expect(incremental(doc)).toBe(first);
    expect(first).toBe(preprocessLaTeX(doc));
  });

  test('non-append input (regeneration / older replay) resets cleanly', () => {
    const incremental = createIncrementalLatexPreprocessor();
    const a = 'first message $x$\n\nwith text\n';
    incremental(a);
    const b = 'rewritten $y$ body\n';
    expect(incremental(b)).toBe(preprocessLaTeX(b));
    // Older content (a discarded-render replay) is a non-append too.
    expect(incremental(a.slice(0, 10))).toBe(preprocessLaTeX(a.slice(0, 10)));
  });
});

describe('createIncrementalLatexPreprocessor — failed-freeze backoff and blank-line hazard release (2026-08-19 review P2-3)', () => {
  /** Stream `doc` in `size`-char appends through a threshold-0 instance
   *  (backoff ON), asserting byte-equality per step; returns attempt count
   *  and total frozen bytes. */
  function replayCounting(doc: string, size: number): { attempts: number; frozen: number } {
    let attempts = 0;
    let frozen = 0;
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      onAttempt: ({ frozenBytes }) => {
        attempts++;
        frozen += frozenBytes;
      },
    });
    for (let i = size; i < doc.length + size; i += size) {
      const acc = doc.slice(0, i);
      expect(incremental(acc)).toBe(preprocessLaTeX(acc));
    }
    return { attempts, frozen };
  }
  /** Replay with backoff ON and assert that at least one freeze happened. */
  function replayFreezing(chunks: string[]): void {
    let frozen = 0;
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      onAttempt: ({ frozenBytes }) => {
        frozen += frozenBytes;
      },
    });
    let acc = '';
    for (const chunk of chunks) {
      acc += chunk;
      expect(incremental(acc)).toBe(preprocessLaTeX(acc));
    }
    expect(frozen).toBeGreaterThan(0);
  }
  const PARA = 'plain prose keeps flowing here with $x^2$ and \\(y\\) inline.\n\n';

  test('a comment before a genuine closer allows later paragraphs to freeze', () => {
    for (const gap of ['\n\n', '\nprose one\n\n']) {
      const source = '$$\na % $$\n$$' + gap + PARA.repeat(30);
      const { frozen } = replayCounting(source, 64);
      expect(frozen).toBeGreaterThan(source.length / 2);
    }
  });

  test('a permanent hazard early in the document: byte-equal, and attempts stay logarithmic', () => {
    // An unclosed `\[` stays convertible for as long as the stream runs (its
    // `\]` may arrive on any later line), so the last-cut candidate is never
    // quiescent. Before: every frame re-scanned the whole active region and
    // re-ran the candidate for nothing. Now failed attempts back off (active
    // must double), so their count is O(log n) — not O(frames).
    //
    // This fixture used to be a stray `US$`; that is no longer a hazard (a
    // single `$` is line-local — see the next test), which is why the
    // permanently-open shape had to be swapped for a real one.
    const doc = 'intro line one.\n\nan open \\[ bracket today\n\n' + PARA.repeat(120);
    const frames = Math.ceil(doc.length / 16);
    const { attempts } = replayCounting(doc, 16);
    expect(attempts).toBeLessThan(Math.log2(doc.length) + 12);
    expect(attempts).toBeLessThan(frames / 8);
  });

  test('a stray `$` on a finished line is not a hazard: the stream keeps freezing past it', () => {
    // Inline `$…$` never spans a line ending, so a bare `$` on a finished
    // line can never be paired by a later append. It used to keep the
    // delimiter parity odd for every later slice, so nothing after it ever
    // froze — and every `|` after it was rewritten to `\vert{}`. The
    // fixture was `US$`; a currency code before `$` is now escaped as
    // currency, so `lone $` carries the bare `$` instead.
    const doc = 'intro line one.\n\nprice in lone $ today\n\n' + PARA.repeat(120);
    const { frozen } = replayCounting(doc, 16);
    expect(frozen).toBeGreaterThan(doc.length - 2 * PARA.length);
    // A table after the stray `$` survives, frame by frame.
    replayFreezing(['Prices are quoted in lone $ per unit.\n\n', '| a | b |\n|---|---|\n', '| 1 | 2 |\n']);
    // …while a `$` on the LAST line is still open until its line ends.
    replay(['lone $ first\n\n$a | b', ' | c$\n']);
  });

  test('a latent `<b` in prose settles at the next blank line: the stream keeps freezing past it', () => {
    // `a<b` opens a viable tag start whose `>` never comes. A tag cannot
    // cross a blank line, so the paragraph end settles it; before, only a
    // `>` somewhere later did, and nothing after the `<` ever froze.
    const doc = 'intro line one.\n\nwhen a<b we have $x^2$ and more\n\n' + PARA.repeat(120);
    const { frozen } = replayCounting(doc, 16);
    expect(frozen).toBeGreaterThan(doc.length - 2 * PARA.length);
    replayFreezing(['when a<b we have $x^2$ and\n\n', 'c>d is not a closer $y$\n\n', 'tail $z$\n']);
    // …while a real multi-line tag still waits for its `>` (B1).
    replay(['<span title="multi\n', 'line $5">\n', 'after $x$\n']);
    replay(['<span title="multi\n<b>$$x</b>\n', 'line $5">\n\n']);
  });

  test('a mid-line `$$` settles at its paragraph end: the display block after it streams and freezes', () => {
    // Byte-equal at every frame, and the finished document keeps its block
    // and the text after it (the price used to pair with the block's
    // opener and everything from the block onwards was truncated).
    const chunks = ['It costs $$100 per month.\n\n', '$$\nE = mc^2\n', '$$\n\n', 'After the block.\n'];
    replay(chunks);
    replayFreezing([PARA.repeat(4), ...chunks, PARA.repeat(4)]);
    expect(preprocessLaTeX(chunks.join(''))).toBe(chunks.join(''));
    // The blank line is what settles it: without one the `$$` stays open
    // into the next line and pairs with the block's opener, as it always did.
    replay(['It costs $$100 | per month.\n', '$$\nE | F\n', '$$\n']);
  });

  test('a lone backtick: the hazard latch releases at the next blank line and the stream keeps freezing', () => {
    // A code span cannot cross a blank line, so a lone backtick on a
    // finished paragraph can never be re-paired by a later append: lines
    // after the blank are safe cuts again. Byte-equality is the contract.
    const doc = 'Press the ` key to open the palette.\n\n' + PARA.repeat(120);
    const { attempts, frozen } = replayCounting(doc, 16);
    // Progress: nearly the whole document froze (before: nothing after the
    // backtick, ever). Under backoff a HIGH attempt count is the second
    // progress signal — attempts run every frame only while freezes keep
    // succeeding; without the release every attempt fails and the count
    // collapses to O(log n).
    expect(frozen).toBeGreaterThan(doc.length - 2 * PARA.length);
    expect(attempts).toBeGreaterThan(Math.ceil(doc.length / 16) / 3);
    // Oracle pins: a lone run, then a blank, then a run of the same length —
    // never a pair; the prefix freezes.
    replayFreezing(['use ` for $x$\n\n', 'more\n', 'close `\n']);
    // A mid-line ``` run and a later line-start ``` fence: the blank line
    // between them settles the first run (it cannot pair across the blank).
    replayFreezing(['x ``` y\n\n', '```\ncode $z\n```\n', 'tail ``` $w$\n']);
    // The counterexample from the property suite: an EMPTY remainder after
    // a segment's last `\n` must not count as a blank line (it is the start
    // of a line that continues in the next segment).
    replay(['prose `$1,000.50\n<code>x</code>\n<span title="a\nb">tail\n', '`<co']);
    // Whitespace after a protected span on the same line is not a blank line
    // either — that partial line must not release the latch.
    replay(['a ` b\n<code>x</code>   \n$y$ z ` w\n', ' `\n']);
    // Two paragraphs, one lone backtick each — never a pair; math between converts.
    replay(['a ` b\n\n$e^{i\\pi}$ here\n\nc ` d\n', ' more $x$\n']);
  });

  test('a long streaming `$$` block: attempts inside it back off, freezing resumes after it closes', () => {
    const block = '$$\n' + '\\int_0^1 x^{2}\\,dx + \\sum_{k=1}^{n} k \\\\\n'.repeat(80);
    // Enough tail after the block for the active region to reach the next
    // attempt size (backoff waits for it to double after the last failure —
    // the recovery lag is the price of the geometric bound).
    const doc = PARA.repeat(20) + block + '$$\n\n' + PARA.repeat(120);
    const blockOpenAt = PARA.length * 20;
    const blockCloseAt = blockOpenAt + block.length + 3;
    let attemptsInsideBlock = 0;
    let frozen = 0;
    let streamed = 0;
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      onAttempt: ({ frozenBytes }) => {
        frozen += frozenBytes;
        if (streamed > blockOpenAt && streamed < blockCloseAt) attemptsInsideBlock++;
      },
    });
    for (let i = 24; i < doc.length + 24; i += 24) {
      const acc = doc.slice(0, i);
      streamed = acc.length;
      expect(incremental(acc)).toBe(preprocessLaTeX(acc));
    }
    // Inside the open block every attempt fails: logarithmic, not per frame.
    expect(attemptsInsideBlock).toBeLessThan(Math.log2(block.length) + 4);
    // The prefix froze before the block opened, and the block itself once
    // the next attempt fired after it closed.
    expect(frozen).toBeGreaterThan(PARA.length * 18 + block.length);
  });

  test('r2 P1-1: an escaped `\\$` next to a `$` never freezes as a display opener', () => {
    // The escape-blind display opener paired with the `$$` arriving later
    // and rewrote the frozen `|` — 8-byte counterexample.
    replay(['\\$$|$\n', '$$']);
    replay(['Cost \\$$x$ each.\n\n| a | b |\n| --- | --- |\n\n', '$$\nE\n$$\n']);
    // The display delimiter lexicon must be EXACTLY findUnclosedDelimiterStart's
    // (even backslash run = delimiter; a preceding `$` is irrelevant): a
    // `(?<![\\$])` guard disagreed on these (oracle re-check).
    for (const doc of [
      'a $$$$ |b\n\n$$',
      '\\$$$x$$ a|b\n\n$$',
      '$$a|\\$$$ b\n\n$$',
      '$$a\\$$$|b\n\n$$',
      '$$$$|\n\n$$',
      'aaa$$$$  |\n\n$$$$\n\n',
      '$$|a\\\\$$$\n\n$$x^2 a|',
      '$$$\\\\$$$$|\\\\\\\\ \n\nx^2$$\\\\\\\\',
      'a \\\\$$b|c$$ d\n\n$$',
    ]) {
      for (const size of [1, 2, 3]) {
        const chunks: string[] = [];
        for (let i = 0; i < doc.length; i += size) chunks.push(doc.slice(i, i + size));
        replay(chunks);
      }
    }
  });

  test('backoff resets on non-append input', () => {
    let attempts = 0;
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, onAttempt: () => attempts++ });
    const stuck = 'US$ stuck\n\n' + PARA.repeat(40);
    for (let i = 8; i < stuck.length + 8; i += 8) incremental(stuck.slice(0, i));
    const before = attempts;
    // Regeneration: a fresh document must attempt immediately again.
    const fresh = 'fresh $x$ start\n\n' + PARA;
    incremental(fresh);
    expect(attempts).toBe(before + 1);
    expect(incremental(fresh)).toBe(preprocessLaTeX(fresh));
  });

  test('backoff on: seeded streams still equal the full run (backoff can only freeze less)', () => {
    // A small backoff-ON replay over mixed content, complementing the
    // threshold-0/backoff-OFF property suite below.
    const doc =
      'intro $a$ text\n\nUS$ price\n\n' +
      PARA.repeat(6) +
      'x ` y\n\n' +
      PARA.repeat(6) +
      '$$\nblock\n$$\n\n' +
      PARA.repeat(6);
    for (const size of [1, 5, 33]) {
      const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0 });
      for (let i = size; i < doc.length + size; i += size) {
        const acc = doc.slice(0, i);
        expect(incremental(acc)).toBe(preprocessLaTeX(acc));
      }
    }
  });
});

describe('createIncrementalLatexPreprocessor — property fuzz', () => {
  // mulberry32, deterministic. Pieces bias toward every construct the safe
  // cut interacts with; 1-char and tiny chunkings split straddle-able
  // tokens (`\`+`[`, `<sp`+`an>`, `$`+`$`, backtick runs, `</co`+`de>`).
  const PIECES = [
    'prose text ',
    '\n',
    '\n\n',
    '\r\n',
    '$',
    '$$\n',
    '$x^2$ ',
    '$$\\int_0^1 x\\,dx$$\n',
    '\\[',
    '\\]',
    '\\(y\\) ',
    '\\ce{H2O} ',
    '$\\ce{CO2}$ ',
    '\\text{a_b} ',
    '\\text{open',
    '} ',
    '$4.2M revenue ',
    '$1,000.50 ',
    '| a | b |\n',
    '`',
    '``x``',
    '`code $x$` ',
    '```\nfenced $f\n```\n',
    '~~~\ntilde $t\n~~~\n',
    '<span>',
    '</span>',
    '<span title="multi\nline $5">',
    '<code>$c$</code>',
    '<pre>$p',
    '</pre>',
    '!\\[img\\] ',
    '\\\\',
    '   indented\n',
  ];
  let seed = 0x1a7e | 0;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Scale for the soak gate via LATEX_FUZZ_STREAMS (default keeps the unit
  // suite fast); TIMEOUT scales along.
  const STREAMS = Number(testEnv('LATEX_FUZZ_STREAMS') ?? 60);
  const FUZZ_TIMEOUT_MS = Math.max(120_000, STREAMS * 250);

  test(
    'seeded random streams equal the full run at every append',
    () => {
      for (let stream = 0; stream < STREAMS; stream++) {
        const pieceCount = 10 + Math.floor(rand() * 30);
        let doc = '';
        for (let i = 0; i < pieceCount; i++) doc += PIECES[Math.floor(rand() * PIECES.length)];
        // Three chunkings per doc: tiny (splits every token), medium, large.
        for (const size of [1 + Math.floor(rand() * 2), 7, 64]) {
          replaySized(doc, size);
        }
      }
    },
    FUZZ_TIMEOUT_MS
  );

  test(
    'long streams cross the freeze threshold and stay byte-identical',
    () => {
      const longStreams = Math.max(6, Math.floor(STREAMS / 10));
      for (let stream = 0; stream < longStreams; stream++) {
        const pieceCount = 250 + Math.floor(rand() * 100);
        let doc = '';
        for (let i = 0; i < pieceCount; i++) doc += PIECES[Math.floor(rand() * PIECES.length)];
        replaySized(doc, 48);
      }
    },
    FUZZ_TIMEOUT_MS
  );
});

describe('seam flag tracks actual truncation', () => {
  // `truncatedAtSeamStart` used to arm on any unclosed `$$` with a blank
  // prefix. Once `truncateUnclosedLatexBlock` learned that only a line-start
  // `$$` at 0-3 spaces opens a math flow, the flag kept arming on tails that
  // are NOT truncated — a tab, or four spaces — and the wrapper trimmed a
  // newline the stateless path keeps.
  //
  // Byte equality between the two entry points is the one contract this file
  // cannot break, and the five-leg soak ran ALL CLEAN over the divergence.
  // These pin the shapes it missed.
  test.each([
    ['four-space indent', '$a$\n    $$'],
    ['tab indent', '$a$\n\t$$'],
    ['three-space indent still truncates', '$a$\n   $$'],
    ['mixed leading whitespace', '$a$\n  \t $$'],
    ['zero indent still truncates', '$a$\n$$'],
  ])('stateless and incremental agree: %s', (_name, input) => {
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0 });
    expect(incremental(input)).toBe(preprocessLaTeX(input));
  });

  test('shrunk out of the entry-point fuzz leg: blank line, space-tab indent, content after', () => {
    // Found 2026-09-03 by re-introducing the defect and letting fast-check
    // minimise. Sixteen characters, and unlike the five above it opens on a
    // BLANK line, mixes a space with a tab, and carries content after the
    // delimiter — the five were written from the diagnosis, this one was
    // found.
    //
    // It is a REPLAY, not a single call, and that is the point: written as
    // `incremental(doc)` in one shot it passes even against the defect,
    // because nothing has frozen yet and the seam correction has no frozen
    // output to trim. The counterexample needs the cut to have landed on an
    // earlier frame, which is the schedule the fuzz leg drew ([2,1,1,25])
    // and the reason a hunting suite finds shapes a hand-written pin does
    // not.
    replay(['\n ', '\t', '$', '$ E = mc^2\n\n']);
  });
});

describe('an indented $$ opener bounded by its container: both entry points agree', () => {
  // The scan ends an indented flow opener's block at the first line
  // indented less than the opener (`dedentEnds`), so a list item's open
  // math no longer swallows the paragraph after the list. The verdict is
  // append-stable — a non-blank line's indent is fixed once its first ink
  // character is in, and a partial line of spaces is no verdict — which is
  // what lets the wrapper freeze on it. These replay the shapes 1-char at
  // a time (every straddle of the opener, the blank line and the dedent)
  // and in chunks, and pin the settled output.

  const REVIEWER = '- Item\n\n  $$\n  x\n\nAfter the list.';

  test('the reviewer case: byte-equal per frame, and the last frame keeps the paragraph', () => {
    replaySized(REVIEWER, 1);
    replay(['- Item\n\n', '  $$\n', '  x\n', '\n', 'After the list.']);
    expect(preprocessLaTeX(REVIEWER)).toBe(REVIEWER);
    // Prefixes are truncated as streaming tails until the dedent lands.
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\n')).toBe('- Item');
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\nA')).toBe('- Item\n\n  $$\n  x\n\nA');
  });

  test('a truly unclosed tail inside the item: byte-equal, still truncated at the end', () => {
    const doc = '- Item\n\n  $$\n  x';
    replaySized(doc, 1);
    expect(preprocessLaTeX(doc)).toBe('- Item');
  });

  test('a dedent without a blank line, and a following list item', () => {
    for (const doc of ['- Item\n\n  $$\n  x\nAfter the list.', '- Item\n\n  $$\n  x\n- Next\n\nAfter']) {
      replaySized(doc, 1);
      expect(preprocessLaTeX(doc)).toBe(doc);
    }
  });

  test('the item block does not pair with a later top-level block, and the stream freezes past it', () => {
    const chunks = ['- Item\n\n  $$\n  a | b\n\n', 'After | text\n\n', '$$\n| c |\n', '$$\n\n', 'tail $z$\n'];
    replay(chunks);
    replaySized(chunks.join(''), 1);
    // Backoff off so an attempt runs on every frame: the candidate holding
    // the item's block is quiescent once the dedent has landed (the block
    // is settled), so the wrapper freezes past it instead of re-scanning
    // the whole document on every later frame.
    let frozen = 0;
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      backoff: false,
      onAttempt: ({ frozenBytes }) => {
        frozen += frozenBytes;
      },
    });
    let acc = '';
    for (const chunk of chunks) {
      acc += chunk;
      expect(incremental(acc)).toBe(preprocessLaTeX(acc));
    }
    expect(frozen).toBeGreaterThanOrEqual(chunks[0].length + chunks[1].length);
    expect(preprocessLaTeX(chunks.join(''))).toBe(
      '- Item\n\n  $$\n  a \\vert{} b\n\nAfter | text\n\n$$\n\\vert{} c \\vert{}\n$$\n\ntail $$z$$\n'
    );
  });

  test('blockquote and same-line openers: byte-equal, nothing truncated (pinned)', () => {
    for (const doc of ['> $$\nx\n\nAfter', '> $$\n> x\n\nAfter', '- $$ x\n\nAfter']) {
      replaySized(doc, 1);
      expect(preprocessLaTeX(doc)).toBe(doc);
    }
  });

  test('entry-floor evidence counterexample: a mid-line $$ inside the block must not pair past the dedent', () => {
    // Found by latexEntryFloor.evidence.ts once the scan ended the block at
    // the dedent. The regex pair pass is lazy: inside `   $$ x^2` the
    // `$$\int$$` on the next line pairs the block's opener with its own
    // first token, so its second token was later paired with the `$$`
    // after the dedent and the table pipes between them were escaped —
    // stateless only, because the incremental path had already frozen the
    // settled block and saw that `$$` as a lone opener. The pair pass now
    // ends the block where the scan does. (The harness's shape had no list
    // above the opener; with the container read from the lines above, it
    // only reproduces inside an item, so the opener sits under `- p`.)
    const doc =
      '- p\n   $$ x^2\n    $$\\int_0^1 x\\,dx$$\n    price in US$ today\n $4.2M revenue\n\t | --- | --- |\n$$\n';
    replaySized(doc, 1);
    replay([
      '- p\n   $$ x^2\n    $$\\int_0^1 x\\,dx$$\n    price in US$ today\n $4.2M revenue\n',
      '\t | --- | --- |\n$$\n',
    ]);
    // `US$` is escaped as currency (CURRENCY_SUFFIX_REGEX), like the `$4.2M`
    // under it; neither changes where the block ends.
    expect(preprocessLaTeX(doc)).toBe(
      '- p\n   $$ x^2\n    $$\\int_0^1 x\\,dx$$\n    price in US\\$ today\n \\$4.2M revenue\n\t | --- | --- |'
    );
  });

  test('top-level openers indented 1-3 spaces with unindented bodies and closers: byte-equal, prose kept', () => {
    // Reviewer repro: an indent-only container rule ended `  $$` at `x+y`
    // and truncated `After` from the real closer on. The wrapper passes the
    // frozen prefix so the tail run reads the same (absent) list marker.
    for (const indent of [' ', '  ', '   ']) {
      const doc = `${indent}$$\nx+y\n$$\n\nAfter\n\n$$\nE\n$$\n\nMore`;
      replaySized(doc, 1);
      replay([`${indent}$$\nx+y\n`, '$$\n\nAfter\n\n', '$$\nE\n$$\n\nMore']);
      expect(preprocessLaTeX(doc)).toBe(doc);
      replaySized(`prose $x$\n\n${indent}$$\nx+y\n$$\nAfter`, 1);
    }
    // Four spaces: an indented code block, no math and nothing truncated.
    const code = 'prose $x$\n\n    $$\nx+y\n$$\n\nAfter';
    replaySized(code, 1);
    expect(preprocessLaTeX(code)).toBe('prose $$x$$\n\n    $$\nx+y\n$$\n\nAfter');
  });

  test('the item context survives a freeze cut inside the item', () => {
    // A cut can land between `- Item` and the opener; the tail run then
    // begins at the indented `$$` and must still see the marker line in
    // the frozen prefix. Backoff off so every frame attempts a freeze.
    const doc = '- Item\n\nfirst $x$ paragraph\n\n- Item two\n  more text\n\n  $$\n  x\n\nAfter the list.\n';
    replaySized(doc, 1);
    replaySized(doc, 7);
    expect(preprocessLaTeX(doc)).toBe(
      '- Item\n\nfirst $$x$$ paragraph\n\n- Item two\n  more text\n\n  $$\n  x\n\nAfter the list.\n'
    );
  });

  test('a block ended by a dedent before any `$$` follows: a later `$$` is a fresh opener, and the frozen block keeps its bytes', () => {
    // The pipe pass used to enter a block only through a `$$…$$` regex
    // pair. On the early frame there is no pair yet and the block's pipe
    // stayed literal; once `$$\nx\n$$` arrived, a pair spanned the dedent
    // and escaped a block that an earlier frame had already frozen. The
    // pass now escapes a block from the scan's verdict alone, so the
    // block is `\vert{}` from the frame its dedent lands, and the later
    // `$$` opens its own block.
    const head = '- Item\n\n  $$\n  | a |\n\nAfter\n\n';
    const tail = '$$\nx\n$$\n';
    const doc = head + tail;
    expect(preprocessLaTeX(head)).toBe('- Item\n\n  $$\n  \\vert{} a \\vert{}\n\nAfter\n\n');
    expect(preprocessLaTeX(doc)).toBe('- Item\n\n  $$\n  \\vert{} a \\vert{}\n\nAfter\n\n$$\nx\n$$\n');
    replaySized(doc, 1);
    for (const line of doc.split(/(?<=\n)/)) expect(line).not.toBe('');
    replay(doc.split(/(?<=\n)/));
    replay([head, tail]);
    replay(['- Item\n\n  $$\n  | a |\n\nAfter', '\n\n', '$$\nx\n', '$$\n']);
    replay(['- Item\n\n  $$\n  | a |\n\nAfter', '\n\n$$', '\nx\n$$\n']);
    for (const options of [{ freezeThreshold: 0 }, {}] as const) {
      const incremental = createIncrementalLatexPreprocessor(options);
      for (const cut of [head.length - 2, head.length, head.length + 2]) {
        const a = doc.slice(0, cut);
        expect(incremental(a)).toBe(preprocessLaTeX(a));
        expect(incremental(doc)).toBe(preprocessLaTeX(doc));
      }
    }
  });

  test('CRLF and a partial next line of spaces', () => {
    replaySized('- Item\r\n\r\n  $$\r\n  x\r\n\r\nAfter the list.', 1);
    replaySized('- Item\n\n  $$\n  x\n\n  \n  \nAfter', 1);
    replaySized('- Item\n\n  $$\n  x\n\n\tAfter', 1);
  });
});

describe('text the tokenizer can still read in two ways stays out of the frozen prefix', () => {
  test.each(['\n', '\r\n'])('text math cannot pair across a heading after markup (seed 597635113, %j)', (nl) => {
    const pad = 'settled prose with $x^2$ and \\(y\\) inline, nothing open.' + nl;
    const before = ['     $$', '<b>$$x</b>', 'a $$ b'].join(nl) + nl;
    const after = '<b>$$x</b>' + nl;
    const link = ['x <i title="> [l](/$a$)"', 'prose text with $x^2$ inline', ''].join(nl);
    const closer = '<a href=/x/y title="$$">' + nl;
    for (const heading of ['===', '---', '  # next']) {
      const head = before + heading + nl + after;
      replay([pad, head, link, closer]);
      replay([pad + head + link, closer]);
      replaySized(pad + head + link + closer, 1);
    }
  });

  test.each(['\n', '\r\n'])('a lazy list continuation cannot open a table (seed 1518992336, %j)', (nl) => {
    const pad = ('settled prose with $x^2$ and \\(y\\) inline, nothing open.' + nl).repeat(10);
    const rows = ['| a |', '| - |', '| $$ |', 'a | b', '- | -', 'c | $$', '| --- | --- |', ''].join(nl);
    const link = '[l](/u?$a$b) and $y$' + nl;
    const doc = pad + rows + link + '$20. Note \\textbf{Let $n$ be}' + nl;
    for (const options of [{ freezeThreshold: 0, backoff: false }, { freezeThreshold: 0 }, {}]) {
      const stage = createIncrementalLatexPreprocessor(options);
      for (const source of scheduleSnapshots(doc, [5, 1, 13, 74, 13])) {
        expect(preprocessAIMDFrame(source, { streaming: true, latexPreprocessor: stage })).toEqual(
          preprocessAIMDFrame(source, { streaming: true })
        );
      }
    }
    replay([pad, rows, link, '$$z$$']);
    replay([pad + rows + link, '$$z$$']);
  });

  test.each(['\n', '\r\n'])('a list marker can look like a table divider (seed 1658388727, %j)', (nl) => {
    // The list interrupts the paragraph. Its lazy continuation opens text
    // math that can swallow the link when a preview or real closer arrives.
    const head = ['# a $$ b', 'a | b', '- | -', 'c | $$', '[l](/u?$a$b) and $y$', ''].join(nl);
    const doc = head + '$\\fbox{if $x$ costs $5 or $50\\%$}$' + nl.repeat(2);
    for (const backoff of [false, true]) {
      const stage = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff });
      for (const source of scheduleSnapshots(doc, [2, 2, 1, 1])) {
        expect(preprocessAIMDFrame(source, { streaming: true, latexPreprocessor: stage })).toEqual(
          preprocessAIMDFrame(source, { streaming: true })
        );
      }
    }
    replay([head, '$$z$$']);
    // The divider can already be frozen. Its pipes still matter to the
    // LaTeX transform, but they do not prove a Markdown table continues.
    for (const rows of [['- | -'], ['--- | ---', '- | -'], ['--- | ---', '> new | t']]) {
      replay([
        ['# h $x$', 'a | b', ...rows, ''].join(nl),
        ['c | <b>$$x</b>', '[l](/u?$a$b) and $y$', ''].join(nl),
        '$$z$$',
      ]);
    }
    const stage = createIncrementalLatexPreprocessor();
    for (const source of [head, head + '$\\alpha' + 'x'.repeat(100)]) {
      expect(preprocessAIMDFrame(source, { streaming: true, latexPreprocessor: stage })).toEqual(
        preprocessAIMDFrame(source, { streaming: true })
      );
    }
  });

  test.each(['\n', '\r\n'])('a container can end before an apparent math closer (seed 9210900, %j)', (nl) => {
    // The definition's flow ends on dedent. The second $$ can open text
    // math that swallows a link when a preview or a real closer arrives.
    const line = 'settled prose with $x^2$ and \\(y\\) inline, nothing open.' + nl;
    const head = line.repeat(10);
    const prefix = head + [':   $$', '\\text{a_b}', '\t$$', '[l](/u?$a$b) and $y$', ''].join(nl);
    const doc = prefix + '$\\ce{Fe_{$x$}O}$ and $\\text{if $n$ is even}$' + nl.repeat(2);
    for (const backoff of [false, true]) {
      const latexPreprocessor = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff });
      for (const snapshot of scheduleSnapshots(doc, [2, 2, 25, 2])) {
        expect(preprocessAIMDFrame(snapshot, { streaming: true, latexPreprocessor })).toEqual(
          preprocessAIMDFrame(snapshot, { streaming: true })
        );
      }
    }

    // Exercise the production threshold as well as a cut before the opener.
    for (const marker of [': ', '- ', '1. ', '> ', ': term' + nl + '  ', '- item' + nl.repeat(2) + '\t']) {
      const start = head + marker + '$$' + nl + 'x$$[]($)$' + nl;
      const stage = createIncrementalLatexPreprocessor();
      for (const source of [start, start + '$', start + '$$z$$']) {
        expect(preprocessAIMDFrame(source, { streaming: true, latexPreprocessor: stage })).toEqual(
          preprocessAIMDFrame(source, { streaming: true })
        );
      }
      replay([head, start.slice(head.length), '$$z$$']);
      if (marker.includes(nl)) {
        const cut = head.length + marker.lastIndexOf(nl) + nl.length;
        replay([start.slice(0, cut), start.slice(cut), '$$z$$']);
      }
    }

    let frozen = 0;
    const stage = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      backoff: false,
      onAttempt: ({ frozenBytes }) => (frozen += frozenBytes),
    });
    stage(prefix);
    expect(frozen).toBeLessThan(prefix.length);
    const settled = prefix + nl + 'after $x$' + nl;
    expect(stage(settled)).toBe(preprocessLaTeX(settled));
    expect(frozen).toBe(settled.length);
  });

  test.each([
    ['a masked $$ in a paired tag, closed by a later $$', '<b>$$x</b>\n[l](/u?$a$b) and $y$\n$$\\int$$\n'],
    ['the same with CRLF', '<b>$$x</b>\r\n[l](/u?$a$b) and $y$\r\n$$\\int$$\r\n'],
    ['a masked $$ in a code element', 'a <code>$$x</code>\n[l](/$a$) $y$\nafter $$\n'],
    ['an escaped tag', '\\<b>$$x</b>\n<https://e.com/$a$> $y$\r\n<i a="$$">\n'],
    ['a quoted attribute holding a `>`', '<span title="multi\nsee https://e.com/$a$b $y$\n</pre>\nline $5">\n'],
    ['a single-quoted attribute', '<b title=\'it\n<i a="$$">\n`code $x$`\nsee https://e.com/$a$b $y$\nx\' > y\n'],
    ['a tag open after its attribute', 'x <i title="> [l](/$a$)"\ndata-x=y> $y$\n'],
    ['an empty comment before an open tag', 'x <!--> <i title="-->\n[l](/$a$) $y$\nend "> z\n'],
    ['a tag a nonbreaking space breaks', 'x <b\u00a0title="$$">\n[l](/$a$) $y$\nafter $$\n'],
    ['a code span in a code element', 'x <code>`$$`$$</code>\n[l](/$a$) $y$\nafter $$\n'],
    ['a heading between dollars', '# What does $$ mean?\nIt expands $$ to x.\n[l](/$a$) $y$\nUse $$ too.\n'],
    ['a setext heading between dollars', 'What does $$ mean?\n===\nIt expands $$ to x.\n[l](/$a$) $y$\nUse $$ too.\n'],
    ['dollars in a link title', '[tips](/b "Using $$ in Bash")\nIt expands $$ to x.\n[l](/$a$) $y$\nUse $$ too.\n'],
    ['a heading inside display math', 'x $$\n# a\n[l](/$a$) $y$\n$$\n'],
    ['a backtick in an autolink', '<https://e.com/`>$$x`\n[l](/u?$a$b) and $y$\nafter $$\n'],
    ['dollars in a table row', '| a |\n| - |\n| $$ |\nx $$ [l](/$a$) $y$\nz $$\n'],
    ['an escaped backtick', 'a literal \\`, use `curl\n[l](/$a$) $y$\n` in the shell\n'],
    ['a slash in an unquoted value', '<a href=/x/y title="$$">z</a>\n[l](/$a$) $y$\nafter $$\n'],
    ['a declaration', 'x <!FOO\n[l](/$a$) $y$\nend >\n'],
    ['a comment', 'text <!-- open\nsee https://e.com/$a$b $y$\n`code $x$`\nend -->\n'],
    ['an instruction', 'x <?php\nsee https://e.com/$a$b $y$\n`code $x$`\n?> y\n'],
    ['a closed pair whose lines become terms', '<b>$$x</b>\n    [l](/u?$a$b) $y$\n<i a="$$">\n: desc\n'],
    ['dollars before a list item', 'e $$\n- $$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before an ordered item', 'e $$\n1. $$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a quote', 'e $$\n> $$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a thematic break', 'e $$\n***\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before an empty description', 'e $$\n:\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a term description', 'e $$\n: desc\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a script', 'e $$\n<script></script>\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a comment', 'e $$\n<!--c-->\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before an empty heading', 'e $$\n##\n$$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before a footnote definition', 'e $$\n[^n]: $$[l](/$a$) $y$\nafter $$\n'],
    ['dollars before an html block', 'e $$\n<div>\n$$[l](/$a$) $y$\nafter $$\n'],
    ['a backtick before a list item', 'e `$$x\n- `[l](/$a$) $y$\nafter `\n'],
    ['a line-leading U+FEFF before a definition', '\uFEFF[l]: /u?$a$\n'],
    ['a line-leading U+FEFF before a fence', '\uFEFF```\n    [l](/u?$a$b)\n'],
    // Every pair of cuts takes seconds on a CI runner.
  ])('%s', { timeout: 30_000 }, (_name, tail) => {
    const doc = 'a $x$ b\n\n' + tail;
    replaySized(doc, 1);
    replay(doc.split(/(?<=\n)/));
    // Every pair of cuts, with a frame one byte past the second one.
    const full = Array.from({ length: doc.length + 1 }, (_, end) => preprocessLaTeX(doc.slice(0, end)));
    for (let a = 9; a < doc.length; a++) {
      for (let b = a + 1; b < doc.length; b++) {
        const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
        for (const end of [a, b, b + 1, doc.length]) {
          const part = doc.slice(0, end);
          const output = incremental(part);
          if (output !== full[end]) expect(output, JSON.stringify([a, b, part])).toBe(full[end]);
        }
      }
    }
  });

  test('table rows after a frozen part of the table still freeze', () => {
    const frozen: number[] = [];
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      backoff: false,
      onAttempt: ({ frozenBytes }) => frozen.push(frozenBytes),
    });
    const head = 'Cuisine | Price\n--- | ---\n';
    const row = 'Pizza | $\nBistro | $$\nSteakhouse | $$$\n';
    for (const doc of [head, head + row, head + row + row]) expect(incremental(doc)).toBe(preprocessLaTeX(doc));
    // The first frame holds no trigger to freeze anything for.
    expect(frozen).toEqual([head.length + row.length, row.length]);
  });

  test('a paragraph with links and closed math still freezes', () => {
    const frozen: number[] = [];
    const incremental = createIncrementalLatexPreprocessor({
      freezeThreshold: 0,
      backoff: false,
      onAttempt: ({ frozenBytes }) => frozen.push(frozenBytes),
    });
    const line = 'see [l](https://e.com/a) <b>z</b> and $$y$$ $x$\n';
    for (let n = 1; n <= 4; n++) expect(incremental(line.repeat(n))).toBe(preprocessLaTeX(line.repeat(n)));
    expect(frozen).toEqual([line.length, line.length, line.length, line.length]);
  });
});
