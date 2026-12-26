# 自定义组件

`customComponents` 替换渲染某种元素的组件，例如所有链接或标题。

- **按标签名替换**：每个键是一个 HTML 标签名，其他元素保持默认。
- **接收渲染结果**：组件收到属性和渲染后的内容，而不是 Markdown。
- **状态与数据**：组件可以保存状态，也可以读取[元数据](metadata-context.md)和流式状态。

修改字体、间距和颜色见[样式](custom-typography.md)。带按钮的代码块、表格和图片有现成的[可选组件](optional-components.md)。

<span id="replace-an-element"></span>
<span id="start-with-the-wrapper"></span>
<span id="replace-one-element-and-check-the-result"></span>
<span id="map-an-element-to-a-vue-component"></span>
<span id="open-external-links-in-a-new-tab-keep-internal-links-in-tab"></span>
<span id="从包装器开始"></span>
<span id="从外层开始"></span>
<span id="替换一个元素并检查结果"></span>
<span id="外部链接在新标签页打开站内链接在当前页跳转"></span>
<span id="将-html-元素映射到-vue-组件"></span>

## 替换元素

示例在新标签页中打开以 `http://` 或 `https://` 开头的链接，包括站内的绝对地址。要区分站内和站外链接，请比较目标地址和本站的 `origin`。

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

使用 React 的示例，把 `AIMarkdown` 换成 `MantineAIMarkdown`。你的组件会与 Mantine 自带的组件合并。

<!-- /framework-tabs -->

输出：

```html
<p>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>Read</strong> more</a> or
  <a href="/chats">go back</a>.
</p>
```

- **传递全部属性**：页内链接需要 `id`，脚注需要 `id`、`href`、`aria-label` 和 `data-footnote-*`。`class` 或 `className` 要合并。
- **原样渲染内容**：其中可能包含强调、代码、链接或公式。
- **不要把 `node` 写入 DOM，也不要修改它**：它是该标签对应的 HAST 元素。在 React 中需要从 props 中取出。在 Vue 中，只有声明为 props 时才会收到 `node`、`streaming` 和 `metadata`。没有 `props` 列表的函数式组件会把三者都作为属性收到。

<span id="keep-component-references-stable"></span>
<span id="reference-stability-matters"></span>
<span id="reuse-styles-and-shared-configuration"></span>
<span id="call-hooks-before-conditional-returns"></span>
<span id="heavy-work-in-render--measure-first"></span>
<span id="引用稳定性reference-stability的重要性"></span>
<span id="必须在条件分支返回之前调用-react-hook"></span>
<span id="渲染过程中的高开销计算--先度量"></span>
<span id="复用样式与共享配置"></span>

### 保持组件引用稳定

每个组件只创建一次。每次更新都创建新组件会丢失状态：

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

组件内有耗时计算时，使用 `useMemo`。

**Vue**

导入的组件可以像上面那样在 `<script setup>` 中组成映射表。用 `createMarkdown*()` 创建的组件要放在单独的模块里：

```ts
// code-block.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

export const AppCodeBlock = createMarkdownCodeBlock();
```

组件内有耗时计算时，使用 `computed`。

<!-- /framework-tabs -->

