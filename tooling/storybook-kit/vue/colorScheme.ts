import type { InjectionKey } from 'vue';

/** Canvas scheme selected by the catalog toolbar, including embedded Docs stories. */
export const catalogScheme: InjectionKey<() => 'light' | 'dark'> = Symbol('storybook.colorScheme');
