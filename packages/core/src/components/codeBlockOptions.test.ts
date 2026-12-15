import { expect, test } from 'vitest';
import { resolveCodeBlockPolicy, resolveDiagramOptions } from './codeBlockOptions';
test('factory options override inherited policy; undefined preserves integration defaults', () => {
  expect(
    resolveCodeBlockPolicy(
      { formatJson: false, highlightIntervalMs: undefined },
      { formatJson: true, highlightIntervalMs: 75 },
      { defaultExpanded: false, expandNestedJson: true }
    )
  ).toEqual({
    defaultExpanded: false,
    autoDetectUnknownLanguage: true,
    formatJson: false,
    expandNestedJson: true,
    highlightIntervalMs: 75,
  });
});
test('invalid timing falls back to integration defaults; zero disables coalescing', () => {
  for (const highlightIntervalMs of [-1, Infinity, NaN])
    expect(
      resolveCodeBlockPolicy({ highlightIntervalMs }, undefined, { highlightIntervalMs: 80 }).highlightIntervalMs
    ).toBe(80);
  expect(resolveCodeBlockPolicy({ highlightIntervalMs: 0 }).highlightIntervalMs).toBe(0);
});

test('diagram selection preserves explicit factory settings, including false and zero', () => {
  const builtin = async (): Promise<never> => {
    throw new Error('unexpected load');
  };
  const alternative = async (): Promise<never> => {
    throw new Error('unexpected load');
  };
  const inherited = { mermaidEngine: alternative, mermaidIntervalMs: 50, mermaidLook: 'neo' as const };
  expect(resolveDiagramOptions({ mermaidIntervalMs: 0, mermaidFallback: false }, inherited, builtin)).toEqual({
    load: alternative,
    intervalMs: 0,
    look: 'neo',
    fallback: undefined,
    theme: undefined,
  });
  expect(resolveDiagramOptions({}, inherited, builtin)).toMatchObject({ load: alternative, fallback: builtin });
  expect(resolveDiagramOptions({ mermaidEngine: builtin }, inherited, builtin).fallback).toBeUndefined();
  expect(resolveDiagramOptions({}, inherited).fallback).toBeUndefined();
  expect(() => resolveDiagramOptions({ mermaidEngine: false }, inherited, builtin)).toThrow('explicit diagram engine');
  expect(() => resolveDiagramOptions({}, undefined)).toThrow('explicit diagram engine');
});
