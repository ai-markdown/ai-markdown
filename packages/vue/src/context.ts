import { computed, inject, provide, reactive, readonly, type ComputedRef, type InjectionKey } from 'vue';
import type { AIMarkdownMetadata, AIMarkdownProps, AIMarkdownStateCore, AIMarkdownThemeInfo } from './types';

// The development renderer and published component entrypoints are separate bundles.
const themeKey: InjectionKey<AIMarkdownThemeInfo> = Symbol.for('ai-markdown.vue.theme');
const stateKey: InjectionKey<AIMarkdownStateCore> = Symbol.for('ai-markdown.vue.state');
const metadataKey: InjectionKey<ComputedRef<AIMarkdownMetadata>> = Symbol.for('ai-markdown.vue.metadata');

export function provideMarkdownContext(props: Readonly<AIMarkdownProps>) {
  const theme = readonly(
    reactive({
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
  provide(
    stateKey,
    readonly(
      reactive({
        get streaming() {
          return props.streaming ?? false;
        },
      })
    )
  );
  provide(
    metadataKey,
    computed(() => props.metadata)
  );
  return theme;
}

function requireContext<T>(key: InjectionKey<T>, name: string): T {
  const value = inject(key, undefined);
  if (value === undefined) throw new Error(`${name} must be called inside <AIMarkdown>.`);
  return value;
}

export function useAIMarkdownTheme(): AIMarkdownThemeInfo {
  return requireContext(themeKey, 'useAIMarkdownTheme');
}

export function useAIMarkdownState(): AIMarkdownStateCore {
  return requireContext(stateKey, 'useAIMarkdownState');
}

/** The current metadata prop. Supply T when the enclosing renderer's metadata shape is known. */
export function useAIMarkdownMetadata<T = AIMarkdownMetadata>(): ComputedRef<T | undefined> {
  return requireContext(metadataKey, 'useAIMarkdownMetadata') as ComputedRef<T | undefined>;
}
