import { expect, test } from 'vitest';
import { parseStage } from '../components/markdown';
import { buildCoreRemarkPlugins } from '../components/pluginChain';
import { defaultEnginePlugins } from '../plugins/catalog';
import { createIncrementalLatexPreprocessor, preprocessLaTeX } from './latex';
import { visit } from 'unist-util-visit';

function literals(source: string) {
  const { mdast } = parseStage({ children: source, remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins) });
  const values: string[] = [];
  visit(mdast, (node) => {
    if (node.type === 'code') values.push(node.value);
    if (node.type === 'link' || node.type === 'image' || node.type === 'definition') values.push(node.url);
  });
  return values;
}

function verify(source: string, expected: string) {
  const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  const reference = literals(source);
  expect(reference.length).toBeGreaterThan(0);
  expect(literals(preprocessLaTeX(source))).toEqual(reference);
  expect(preprocessLaTeX(source)).toBe(expected);
  for (let i = 1; i <= source.length; i++) {
    const text = source.slice(0, i);
    expect(stream(text), text).toBe(preprocessLaTeX(text));
  }
  expect(literals(stream(source))).toEqual(reference);
}

test.each([
  '> ~~~bash\n> echo "$HOME/$USER"\n> ~~~',
  '- ```bash\n  echo "$a:$b"\n\n  echo "$1"\n  ```',
  '1. > ~~~\n   > $100\n   > ~~~~',
  '> ```txt\n> $x$\n> ````',
  '  ```txt\n  $x$\n    ```\n  $y$\n  ```',
  '```txt\n$x$\n\n$y$\n```',
  '> ~~~js\n> $x$',
  '- ~~~js\n  $x$',
])('keeps fenced code literal at its Markdown container depth: %j', (code) => {
  for (const nl of ['\n', '\r\n', '\r']) {
    const body = '\n\n' + code + '\n\n';
    verify(
      ('Before $q$' + body + 'After $z$').replaceAll('\n', nl),
      ('Before $$q$$' + body + 'After $$z$$').replaceAll('\n', nl)
    );
  }
});

const query = 'https://example.org/Products?$select=Name&$top=5';
test.each([
  '[products](' + query + ')',
  '![image](/img/$width/$height.png)',
  '<' + query + '>',
  '[link](</this path/$x/$y>)',
  '<us$er$@example.com>',
  '> [x](\n> /$a/$b\n> )',
  query,
  '[items][p]\n\n[p]: ' + query,
  '[items][p]\n\n[p]:\n  <' + query + '>',
  '[x](\n  /$a/$b\n)',
  '[wrapped\nlabel](/$a/$b)',
  '[done](/$a/$b) then [another](\n  /$x/$y\n)',
  '[x](/$x/a(b)/$z "title")',
])('math leaves link destinations intact: %j', (body) => {
  verify('Before $q$.\n\n' + body + '\n\nAfter $z$.', 'Before $$q$$.\n\n' + body + '\n\nAfter $$z$$.');
});
test('protects the target independently of a formula inside the label', () => {
  verify('[price $p$](' + query + ')', '[price $$p$$](' + query + ')');
});

test('expensive regions can settle early without changing an explicit freeze policy', () => {
  const rows = ['[products](' + query + ') and $x$.\n\n', '- one\n  ~~~sh\n  echo "$x"\n  ~~~\n\nProse $x$.\n\n'];
  for (const row of rows) {
    const attempts: number[] = [];
    const early = createIncrementalLatexPreprocessor({ onAttempt: ({ frozenBytes }) => attempts.push(frozenBytes) });
    const pinned = createIncrementalLatexPreprocessor({
      freezeThreshold: 512,
      onAttempt: () => {
        throw new Error('overrode the caller threshold');
      },
    });
    const source = row.repeat(5);
    expect(source.length).toBeLessThan(512);
    for (let end = 12; end < source.length + 12; end += 12) {
      const frame = source.slice(0, end);
      const expected = preprocessLaTeX(frame);
      expect(early(frame)).toBe(expected);
      expect(pinned(frame)).toBe(expected);
    }
    expect(attempts.some((bytes) => bytes > 0)).toBe(true);
    attempts.length = 0;
    const replaced = 'Plain $x$.\n\n'.repeat(20);
    expect(early(replaced)).toBe(preprocessLaTeX(replaced));
    expect(attempts).toEqual([]);
  }
});

test.each([
  ['Results', '    [API](/Products?$select=Name&$top=5)'],
  ['- Results', '    ![image](/img/$width/$height.png)'],
  ['> Results', '    [API](/$a/$b)'],
  ['Results', '    [wrapped](\n    /$a/$b\n    )'],
  ['Results', '[x]: /$a/$b'],
  ['Results\n', '    [code](/$a/$b)'],
])('destination grammar survives a frozen line after %j before %j', (line, continuation) => {
  const first = '[previous](/items?$top=10&$skip=2)\n\n';
  const prefix = first + 'Price $x$ and details. '.repeat(5) + '\n\n' + line + '\n';
  const attempts: number[] = [];
  const append = createIncrementalLatexPreprocessor({ onAttempt: ({ frozenBytes }) => attempts.push(frozenBytes) });
  append(first);
  append(prefix);
  expect(attempts.some((size) => size > 0)).toBe(true);
  for (const suffix of [continuation, continuation + '\n', continuation + '\n\nEnd $x$.']) {
    const source = prefix + suffix;
    const result = append(source);
    expect(result).toBe(preprocessLaTeX(source));
    expect(literals(result)).toEqual(literals(source));
  }
  // A replacement of the same length can change container ownership.
  const edit = prefix.slice(0, -2) + '\n\n' + continuation + '\n\nEnd $x$.';
  expect(append(edit)).toBe(preprocessLaTeX(edit));
});

test('a long first snapshot can freeze immediately before an indented link', () => {
  const source = 'head $x$.\n\n'.repeat(48) + 'See results below\n    [API](/Products?$select=Name&$top=5)';
  expect(literals(createIncrementalLatexPreprocessor()(source))).toEqual(['/Products?$select=Name&$top=5']);
});
