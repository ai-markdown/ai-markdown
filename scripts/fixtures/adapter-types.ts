// Compile both published declarations together, in each NodeNext resolution mode.
import type * as R from '@ai-markdown/react';
import type * as V from '@ai-markdown/vue';
import type * as RC from '@ai-markdown/react/components';
import type * as VC from '@ai-markdown/vue/components';
import type * as RCode from '@ai-markdown/react/components/code/plain';
import type * as VCode from '@ai-markdown/vue/components/code/plain';
import type { ComputedRef } from 'vue';

// Flatten mapped types and intersections. Comparing both directions alone
// misses readonly changes and permits any to mask an incompatible field.
type Fields<T> = { [K in keyof T]: T[K] };
type Same<A, B> = (<T>() => T extends Fields<A> ? 1 : 2) extends <T>() => T extends Fields<B> ? 1 : 2 ? true : false;
type Check<T extends true> = T;
type Values<T> = { [K in keyof T]: T[K] extends ComputedRef<infer V> ? V : T[K] };
type Meta = { thread: number };

// Vue always exposes a ref, including when an optional snapshot value is absent.
type View<T> = { [K in keyof T]-?: T[K] extends () => void ? T[K] : ComputedRef<T[K]> };

// Keys and native remap targets must agree even when the peers ship
// different intrinsic element tables.
type NativeMappings<T> = { [K in keyof T]: Extract<T[K], string> };

// The adapter owns component types, platform attributes and reactivity.
type UI = 'Typography' | 'ExtraStyles' | 'streamingCursor' | 'customComponents';
type CodeUI = 'renderers' | 'highlight';
export type AdapterContracts = [
  Check<Same<NativeMappings<R.AIMarkdownCustomComponents>, NativeMappings<V.AIMarkdownCustomComponents>>>,
  Check<Same<View<ReturnType<typeof RCode.useCodeBlock>>, ReturnType<typeof VCode.useCodeBlock>>>,
  Check<Same<View<ReturnType<typeof RCode.useCodeHighlight>>, ReturnType<typeof VCode.useCodeHighlight>>>,
  Check<Same<Omit<R.AIMarkdownProps<Meta>, UI>, Omit<V.AIMarkdownProps<Meta>, UI>>>,
  Check<Same<Omit<R.AIMarkdownSmoothStreamProps<Meta>, UI>, Omit<V.AIMarkdownSmoothStreamProps<Meta>, UI>>>,
  Check<Same<Omit<R.AIMarkdownDocumentsProps, 'children'>, V.AIMarkdownDocumentsProps>>,
  Check<Same<Omit<R.AIMarkdownPipelineProps, UI>, Omit<V.AIMarkdownPipelineProps, UI>>>,
  Check<Same<Omit<R.AIMarkdownThemeProps, UI>, Omit<V.AIMarkdownThemeProps, UI>>>,
  Check<Same<R.AIMarkdownBehaviorProps, V.AIMarkdownBehaviorProps>>,
  Check<Same<R.AIMarkdownBehaviorGroups, V.AIMarkdownBehaviorGroups>>,
  Check<Same<R.AIMarkdownStateGroups, V.AIMarkdownStateGroups>>,
  Check<Same<R.AIMarkdownExtensionGroups, V.AIMarkdownExtensionGroups>>,
  Check<Same<Readonly<R.AIMarkdownStateCore>, V.AIMarkdownStateCore>>,
  Check<Same<Readonly<R.AIMarkdownThemeInfo>, V.AIMarkdownThemeInfo>>,
  Check<Same<Readonly<R.AIMarkdownBehaviorsCore>, V.AIMarkdownBehaviorsCore>>,
  Check<Same<R.AIMarkdownDocumentInfo, Values<V.AIMarkdownDocumentInfo>>>,
  Check<Same<R.AIMarkdownStreamingIndicatorProps, V.AIMarkdownStreamingIndicatorProps>>,
  Check<Same<R.UseSmoothStreamOptions, V.UseSmoothStreamOptions>>,
  Check<Same<R.UseDocumentSmoothStreamOptions, V.UseDocumentSmoothStreamOptions>>,
  Check<Same<R.UseSmoothStreamResult, Values<V.UseSmoothStreamResult>>>,
  Check<Same<Omit<RC.MarkdownCodeBlockOptions, CodeUI>, Omit<VC.MarkdownCodeBlockOptions, CodeUI>>>,
  Check<Same<Omit<RC.MarkdownImageOptions, 'icons'>, Omit<VC.MarkdownImageOptions, 'icons'>>>,
  Check<Same<RC.MarkdownImagePreviewOptions, VC.MarkdownImagePreviewOptions>>,
  Check<Same<RC.MarkdownTableOptions, VC.MarkdownTableOptions>>,
];
