import { describe, expect, test } from 'vitest';
import { CURSOR_ENTRY_ATTRIBUTE, CURSOR_SAFE_TAGS, cursorMayEnter } from './cursorEntry';

const element = (tagName: string, declared?: string | null, classes: string[] = []) => ({
  tagName,
  getAttribute: (name: string) => (name === CURSOR_ENTRY_ATTRIBUTE ? (declared ?? null) : null),
  classList: { contains: (name: string) => classes.includes(name) },
});

describe('cursorMayEnter', () => {
  test('the allowlist decides for an element that declares nothing', () => {
    expect(cursorMayEnter(element('P'))).toBe(true);
    expect(cursorMayEnter(element('SECTION'))).toBe(false);
  });

  test('an adapter can decide with a list of its own', () => {
    const own = new Set([...CURSOR_SAFE_TAGS, 'SECTION']);
    expect(cursorMayEnter(element('SECTION'), own)).toBe(true);
    expect(cursorMayEnter(element('P'), new Set())).toBe(false);
    expect(cursorMayEnter(element('P', 'allow'), new Set())).toBe(true);
  });

  test('allow lets the walk into a tag outside the allowlist', () => {
    expect(cursorMayEnter(element('SECTION', 'allow'))).toBe(true);
    expect(cursorMayEnter(element('X-MESSAGE', 'allow'))).toBe(true);
  });

  test('deny keeps the walk out of a tag on the allowlist', () => {
    expect(cursorMayEnter(element('SPAN', 'deny'))).toBe(false);
  });

  test('KaTeX output is not entered, unless the element says otherwise', () => {
    expect(cursorMayEnter(element('SPAN', null, ['katex']))).toBe(false);
    expect(cursorMayEnter(element('SPAN', null, ['katex-display']))).toBe(false);
    expect(cursorMayEnter(element('SPAN', 'allow', ['katex']))).toBe(true);
  });

  test.each(['', 'Allow', 'DENY', 'true', 'skip'])('the value %j is ignored', (value) => {
    expect(cursorMayEnter(element('SPAN', value))).toBe(true);
    expect(cursorMayEnter(element('SECTION', value))).toBe(false);
    expect(cursorMayEnter(element('SPAN', value, ['katex']))).toBe(false);
  });
});
