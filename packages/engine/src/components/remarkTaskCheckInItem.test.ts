import { describe, expect, test } from 'vitest';
import type { Root } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { definitionList } from '../plugins/catalog';
import { collectDefLabels } from './collectDefLabels';
import { buildCoreRemarkPlugins } from './pluginChain';

function read(markdown: string) {
  const tree = unified()
    .use(remarkParse)
    .use(buildCoreRemarkPlugins([definitionList], false))
    .parse(markdown) as Root;
  const checked: [string, unknown][] = [];
  let text = '';
  visit(tree, (node) => {
    if (node.type === 'text') text += node.value;
    if ('checked' in node && typeof node.checked === 'boolean') checked.push([node.type, node.checked]);
  });
  return { text, checked, tree };
}

describe('task markers outside a list item', () => {
  // The description's empty item ends before the paragraph.
  test.each(['x', 'X', ' '])('stay text in a description ([%s])', (mark) => {
    const { text, checked, tree } = read(`Term\n\n: -\n  [${mark}] a`);
    expect(text).toBe(`Term[${mark}] a`);
    expect(checked).toEqual([]);
    visit(tree, 'text', (node) => {
      if (node.value.startsWith('[')) expect(node.position?.start.offset).toBe(12);
    });
  });

  test.each([
    ['- [x] a', true],
    ['-\n  [ ] a', false],
    ['Term\n\n: - [x] a', true],
  ])('still check the item they open: %j', (markdown, state) => {
    const { text, checked } = read(markdown);
    expect(checked).toEqual([['listItem', state]]);
    expect(text).not.toContain('[');
  });

  test('do not stop the label scan', () => {
    const labels = collectDefLabels('Term\n\n: -\n  [x] a\n\n[b]: /b\n', { definitionList: true });
    expect([...labels.linkLabels]).toEqual(['B']);
  });
});
