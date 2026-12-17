# Vue custom rendering and styling

Use `customComponents` for reusable element renderers and named slots for local overrides.

Forward `$attrs` from a component or `properties` from a scoped slot to the native element. Styles are objects and a table cell’s `align` becomes `style.textAlign`. Read `node.properties` for the original attributes. Slot `children` are always an array. See the [Vue migration guide](framework-transition.md#vue-adapter-migration).

## Start with the wrapper

Import `@ai-markdown/styles/markdown.css` for the [shared tokens](design-tokens.md) and default element styles. Set `font-size`, `variant` or `color-scheme` on `AIMarkdown`.

The default `DefaultTypography` renders `div.aimd-typography-root`. A custom typography component receives `fontSize`, `variant` and `colorScheme` only if it declares them as props; a functional component without a `props` option receives all three. The renderer passes the inline `--aimd-font-size-root`, `class` and `style` through to a single-root typography component. A multi-root shell or one with `inheritAttrs: false` can bind `$attrs` to its chosen element. Keep the rendered blocks and cursor together in the default slot. The cursor provides its own positioning wrapper.

Call `useAIMarkdownTheme()` and `useAIMarkdownState()` in a descendant’s setup. Read `theme.fontSize`, `theme.variant`, `theme.colorScheme` and `state.streaming` from the returned read-only objects. `useAIMarkdownMetadata<T>()` returns a read-only computed ref to the current metadata prop (`undefined` when omitted). Read `metadata.value` in script. All three composables throw outside an `AIMarkdown` instance.

## Map an element to a Vue component

This complete render-function example replaces links while preserving the converted children:

```ts
import { defineComponent, h } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

const AppLink = defineComponent({
  inheritAttrs: false,
  props: ['node', 'streaming', 'metadata'],
  setup(_props, { attrs, slots }) {
    return () => h('a', { ...attrs, class: 'answer-link' }, slots.default?.());
  },
});

const customComponents = { a: AppLink };

export default defineComponent({
  setup() {
    return () => h(AIMarkdown, { content: '[Read more](https://example.com)', customComponents });
  },
});
```

An entry set to `undefined`, as in `{ a: enabled ? AppLink : undefined }`, is not an override: the element keeps its default rendering.

Mapped components receive sanitized attributes. The context values `node`, `streaming` and `metadata` are opt-in: the renderer passes each one only to a component that declares it as a prop, so an undeclared context value never falls through to the DOM as an attribute. The default slot contains converted Vue children; forward attributes deliberately.

A mapped component that renders prose inside a tag the cursor does not know as a prose container hides the streaming cursor while it is the tail. Declare `data-aimd-cursor="allow"` on that element, or `"deny"` on an element whose text is not the model's; see [cursor behavior](../reference/vue.md#cursor-behavior).

A native target such as `{ h1: "h2" }` changes just the tag. Use Vue’s `Fragment` as the target to keep only the children. To extend a UI package, copy its mapping, capture any implementation you want to wrap, and override only the selected tags. An `undefined` entry preserves the renderer default. To inherit a wrapper’s custom entry, omit that key when spreading your overrides. See [shared configuration](../reference/vue.md#application-state-and-shared-configuration) for behavior groups and factory options.

## Override an element with a scoped slot

For arbitrary VNode children, a render-function slot avoids treating child VNodes as template strings:

```ts
import { defineComponent, h } from 'vue';
import AIMarkdown, { type MarkdownElementContext } from '@ai-markdown/vue';

export default defineComponent({
  setup() {
    return () =>
      h(
        AIMarkdown,
        { content: '**Hello**', metadata: { title: 'Answer preview' } },
        {
          strong: ({ children, metadata }: MarkdownElementContext) =>
            h('strong', { title: String(metadata?.title ?? '') }, children),
        }
      );
  },
});
```

An element slot takes precedence over the matching `customComponents` entry. `metadata` is application-owned data passed through to mapped components and element slots; it is not parsed from Markdown.

## Keep output policy explicit

Markdown is not interpreted as a Vue template. The adapter rejects event attributes and DOM insertion properties even if a broadened sanitizer admits them. Custom components and slots are trusted application code, so their own output remains their responsibility.

Use [URL sanitization](url-sanitization.md) for the shared sanitizer and final URL policy, and the [Vue props reference](../reference/vue.md#component-props) for the Vue configuration surface. Keep schemas and configuration maps immutable while in use; replace them when their meaning changes.
