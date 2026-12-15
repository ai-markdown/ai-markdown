import type { ConcreteComponent, VNodeProps } from 'vue';
import type { OptionalInput } from '@ai-markdown/engine';

// A Vue component may declare just the fields it consumes. defineComponent
// exposes those fields on the instance's $props, unlike a function component.
export type RichComponent<Props extends object, DeclaredProps extends object = Props> =
  ConcreteComponent<Props> | (new () => { $props: OptionalInput<DeclaredProps> & VNodeProps });
