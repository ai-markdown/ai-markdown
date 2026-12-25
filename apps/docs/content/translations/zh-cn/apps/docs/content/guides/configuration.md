# 配置渲染

先按 [React](quick-start.md?framework=react)、[Vue](quick-start.md?framework=vue) 或 [Mantine](quick-start.md?framework=mantine) 快速开始完成首次渲染，再选择需要调整的部分。React 和 Vue 共享解析选项，组件与样式 API 则有所不同。

<span id="choose-what-to-change"></span>

## 按需求选择配置

| 你想做什么             | 使用什么配置                                                                             | 对应指南                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 展示持续返回的文本     | 更新累积的 `content`，用生成端状态驱动 `streaming`                                       | [流式输入](streaming-input.md)                                                                                             |
| 平滑展示突发到达的文本 | 使用对应框架的平滑组件、Hook 或组合式函数                                                | [React](smooth-streaming.md) · [Vue](vue-streaming.md)                                                                     |
| 渲染数学和化学公式     | `math`（默认开启）                                                                       | [渐进排版](markdown-features.md#math-and-incomplete-input)                                                                 |
| 选择可选的语法转换     | `enginePlugins`                                                                          | [Markdown 功能](markdown-features.md#selectable-engine-plugins)                                                            |
| 解析前整理源文本       | `contentPreprocessors`                                                                   | [内容预处理](content-preprocessors.md)                                                                                     |
| 替换链接、代码块等元素 | React 的 `customComponents`；Vue 的 `customComponents` 或具名插槽                        | [React](custom-components.md) · [Vue](vue-customization.md)                                                                |
| 调整字体、间距和颜色   | React 与 Vue 排版及 CSS 变量；Mantine 用主题调整字体和颜色，用 `fontSize` 调整字号和间距 | [React](custom-typography.md) · [Vue](vue-customization.md) · [Mantine](../../../../packages/styles/README.md#mantine-css) |
| 控制允许的 HTML 与 URL | `sanitizeSchema` 和 `urlTransform`                                                       | [链接与 HTML 安全](url-sanitization.md)                                                                                    |
| 在文档各区块间共享引用 | `AIMarkdownDocuments` 与明确的文档 id                                                    | [多段回答与共享引用](documents-and-references.md)                                                                          |

<span id="compare-three-requests-on-one-answer"></span>

## 用同一条回答对照三种需求

说法相近的需求可能要改不同的地方。以这段原文为例：

```markdown
Read ==this== in [the guide](/guide).
```

| 需求           | 设置什么                            | 输出有何变化                                          |
| -------------- | ----------------------------------- | ----------------------------------------------------- |
| 在链接后加箭头 | `a` 的组件或插槽                    | `the guide` 变为 `the guide →`，`href` 和标记文本不变 |
| 原样显示 `==`  | 从 `enginePlugins` 去掉 `highlight` | `<mark>this</mark>` 变为普通文本 `==this==`，链接不变 |
| 放大文字       | `fontSize`                          | 外层容器的字号改变，里面的元素和文字不变              |

文字或结构不对，检查语法和预处理。元素正确但行为要改，替换这个元素。只有外观不对，修改 CSS。样式文件的各个入口见 [Styles](../../../../packages/styles/README.md)。

<span id="configure-one-answer-or-share-a-setup"></span>

## 单独配置或共用一套配置

每个渲染器只读取自己的 props。只配置一条回答时，直接传入选项。多处使用同一套配置时，在模块中定义一次再展开。`defineTheme`、`definePipeline` 和 `defineBehaviors` 会检查选项名称并冻结对象，不会补默认值，也不会全局生效。

下面的示例同时应用表中的三项修改。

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

写在共用配置之后的 prop 会覆盖当前渲染器的同名选项。覆盖以整个值为单位，不会合并。例如再次传入 `customComponents` 时，需要先展开共用的映射，否则共用的链接组件会丢失。Mantine 可以使用同样的 React 配置片段，自己的选项则用 `defineMantineBehaviors` 定义。

<span id="know-what-is-enabled"></span>

## 了解默认启用的能力

GFM、数学处理、Emoji、源文本换行、中日韩（CJK）分隔符解析和受控的原始 HTML 处理属于基础解析流程。五个内置的可选插件默认全部启用。传入 `enginePlugins` 会替换这组可选插件；空数组不会关闭基础流程或安全清洗。

`highlight` 插件表示 `==marked text==`，不负责代码语法高亮。如需代码高亮和 Mermaid，可使用 [React 或 Vue 富代码组件](rich-components.md)、[Mantine](mantine-code-blocks.md) 或自定义渲染器。三者的区别见[对照标记、代码和公式](markdown-features.md#marks-code-and-formulas-side-by-side)。

<span id="keep-configuration-stable"></span>

## 保持配置引用稳定

不依赖状态的插件数组、预处理器和策略对象可以定义在渲染函数之外。如果配置取决于应用设置，在设置发生变化前保持引用稳定。Vue 组合式函数应接收实时 getter，以便读取后续更新。

插件目录只接受内置对象，不能通过 `enginePlugins` 传入任意 remark/rehype 插件。应用扩展请使用文档中说明的内容预处理和自定义渲染入口。

<span id="check-the-scope-before-overriding"></span>

## 覆盖默认值前，先确认作用范围

`streaming` 描述生成端状态，不是增量解析开关。React 和 Vue 的流式光标都需要显式启用。

URL 转换在安全清洗之后执行。自定义组件自行创建的 URL 或 HTML 也需要遵守应用的输出策略。修改这两个阶段前，请阅读[链接与 HTML 安全](url-sanitization.md)。

<span id="look-up-exact-options"></span>

## 查询具体选项

类型、默认值与优先级见 [React props](api/react-props.md)、[Vue 组件 props](../reference/vue.md#component-props)或 [Mantine 配置](../reference/react-mantine.md#configuration)。如果结果不符合预期，先从[常见问题排查](troubleshooting.md)定位。
