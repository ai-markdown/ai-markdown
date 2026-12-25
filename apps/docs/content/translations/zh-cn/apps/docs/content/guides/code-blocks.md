# 代码块

为围栏代码加上高亮、复制和折叠。不做任何设置时，代码块是可以选中的纯文本。

<span id="highlight-and-copy-code"></span>
<span id="code-blocks"></span>
<span id="code-in-react"></span>
<span id="code-in-vue"></span>
<span id="shared-code-highlighting"></span>
<span id="code-highlight-adapter"></span>
<span id="code-block-rendering"></span>
<span id="代码块"></span>
<span id="react-代码"></span>
<span id="vue-代码"></span>
<span id="共享的代码高亮"></span>
<span id="代码块渲染"></span>
<span id="代码高亮适配器"></span>

## 高亮并复制代码

高亮需要你自己安装一个高亮器。下面用 highlight.js。

<!-- framework-tabs -->

**React**

```bash
pnpm add highlight.js @ai-markdown/styles
```

````tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code/plain';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const components = { pre: createMarkdownCodeBlock({ highlighter }) };
const content = '```js\nconst answer = 42;\n```';

export function CodeAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

**Vue**

```bash
pnpm add highlight.js @ai-markdown/styles
```

组件要在单独的模块里创建。`<script setup>` 会为每个实例运行一次，在里面创建就会每次得到一个新组件。

```ts
// markdown-code.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code/plain';
import hljs from 'highlight.js/lib/common';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: AppCodeBlock };
const content = '```js\nconst answer = 42;\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

**React + Mantine**

[快速开始](quick-start.md?framework=mantine)已经包含高亮，不用再装别的。渲染器使用 `CodeHighlightAdapterProvider` 里的高亮器。

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);
const content = '```js\nconst answer = 42;\n```';

export function CodeAnswer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

<!-- /framework-tabs -->

代码块左上角显示 `js`，`const` 的颜色与其他文字不同。点复制按钮会复制源码。

`github.css` 是浅色主题。页面支持深色模式时，还要加载一个深色的 highlight.js 主题。

<span id="options"></span>
<span id="defaults-and-shared-options"></span>
<span id="默认值与共用配置"></span>

## 选项

在渲染函数或 setup 之外创建一次组件，并把选项传给它。Mantine 通过 `codeBlock` 属性接收同样的选项。

<!-- framework-tabs -->

**React**

```tsx
const components = { pre: createMarkdownCodeBlock({ highlighter, defaultExpanded: false, formatJson: true }) };
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter, defaultExpanded: false, formatJson: true });
```

**React + Mantine**

