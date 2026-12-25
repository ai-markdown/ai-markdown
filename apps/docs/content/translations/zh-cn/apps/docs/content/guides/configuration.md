# 配置

所有选项都是 Markdown 组件的 props，只有 `content` 是必填项。

- **各框架名称相同**：在 Vue 模板中使用短横线形式，例如 `font-size`。
- **Mantine** 接受全部选项，并增加 `codeBlock`。
- **`undefined` 和 `null`** 都表示使用默认值。

<span id="usage"></span>

## 用法

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';

export function Answer({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} fontSize={16} colorScheme="dark" />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="!done" :font-size="16" color-scheme="dark" />
</template>
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function Answer({ content, done }: { content: string; done: boolean }) {
  return <MantineAIMarkdown content={content} streaming={!done} fontSize={16} codeBlock={{ defaultExpanded: false }} />;
}
```

<!-- /framework-tabs -->

<span id="option-overview"></span>
<span id="look-up-exact-options"></span>
<span id="know-what-is-enabled"></span>
<span id="choose-what-to-change"></span>
<span id="compare-three-requests-on-one-answer"></span>
<span id="check-the-scope-before-overriding"></span>
<span id="按需求选择配置"></span>
<span id="用同一条回答对照三种需求"></span>
<span id="了解默认启用的能力"></span>
<span id="覆盖默认值前先确认作用范围"></span>
<span id="查询具体选项"></span>

## 选项概览

| 选项                                           | 默认值      | 说明                                                             |
| ---------------------------------------------- | ----------- | ---------------------------------------------------------------- |
| [`content`](#content-and-streaming)            | 必填        | 到目前为止的完整 Markdown                                        |
| [`streaming`](#content-and-streaming)          | `false`     | 内容是否仍在到达                                                 |
| [`streamingCursor`](#content-and-streaming)    | 无          | 流式输出时显示在末尾的组件                                       |
| [`math`](#parsing)                             | `true`      | 数学公式                                                         |
| [`enginePlugins`](#parsing)                    | 全部五个    | 可选的语法与排版插件                                             |
| [`contentPreprocessors`](#parsing)             | 无          | 解析前改写文本的函数                                             |
| [`customComponents`](#components-and-data)     | 无          | 替换元素的组件                                                   |
| [`metadata`](#components-and-data)             | 无          | 交给自定义组件的数据                                             |
| [`fontSize`](#styling)                         | `0.9375rem` | 基准字号，标题和间距随之缩放                                     |
| [`variant`](#styling)                          | `default`   | 样式变体的名称                                                   |
| [`colorScheme`](#styling)                      | `light`     | `light`、`dark` 或自定义名称。Mantine 跟随其 Provider            |
| [`Typography`](#styling)                       | 默认外壳    | 内容外层的组件                                                   |
| [`ExtraStyles`](#styling)                      | 无          | `Typography` 内的附加元素                                        |
| [`sanitizeSchema`](#safety)                    | 内置规则    | 允许的 HTML 和协议                                               |
| [`urlTransform`](#safety)                      | 内置函数    | 检查或改写每个 URL                                               |
| [`documentId`](#split-rendering)               | 自动生成    | 同一文档的各分段使用相同的 ID                                    |
| [`documentIndex`](#split-rendering)            | 页面顺序    | 分段的位置                                                       |
| [`preserveOrphanReferences`](#split-rendering) | `true`      | 保留尚未被引用的脚注                                             |
| [`accessibilityLabels`](#styling)              | 英文        | 屏幕阅读器名称，参见[本地化](interface-text.md#accessible-names) |
| [`blockMemo`](#performance)                    | `true`      | 复用已完成的块                                                   |
| [`incrementalParse`](#performance)             | `true`      | 只解析新增的末尾                                                 |

完整类型见 [React](api/react-props.md)、[Vue](../reference/vue.md#component-props) 和 [Mantine](../reference/react-mantine.md#configuration) 参考。

<span id="content-and-streaming"></span>

## 内容与流式状态

每次更新都传入完整文本，在完成、出错和停止时把 `streaming` 设为 `false`：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
```

**Vue**

```vue
<AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
```

<!-- /framework-tabs -->

参见[流式输入](streaming-input.md)、[流式光标](streaming-cursor.md)和[平滑输出](smooth-streaming.md)。

<span id="parsing"></span>

## 解析

<!-- framework-tabs -->

**React**

```tsx
// Turn off formulas, and keep every optional plugin except pangu.
<AIMarkdown content={content} math={false} enginePlugins={withoutPangu} />
```

**Vue**

```vue
<!-- Turn off formulas, and keep every optional plugin except pangu. -->
<AIMarkdown :content="content" :math="false" :engine-plugins="withoutPangu" />
```

<!-- /framework-tabs -->

```ts
// Vue: '@ai-markdown/vue/plugins'
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

- **始终开启**：表格、任务列表、脚注、Emoji、换行和中日韩强调语法。
- **`math`**：显示公式还需要导入 KaTeX 样式表。
- **`enginePlugins`**：替换默认列表，传入空列表会关闭全部五个插件。只接受[自带的插件](markdown-features.md#selectable-engine-plugins)，不接受其他 remark 或 rehype 插件。
- **`contentPreprocessors`**：参见[内容预处理](content-preprocessors.md)。

插件列表中的 `highlight` 指 `==标记==` 语法。代码高亮由[代码块组件](code-blocks.md)提供。

<span id="components-and-data"></span>

## 组件与数据

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} customComponents={components} metadata={metadata} />
```

**Vue**

```vue
<AIMarkdown :content="content" :custom-components="components" :metadata="metadata" />
```

<!-- /framework-tabs -->

- **`customComponents`**：替换[链接、标题等元素](custom-components.md)。
- **`metadata`**：把[消息数据](metadata-context.md)交给这些组件。

在 React 和 Vue 中，代码高亮、图表以及表格和图片的按钮属于[可选组件](optional-components.md)。Mantine 自带代码高亮和图表。

<span id="styling"></span>

## 样式

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} fontSize={14} variant="compact" colorScheme="dark" />
```

**Vue**

```vue
<AIMarkdown :content="content" :font-size="14" variant="compact" color-scheme="dark" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={content} fontSize={14} />
```

<!-- /framework-tabs -->

React 和 Vue 不会自动跟随系统配色，需要传入当前配色。参见[样式](custom-typography.md)和[设计变量](design-tokens.md)。

<span id="safety"></span>

## 安全

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />
```

