# Vue 自定义渲染与样式定制

先判断要改的是整条回答的外层，还是其中的某种元素。

| 想改什么                           | 用什么                                                            |
| ---------------------------------- | ----------------------------------------------------------------- |
| 字号、配色、间距                   | [主题 prop 与 CSS 变量](#start-with-the-wrapper)                  |
| 包住整条回答的元素                 | [`Typography` 组件](custom-typography.md)                         |
| 所有同类元素，例如每个链接         | [`customComponents` 中的组件](#map-an-element-to-a-vue-component) |
| 某一处的某种元素，几行模板就够     | [元素插槽](#override-an-element-with-a-scoped-slot)               |
| 带现成操作按钮的代码块、图片或表格 | [可选组件](rich-components.md#vue)                                |
| Markdown 语法                      | [引擎插件](markdown-features.md#selectable-engine-plugins)        |

<span id="start-with-the-wrapper"></span>
<span id="从包装器开始"></span>

## 从外层开始

导入 `@ai-markdown/styles/markdown.css` 即可使用[共享设计变量](design-tokens.md)与默认元素样式。在 `AIMarkdown` 上设置 `font-size`、`variant` 或 `color-scheme`。

默认的 `DefaultTypography` 渲染 `div.aimd-typography-root`。自定义排版组件只有把 `fontSize`、`variant`、`colorScheme` 声明为 prop，才会收到它们；没有 `props` 选项的函数式组件会收到全部三项。行内 `--aimd-font-size-root`、`class` 和 `style` 自动透传到单根排版组件。多根组件或设置 `inheritAttrs: false` 的组件可将 `$attrs` 绑定到指定元素。将渲染块和光标保留在同一个默认插槽中，光标自带定位容器。

<span id="map-an-element-to-a-vue-component"></span>

## 将 HTML 元素映射到 Vue 组件

下面的组件给每个链接加上一段标签。保存为 `AnswerLink.vue`：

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

为 `a` 标签注册它：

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

链接会变成：

```html
<a href="https://example.com" class="answer-link"><strong>Read</strong> more <small>External</small></a>
```

`$attrs` 是清洗后的属性，`<slot />` 输出渲染好的子内容。`node`、`streaming` 和 `metadata` 只传给把它们声明为 prop 的组件，没有声明的值不会变成 DOM 上的多余属性。没有 `props` 选项的函数式组件会收到全部三项；要把 `attrs` 传给元素，请先为它声明 `props`。样式以对象形式传入，表格单元格的 `align` 会转为 `style.textAlign`。需要原始属性时读取 `node.properties`。

脚注标记和返回链接也是 `a` 元素，所以同样会带上这段标签。如果不想改动它们，可检查 `$attrs` 中是否有 `data-footnote-ref` 或 `data-footnote-backref`。

映射的值还可以是：

- 原生标签。`{ h1: 'h2' }` 只更换标签。
- Vue 的 `Fragment`，只保留子内容。
- `undefined`，例如 `{ a: enabled ? AnswerLink : undefined }`。该元素保持默认渲染。

如果组件把正文渲染在光标不认作正文容器的标签里，当它位于末尾时流式光标会隐藏。请在该元素上声明 `data-aimd-cursor="allow"`；文本并非出自模型的元素则声明 `"deny"`。参见[光标行为](../reference/vue.md#cursor-behavior)。

<span id="override-an-element-with-a-scoped-slot"></span>

## 使用作用域插槽覆盖元素

使用与标签同名的插槽，无需另建文件也能得到同样的链接：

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

`children` 始终是由渲染好的 Vue 节点组成的数组，不是字符串。模板无法用 `{{ }}` 输出它，所以用一个小组件 `Children` 把它返回。在渲染函数中，可以把 `children` 直接传给 `h()`，见[参考页示例](../reference/vue.md#custom-vue-components-and-slots)。

同一标签既有插槽又有 `customComponents` 条目时，只使用插槽。

<span id="choose-between-a-component-and-a-slot"></span>

## 选择组件还是插槽

|                                        | `customComponents` 中的组件              | 元素插槽                                         |
| -------------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| 元素属性                               | `$attrs`，或自己声明的 prop              | `properties`                                     |
| 渲染好的子内容                         | 默认插槽                                 | `children` 数组                                  |
| `node`、`streaming`、`metadata`        | 声明为 prop 后才会收到                   | 始终包含在插槽参数中                             |
| 自身状态与 `useAIMarkdown*` 组合式函数 | 可以，在 `setup` 中使用                  | 不可以，需在插槽里再渲染一个组件                 |
| 复用                                   | 随处导入，或用 `definePipeline` 共享映射 | 只用于一个模板中的一个 `AIMarkdown`              |
| 已完成的块何时重新渲染                 | 条目换成另一个组件时                     | Vue 传入新插槽时，例如插槽带有 `v-if` 或动态名称 |

需要状态，或多个页面使用同一种渲染时，优先用组件。只属于某个页面的小改动适合用插槽。如果回答很长，而插槽又要用 `v-if` 或动态名称，请改用组件。详见[哪些变化会更新已完成的块](../reference/vue.md#finished-blocks)。

<span id="read-context-in-a-child-component"></span>

## 在子组件中读取上下文

`metadata` 是应用自己的数据，会原样传递，不是从 Markdown 中解析出来的。嵌套在映射组件内部的组件可以直接读取它，无需逐层传 prop：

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

请在 `AIMarkdown` 内部组件的 `setup` 中调用这些组合式函数，在外部调用会抛出异常。`useAIMarkdownMetadata` 返回计算属性 ref，在脚本中用 `metadata.value` 读取。状态和主题是只读对象。请在用到时读取 `state.streaming`，在 `setup` 中解构只能得到当时的值。参见[全部上下文组合式函数](../reference/vue.md#context-composables)。

<span id="reuse-styles-and-shared-configuration"></span>

## 复用样式与共享配置

扩展 UI 包提供的组件映射时，先复制映射，再覆盖要改的标签。如果要包装原有实现，请先保存它的引用。值为 `undefined` 的条目会使用渲染器的默认实现；要保留 UI 包自己的条目，就不要在覆盖项中写这个键。

`definePipeline` 和 `defineTheme` 把一组 prop 合成一个对象，可以在多个页面用 `v-bind` 绑定。这些工具、行为分组和工厂选项见[共享配置](../reference/vue.md#application-state-and-shared-configuration)。

<span id="keep-output-policy-explicit"></span>

## 保持明确的输出策略

Markdown 不会被当作 Vue 模板解析。即使放宽了清洗规则，适配器仍会拒绝事件属性和 DOM 插入属性。自定义组件和插槽是受信任的应用代码，输出内容是否安全由它们自己负责。

共享清洗器与最终 URL 策略见 [URL 清洗](url-sanitization.md)，Vue 的全部配置项见 [Vue props 参考](../reference/vue.md#component-props)。使用期间不要修改清洗 schema 和配置映射，含义变化时请换成新对象。

要升级旧版组件代码？[Vue 迁移指南](framework-transition.md#vue-adapter-migration)列出了变更的 prop 和类型。