```tsx
const codeBlock = { defaultExpanded: false, formatJson: false };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

| 选项                        | React 与 Vue | Mantine | 作用                                   |
| --------------------------- | ------------ | ------- | -------------------------------------- |
| `defaultExpanded`           | `true`       | `true`  | 代码块一开始是否展开                   |
| `autoDetectUnknownLanguage` | `true`       | `true`  | 为没写语言的代码块判断语言并高亮       |
| `formatJson`                | `false`      | `true`  | 为完整的 JSON 代码块排好缩进           |
| `expandNestedJson`          | `false`      | `true`  | 把存放在字符串里的 JSON 也展开         |
| `highlightIntervalMs`       | `50`         | `50`    | 代码增长时，两次显示更新的最短间隔     |
| `labels`                    | 英文         | 英文    | 按钮文字，见[下文](#translate-buttons) |

要在整个应用里共用选项，请放进 `AIMarkdownBehaviorsProvider` 的 `codeBlock` 分组。直接设在组件上的选项优先于分组。在 Mantine 中，`codeBlock` prop 会替换整个分组。

<span id="choose-a-highlighter"></span>

## 选择高亮器

| 高亮器       | 适合的情况                           | 颜色来自                  |
| ------------ | ------------------------------------ | ------------------------- |
| highlight.js | 希望设置最少                         | highlight.js 的主题样式表 |
| Shiki        | 已经在用 Shiki，或想用编辑器主题     | 加载到 Shiki 里的主题     |
| Pierre       | 较长的代码边生成边显示，希望同步高亮 | 你传入的浅色和深色主题    |
| 不用         | 纯文本就够了                         | 你自己的样式              |

React 或 Vue 不需要高亮时，直接注册同一路径下现成的 `MarkdownCodeBlock`，工具栏照常可用。

更换高亮器时，只需要更换 `highlighter` 对象。在 React 和 Vue 中，把它传给 `createMarkdownCodeBlock`。在 Mantine 中，把它传给 `codeBlock.highlighter`，它会取代 Provider 里的高亮器。示例从 React 包导入，Vue 的同名导出在 `@ai-markdown/vue/components/code/plain`。

返回 HTML 的高亮器必须像 highlight.js 那样先转义源码。不要把 Markdown 原文当作 HTML 返回。

<span id="使用-shiki"></span>

### Shiki

```ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/react/components/code/plain';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.Shiki,
  supports: (language) => shiki.getLoadedLanguages().includes(language),
  highlight: ({ code, language, colorScheme }) => ({
    tokens: shiki
      .codeToTokens(code, {
        lang: language as 'tsx' | 'typescript' | 'vue',
        theme: colorScheme === 'dark' ? 'github-dark-high-contrast' : 'github-light-high-contrast',
      })
      .tokens.flatMap((line, index) => [
        ...(index ? [{ text: '\n' }] : []),
        ...line.map(({ content, color, fontStyle }) => ({ text: content, color, fontStyle })),
      ]),
  }),
};
```

请加载你预计会用到的语言，其他语言显示为纯文本。

Mantine 也有自己的 Shiki 适配器，可以放在 Provider 里。使用它时，要告诉渲染器语言名称是交给 Shiki 的：

```tsx
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';

const CODE_BLOCK = {
  languageFormat: MantineLanguageFormat.Shiki,
};

<MantineAIMarkdown content={markdown} codeBlock={CODE_BLOCK} />;
```

<span id="pierre-highlights"></span>

### Pierre

Pierre 可以在长代码生成的同时高亮，并且只处理新增的部分。

```bash
pnpm add @pierre/highlights
```

```ts
import { createPierreHighlightAdapter } from '@ai-markdown/react/components/code/plain';

// Keep this instance stable and share it across code blocks.
const highlighter = createPierreHighlightAdapter({
  load: async () => {
    const [runtime, light, dark] = await Promise.all([
      import('@pierre/highlights'),
      import('@pierre/highlights/themes/github-light-high-contrast'),
      import('@pierre/highlights/themes/github-dark-high-contrast'),
    ]);
    return { ...runtime, themes: { light: light.default, dark: dark.default } };
  },
});
```

它在浏览器中加载，所以服务端输出纯代码。回答结束时要把 `streaming` 设为 `false`，它才能释放内存。一条回答里有很多代码块时，设置 `incremental: false` 可以少用内存。

<span id="language-names"></span>
<span id="highlighter-language-names"></span>
<span id="高亮器语言名称"></span>

### 语言名称

不同高亮器对同一种语言的叫法不同。`languageFormat` 会把围栏上写的或检测出的名称，转换成高亮器认识的名称：`objc` 对 highlight.js 是 `objectivec`，对 Shiki 是 `objective-c`。工具栏仍显示原来的写法。

| 高亮器       | `languageFormat`                         |
| ------------ | ---------------------------------------- |
| highlight.js | `CodeLanguageFormat.HighlightJs`，默认值 |
| Shiki        | `CodeLanguageFormat.Shiki`               |
| Pierre       | 由它的适配器设置                         |
| 其他高亮器   | 一个函数，接收名称并返回你的名称         |

要接入别的高亮器，请看[高亮器接口约定](component-toolkit.md#preparation-and-lifecycle)。

## JSON

完整的 JSON 代码块可以排好缩进再显示，数字保持原样，复制按钮仍复制原文。Mantine 默认开启，React 和 Vue 需要设置 `formatJson: true`。

`expandNestedJson` 还会展开存放在字符串里的对象或数组。如果读者需要看出它原本是字符串，请关闭这个选项。

<span id="while-code-is-still-arriving"></span>
<span id="copying-and-language-detection"></span>
<span id="language-auto-detection"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>
<span id="复制与语言检测"></span>
<span id="语言自动检测"></span>
<span id="流式代码源码展示与异步任务"></span>

## 代码还在生成时

- **复制**　始终复制最新的源码，即使画面稍微落后。
- **高亮**　最多每 50 毫秒更新一次。回答结束或代码被改写时立即更新。
- **没写语言的代码块**　检测器有把握时才显示语言。文字 300 毫秒没有变化，就按完整代码判断。依据不足时保持纯文本。
- **被改写的代码**　重新开始：“已复制”提示会消失，语言也会重新判断。

回答结束时，请把 `streaming` 设为 `false`。围栏上写明的语言始终优先于检测结果，所以最好[让模型写上语言](verification.md#language-detection)。

<span id="show-a-language-with-your-own-component"></span>
<span id="extend-a-code-language"></span>
<span id="replace-pre-or-restore-it"></span>
<span id="扩展代码语言"></span>
<span id="替换-pre-与恢复默认"></span>

## 用自己的组件显示某种语言

可以为一种围栏语言提供自己的预览。下面处理 `status` 围栏：

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };
```

