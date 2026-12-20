import type { AIMarkdownProps } from './types';

export type AIMarkdownThemeProps = Pick<
  AIMarkdownProps,
  'fontSize' | 'variant' | 'colorScheme' | 'Typography' | 'ExtraStyles'
>;
export type AIMarkdownBehaviorProps = Pick<
  AIMarkdownProps,
  'math' | 'blockMemo' | 'incrementalParse' | 'preserveOrphanReferences'
>;
export type AIMarkdownPipelineProps = Pick<
  AIMarkdownProps,
  | 'contentPreprocessors'
  | 'accessibilityLabels'
  | 'urlTransform'
  | 'sanitizeSchema'
  | 'customComponents'
  | 'enginePlugins'
>;

/** Declare a reusable, shallow-frozen theme. Defaults are resolved at render time. */
export function defineTheme(values: AIMarkdownThemeProps): Readonly<AIMarkdownThemeProps> {
  return Object.freeze(values);
}

/** Declare reusable renderer switches without changing omitted fields. */
export function defineBehaviors(values: AIMarkdownBehaviorProps): Readonly<AIMarkdownBehaviorProps> {
  return Object.freeze(values);
}

/** Declare the parsing and component configuration for an integration. */
export function definePipeline(values: AIMarkdownPipelineProps): Readonly<AIMarkdownPipelineProps> {
  return Object.freeze(values);
}
