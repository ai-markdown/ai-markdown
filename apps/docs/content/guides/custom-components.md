# Custom components

`customComponents` replaces the component that renders an element, such as every link or heading.

- **By tag name** - each key is an HTML tag, and other elements keep their default.
- **Rendered elements** - the component receives attributes and rendered content, not Markdown.
- **State and data** - components can keep state and read [metadata](metadata-context.md) and the streaming state.

For fonts, spacing and colors, see [Styling](custom-typography.md). Code blocks, tables and images with buttons are ready-made [optional components](optional-components.md).

<span id="start-with-the-wrapper"></span>
<span id="replace-one-element-and-check-the-result"></span>
<span id="map-an-element-to-a-vue-component"></span>
<span id="open-external-links-in-a-new-tab-keep-internal-links-in-tab"></span>

## Replace an element

This example opens links starting with `http://` or `https://` in a new tab. This includes links to the same site. To identify external links, compare the destination's `origin` with your site's `origin`.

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

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`. Your components are added to the ones Mantine supplies.

<!-- /framework-tabs -->

Output:

```html
<p>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>Read</strong> more</a> or
  <a href="/chats">go back</a>.
</p>
```

- **Pass on all attributes.** In-page links need `id`, and footnotes need `id`, `href`, `aria-label` and `data-footnote-*`. Merge `class` or `className`.
- **Render the content as it is.** It can contain emphasis, code, links or formulas.
- **Keep `node` out of the DOM, and do not change it.** It is the HAST element for this tag. In React, take it out of the props. In Vue, `node`, `streaming` and `metadata` arrive only when declared as props. A functional component without a `props` list gets all three as attributes.

<span id="reference-stability-matters"></span>
<span id="reuse-styles-and-shared-configuration"></span>
<span id="call-hooks-before-conditional-returns"></span>
<span id="heavy-work-in-render--measure-first"></span>

### Keep component references stable

Create each component once. A new component on every update loses its state:

<!-- framework-tabs -->

**React**

```tsx
// ⚠️ A new component on every render: its state is lost and blocks render again.
function Parent({ content }: { content: string }) {
  const Link = () => <a href="/">Home</a>;
  return <AIMarkdown content={content} customComponents={{ a: Link }} />;
}

// ✅ Defined once, outside the component.
const components = { a: AnswerLink };
```

For expensive work inside a component, use `useMemo`.

**Vue**

Map imported components in `<script setup>`, as above. Create components with `createMarkdown*()` in a separate module:

```ts
// code-block.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

export const AppCodeBlock = createMarkdownCodeBlock();
```

For expensive work inside a component, use `computed`.

<!-- /framework-tabs -->

- A new map with the same components is recognized, but compared on every update.
- To share a map, see [Shared configuration](configuration.md#shared-configuration).

<span id="keep-output-policy-explicit"></span>
<span id="footguns"></span>
<span id="dont-mutate-nodeproperties-from-a-custom-component"></span>

### Output is not checked again

URL and HTML checks run before your component. Validate URLs that you add, and never pass unescaped source text to `dangerouslySetInnerHTML` (React) or `v-html` (Vue). See [Links and HTML safety](url-sanitization.md#urls-in-custom-components).

<span id="choose-the-element"></span>

## Replaceable elements

| Element                                     | Key                                                   | Notes                                                                                 |
| ------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Links                                       | `a`                                                   | Includes footnote marks and return links                                              |
| Headings                                    | `h1`–`h6`                                             | Keep `id` for in-page links                                                           |
| Fenced code blocks                          | `pre`                                                 | Contains a `code` element. See [custom code block](#custom-code-block)                |
| Inline code                                 | `code`                                                | Also applies inside a default `pre`                                                   |
| Images                                      | `img`                                                 | Can arrive without `src` while streaming. See [images](incomplete-markdown.md#images) |
| Task checkboxes                             | `input`                                               | Arrive with `disabled` set                                                            |
| `==highlighted text==` and definition lists | `mark`, `dl`, `dt`, `dd`                              | Require the matching [plugin](markdown-features.md#selectable-engine-plugins)         |
| Others                                      | `p`, `blockquote`, `del`, `ul`, `ol`, `li`, `table` … | Formulas also use `span`                                                              |

An entry set to `undefined` keeps the default. Both React and Vue accept a tag name, such as `{ h1: 'h2' }`. Vue also accepts `Fragment` to keep only the content.

<span id="override-an-element-with-a-scoped-slot"></span>

## Vue slots

A slot named after the tag replaces the element without a separate file:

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

- `children` is an array of rendered nodes. A template prints `{{ children }}` as text, so the small `Children` component outputs the nodes.
- `metadata`, `node` and `streaming` are slot props too. See [metadata in a slot](metadata-context.md#vue-slots).

<span id="choose-between-a-component-and-a-slot"></span>

### Components and slots compared

|                                 | Component                        | Slot                                                        |
| ------------------------------- | -------------------------------- | ----------------------------------------------------------- |
| State and composables           | Yes                              | No. Render a component inside the slot                      |
| `node`, `streaming`, `metadata` | When declared as props           | Always in the slot props                                    |
| Reuse                           | Anywhere                         | One template                                                |
| Finished blocks update          | When another component is passed | When the slot function or a reactive value it reads changes |

If both exist for a tag, the slot wins. See [what updates finished blocks](../reference/vue.md#finished-blocks).

<span id="read-context-in-a-child-component"></span>

## Pass data

Pass application data through `metadata`. Every component inside the renderer can read it, along with the streaming state:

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

Read `state.streaming` where you need it. Destructuring in `setup` copies the current value.

<!-- /framework-tabs -->

See [Metadata](metadata-context.md).

<span id="recipes"></span>

## Examples

### External link icon

Use the `a` component from [Replace an element](#replace-an-element), and add the icon in CSS:

```css
.aimd-typography-root a[target='_blank']::after {
  content: ' ↗';
  content: ' ↗' / ' (opens in a new tab)';
}
```

- Relative links and footnotes have no `target`, so they get no icon.
- The text after `/` is for screen readers. Write it in the language of your page. Browsers without support for it use the first line.

<span id="lazy-load-images"></span>

### Lazy-loaded images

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

This also replaces the built-in "Generating…" label of [unfinished images](incomplete-markdown.md#images).

<span id="wrap-tables-for-horizontal-scroll-on-mobile"></span>

### Scrollable tables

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

### Interactive task lists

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

export const taskComponents: AIMarkdownCustomComponents = {
  input: ({ node, ...props }) => <TaskInput {...props} />,
};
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

This changes the checkbox on the page, not the Markdown. To save the state, call your application through `metadata` and identify tasks by your own IDs.

<span id="copy-button-on-code-blocks"></span>
<span id="custom-code-block-with-copy-button-react-no-mantine"></span>
<span id="accessing-the-underlying-mdasthast-node"></span>

### Custom code block

Build one only to change the HTML structure. The ready-made [code block](code-blocks.md) includes highlighting and copying.

The helper below reads the text of a HAST element. For its position in the [preprocessed Markdown](content-preprocessors.md), use `node?.position?.start.offset`. Generated elements such as footnote return links may have no source position.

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

export const codeComponents: AIMarkdownCustomComponents = { pre: CodeBlock };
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

<span id="add-anchor-links-to-headings"></span>
<span id="generating-ids-that-share-the-document-namespace"></span>

### Heading anchors

Headings have no `id` by default. This component uses [`textOf`](#custom-code-block) to derive one from the heading text. A separate `#` link avoids nesting anchors when the heading contains links or footnotes.

