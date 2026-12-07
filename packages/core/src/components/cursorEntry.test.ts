import { describe, expect, test } from 'vitest';
import { CURSOR_ENTRY_ATTRIBUTE, cursorMayEnter } from './cursorEntry';

const SAFE = new Set(['P', 'SPAN']);
const element = (tagName: string, declared?: string | null, classes: string[] = []) => ({
  tagName,
  getAttribute: (name: string) => (name === CURSOR_ENTRY_ATTRIBUTE ? (declared ?? null) : null),
  classList: { contains: (name: string) => classes.includes(name) },
});

describe('cursorMayEnter', () => {
  test('the allowlist decides for an element that declares nothing', () => {
    expect(cursorMayEnter(element('P'), SAFE)).toBe(true);
    expect(cursorMayEnter(element('SECTION'), SAFE)).toBe(false);
  });

  test('allow lets the walk into a tag outside the allowlist', () => {
    expect(cursorMayEnter(element('SECTION', 'allow'), SAFE)).toBe(true);
    expect(cursorMayEnter(element('X-MESSAGE', 'allow'), SAFE)).toBe(true);
  });

  test('deny keeps the walk out of a tag on the allowlist', () => {
    expect(cursorMayEnter(element('SPAN', 'deny'), SAFE)).toBe(false);
  });

  test('KaTeX output is not entered, unless the element says otherwise', () => {
    expect(cursorMayEnter(element('SPAN', null, ['katex']), SAFE)).toBe(false);
    expect(cursorMayEnter(element('SPAN', null, ['katex-display']), SAFE)).toBe(false);
    expect(cursorMayEnter(element('SPAN', 'allow', ['katex']), SAFE)).toBe(true);
  });

  test.each(['', 'Allow', 'DENY', 'true', 'skip'])('the value %j is ignored', (value) => {
    expect(cursorMayEnter(element('SPAN', value), SAFE)).toBe(true);
    expect(cursorMayEnter(element('SECTION', value), SAFE)).toBe(false);
    expect(cursorMayEnter(element('SPAN', value, ['katex']), SAFE)).toBe(false);
  });
});