**Vue**

```ts
import { defineComponent, h } from 'vue';
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

const StatusPreview = defineComponent({
  props: { code: { type: String, required: true }, active: Boolean },
  setup: (props) => () => h('output', { hidden: !props.active }, props.code),
});
export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { status: StatusPreview } });
```

**React + Mantine**

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

<MantineAIMarkdown content={content} customComponents={components} />;
```

<!-- /framework-tabs -->

你的组件显示在同一个工具栏下，读者可以切换回源码。它会收到 `code`、`language`、`streaming`、`colorScheme`、`active` 和 `resetKey`。`active` 变为 false 或 `resetKey` 变化时，请停止计时器和请求。

只有写在围栏上的语言才会使用你的组件，检测出的语言不会。

要显示图表，请使用现成的[图表渲染器](diagrams.md)。

如果改为注册自己的 `pre` 组件，它会取代整个代码块，见[自定义组件](custom-components.md#build-your-own-code-block)。

<span id="use-only-mantines-code-block"></span>
<span id="use-only-the-code-block"></span>
<span id="只使用代码块"></span>

## 只使用 Mantine 的代码块

想在 `AIMarkdown` 外保留自己的排版，只用 Mantine 的代码块时，请自行注册：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react-mantine/components/code/independent';

const components = { pre: createMarkdownCodeBlock({ mermaidEngine: false }) };

<AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
```

外层仍要保留两个 Mantine Provider，并自行传入 `colorScheme`，因为 `AIMarkdown` 不会从 Mantine 读取它。

<span id="translate-the-buttons"></span>
<span id="translate-buttons"></span>

## 翻译按钮

只传需要改的文字，其余保持英文。

<!-- framework-tabs -->

**React**

```tsx
const components = {
  pre: createMarkdownCodeBlock({ labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' } }),
};
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({
  labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' },
});
```

**React + Mantine**

```tsx
const codeBlock = { labels: { copy: '复制代码', copied: '已复制', copyTooltip: '复制', copiedTooltip: '已复制' } };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

页面打开期间可能切换语言时，请传函数而不是对象，见[界面文字](interface-text.md)。

<span id="fix-common-problems"></span>

## 常见问题

| 看到的现象                      | 检查什么                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 没有工具栏                      | 组件是否注册在 `pre` 下。只导入样式表不会出现按钮                                                              |
| 按钮没有样式                    | React 与 Vue 是否导入了 `@ai-markdown/styles/components/code.css`                                              |
| 没有颜色                        | 是否设置了高亮器、它是否支持这种语言、主题是否已加载                                                           |
| 每次更新后代码块又恢复初始状态  | 组件是否只创建一次，并且在渲染函数和 `<script setup>` 之外                                                     |
| 构建时找不到 `mermaid`          | 改从 `components/code/plain` 导入。Mantine 见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out) |
| 自定义的 `code` 组件对围栏无效  | 围栏代码由 `pre` 处理，`code` 组件只作用于行内代码                                                             |
| 原始 HTML 的 `<pre>` 没有工具栏 | 只有普通围栏代码块会增强。含有其他标记的 `<pre>` 保持原样                                                      |
