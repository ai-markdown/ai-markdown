// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AIMarkdown } from '@ai-markdown/react';
import { MarkdownCodeBlock } from './code-plain';
import { MarkdownImage } from './image';
import { MarkdownTable } from './table';
import { DefaultTypography } from '../index';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
const content = ['~~~js', 'x', '~~~', '', '![photo](/photo.png)', '', '| column |', '| --- |', '| cell |'].join('\n');

test('a custom variant overrides one token and keeps the shared scale', () => {
  const style = document.createElement('style');
  const tokens = createRequire(import.meta.url).resolve('@ai-markdown/styles/tokens.css');
  style.textContent = readFileSync(tokens, 'utf8') + "\n[data-aimd-variant='compact'] { --aimd-line-height: 1.2; }";
  const root = document.createElement('div');
  root.dataset.aimdVariant = 'compact';
  document.head.append(style);
  document.body.append(root);
  try {
    const css = getComputedStyle(root);
    expect(css.getPropertyValue('--aimd-line-height')).toBe('1.2');
    expect(css.getPropertyValue('--aimd-spacing-md')).toContain('--aimd-font-size-root');
    expect(css.getPropertyValue('--aimd-h1-font-size')).toContain('--aimd-font-size-root');
  } finally {
    root.remove();
    style.remove();
  }
});

test('DefaultTypography renders the supplied theme without a provider', () => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <DefaultTypography fontSize="19px" variant="book" colorScheme="sepia" style={{ padding: 3 }}>
      Text
    </DefaultTypography>
  );
  const root = host.firstElementChild as HTMLElement;
  expect(root.dataset.aimdVariant).toBe('book');
  expect(root.dataset.aimdColorScheme).toBe('sepia');
  expect(root.style.getPropertyValue('--aimd-font-size-root')).toBe('19px');
  expect(root.style.fontSize).toBe('19px');
  expect(root.style.padding).toBe('3px');
  expect(root.textContent).toBe('Text');
});

test.each([
  ['default', 'light'],
  ['default', 'dark'],
  ['compact', 'sepia'],
])('the %s/%s theme marks each component and the default shell', (variant, colorScheme) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(
    <AIMarkdown
      content={content}
      fontSize={18}
      variant={variant}
      colorScheme={colorScheme}
      customComponents={components}
    />
  );
  expect(host.querySelector('.aimd-typography-root')?.className).toBe('aimd-typography-root');
  for (const name of ['typography-root', 'code', 'table', 'image']) {
    const root = host.querySelector<HTMLElement>(`.aimd-${name}`)!;
    expect(root.dataset.aimdVariant).toBe(variant);
    expect(root.dataset.aimdColorScheme).toBe(colorScheme);
    expect(root.style.getPropertyValue('--aimd-font-size-root')).toBe('18px');
  }
});
