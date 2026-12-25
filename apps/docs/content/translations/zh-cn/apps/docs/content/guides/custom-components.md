# 自定义组件

替换渲染某种元素的组件，例如所有链接或标题。Markdown 仍由解析器处理，你的组件收到的是解析好的元素，包括属性和内容。

<span id="decide-what-to-change"></span>
<span id="start-with-the-wrapper"></span>
<span id="从包装器开始"></span>
<span id="从外层开始"></span>

## 先确定要改什么

| 想改什么                            | 用什么                                                           |
| ----------------------------------- | ---------------------------------------------------------------- |
| 字号、间距或颜色                    | [主题与样式](custom-typography.md)                               |
| 包住整条回答的元素                  | [`Typography` 组件](custom-typography.md)                        |
| 带现成操作按钮的代码块、图片或表格  | [代码块](code-blocks.md)或[其他可选组件](optional-components.md) |
| 某一种元素，例如每个链接            | 本页的 `customComponents`                                        |
| 某个 Vue 模板里的某种元素，几行就够 | [Vue 插槽](#use-a-vue-slot-for-a-small-change)                   |
| Markdown 语法                       | [引擎插件](markdown-features.md#selectable-engine-plugins)       |

<span id="replace-one-element"></span>
<span id="replace-one-element-and-check-the-result"></span>
<span id="map-an-element-to-a-vue-component"></span>
<span id="open-external-links-in-a-new-tab-keep-internal-links-in-tab"></span>
<span id="替换一个元素并检查结果"></span>
<span id="外部链接在新标签页打开站内链接在当前页跳转"></span>
<span id="将-html-元素映射到-vue-组件"></span>

## 替换一种元素

下面的组件让外部链接在新标签页打开，其他链接仍在当前页打开。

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

使用 React 的示例，把 `AIMarkdown` 换成 `MantineAIMarkdown`。你的组件会加到 Mantine 自带的组件之上，见[与 Mantine 一起使用](#keep-mantines-code-blocks)。

<!-- /framework-tabs -->

回答会渲染为：

```html
<p>
  <a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>Read</strong> more</a> or
  <a href="/chats">go back</a>.
</p>
```

遵守三条规则，回答的其余部分就不会受影响：

- **传递属性。** 跳到回答内部的链接需要 `id`，脚注需要 `id`、`href`、`aria-label` 和 `data-footnote-*`。`class` 或 `className` 要合并，不要覆盖。
- **原样渲染内容。** 其中可能有强调、代码、链接或公式，不要转成字符串。
- **不要把 `node` 写进 DOM。** 它是该元素在语法树中的描述。在 React 中，像上面那样先把它取出，再展开其余 props。在 Vue 中，只有声明为 prop 才会收到 `node`、`streaming` 和 `metadata`。

<span id="choose-the-element"></span>

## 选择要替换的元素

| 想修改什么                | 键名                     | 注意事项                                                                             |
| ------------------------- | ------------------------ | ------------------------------------------------------------------------------------ |
| 链接                      | `a`                      | 脚注标记和返回链接也是 `a`                                                           |
| 标题                      | `h1`–`h6`                | 保留 `id`，跳到回答内部的链接才有效                                                  |
| 围栏代码块                | `pre`                    | 里面是一个 `code` 元素，不是字符串。见[编写自己的代码块](#build-your-own-code-block) |
| 行内代码                  | `code`                   | 默认情况下，这个键也作用于围栏代码块内部                                             |
| 图片                      | `img`                    | 没写完的图片可能没有 `src`。见[流式图片](content-preprocessors.md#streaming-images)  |
| 任务框                    | `input`                  | 默认带有 `disabled`                                                                  |
| `==高亮文字==` 和定义列表 | `mark`、`dl`、`dt`、`dd` | 开启对应[插件](markdown-features.md#selectable-engine-plugins)时才有                 |

其他键还有 `p`、`blockquote`、`del`、列表和表格元素。公式也会用到 `span`，所以替换所有 `span` 的组件必须能处理公式。

值为 `undefined` 的条目，例如 `{ a: enabled ? AnswerLink : undefined }`，保持默认渲染。在 Vue 中，值还可以是另一个标签名，或者用 `Fragment` 只保留内容。

<span id="use-a-vue-slot-for-a-small-change"></span>
<span id="override-an-element-with-a-scoped-slot"></span>
<span id="使用作用域插槽覆盖元素"></span>

## 用 Vue 插槽做小改动

在 Vue 中，使用与标签同名的插槽，不另建文件也能做到：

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

`children` 是渲染好的节点数组，所以用一个小组件 `Children` 输出它。在渲染函数中，把 `children` 传给 `h()` 即可。

<span id="choose-between-a-component-and-a-slot"></span>

### 选择组件还是插槽

|                                 | 组件               | 插槽                                             |
| ------------------------------- | ------------------ | ------------------------------------------------ |
| 自身状态和组合式函数            | 可以               | 不可以，需在插槽里再渲染一个组件                 |
| `node`、`streaming`、`metadata` | 声明为 prop 后收到 | 始终在插槽参数中                                 |
| 复用                            | 任何地方           | 只在一个模板中                                   |
| 已完成的块何时重新渲染          | 换成另一个组件时   | Vue 传入新插槽时，例如插槽带有 `v-if` 或动态名称 |

同一标签两者都有时，使用插槽。回答很长，而插槽又要用 `v-if` 或动态名称时，请改用组件。参见[哪些变化会更新已完成的块](../reference/vue.md#finished-blocks)。

<span id="read-your-own-data"></span>
<span id="read-context-in-a-child-component"></span>
<span id="在子组件中读取上下文"></span>

## 读取自己的数据

消息 ID、回调等应用数据可以通过 `metadata` 属性传入。渲染器内的任何组件都能读取它，也能读取回答的状态：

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

`metadata` 变化时，只有读取它的组件会更新。参见 [React 元数据](metadata-context.md)。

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

请在用到时读取 `state.streaming`，在 `setup` 中解构只能得到当时的值。参见[全部上下文组合式函数](../reference/vue.md#context-composables)。

<!-- /framework-tabs -->

<span id="examples"></span>
<span id="recipes"></span>

## 常见用法

<span id="load-images-when-they-come-into-view"></span>
<span id="lazy-load-images"></span>
<span id="图片懒加载"></span>

### 图片进入视野时再加载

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

空的 `alt` 会让读屏软件跳过没有说明的图片。这个组件也会取代内置的“Generating…”提示，使用尾部修复时请自行处理[没写完的图片](content-preprocessors.md#streaming-images)。需要预览和画廊时，请使用[图片组件](optional-components.md)。

<span id="let-wide-tables-scroll"></span>
<span id="wrap-tables-for-horizontal-scroll-on-mobile"></span>
<span id="为表格添加移动端横向滚动容器"></span>

### 让宽表格可以横向滚动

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

<span id="make-task-checkboxes-work"></span>
<span id="render-task-list-checkboxes-as-toggleable-controls"></span>
<span id="将任务列表勾选框渲染为可交互控件"></span>

### 让任务框可以勾选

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

这只改变页面上的任务框，不会修改 Markdown。要保存结果，请通过 `metadata` 调用你的应用，并用自己数据中的 ID 标识任务。源文中的位置会随每次编辑改变。

<span id="build-your-own-code-block"></span>
<span id="copy-button-on-code-blocks"></span>
<span id="custom-code-block-with-copy-button-react-no-mantine"></span>
<span id="accessing-the-underlying-mdasthast-node"></span>
<span id="带复制按钮的自定义代码块react不使用-mantine"></span>
<span id="访问底层的-mdasthast-语法树节点"></span>

### 编写自己的代码块

现成的[代码块组件](code-blocks.md)已经支持高亮、复制和翻译。只有需要不同的结构时才自己写。这个例子和下一个例子都用一个小函数读取元素中的文字：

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

按钮放在 `pre` 外面，所以不会按代码排版，也不会被复制。得到的文字保留末尾的换行。

<span id="link-to-headings"></span>
<span id="add-anchor-links-to-headings"></span>
<span id="generating-ids-that-share-the-document-namespace"></span>
<span id="为标题添加锚点链接"></span>
<span id="生成共享文档命名空间的-id"></span>

### 给标题加上链接

Markdown 标题默认没有 `id`。下面的组件根据文字生成一个：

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

`clobberPrefix` 用来避免不同回答的 ID 冲突。较长的 ID 会缩短，所以请始终从文档上下文读取它。文字相同的两个标题仍会得到相同的 ID。需要长期有效的链接时，请使用自己数据中的 ID。

<span id="define-components-once"></span>
<span id="reference-stability-matters"></span>
<span id="reuse-styles-and-shared-configuration"></span>
<span id="call-hooks-before-conditional-returns"></span>
<span id="heavy-work-in-render--measure-first"></span>
<span id="引用稳定性reference-stability的重要性"></span>
<span id="必须在条件分支返回之前调用-react-hook"></span>
<span id="渲染过程中的高开销计算--先度量"></span>
<span id="复用样式与共享配置"></span>

## 组件只定义一次

在渲染函数或 setup 之外创建组件和映射表：

```tsx
// ⚠️ A new component on every render: its state is lost and blocks render again.
function Parent({ content }: { content: string }) {
  const Link = () => <a href="/">Home</a>;
  return <AIMarkdown content={content} customComponents={{ a: Link }} />;
}

// ✅ Defined once, outside the component.
const components = { a: AnswerLink };
```

映射表即使是新对象，只要其中的组件没变，也能识别出来，但每次更新都要花时间比较。

组件自身的状态或读取的上下文变化时，它仍会重新渲染。如果其中有耗时的计算，请用 `useMemo` 或 `computed` 按输入缓存结果。

扩展 UI 包提供的映射表时，先复制一份，再覆盖要改的标签。要在多个页面共用映射表，请看[配置](configuration.md)。

<span id="keep-mantines-code-blocks"></span>
<span id="interaction-with-mantine-defaults"></span>
<span id="与-mantine-默认组件的交互机制"></span>

## 保留 Mantine 的代码块

`MantineAIMarkdown` 自带 `pre` 组件，负责高亮、图表和 JSON 排版。你的组件加在它之上：

- 替换 `a` 或 `h2`，不影响代码块。
- 替换 `pre`，会取代整个代码块。高亮、图表和复制都由你的组件负责。
- 替换 `code`，只作用于行内代码。

如果只想调整代码块，不想整个替换，请使用 [`codeBlock` 选项](code-blocks.md?framework=mantine#options)。

<span id="safety-and-the-cursor"></span>
<span id="keep-output-policy-explicit"></span>
<span id="footguns"></span>
<span id="a-wrapper-element-can-hide-the-streaming-cursor"></span>
<span id="dont-mutate-nodeproperties-from-a-custom-component"></span>
<span id="避坑指南"></span>
<span id="包装元素可能让流式光标隐藏"></span>
<span id="切勿在自定义组件中直接修改-nodeproperties"></span>
<span id="保持明确的输出策略"></span>

## 安全与光标

- **自己输出的内容由你负责。** URL 和 HTML 策略在你的组件之前执行，你另外加入的地址和 HTML 不会再检查。未经转义的源文，绝不能传给 `dangerouslySetInnerHTML` 或 `v-html`。参见[链接与 HTML 安全](url-sanitization.md)。
- **`node` 只能读取。** 已完成的块会被缓存，并共用这个对象。
- **告诉光标哪些容器可以进入。** 如果把回答文字放在 `div`、`section` 或自定义元素里，请给它加上 `data-aimd-cursor="allow"`，否则光标到那里会隐藏。徽章等不属于回答的文字用 `"deny"`。参见[光标能否进入](streaming-cursor.md#cursor-entry-for-your-own-elements-370)。

<span id="check-a-replacement"></span>
<span id="heading-identity-and-component-verification"></span>
<span id="标题标识与组件行为验证"></span>

## 检查替换结果

试一试普通链接、跳到回答内部的链接、引用两次的脚注、围栏代码、行内代码和原始 `<pre>` HTML。文字应当完整，链接应当能到达目标，所有控件都应当能用键盘操作。

要升级旧版 Vue 组件？[迁移指南](framework-transition.md#vue-adapter-migration)列出了变更的 prop 和类型。
