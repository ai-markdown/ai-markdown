import {
  computed,
  defineComponent,
  hasInjectionContext,
  inject,
  provide,
  renderSlot,
  shallowReactive,
  shallowReadonly,
  toRaw,
  watchEffect,
  type ComputedRef,
  type InjectionKey,
  type PropType,
} from 'vue';
import type { IncrementalParseMode } from '@ai-markdown/core';
import { createPropStabilizer } from './stable';
import type { AIMarkdownMetadata, AIMarkdownProps, AIMarkdownStateCore, AIMarkdownThemeInfo } from './types';

// Rich component entry points read this context without importing the
// document wrapper, registry or parser.
export interface AIMarkdownDocumentInfo {
  /** Resolved document id: the `documentId` prop, or a generated one. */
  documentId: ComputedRef<string>;
  /** Only an explicitly supplied, nonempty document id opts into coordination. */
  documentIdExplicit: ComputedRef<boolean>;
  /** The canonical URI-safe prefix used for this document's anchors. */
  clobberPrefix: ComputedRef<string>;
  /**
   * Identity of this document, for state that belongs to the document rather
   * than to one renderer (a `WeakMap` key, for example). Renderers that share
   * a `documentId` inside `<AIMarkdownDocuments>` share one object; any other
   * renderer has its own.
   */
  scope: ComputedRef<object>;
}
// A registered symbol: the development build of the base entry is a separate
// bundle, and the component entries must still find what it provides.
const documentInfo: InjectionKey<AIMarkdownDocumentInfo> = Symbol.for('ai-markdown.document');
export function provideDocumentInfo(info: AIMarkdownDocumentInfo): void {
  provide(documentInfo, Object.freeze(info));
}
/** The document of the enclosing `<AIMarkdown>`. Call it in the setup of a component rendered by one. */
export function useAIMarkdownDocument(): AIMarkdownDocumentInfo {
  const info = hasInjectionContext() ? inject(documentInfo, undefined) : undefined;
  if (!info) throw new Error('useAIMarkdownDocument must be called inside <AIMarkdown>.');
  return info;
}

/** The renderer's resolved behavior switches, before any per-document override. */
export interface AIMarkdownBehaviorsCore {
  readonly math: boolean;
  readonly blockMemo: boolean;
  readonly incrementalParse: IncrementalParseMode;
  readonly preserveOrphanReferences: boolean;
}

/** Application state groups. Only AIMarkdown resolves streaming. */
export type AIMarkdownStateGroups = { [group: string]: object } & { streaming?: never };

/** Wrapper behavior groups. Engine switches belong to AIMarkdown. */
export type AIMarkdownBehaviorGroups = { [group: string]: object } & {
  math?: never;
  blockMemo?: never;
  incrementalParse?: never;
  preserveOrphanReferences?: never;
};

/** Narrow a group to the shape owned by your wrapper before reading its fields. */
export type AIMarkdownExtensionGroups = Record<string, object | undefined>;

// The development renderer and published component entrypoints are separate bundles.
const themeKey: InjectionKey<AIMarkdownThemeInfo> = Symbol.for('ai-markdown.vue.theme');
const stateKey: InjectionKey<object> = Symbol.for('ai-markdown.vue.state');
const behaviorsKey: InjectionKey<object> = Symbol.for('ai-markdown.vue.behaviors');
const metadataKey: InjectionKey<ComputedRef<AIMarkdownMetadata | undefined>> = Symbol.for('ai-markdown.vue.metadata');

function requireContext<T extends object>(key: InjectionKey<T>, name: string, coreKey?: string): T {
  const value = hasInjectionContext() ? inject(key, undefined) : undefined;
  if (value === undefined || (coreKey && !Object.hasOwn(value, coreKey)))
    throw new Error(`${name} must be called inside <AIMarkdown>.`);
  return value;
}

// Keep one shallow, enumerable object for the lifetime of the provider. Reading
// the individual properties tracks group replacement without proxying the group's
// contents. Recompute from both layers on deletion so an outer group can resurface.
function provideLayer(key: InjectionKey<object>, layer: object | (() => object)) {
  const outer = inject(key, undefined);
  // With no groups above the renderer, its getters can read the props directly.
  if (!outer && typeof layer !== 'function') {
    provide(key, shallowReadonly(shallowReactive(layer)));
    return;
  }
  const merged = shallowReactive<Record<string, unknown>>(Object.create(null));
  watchEffect(() => {
    const next = { ...outer, ...(typeof layer === 'function' ? layer() : layer) };
    for (const key of Object.keys(toRaw(merged))) if (!Object.hasOwn(next, key)) delete merged[key];
    Object.assign(merged, next);
  });
  provide(key, shallowReadonly(merged));
}

