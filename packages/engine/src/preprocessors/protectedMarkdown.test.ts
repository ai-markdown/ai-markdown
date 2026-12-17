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