- 组件相同的新映射表可以识别，但每次更新都要比较。
- 共用映射表见[共享配置](configuration.md#shared-configuration)。

<span id="output-is-not-checked-again"></span>
<span id="keep-output-policy-explicit"></span>
<span id="footguns"></span>
<span id="dont-mutate-nodeproperties-from-a-custom-component"></span>
<span id="避坑指南"></span>
<span id="切勿在自定义组件中直接修改-nodeproperties"></span>
<span id="保持明确的输出策略"></span>

### 输出不会再次检查

URL 和 HTML 检查在组件之前执行。自行添加的 URL 需要验证，也不要把未转义的源文本传给 `dangerouslySetInnerHTML`（React）或 `v-html`（Vue）。参见[链接与 HTML 安全](url-sanitization.md#urls-in-custom-components)。

<span id="replaceable-elements"></span>
<span id="choose-the-element"></span>
<span id="选择要替换的元素"></span>

## 可替换的元素

| 元素                      | 键                                                     | 说明                                                                 |
| ------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------- |
| 链接                      | `a`                                                    | 包括脚注标记和返回链接                                               |
| 标题                      | `h1`–`h6`                                              | 保留 `id`，供页内链接使用                                            |
| 代码围栏                  | `pre`                                                  | 内部是 `code` 元素，参见[自定义代码块](#custom-code-block)           |
| 行内代码                  | `code`                                                 | 对默认 `pre` 内部同样生效                                            |
| 图片                      | `img`                                                  | 流式输出时可能没有 `src`，参见[图片](incomplete-markdown.md#images)  |
| 任务复选框                | `input`                                                | 默认带有 `disabled`                                                  |
| `==文本高亮==` 与定义列表 | `mark`、`dl`、`dt`、`dd`                               | 需要开启对应的[插件](markdown-features.md#selectable-engine-plugins) |
| 其他                      | `p`、`blockquote`、`del`、`ul`、`ol`、`li`、`table` 等 | 公式也会使用 `span`                                                  |

值为 `undefined` 的条目保持默认。React 和 Vue 都可以直接替换标签名，例如 `{ h1: 'h2' }`。Vue 还可以用 `Fragment` 只保留内容。

<span id="vue-slots"></span>
<span id="override-an-element-with-a-scoped-slot"></span>
<span id="使用作用域插槽覆盖元素"></span>

## Vue 插槽

以标签名命名的插槽可以直接替换元素，不需要单独的文件：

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

- `children` 是渲染后的节点数组。模板中的 `{{ children }}` 只会输出文字，因此用小组件 `Children` 渲染这些节点。
- `metadata`、`node` 和 `streaming` 也是插槽 props，参见[在插槽中读取元数据](metadata-context.md#vue-slots)。

<span id="components-and-slots-compared"></span>
<span id="choose-between-a-component-and-a-slot"></span>
<span id="选择组件还是插槽"></span>

### 组件与插槽的区别

|                                 | 组件                | 插槽                               |
| ------------------------------- | ------------------- | ---------------------------------- |
| 状态与组合式函数                | 支持                | 不支持，可在插槽中渲染组件         |
| `node`、`streaming`、`metadata` | 声明为 props 后可用 | 始终在插槽 props 中                |
| 复用                            | 任何位置            | 单个模板                           |
| 更新已完成的块                  | 传入另一个组件时    | 插槽函数或它读取的响应式数据变化时 |

同一标签同时存在两者时，以插槽为准。参见[哪些变化会更新已完成的块](../reference/vue.md#finished-blocks)。

<span id="pass-data"></span>
<span id="read-context-in-a-child-component"></span>
<span id="在子组件中读取上下文"></span>

## 传递数据

应用数据通过 `metadata` 传入。内容中的任何组件都可以读取它和流式状态：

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

在使用的位置读取 `state.streaming`。在 `setup` 中解构只会复制当时的值。

<!-- /framework-tabs -->

参见[元数据](metadata-context.md)。

<span id="examples"></span>
<span id="recipes"></span>
<span id="常见用法"></span>

## 示例

<span id="external-link-icon"></span>

### 外部链接图标

使用[替换元素](#replace-an-element)中的 `a` 组件，再用 CSS 添加图标：

```css
.aimd-typography-root a[target='_blank']::after {
  content: ' ↗';
  content: ' ↗' / ' (opens in a new tab)';
}
```

- 相对链接和脚注没有 `target`，不会显示图标。
- `/` 后面的文字供屏幕阅读器使用，请翻译成页面的语言，例如“（在新标签页中打开）”。不支持这种写法的浏览器使用第一行。

<span id="lazy-loaded-images"></span>
<span id="lazy-load-images"></span>

### 图片懒加载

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

它还会替换[未完成图片](incomplete-markdown.md#images)内置的“Generating…”标签。

<span id="scrollable-tables"></span>
<span id="wrap-tables-for-horizontal-scroll-on-mobile"></span>
<span id="为表格添加移动端横向滚动容器"></span>

### 可滚动的表格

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

<span id="interactive-task-lists"></span>
<span id="render-task-list-checkboxes-as-toggleable-controls"></span>
<span id="将任务列表勾选框渲染为可交互控件"></span>

### 可交互的任务列表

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

它只改变页面上的复选框，不修改 Markdown。要保存状态，请通过 `metadata` 调用应用，并用自己的 ID 标识任务。

<span id="custom-code-block"></span>
<span id="copy-button-on-code-blocks"></span>
<span id="custom-code-block-with-copy-button-react-no-mantine"></span>
<span id="accessing-the-underlying-mdasthast-node"></span>
<span id="带复制按钮的自定义代码块react不使用-mantine"></span>
<span id="访问底层的-mdasthast-语法树节点"></span>

### 自定义代码块

只有需要改变 HTML 结构时才自行编写。现成的[代码块](code-blocks.md)已包含代码高亮和复制。

下面的函数读取 HAST 元素中的文字。`node?.position?.start.offset` 是元素在[预处理](content-preprocessors.md)后的 Markdown 中的起始偏移量。脚注返回链接等自动生成的元素可能没有位置信息。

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

<span id="heading-anchors"></span>
<span id="add-anchor-links-to-headings"></span>
<span id="generating-ids-that-share-the-document-namespace"></span>
<span id="为标题添加锚点链接"></span>
<span id="生成共享文档命名空间的-id"></span>

### 标题锚点

标题默认没有 `id`。下面的组件用 [`textOf`](#custom-code-block) 读取标题文字并生成 ID。只给 `#` 加链接，避免与标题中的链接或脚注嵌套。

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

- `clobberPrefix` 用来区分不同消息的 ID。请用 `useAIMarkdownDocument()` 读取，因为较长的 ID 会被缩短。
- 文字相同的标题会得到相同的 ID。需要永久链接时，请使用自己数据中的 ID。

<span id="use-with-mantine-code-blocks"></span>
<span id="interaction-with-mantine-defaults"></span>
<span id="与-mantine-默认组件的交互机制"></span>

## 与 Mantine 代码块配合

你的组件会与 Mantine 的默认组件合并：

| 键           | 结果                                          |
| ------------ | --------------------------------------------- |
| `a`、`h2` 等 | 代码块保持不变                                |
| `pre`        | 替换整个 Mantine 代码块，包括高亮、图表和复制 |
| `code`       | 只对行内代码生效                              |

调整 Mantine 代码块请使用它的 [`codeBlock` 选项](code-blocks.md?framework=mantine#options)。

<span id="containers-and-the-streaming-cursor"></span>
<span id="safety-and-the-cursor"></span>
<span id="a-wrapper-element-can-hide-the-streaming-cursor"></span>
<span id="包装元素可能让流式光标隐藏"></span>
<span id="安全与光标"></span>

## 容器与流式光标

包含内容的 `div`、`section` 或自定义元素要加上 `data-aimd-cursor="allow"`，否则[流式光标](streaming-cursor.md#cursor-entry-for-your-own-elements-370)在其中会隐藏。不属于内容的标签使用 `"deny"`。

<span id="verification"></span>
<span id="heading-identity-and-component-verification"></span>
<span id="标题标识与组件行为验证"></span>

## 验证

测试外部链接、页内链接、被引用两次的脚注、代码块、行内代码和原始 `<pre>` HTML。旧版 Vue 组件见[迁移指南](framework-transition.md#vue-adapter-migration)。
