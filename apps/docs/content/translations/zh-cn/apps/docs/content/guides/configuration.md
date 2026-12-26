# 配置

所有选项都是 Markdown 组件的 props，只有 `content` 是必填项。

- **Vue 模板**中用短横线连接单词，例如 `font-size`。把 [`Typography` 和 `ExtraStyles`](../reference/vue.md#typography-and-theme-components) 放在对象里用 `v-bind` 传入，保留首字母大写。
- **Mantine** 接受全部 React props，并增加 `codeBlock`。
- **可选 prop** 可以省略或传 `undefined`。TypeScript 中只有 `urlTransform` 还接受 `null`。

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

先按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)配置 Mantine 的 Provider 和样式。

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
<span id="内容与流式状态"></span>
<span id="解析"></span>
<span id="组件与数据"></span>
<span id="样式"></span>
<span id="安全"></span>
<span id="分段渲染"></span>
<span id="性能"></span>
<span id="content-and-streaming"></span>
<span id="parsing"></span>
<span id="components-and-data"></span>
<span id="styling"></span>
<span id="safety"></span>
<span id="split-rendering"></span>
<span id="performance"></span>

## 选项概览

下表列出 React 和 Vue 的默认值。[Mantine](../reference/react-mantine.md#configuration) 自带 `Typography`、`ExtraStyles` 和 `pre` 组件，配色跟随 `MantineProvider`。

| 选项                                                              | 默认值      | 说明                                                            |
| ----------------------------------------------------------------- | ----------- | --------------------------------------------------------------- |
| [`content`](streaming-input.md)                                   | 必填        | 目前收到的全文                                                  |
| [`streaming`](streaming-input.md)                                 | `false`     | 内容是否仍在到达。完成、出错和停止时设为 `false`                |
| [`streamingCursor`](streaming-cursor.md)                          | 无          | 流式输出时显示在末尾的组件                                      |
| [`math`](markdown-features.md#math)                               | `true`      | 数学公式，显示时需要 KaTeX 样式表                               |
| [`enginePlugins`](markdown-features.md#selectable-engine-plugins) | 全部五个    | 可选的语法与排版插件，传入的列表会替换默认列表                  |
| [`contentPreprocessors`](content-preprocessors.md)                | 无          | 解析前改写文本的函数                                            |
| [`customComponents`](custom-components.md)                        | 无          | 替换元素的组件                                                  |
| [`metadata`](metadata-context.md)                                 | 无          | 交给自定义组件的数据                                            |
| [`fontSize`](custom-typography.md)                                | `0.9375rem` | 基准字号，标题和间距随之缩放                                    |
| [`variant`](custom-typography.md#style-variants)                  | `default`   | 样式变体的名称                                                  |
| [`colorScheme`](custom-typography.md#dark-mode)                   | `light`     | `light`、`dark` 或自定义名称。React 和 Vue 不会自动跟随系统配色 |
| [`Typography`](custom-typography.md#custom-typography-component)  | 内置组件    | 内容外层的排版组件                                              |
| [`ExtraStyles`](custom-typography.md#extra-styles-component)      | 无          | `Typography` 内的附加元素                                       |
| [`sanitizeSchema`](url-sanitization.md#extend-the-html-allowlist) | 内置规则    | 允许的 HTML 和协议                                              |
| [`urlTransform`](url-sanitization.md#urltransform)                | 内置函数    | 检查或改写每个 URL                                              |
| [`documentId`](documents-and-references.md)                       | 自动生成    | 同一文档的各分段使用相同的 ID                                   |
| [`documentIndex`](documents-and-references.md)                    | 页面顺序    | 分段的位置                                                      |
| [`preserveOrphanReferences`](documents-and-references.md)         | `true`      | 保留尚未被引用的脚注。文档容器的设置优先                        |
| [`accessibilityLabels`](interface-text.md#accessible-names)       | 英文        | 脚注和任务复选框的无障碍名称                                    |
| [`blockMemo`](rendering-and-performance.md)                       | `true`      | 复用已完成的块。关闭后，增量解析和共享引用也会关闭              |
| [`incrementalParse`](rendering-and-performance.md)                | `true`      | 只解析新增的末尾                                                |

- 各框架的 props 见 [React](api/react-props.md)、[Vue](../reference/vue.md#component-props) 和 [Mantine](../reference/react-mantine.md#configuration) 参考。
- 在 React 和 Vue 中，代码高亮、图表以及表格和图片的按钮属于[可选组件](optional-components.md)。Mantine 自带代码高亮和图表，用 [`codeBlock`](code-blocks.md?framework=mantine#options) 设置。

<span id="shared-configuration"></span>
<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>
<span id="单独配置或共用一套配置"></span>
<span id="保持配置引用稳定"></span>

## 共享配置

选项只定义一次，再展开到每个组件。下面的示例设置字号、关闭公式、让 `==` 原样显示，并延迟加载图片：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, {
  defineBehaviors,
  definePipeline,
  defineTheme,
  type AIMarkdownCustomComponents,
} from '@ai-markdown/react';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  img: ({ node, alt = '', ...props }) => <img {...props} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  ...defineBehaviors({ math: false }),
};

export function Answer({ text }: { text: string }) {
  return <AIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

**Vue**

```ts
// answer-config.ts
import { defineComponent, h } from 'vue';
import { defineBehaviors, definePipeline, defineTheme } from '@ai-markdown/vue';
import { defaultEnginePlugins, highlight } from '@ai-markdown/vue/plugins';

const LazyImage = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    return () => h('img', { ...attrs, loading: 'lazy' });
  },
});

export const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents: { img: LazyImage },
  }),
  ...defineBehaviors({ math: false }),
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

先按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)配置 Mantine 的 Provider 和样式。

```tsx
import { definePipeline, defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  img: ({ node, alt = '', ...props }) => <img {...props} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  // Replaces `defineBehaviors` and adds `codeBlock`.
  ...defineMantineBehaviors({ math: false, codeBlock: { defaultExpanded: false } }),
};

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

<!-- /framework-tabs -->

| 函数                     | 选项                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `defineTheme`            | `fontSize`、`variant`、`colorScheme`、`Typography`、`ExtraStyles`                                                    |
| `definePipeline`         | `contentPreprocessors`、`enginePlugins`、`customComponents`、`sanitizeSchema`、`urlTransform`、`accessibilityLabels` |
| `defineBehaviors`        | `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences`                                                  |
| `defineMantineBehaviors` | 与 `defineBehaviors` 相同，并增加 `codeBlock`                                                                        |

- 直接传入对象字面量时，TypeScript 会检查多余的字段。运行时这些函数只冻结对象的第一层，不会注册全局配置。
- `metadata`、`documentId` 等其他选项直接传给每个组件。
- 后面的 prop 会替换整个值。要在 `customComponents` 中追加组件，请把共享的映射表展开到新的映射表中。
- 在 Mantine 中，省略 [`codeBlock`](../reference/react-mantine.md#codeblock-options) 会继承外层 Provider 的分组。传 `codeBlock={{}}` 可使用内置默认值。
- 对象要在[渲染之外](rendering-and-performance.md#keep-options-stable)定义。
