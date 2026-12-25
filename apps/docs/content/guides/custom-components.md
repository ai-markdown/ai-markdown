# Custom components

Replace the component that renders an element, such as every link or heading. The parser still handles the Markdown. Your component receives the finished element with its attributes and content.

<span id="start-with-the-wrapper"></span>

## Decide what to change

| What you want to change                                | Use                                                                                      |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Font size, spacing or colors                           | [Themes and styles](custom-typography.md)                                                |
| The element around the whole answer                    | A [`Typography` component](custom-typography.md)                                         |
| Code blocks, images or tables with ready-made controls | [Code blocks](code-blocks.md) or the [other optional components](optional-components.md) |
| One kind of element, such as every link                | A component in `customComponents`, on this page                                          |
| One element in one Vue template, in a few lines        | A [Vue slot](#use-a-vue-slot-for-a-small-change)                                         |
| Markdown syntax                                        | [Engine plugins](markdown-features.md#selectable-engine-plugins)                         |

<span id="replace-one-element-and-check-the-result"></span>
<span id="map-an-element-to-a-vue-component"></span>
<span id="open-external-links-in-a-new-tab-keep-internal-links-in-tab"></span>

## Replace one element

This component opens external links in a new tab. Other links stay in the current one.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

const components = {
  a: ({ node, href, children, ...props }) => {
    const external = /^https?:\/\//i.test(href ?? '');
    return (
      <a {...props} href={href} {...(external && { target: '_blank', rel: 'noopener noreferrer' })}>
        {children}
      </a>
    );
  },
} satisfies AIMarkdownCustomComponents;

const content = '[**Read** more](https://example.com) or [go back](/chats).';

export function Answer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

**Vue**

```vue
<!-- AnswerLink.vue -->
<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ href?: string }>();
const external = computed(() => /^https?:\/\//i.test(props.href ?? ''));
</script>

<template>
  <a :href="href" v-bind="external ? { target: '_blank', rel: 'noopener noreferrer' } : {}"><slot /></a>
</template>
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import AnswerLink from './AnswerLink.vue';

const components = { a: AnswerLink };
const content = '[**Read** more](https://example.com) or [go back](/chats).';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

**React + Mantine**

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`. Your components are added to the ones Mantine supplies. See [with Mantine](#keep-mantines-code-blocks).

<!-- /framework-tabs -->

The answer renders as:

```html
<p>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>Read</strong> more</a> or
  <a href="/chats">go back</a>.
</p>
```

Three rules keep the rest of the answer working:

- **Pass on the attributes.** Links into the answer need the `id`, and footnotes need `id`, `href`, `aria-label` and `data-footnote-*`. Merge `class` or `className` instead of overwriting it.
- **Render the content as it is.** It may hold emphasis, code, links or math. Don't turn it into a string.
- **Leave `node` out of the DOM.** It describes the element in the syntax tree. In React, take it out before you spread the props, as above. In Vue, you receive `node`, `streaming` and `metadata` only if you declare them as props.

## Choose the element

| To change                              | Key                      | Keep in mind                                                                                                    |
| -------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Links                                  | `a`                      | Footnote marks and their return links are also `a`                                                              |
| Headings                               | `h1`–`h6`                | Keep `id`, so that links into the answer still work                                                             |
| Fenced code blocks                     | `pre`                    | It contains a `code` element, not a string. See [your own code block](#build-your-own-code-block)               |
| Inline code                            | `code`                   | By default, this key also applies inside a fenced block                                                         |
| Images                                 | `img`                    | An unfinished image can arrive without `src`. See [streaming images](content-preprocessors.md#streaming-images) |
| Task checkboxes                        | `input`                  | They arrive with `disabled` set                                                                                 |
| `==marked text==` and definition lists | `mark`, `dl`, `dt`, `dd` | Only while the matching [plugin](markdown-features.md#selectable-engine-plugins) is on                          |

Other keys include `p`, `blockquote`, `del`, lists and table elements. Math also uses `span`, so a component for every `span` must handle math too.

An entry set to `undefined`, as in `{ a: enabled ? AnswerLink : undefined }`, keeps the default. In Vue, an entry can also be the name of another tag, or `Fragment` to keep only the content.

<span id="override-an-element-with-a-scoped-slot"></span>

## Use a Vue slot for a small change

In Vue, a slot named after the tag does the same without a separate file:

```vue
<script setup lang="ts">
import type { FunctionalComponent, VNodeChild } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

const content = '[**Read** more](https://example.com)';
const Children: FunctionalComponent<{ nodes: VNodeChild[] }> = (props) => props.nodes;
Children.props = ['nodes'];
</script>

<template>
  <AIMarkdown :content="content">
    <template #a="{ properties, children }">
      <a v-bind="properties" class="answer-link"><Children :nodes="children" /></a>
    </template>
  </AIMarkdown>
</template>
```

`children` is an array of rendered nodes, so the small `Children` component outputs it. In a render function, pass `children` to `h()`.

### Choose between a component and a slot

|                                 | Component                       | Slot                                                                      |
| ------------------------------- | ------------------------------- | ------------------------------------------------------------------------- |
| Own state and composables       | Yes                             | No. Render a component inside the slot                                    |
| `node`, `streaming`, `metadata` | When declared as props          | Always in the slot props                                                  |
| Reuse                           | Anywhere                        | One template                                                              |
| Finished blocks render again    | When you pass another component | When Vue passes a new slot, for example one with `v-if` or a dynamic name |

If both exist for a tag, the slot wins. In long answers, prefer a component when the slot would need `v-if` or a dynamic name. See [what updates finished blocks](../reference/vue.md#finished-blocks).

<span id="read-context-in-a-child-component"></span>

## Read your own data

Pass data from your application, such as a message ID or a callback, through the `metadata` prop. Any component inside the renderer can read it, along with the state of the answer:

<!-- framework-tabs -->

**React**

```tsx
import { useAIMarkdownMetadata, useAIMarkdownState } from '@ai-markdown/react';

export function SaveLink() {
  const metadata = useAIMarkdownMetadata<{ messageId?: string }>();
  const { streaming } = useAIMarkdownState();
  return (
    <button type="button" disabled={streaming} data-message={metadata?.messageId}>
      Save link
    </button>
  );
}
```

When `metadata` changes, only the components that read it update. See [React metadata](metadata-context.md).

**Vue**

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

Read `state.streaming` where you need it. Destructuring it in `setup` copies the current value. See [all context composables](../reference/vue.md#context-composables).

<!-- /framework-tabs -->

<span id="recipes"></span>

## Examples

<span id="lazy-load-images"></span>

### Load images when they come into view

<!-- framework-tabs -->

**React**

```tsx
const components = {
  img: ({ node, alt = '', ...props }) => <img {...props} alt={alt} loading="lazy" decoding="async" />,
} satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<script setup lang="ts">
withDefaults(defineProps<{ alt?: string }>(), { alt: '' });
</script>

<template>
  <img :alt="alt" loading="lazy" decoding="async" />
</template>
```

<!-- /framework-tabs -->

An empty `alt` tells screen readers to skip an image without a description. This component also replaces the built-in "Generating…" indicator, so handle [unfinished images](content-preprocessors.md#streaming-images) if you use tail repair. For a preview and gallery, use the [image component](optional-components.md).

<span id="wrap-tables-for-horizontal-scroll-on-mobile"></span>

### Let wide tables scroll

<!-- framework-tabs -->

**React**

```tsx
const components = {
  table: ({ node, children, ...props }) => (
    <div style={{ overflowX: 'auto' }}>
      <table {...props}>{children}</table>
    </div>
  ),
} satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<script setup lang="ts">
defineOptions({ inheritAttrs: false });
</script>

<template>
  <div style="overflow-x: auto">
    <table v-bind="$attrs">
      <slot />
    </table>
  </div>
</template>
```

<!-- /framework-tabs -->

<span id="render-task-list-checkboxes-as-toggleable-controls"></span>

### Make task checkboxes work

<!-- framework-tabs -->

**React**

```tsx
import { useEffect, useState, type ComponentPropsWithoutRef } from 'react';
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

function TaskInput({ checked, disabled, type, ...props }: ComponentPropsWithoutRef<'input'>) {
  const [selected, setSelected] = useState(Boolean(checked));
  useEffect(() => setSelected(Boolean(checked)), [checked]);
  if (type !== 'checkbox') return <input {...props} type={type} disabled={disabled} />;
  return (
    <input
      {...props}
      type="checkbox"
      checked={selected}
      onChange={(event) => setSelected(event.currentTarget.checked)}
    />
  );
}

export const taskComponents = {
  input: ({ node, ...props }) => <TaskInput {...props} />,
} satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- TaskInput.vue, registered as { input: TaskInput } -->
<script setup lang="ts">
import { ref, watch } from 'vue';

const props = defineProps<{ type?: string; checked?: boolean; disabled?: boolean }>();
const selected = ref(props.checked);
watch(
  () => props.checked,
  (checked) => (selected.value = checked)
);
</script>

<template>
  <input v-if="type === 'checkbox'" v-model="selected" type="checkbox" />
  <input v-else :type="type" :disabled="disabled" />
</template>
```

<!-- /framework-tabs -->

This changes the checkbox on the page, not the Markdown. To save it, call your application through `metadata` and identify the task with an ID from your own data. A position in the source changes with every edit.

<span id="copy-button-on-code-blocks"></span>
<span id="custom-code-block-with-copy-button-react-no-mantine"></span>
<span id="accessing-the-underlying-mdasthast-node"></span>

### Build your own code block

The ready-made [code block](code-blocks.md) has highlighting, copying and translation. Build your own only if you need different markup. Both this example and the next one read the text of an element with a small helper:

```ts
// text-of.ts
interface TextNode {
  type: string;
  value?: string;
  children?: TextNode[];
}

export function textOf(node: TextNode | undefined): string {
  if (!node) return '';
  return node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('');
}
```

<!-- framework-tabs -->

**React**

```tsx
import { useState } from 'react';
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';
import { textOf } from './text-of';

const CodeBlock: NonNullable<AIMarkdownCustomComponents['pre']> = ({ node, children, ...props }) => {
  const [message, setMessage] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(textOf(node));
      setMessage('Copied');
    } catch {
      setMessage('Copy failed. Select the code instead.');
    }
  }

  return (
    <div className="code-block">
      <button type="button" onClick={copy}>
        Copy code
      </button>
      <span role="status">{message}</span>
      <pre {...props}>{children}</pre>
    </div>
  );
};

export const codeComponents = { pre: CodeBlock } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- CodeBlock.vue, registered as { pre: CodeBlock } -->
<script setup lang="ts">
import { ref } from 'vue';
import type { MarkdownElementContext } from '@ai-markdown/vue';
import { textOf } from './text-of';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ node?: MarkdownElementContext['node'] }>();
const message = ref('');

async function copy() {
  try {
    await navigator.clipboard.writeText(textOf(props.node));
    message.value = 'Copied';
  } catch {
    message.value = 'Copy failed. Select the code instead.';
  }
}
</script>

<template>
  <div class="code-block">
    <button type="button" @click="copy">Copy code</button>
    <span role="status">{{ message }}</span>
    <pre v-bind="$attrs"><slot /></pre>
  </div>
</template>
```

<!-- /framework-tabs -->

The button sits outside `pre`, so it is not formatted or copied as code. The text keeps its final line break.

<span id="add-anchor-links-to-headings"></span>
<span id="generating-ids-that-share-the-document-namespace"></span>

### Link to headings

Markdown headings have no `id` by default. This component derives one from the text:

<!-- framework-tabs -->

**React**

```tsx
import { useAIMarkdownDocument, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import { textOf } from './text-of';

const Heading: NonNullable<AIMarkdownCustomComponents['h2']> = ({ node, children, ...props }) => {
  const { clobberPrefix } = useAIMarkdownDocument();
  const slug = textOf(node)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-');
  const id = props.id ?? `${clobberPrefix}heading-${slug}`;
  return (
    <h2 {...props} id={id}>
      <a href={`#${id}`}>{children}</a>
    </h2>
  );
};

export const headingComponents = { h2: Heading } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- Heading.vue, registered as { h2: Heading } -->
<script setup lang="ts">
import { computed } from 'vue';
import { useAIMarkdownDocument, type MarkdownElementContext } from '@ai-markdown/vue';
import { textOf } from './text-of';

const props = defineProps<{ id?: string; node?: MarkdownElementContext['node'] }>();
const { clobberPrefix } = useAIMarkdownDocument();
const headingId = computed(() => {
  const slug = textOf(props.node)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-');
  return props.id ?? `${clobberPrefix.value}heading-${slug}`;
});
</script>

<template>
  <h2 :id="headingId">
    <a :href="`#${headingId}`"><slot /></a>
  </h2>
</template>
```

<!-- /framework-tabs -->

`clobberPrefix` keeps the IDs of different answers apart. Always read it from the document context, because long IDs are shortened. Two headings with the same text still get the same ID. For permanent links, use IDs from your own data.

<span id="reference-stability-matters"></span>
<span id="reuse-styles-and-shared-configuration"></span>
<span id="call-hooks-before-conditional-returns"></span>
<span id="heavy-work-in-render--measure-first"></span>

## Define components once

Create the components and the map outside render or setup:

```tsx
// ⚠️ A new component on every render: its state is lost and blocks render again.
function Parent({ content }: { content: string }) {
  const Link = () => <a href="/">Home</a>;
  return <AIMarkdown content={content} customComponents={{ a: Link }} />;
}

// ✅ Defined once, outside the component.
const components = { a: AnswerLink };
```

A map with the same components is recognized even if it is a new object, but comparing it costs time on every update.

Your component still renders again when its own state or a context value changes. If it does heavy work, cache the result by its input, with `useMemo` or `computed`.

To extend the map of a UI package, copy it and override only the tags you change. To share a map across pages, see [configuration](configuration.md).

<span id="interaction-with-mantine-defaults"></span>

## Keep Mantine's code blocks

`MantineAIMarkdown` supplies its own `pre` with highlighting, diagrams and JSON formatting. Your components are added on top:

- A component for `a` or `h2` leaves code blocks alone.
- A component for `pre` replaces the whole code block. You then handle highlighting, diagrams and copying.
- A component for `code` reaches only inline code.

To adjust the code block instead of replacing it, use the [`codeBlock` options](code-blocks.md?framework=mantine#options).

<span id="keep-output-policy-explicit"></span>
<span id="footguns"></span>
<span id="a-wrapper-element-can-hide-the-streaming-cursor"></span>
<span id="dont-mutate-nodeproperties-from-a-custom-component"></span>

## Safety and the cursor

- **You are responsible for your own output.** The URL and HTML policy runs before your component. Addresses and HTML that you add yourself are not checked. Never pass source text to `dangerouslySetInnerHTML` or `v-html` without escaping it. See [URL and HTML safety](url-sanitization.md).
- **Treat `node` as read-only.** Finished blocks are cached and share it.
- **Tell the cursor about your containers.** If you render answer text inside a `div`, `section` or custom element, add `data-aimd-cursor="allow"` to it. Otherwise the cursor hides there. Use `"deny"` for text that is not part of the answer, such as a badge. See [cursor entry](streaming-cursor.md#cursor-entry-for-your-own-elements-370).

<span id="heading-identity-and-component-verification"></span>

## Check a replacement

Try an ordinary link, a link into the answer, a footnote cited twice, a fenced block, inline code and raw `<pre>` HTML. The text should be complete, links should reach their targets, and every control should work with the keyboard.

Upgrading older Vue components? The [migration guide](framework-transition.md#vue-adapter-migration) lists the changed props and types.