function createGroupProvider<T extends object>(name: string, key: InjectionKey<object>, coreKeys: string[]) {
  return defineComponent<{ value: T }>(
    (props, { slots }) => {
      if (process.env.NODE_ENV !== 'production') {
        const probe = createPropStabilizer<object>(`${name} value`);
        let warned = false;
        watchEffect(() => {
          const value = probe(props.value);
          if (warned) return;
          for (const field of coreKeys) {
            if (field in value) {
              warned = true;
              console.warn(
                `[AIMarkdown] <${name}> received the core key \`${field}\` in its value. ` +
                  'Core keys are resolved by <AIMarkdown> itself and unconditionally overwrite outer values.'
              );
            }
          }
        });
      }
      provideLayer(key, () => props.value);
      // As in AIMarkdownDocuments: keep the slots of the renderers inside.
      return () => renderSlot(slots, 'default');
    },
    { name, props: { value: { type: Object as PropType<T>, required: true } } }
  );
}

/** Stack outside AIMarkdown to supply lifecycle state. Inner groups replace same-named outer groups. */
export const AIMarkdownStateProvider = createGroupProvider<AIMarkdownStateGroups>('AIMarkdownStateProvider', stateKey, [
  'streaming',
]);

/** Stack outside AIMarkdown to supply wrapper behavior. Each group replaces its outer group as a unit. */
export const AIMarkdownBehaviorsProvider = createGroupProvider<AIMarkdownBehaviorGroups>(
  'AIMarkdownBehaviorsProvider',
  behaviorsKey,
  ['math', 'blockMemo', 'incrementalParse', 'preserveOrphanReferences']
);

export function provideMarkdownContext(props: Readonly<AIMarkdownProps>) {
  const theme = shallowReadonly(
    shallowReactive({
      get fontSize() {
        const size = props.fontSize;
        return typeof size === 'number' ? `${size}px` : size || '0.9375rem';
      },
      get variant() {
        return props.variant ?? 'default';
      },
      get colorScheme() {
        return props.colorScheme ?? 'light';
      },
    })
  );
  provide(themeKey, theme);
  provideLayer(stateKey, {
    get streaming() {
      return props.streaming ?? false;
    },
  } satisfies AIMarkdownStateCore);
  provideLayer(behaviorsKey, {
    get math() {
      return props.math ?? true;
    },
    get blockMemo() {
      return props.blockMemo ?? true;
    },
    get incrementalParse() {
      const mode = props.incrementalParse;
      return typeof mode === 'boolean' || mode === 'conservative' ? mode : true;
    },
    get preserveOrphanReferences() {
      return props.preserveOrphanReferences ?? true;
    },
  } satisfies AIMarkdownBehaviorsCore);
  provide(
    metadataKey,
    computed(() => props.metadata ?? undefined)
  );
  return theme;
}

export function useAIMarkdownTheme(): AIMarkdownThemeInfo {
  return requireContext(themeKey, 'useAIMarkdownTheme');
}

/** Read streaming and any state groups at render time, or track one field with toRef. */
export function useAIMarkdownState(): AIMarkdownStateCore & AIMarkdownExtensionGroups {
  return requireContext(stateKey, 'useAIMarkdownState', 'streaming') as AIMarkdownStateCore & AIMarkdownExtensionGroups;
}

/** Read core switches and the nearest value of each behavior group. */
export function useAIMarkdownBehaviors(): AIMarkdownBehaviorsCore & AIMarkdownExtensionGroups {
  return requireContext(behaviorsKey, 'useAIMarkdownBehaviors', 'blockMemo') as AIMarkdownBehaviorsCore &
    AIMarkdownExtensionGroups;
}

/** The current metadata prop. Supply TMetadata when the enclosing renderer's metadata shape is known. */
export function useAIMarkdownMetadata<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(): ComputedRef<
  TMetadata | undefined
> {
  return requireContext(metadataKey, 'useAIMarkdownMetadata') as ComputedRef<TMetadata | undefined>;
}

/** The same five values returned by the individual context composables. */
export interface AIMarkdownAggregate<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata> {
  document: AIMarkdownDocumentInfo;
  metadata: ComputedRef<TMetadata | undefined>;
  state: AIMarkdownStateCore & AIMarkdownExtensionGroups;
  theme: AIMarkdownThemeInfo;
  behaviors: AIMarkdownBehaviorsCore & AIMarkdownExtensionGroups;
}

/**
 * Read all contexts inside AIMarkdown.
 *
 * **Why**: wrappers often need both document identity and application metadata.
 * **Recommended pattern**: destructure the five contexts and read metadata.value and document.documentId.value.
 * **Footguns**: destructuring primitives such as state.streaming takes a snapshot. Use toRef to track a field.
 */
export function useAIMarkdown<
  TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata,
>(): AIMarkdownAggregate<TMetadata> {
  return shallowReadonly({
    document: useAIMarkdownDocument(),
    metadata: useAIMarkdownMetadata<TMetadata>(),
    state: useAIMarkdownState(),
    theme: useAIMarkdownTheme(),
    behaviors: useAIMarkdownBehaviors(),
  });
}
