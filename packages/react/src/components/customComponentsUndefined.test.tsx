/**
 * A tag set to `undefined` in `customComponents` is not an override: the
 * default for that tag stays. It used to reach the JSX runtime as an own key
 * and crash the render with "Element type is invalid".
 */
import { expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import AIMarkdown from '../index';
import type { Components } from './markdown';

const FENCE = '```';
const CONTENT = [
  '# Title',
  '',
  'A paragraph with a [link](https://example.com).',
  '',
  `${FENCE}js`,
  'const a = 1;',
  FENCE,
].join('\n');
const render = (customComponents?: Components) =>
  renderToString(<AIMarkdown content={CONTENT} customComponents={customComponents} />);

test('undefined entries render like an absent map', () => {
  const baseline = render();
  expect(baseline).toContain('<pre');
  expect(render({ pre: undefined, p: undefined, a: undefined } as Components)).toBe(baseline);
});

test('undefined entries keep the other overrides and the default for their own tag', () => {
  const html = render({ pre: undefined, a: ({ children }) => <b data-custom-link="">{children}</b> } as Components);
  expect(html).toContain('data-custom-link');
  // The library default for <pre> (focusable for keyboard scrolling) stays.
  expect(html).toMatch(/<pre[^>]*tabindex="0"/i);
});
