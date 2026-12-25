# Vue custom rendering and styling

Decide first whether you are changing the wrapper around the answer or individual elements inside it.

| What you want to change                                | Use                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Font size, color scheme, spacing                       | [Theme props and CSS variables](#start-with-the-wrapper)                |
| The element around the whole answer                    | A [`Typography` component](custom-typography.md)                        |
| One element everywhere, such as every link             | A [component in `customComponents`](#map-an-element-to-a-vue-component) |
| One element in one place, with a few lines of template | An [element slot](#override-an-element-with-a-scoped-slot)              |
| Code blocks, images or tables with ready-made controls | The [optional components](rich-components.md#vue)                       |
| Markdown syntax                                        | [Engine plugins](markdown-features.md#selectable-engine-plugins)        |

## Start with the wrapper

Import `@ai-markdown/styles/markdown.css` for the [shared tokens](design-tokens.md) and default element styles. Set `font-size`, `variant` or `color-scheme` on `AIMarkdown`.

The default `DefaultTypography` renders `div.aimd-typography-root`. A custom typography component receives `fontSize`, `variant` and `colorScheme` only if it declares them as props; a functional component without a `props` option receives all three. The renderer passes the inline `--aimd-font-size-root`, `class` and `style` through to a single-root typography component. A multi-root shell or one with `inheritAttrs: false` can bind `$attrs` to its chosen element. Keep the rendered blocks and cursor together in the default slot. The cursor provides its own positioning wrapper.

## Map an element to a Vue component

This component adds a label to every link. Save it as `AnswerLink.vue`:

```vue
<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ metadata?: { linkLabel?: string } }>();
</script>

<template>
  <a v-bind="$attrs" class="answer-link"
    ><slot /> <small v-if="metadata?.linkLabel">{{ metadata.linkLabel }}</small></a
  >
</template>
```

Register it for the `a` tag:

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import AnswerLink from './AnswerLink.vue';

const content = '[**Read** more](https://example.com)';
const components = { a: AnswerLink };
const metadata = { linkLabel: 'External' };
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" :metadata="metadata" />
</template>
```

The link becomes:

```html
<a href="https://example.com" class="answer-link"><strong>Read</strong> more <small>External</small></a>
```

`$attrs` holds the sanitized attributes and `<slot />` holds the rendered children. The renderer passes `node`, `streaming` and `metadata` only to a component that declares them as props, so an undeclared value never ends up in the DOM as an attribute. A functional component without a `props` option receives all three; give it one before you forward `attrs` to an element. Styles arrive as objects, and a table cell’s `align` becomes `style.textAlign`. Read `node.properties` for the original attributes.

Footnote marks and their backlinks are `a` elements too, so this component also labels them. To leave them alone, check `$attrs` for `data-footnote-ref` or `data-footnote-backref`.

An entry can also be:

- A native tag. `{ h1: 'h2' }` changes just the tag.
- Vue’s `Fragment`, which keeps only the children.
- `undefined`, as in `{ a: enabled ? AnswerLink : undefined }`. The element keeps its default rendering.

A component that renders prose inside a tag the cursor does not know as a prose container hides the streaming cursor while it is the tail. Declare `data-aimd-cursor="allow"` on that element, or `"deny"` on an element whose text is not the model's; see [cursor behavior](../reference/vue.md#cursor-behavior).

## Override an element with a scoped slot

A slot named after the tag produces the same link without a separate file:

```vue
<script setup lang="ts">
import type { FunctionalComponent, VNodeChild } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

const content = '[**Read** more](https://example.com)';
const metadata = { linkLabel: 'External' };

const Children: FunctionalComponent<{ nodes: VNodeChild[] }> = (props) => props.nodes;
Children.props = ['nodes'];
</script>

<template>
  <AIMarkdown :content="content" :metadata="metadata">
    <template #a="{ properties, children, metadata: context }">
      <a v-bind="properties" class="answer-link"
        ><Children :nodes="children" /> <small v-if="context?.linkLabel">{{ context.linkLabel }}</small></a
      >
    </template>
  </AIMarkdown>
</template>
```

`children` is always an array of rendered Vue nodes, not a string. A template cannot output it with `{{ }}`, so the small `Children` component returns it. In a render function, pass `children` straight to `h()`, as in the [reference example](../reference/vue.md#custom-vue-components-and-slots).

If both exist for a tag, the slot wins and the `customComponents` entry is not used.

## Choose between a component and a slot

|                                            | Component in `customComponents`                          | Element slot                                                              |
| ------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------- |
| Attributes                                 | `$attrs`, or props you declare                           | `properties`                                                              |
| Rendered children                          | Default slot                                             | `children` array                                                          |
| `node`, `streaming`, `metadata`            | Only when declared as props                              | Always in the slot props                                                  |
| Own state and `useAIMarkdown*` composables | Yes, in `setup`                                          | No. Render a component inside the slot                                    |
| Reuse                                      | Import it anywhere, or share a map with `definePipeline` | One `AIMarkdown` in one template                                          |
| When finished blocks render again          | When the entry changes to another component              | When Vue passes a new slot, for example one with `v-if` or a dynamic name |

Start with a component if you need state, or the same rendering on several pages. A slot suits a short change that belongs to one page. In long answers, prefer a component when the slot would have a `v-if` or a dynamic name. See [what updates finished blocks](../reference/vue.md#finished-blocks).

## Read context in a child component

`metadata` is data from your application. It is passed through unchanged and is not parsed from Markdown. A component nested inside your mapped component can read it without passing props down:

```vue
<script setup lang="ts">
import { useAIMarkdownMetadata, useAIMarkdownState } from '@ai-markdown/vue';

const metadata = useAIMarkdownMetadata<{ messageId?: string }>();
const state = useAIMarkdownState();
</script>

<template>
  <button type="button" :disabled="state.streaming" :data-message="metadata?.messageId">Save link</button>
</template>
```

Call these composables in `setup` of a component rendered inside `AIMarkdown`; elsewhere they throw. `useAIMarkdownMetadata` returns a computed ref, so use `metadata.value` in script. State and theme are read-only objects. Read `state.streaming` where you need it, because destructuring it in `setup` copies the current value. See [all context composables](../reference/vue.md#context-composables).

## Reuse styles and shared configuration

To extend a component map from a UI package, copy the map and override only the tags you change. Keep a reference to any implementation you want to wrap. An `undefined` entry selects the renderer default; to keep the package’s own entry, leave that key out of your overrides.

`definePipeline` and `defineTheme` turn a set of props into one object that you can bind with `v-bind` on several pages. See [shared configuration](../reference/vue.md#application-state-and-shared-configuration) for these helpers, behavior groups and factory options.

## Keep output policy explicit

Markdown is not interpreted as a Vue template. The adapter rejects event attributes and DOM insertion properties even if a broadened sanitizer admits them. Custom components and slots are trusted application code, so their own output remains their responsibility.

Use [URL sanitization](url-sanitization.md) for the shared sanitizer and final URL policy, and the [Vue props reference](../reference/vue.md#component-props) for the Vue configuration surface. Keep schemas and configuration maps immutable while in use; replace them when their meaning changes.

Upgrading older component code? The [Vue migration guide](framework-transition.md#vue-adapter-migration) lists the changed props and types.
