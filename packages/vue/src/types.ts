import type { AIMarkdownAccessibilityLabels } from '@ai-markdown/engine';
import type {
  CSSProperties,
  NativeElements,
  Fragment,
  Component,
  ConcreteComponent,
  VNodeProps,
  VNodeChild,
} from 'vue';
import type { Element } from 'hast';
import type {
  AIMarkdownEnginePlugin,
  AIMDContentPreprocessor,
  SanitizeSchema,
  UrlTransform,
} from '@ai-markdown/engine';
import type { IncrementalParseMode } from '@ai-markdown/core';

/** Application metadata. Augment this interface to type shared fields across renderers. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface AIMarkdownMetadata extends Record<string, any> {}

export interface MarkdownElementContext {
  /** Sanitized, render-owned HAST node. Never a shared registry body. */
  node: Element;
  properties: Record<string, unknown>;
  children: VNodeChild[];
  streaming: boolean;
  metadata: AIMarkdownMetadata | undefined;
}
// These native tags can be rendered by h() but are absent from Vue's
// intrinsic table in some or all supported 3.5 versions (including SVG set).
type ElementName = keyof NativeElements | 'big' | 'center' | 'menuitem' | 'search' | 'set' | 'slot';
export type ElementTarget = Component | typeof Fragment | ElementName;
/** Replace an element, remap its native tag, or leave its inherited binding in place. */
export type AIMarkdownCustomComponents = {
  [Tag in ElementName]?: ElementTarget | undefined;
};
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
export interface AIMarkdownTypographyProps extends AIMarkdownThemeInfo {
  /** Includes the font-size anchor for custom typography roots. */
  style?: CSSProperties | undefined;
}
export type AIMarkdownTypographyComponent =
  | typeof Fragment
  | ConcreteComponent<AIMarkdownTypographyProps>
  | (new (...args: never[]) => { $props: Partial<AIMarkdownThemeInfo> & VNodeProps });
export type AIMarkdownExtraStylesProps = Record<never, never>;
export type AIMarkdownExtraStylesComponent = Component<AIMarkdownExtraStylesProps> | typeof Fragment;

export interface AIMarkdownProps<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata> {
  fontSize?: string | number | undefined;
  variant?: AIMarkdownVariant | undefined;
  colorScheme?: AIMarkdownColorScheme | undefined;
  Typography?: AIMarkdownTypographyComponent | undefined;
  ExtraStyles?: AIMarkdownExtraStylesComponent | undefined;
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
  /** Enable built-in math, including mhchem and progressive streaming layout. Defaults to true. */
  math?: boolean | undefined;
  enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined;
  contentPreprocessors?: AIMDContentPreprocessor[] | undefined;
  sanitizeSchema?: SanitizeSchema | undefined;
  urlTransform?: UrlTransform | null | undefined;
  /** Override generated footnote names and the fallback for tasks without text.
   * Use stable formatters and the same labels for all chunks in a document. */
  accessibilityLabels?: AIMarkdownAccessibilityLabels | undefined;
  /** A tag set to `undefined` is not overridden and keeps its default. */
  customComponents?: AIMarkdownCustomComponents | undefined;
  metadata?: TMetadata | undefined;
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
