import type { Component, ConcreteComponent, VNodeProps, VNodeChild } from 'vue';
import type { Element } from 'hast';
import type {
  AIMarkdownEnginePlugin,
  AIMDContentPreprocessor,
  SanitizeSchema,
  UrlTransform,
} from '@ai-markdown/engine';
import type { IncrementalParseMode } from '@ai-markdown/core';

/** Application-owned metadata; Vue accepts objects and primitive values. */
export type AIMarkdownMetadata = unknown;

export interface MarkdownElementContext {
  /** Sanitized, render-owned HAST node. Never a shared registry body. */
  node: Element;
  properties: Record<string, unknown>;
  children: VNodeChild[];
  streaming: boolean;
  metadata: AIMarkdownMetadata;
}
export type MarkdownComponents = Readonly<Record<string, Component>>;
export type MarkdownElementSlot = (context: MarkdownElementContext) => VNodeChild;
export type AIMarkdownVariant = 'default' | (string & {});
export type AIMarkdownColorScheme = 'light' | 'dark' | (string & {});

export interface AIMarkdownThemeInfo {
  readonly fontSize: string;
  readonly variant: AIMarkdownVariant;
  readonly colorScheme: AIMarkdownColorScheme;
}
export interface AIMarkdownStateCore {
  readonly streaming: boolean;
}
// Both components receive the rendered content through their default slot.
export type AIMarkdownTypographyProps = AIMarkdownThemeInfo;
export type AIMarkdownTypographyComponent =
  | ConcreteComponent<AIMarkdownTypographyProps>
  | (new (...args: never[]) => { $props: Partial<AIMarkdownTypographyProps> & VNodeProps });
export type AIMarkdownExtraStylesProps = Record<never, never>;
export type AIMarkdownExtraStylesComponent = Component<AIMarkdownExtraStylesProps>;

export interface AIMarkdownProps {
  fontSize?: string | number | undefined;
  variant?: AIMarkdownVariant | undefined;
  colorScheme?: AIMarkdownColorScheme | undefined;
  typography?: AIMarkdownTypographyComponent | undefined;
  extraStyles?: AIMarkdownExtraStylesComponent | undefined;
  /** Complete accumulated source, not a transport delta. */
  content: string;
  documentId?: string | undefined;
  documentIndex?: number | undefined;
  streaming?: boolean | undefined;
  /** Reuse retained blocks (default true). False parses the whole chunk and resolves references locally. */
  blockMemo?: boolean | undefined;
  /** While blockMemo is enabled, `true` (default): incremental, including strategies that freeze
   *  optimistically and check afterwards. `'conservative'`: incremental
   *  with only the freeze rules that need no after-the-fact check. `false`:
   *  every frame parsed in full. The output is the same in every mode. */
  incrementalParse?: IncrementalParseMode | undefined;
  preserveOrphanReferences?: boolean | undefined;
  enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined;
  contentPreprocessors?: readonly AIMDContentPreprocessor[] | undefined;
  sanitizeSchema?: SanitizeSchema | undefined;
  urlTransform?: UrlTransform | undefined;
  /** A tag set to `undefined` is not overridden and keeps its default. */
  customComponents?: Readonly<Record<string, Component | undefined>> | undefined;
  metadata?: AIMarkdownMetadata;
  /** Cursor shell mounted while streaming. Omit to leave the cursor off. */
  streamingCursor?: Component | undefined;
}
export interface AIMarkdownDocumentsProps {
  /** Default true. Smooth chunks sharing a document take turns revealing. */
  smoothTurnTaking?: boolean | undefined;
  /** Default `true`. Orphan policy for every chunk in this scope; it wins
   * over each chunk's own `preserveOrphanReferences`, as React's wrapper
   * does. Coordination itself is gated by an explicit `documentId`, not by
   * this prop. */
  preserveOrphanReferences?: boolean | undefined;
}
