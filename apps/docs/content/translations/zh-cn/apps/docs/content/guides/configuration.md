# 配置

所有选项都是 Markdown 组件的 props。本页说明该用哪一个、怎样让多条回答共用一套配置，以及哪些功能默认已经开启。如果页面上还没有显示出内容，请先看[快速开始](quick-start.md)。

<span id="choose-what-to-change"></span>
<span id="按需求选择配置"></span>
<span id="option-overview"></span>

## 选项概览

| 目标                          | 选项                                                              | 指南                                                                  |
| ----------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| 边接收边显示文字              | `content` 传入到目前为止的全文，加上 `streaming`                  | [输入、停止与完成](streaming-input.md)                                |
| 让文字匀速出现                | 平滑组件或 Hook                                                   | [平滑输出](smooth-streaming.md)                                       |
| 替换链接、代码块等元素        | `customComponents`，Vue 还可以用具名插槽                          | [自定义组件](custom-components.md)                                    |
| 把消息的数据交给这些组件      | `metadata`                                                        | [消息数据](metadata-context.md)                                       |
| 调整字体、字号、间距或颜色    | `fontSize`、`colorScheme`、`variant` 和 CSS 变量，或 Mantine 主题 | [主题与样式](custom-typography.md)                                    |
| 关闭公式                      | `math`                                                            | [公式](markdown-features.md#math-and-incomplete-input)                |
| 选择可选语法，例如 `==标记==` | `enginePlugins`                                                   | [Markdown 语法与公式](markdown-features.md#selectable-engine-plugins) |
| 在解析前改写文本              | `contentPreprocessors`                                            | [解析前改写文本](content-preprocessors.md)                            |
| 决定允许哪些链接和 HTML       | `sanitizeSchema` 和 `urlTransform`                                | [链接与 HTML 安全](url-sanitization.md)                               |
| 让多个分段共享脚注和链接      | `documentId`，放在 `AIMarkdownDocuments` 中                       | [多段回答](documents-and-references.md)                               |

<span id="compare-three-requests-on-one-answer"></span>
<span id="用同一条回答对照三种需求"></span>
<span id="choose-the-right-option"></span>

## 选择合适的选项

听起来相近的需求，用到的选项可能不同。以这段原文为例：

```markdown
Read ==this== in [the guide](/guide).
```

| 需求           | 设置什么                              | 有什么变化                                         |
| -------------- | ------------------------------------- | -------------------------------------------------- |
| 在链接后加箭头 | `a` 的组件                            | `the guide` 变为 `the guide →`，地址和标记文字不变 |
| 原样显示 `==`  | 从 `enginePlugins` 中去掉 `highlight` | `<mark>this</mark>` 变为文字 `==this==`，链接不变  |
| 放大文字       | `fontSize`                            | 整条回答的字号改变，元素不变                       |

文字或结构不对，检查语法和解析前的改写。元素没错但行为要变，替换这个元素。只有外观不对，修改样式。

<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>
<span id="单独配置或共用一套配置"></span>
<span id="保持配置引用稳定"></span>
<span id="shared-configuration"></span>

## 共享配置

只配置一条回答时，直接传入选项。多处使用同一套配置时，在模块中定义一次。下面的示例同时完成上面三项修改：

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

`defineTheme`、`definePipeline` 和 `defineBehaviors` 让 TypeScript 能报告不存在的选项，并冻结对象。它们不会影响其他回答，也不会补上默认值。

写在共用配置之后的选项优先，而且会替换整个值。例如再传一个 `customComponents`，共用的链接组件就没有了，除非把共用的映射表展开到新的里面。

像示例这样在渲染之外定义配置，原因见[性能](rendering-and-performance.md#keep-options-stable)。

<span id="know-what-is-enabled"></span>
<span id="check-the-scope-before-overriding"></span>
<span id="了解默认启用的能力"></span>
<span id="覆盖默认值前先确认作用范围"></span>
<span id="defaults"></span>

## 默认设置

| 功能                                                           | 默认                                           | 怎样修改                                               |
| -------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------ |
| 表格、任务列表、脚注、Emoji、换行，以及中日韩文字旁的强调      | 开启                                           | 始终开启                                               |
| 原始 HTML                                                      | 清洗后允许                                     | `sanitizeSchema`                                       |
| 公式                                                           | 开启，KaTeX 样式表需要自己导入                 | React 用 `math={false}`，Vue 用 `:math="false"`        |
| 五个[可选插件](markdown-features.md#selectable-engine-plugins) | 全部开启                                       | 在 `enginePlugins` 中列出需要的。空列表只关闭这五个    |
| 复用已完成的内容                                               | 开启                                           | [请保持开启](rendering-and-performance.md#append-only) |
| `streaming`                                                    | `false`                                        | 文字还在到达时设为 true                                |
| 光标                                                           | 关闭                                           | [`streamingCursor`](streaming-cursor.md)               |
| 代码着色、图表、表格和图片按钮                                 | React 和 Vue 关闭，Mantine 开启代码着色和图表  | [可选组件](optional-components.md)                     |
| 配色                                                           | React 和 Vue 为 `light`，Mantine 跟随 Provider | `colorScheme`                                          |

插件列表中的 `highlight` 指 `==标记文字==`，不是代码着色。`enginePlugins` 只接受库自带的插件，不接受其他 remark 或 rehype 插件。

<span id="look-up-exact-options"></span>
<span id="full-reference"></span>
<span id="查询具体选项"></span>

## 完整参考

类型、默认值和优先级见 [React](api/react-props.md)、[Vue](../reference/vue.md#component-props) 和 [Mantine](../reference/react-mantine.md#configuration) 参考。结果与预期不符时，请看[常见问题](troubleshooting.md)。