<!-- framework-tabs -->

**React**

```tsx
import { useAIMarkdownDocument, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import { textOf } from './text-of';

const Heading: NonNullable<AIMarkdownCustomComponents['h1']> = ({ node, children, ...props }) => {
  const { clobberPrefix } = useAIMarkdownDocument();
  const Tag = (node?.tagName ?? 'h2') as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  const text = textOf(node);
  const slug = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
  const id = props.id ?? `${clobberPrefix}heading-${slug}`;
  return (
    <Tag {...props} id={id}>
      <a href={`#${id}`} aria-label={`Link to ${text || 'this heading'}`}>
        #
      </a>{' '}
      {children}
    </Tag>
  );
};

export const headingComponents: AIMarkdownCustomComponents = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
};
```

**Vue**

```vue
<!-- Heading.vue, registered as { h1: Heading, h2: Heading, … } up to h6 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useAIMarkdownDocument, type MarkdownElementContext } from '@ai-markdown/vue';
import { textOf } from './text-of';

const props = defineProps<{ id?: string; node?: MarkdownElementContext['node'] }>();
const { clobberPrefix } = useAIMarkdownDocument();
const text = computed(() => textOf(props.node));
const headingId = computed(() => {
  const slug = text.value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
  return props.id ?? `${clobberPrefix.value}heading-${slug}`;
});
</script>

<template>
  <component :is="node?.tagName ?? 'h2'" :id="headingId">
    <a :href="`#${headingId}`" :aria-label="`Link to ${text || 'this heading'}`">#</a> <slot />
  </component>
</template>
```

<!-- /framework-tabs -->

- `clobberPrefix` keeps the IDs of different messages apart. Read it with `useAIMarkdownDocument()`, because long IDs are shortened.
- Headings with the same text get the same ID. For permanent links, use IDs from your own data.

<span id="interaction-with-mantine-defaults"></span>

## Use with Mantine code blocks

Your components are added to the Mantine defaults:

| Key                  | Result                                                                              |
| -------------------- | ----------------------------------------------------------------------------------- |
| `a`, `h2` and others | Code blocks stay as they are                                                        |
| `pre`                | Replaces the whole Mantine code block, including highlighting, diagrams and copying |
| `code`               | Applies to inline code only                                                         |

To adjust the Mantine code block, use its [`codeBlock` options](code-blocks.md?framework=mantine#options).

<span id="safety-and-the-cursor"></span>
<span id="a-wrapper-element-can-hide-the-streaming-cursor"></span>

## Containers and the streaming cursor

Add `data-aimd-cursor="allow"` to a `div`, `section` or custom element that holds content. Otherwise the [streaming cursor](streaming-cursor.md#cursor-entry-for-your-own-elements-370) hides inside it. Use `"deny"` for labels that are not content.

<span id="heading-identity-and-component-verification"></span>

## Verification

Test an external link, an in-page link, a footnote referenced twice, a code block, inline code and raw `<pre>` HTML. For older Vue components, see the [migration guide](framework-transition.md#vue-adapter-migration).
