import type { DiagramEngineLoader } from './diagram';
import type { DiagramInput } from './diagramPolicy';
import { resolveCodeHighlightInterval } from './codeHighlight';
import type { OptionalInput } from '@ai-markdown/engine';
import type { CodeBlockLabels, LabelsOption } from './labels';
/**
 * The behavior of a code block once every default is applied. This is the
 * source of truth: {@link CodeBlockOptions} derives its overridable members
 * from it. UI integrations may override these defaults, not their resolution rules.
 */
export type CodeBlockPolicy = {
  defaultExpanded: boolean;
  autoDetectUnknownLanguage: boolean;
  formatJson: boolean;
  expandNestedJson: boolean;
  highlightIntervalMs: number;
};
export interface CodeBlockOptions extends OptionalInput<CodeBlockPolicy> {
  /** Legacy callbacks default to highlight.js names. Adapters own their language format. */
  languageFormat?: import('./codeHighlight').CodeLanguageResolver | undefined;
  /** Takes precedence over the legacy framework highlight callback. Keep adapter identity stable. */
  highlighter?: import('./codeHighlight').CodeHighlightAdapter | undefined;
  mermaidIntervalMs?: number | undefined;
  /** Optional renderer loader. Omit to use Mermaid. Keep its identity stable. */
  mermaidEngine?: import('./diagram').DiagramEngineLoader | false | undefined;
  /** Standard entry only: fall back to Mermaid for a known unavailable type. Default true. */
  mermaidFallback?: boolean | undefined;
  /**
   * Mermaid theme. A family (`redux-color`, `redux`, `neo`, `base`) follows the
   * color scheme; `{ light, dark }` names a theme, or a theme with
   * `themeVariables`, per scheme. Omit to keep mermaid's per-type defaults, with
   * dark mode paired. Themes set through `mermaid.initialize` are not used.
   */
  mermaidTheme?: import('./mermaid').MermaidTheme | undefined;
  /** Mermaid look: `classic`, `handDrawn` or `neo`. Omit to keep mermaid's per-type defaults. */
  mermaidLook?: import('./mermaid').MermaidLook | undefined;
  /** Text of the code block, as overrides of the English defaults. A function is called on every render. */
  labels?: LabelsOption<CodeBlockLabels> | undefined;
}

export const defaultCodeBlockPolicy: Readonly<CodeBlockPolicy> = Object.freeze({
  defaultExpanded: true,
  autoDetectUnknownLanguage: true,
  formatJson: false,
  expandNestedJson: false,
  highlightIntervalMs: 50,
});
export function resolveCodeBlockPolicy(
  overrides?: OptionalInput<CodeBlockPolicy>,
  inherited?: OptionalInput<CodeBlockPolicy>,
  defaults: OptionalInput<CodeBlockPolicy> = defaultCodeBlockPolicy
): CodeBlockPolicy {
  const value = <K extends keyof CodeBlockPolicy>(key: K): CodeBlockPolicy[K] =>
    overrides?.[key] ?? inherited?.[key] ?? defaults[key] ?? defaultCodeBlockPolicy[key];
  return {
    defaultExpanded: value('defaultExpanded'),
    autoDetectUnknownLanguage: value('autoDetectUnknownLanguage'),
    formatJson: value('formatJson'),
    expandNestedJson: value('expandNestedJson'),
    highlightIntervalMs: resolveCodeHighlightInterval(value('highlightIntervalMs'), defaults.highlightIntervalMs ?? 50),
  };
}

type CodeDiagramOptions = Pick<
  CodeBlockOptions,
  'mermaidEngine' | 'mermaidFallback' | 'mermaidIntervalMs' | 'mermaidTheme' | 'mermaidLook'
>;

/**
 * Resolve an enabled diagram renderer's engine, fallback and presentation.
 * Pass the factory options first and the nearest behavior group second.
 * Check for a disabled renderer before mounting it. A disabled or missing
 * loader here is an integration error, even if the entry has a default.
 * Engine-independent entries omit defaultEngine to avoid implicit imports.
 */
export function resolveDiagramOptions(
  overrides: CodeDiagramOptions,
  inherited?: CodeDiagramOptions,
  defaultEngine?: DiagramEngineLoader
): Pick<DiagramInput, 'load' | 'fallback' | 'intervalMs' | 'theme' | 'look'> {
  const load = overrides.mermaidEngine ?? inherited?.mermaidEngine ?? defaultEngine;
  if (!load) throw new Error('An explicit diagram engine is required');
  const allowFallback = overrides.mermaidFallback ?? inherited?.mermaidFallback ?? true;
  return {
    load,
    fallback: allowFallback && load !== defaultEngine ? defaultEngine : undefined,
    intervalMs: overrides.mermaidIntervalMs ?? inherited?.mermaidIntervalMs,
    theme: overrides.mermaidTheme ?? inherited?.mermaidTheme,
    look: overrides.mermaidLook ?? inherited?.mermaidLook,
  };
}