**Vue**

```vue
<AIMarkdown :content="content" :sanitize-schema="schema" :url-transform="urlTransform" />
```

<!-- /framework-tabs -->

默认会清洗原始 HTML，并移除危险的 URL。参见[链接与 HTML 安全](url-sanitization.md)。

<span id="split-rendering"></span>

## 分段渲染

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownDocuments>
  <AIMarkdown documentId="answer-1" content={before} />
  <AIMarkdown documentId="answer-1" content={after} />
</AIMarkdownDocuments>
```

**Vue**

```vue
<AIMarkdownDocuments>
  <AIMarkdown document-id="answer-1" :content="before" />
  <AIMarkdown document-id="answer-1" :content="after" />
</AIMarkdownDocuments>
```

<!-- /framework-tabs -->

`documentId` 相同的分段共享脚注和链接定义。参见[分段渲染](documents-and-references.md)。

<span id="performance"></span>

## 性能

这两个选项应保持开启，只在排查问题时关闭：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} incrementalParse={false} />
```

**Vue**

```vue
<AIMarkdown :content="content" :incremental-parse="false" />
```

<!-- /framework-tabs -->

关闭 `blockMemo` 会同时关闭增量解析和共享引用。参见[性能](rendering-and-performance.md)。

<span id="shared-configuration"></span>
<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>
<span id="单独配置或共用一套配置"></span>
<span id="保持配置引用稳定"></span>

## 共享配置

选项只定义一次，再展开到每个组件。下面的示例设置字号、让 `==` 原样显示，并在链接后添加箭头：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { definePipeline, defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  a: ({ node, children, ...props }) => <a {...props}>{children} →</a>,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
};

export function Answer({ text }: { text: string }) {
  return <AIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

**Vue**

```ts
// answer-config.ts
import { defineComponent, h } from 'vue';
import { definePipeline, defineTheme } from '@ai-markdown/vue';
import { defaultEnginePlugins, highlight } from '@ai-markdown/vue/plugins';

const AnswerLink = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h('a', attrs, [slots.default?.(), ' →']);
  },
});

export const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents: { a: AnswerLink },
  }),
};
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { ANSWER_CONFIG } from './answer-config';

defineProps<{ text: string }>();
</script>

<template>
  <AIMarkdown v-bind="ANSWER_CONFIG" :content="text" />
</template>
```

**React + Mantine**

```tsx
import { definePipeline, defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  a: ({ node, children, ...props }) => <a {...props}>{children} →</a>,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  // Options that only the Mantine component has.
  ...defineMantineBehaviors({ codeBlock: { defaultExpanded: false } }),
};

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

<!-- /framework-tabs -->

- `defineTheme`、`definePipeline`、`defineBehaviors` 和 `defineMantineBehaviors` 检查选项名称并冻结对象，不会影响全局。
- 后面的 prop 会替换整个值。要在 `customComponents` 中追加组件，请把共享的映射表展开到新的映射表中。
- 对象要在[渲染之外](rendering-and-performance.md#keep-options-stable)定义。
