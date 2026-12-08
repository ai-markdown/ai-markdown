import { toValue } from 'vue';

export function themeAttributes(colorScheme: string | (() => string) = 'light') {
  return { 'data-aimd-color-scheme': toValue(colorScheme), 'data-aimd-variant': 'default' };
}
