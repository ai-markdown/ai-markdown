# 代码块

`createMarkdownCodeBlock` 为代码块添加高亮、复制按钮和折叠功能。不使用它时，代码是普通文字。Mantine 已经内置。

- **任选高亮器**：highlight.js、Shiki、Pierre 或自定义。
- **语言检测**：为没有标注语言的代码块补上语言。
- **JSON 格式化**：为完整的 JSON 添加缩进。
- **复制源码**：格式化和高亮不会改变复制的内容。

<span id="highlighting-and-copying"></span>
<span id="code-in-react"></span>
<span id="code-in-vue"></span>
<span id="shared-code-highlighting"></span>
<span id="code-highlight-adapter"></span>
<span id="code-block-rendering"></span>
<span id="code-blocks"></span>
<span id="react-代码"></span>
<span id="vue-代码"></span>
<span id="共享的代码高亮"></span>
<span id="代码块渲染"></span>
<span id="代码高亮适配器"></span>
<span id="代码块"></span>

## 代码高亮与复制

安装高亮器，并把组件注册到 `pre`。以下示例使用 highlight.js。

如果已经安装了 `@ai-markdown/styles`，可从命令中省略它。使用旧版适配器时，请单独[补装同版本的样式包](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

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

组件要在单独的模块里创建。`<script setup>` 会为每个实例运行一次，在其中创建，每个实例都会得到一个新组件。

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

[快速开始](quick-start.md?framework=mantine)已经包含高亮，不需要另外安装。渲染器使用 `CodeHighlightAdapterProvider` 中的高亮器。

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

- `highlight.js/lib/common` 包含常用语言。需要全部语言时，导入 `highlight.js`。
- `github.css` 是浅色主题。深色模式的设置见[浅色与深色主题](#light-and-dark-themes)。

<span id="light-and-dark-themes"></span>

### 浅色与深色主题

highlight.js 的所有主题使用相同的选择器，同一时间只能启用一个。

页面始终跟随系统设置时，在 CSS 文件中限定深色主题的条件：

```css
@import 'highlight.js/styles/github.css';
@import 'highlight.js/styles/github-dark.css' (prefers-color-scheme: dark);
```

用户可以切换配色时，去掉 `github.css` 的导入，把两个主题作为文本导入，只输出正在使用的一个。`?inline` 是 Vite 的功能。React 和 Vue 标签沿用上面示例中的组件：

<!-- framework-tabs -->

**React**

```ts
// use-color-scheme.ts
import { useSyncExternalStore } from 'react';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function subscribe(notify: () => void) {
  const query = media();
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

// The server renders the light scheme.
export function useColorScheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => (media().matches ? 'dark' : 'light'),
    () => 'light'
  );
}
```

```tsx
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import { useColorScheme } from './use-color-scheme';

export function Chat({ messages }: { messages: { id: string; text: string }[] }) {
  const colorScheme = useColorScheme();
  return (
    <>
      <style>{colorScheme === 'dark' ? dark : light}</style>
      {messages.map(({ id, text }) => (
        <AIMarkdown key={id} content={text} colorScheme={colorScheme} customComponents={components} />
      ))}
    </>
  );
}
```

**Vue**

```ts
// use-color-scheme.ts
import { onMounted, onUnmounted, ref } from 'vue';

// The server renders the light scheme.
export function useColorScheme() {
  const colorScheme = ref<'light' | 'dark'>('light');
  let query: MediaQueryList | undefined;
  const update = () => {
    colorScheme.value = query?.matches ? 'dark' : 'light';
  };
  onMounted(() => {
    query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', update);
    update();
  });
  onUnmounted(() => query?.removeEventListener('change', update));
  return colorScheme;
}
```

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import { useColorScheme } from './use-color-scheme';
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ messages: { id: string; text: string }[] }>();
const colorScheme = useColorScheme();
const components = { pre: AppCodeBlock };
</script>

<template>
  <component is="style">{{ colorScheme === 'dark' ? dark : light }}</component>
  <AIMarkdown
    v-for="message in messages"
    :key="message.id"
    :content="message.text"
    :color-scheme="colorScheme"
    :custom-components="components"
  />
</template>
```

**React + Mantine**

```tsx
import type { ReactNode } from 'react';
import { MantineProvider, useComputedColorScheme } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js/lib/common';
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);

function CodeTheme() {
  const colorScheme = useComputedColorScheme('light');
  return <style>{colorScheme === 'dark' ? dark : light}</style>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MantineProvider defaultColorScheme="auto">
      <CodeTheme />
      <CodeHighlightAdapterProvider adapter={adapter}>{children}</CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

把 Markdown 组件放在 `Providers` 中。代码颜色随 Mantine 的配色切换。

<!-- /framework-tabs -->

- 主题样式每个页面只输出一次，不要每条消息都输出。
- 在 React 和 Vue 中，两种做法都要传入当前的 `colorScheme`，它决定代码块的背景。
- `useColorScheme` 跟随系统设置。页面有自己的切换开关时，请改用开关的值。
- [Shiki](#shiki) 和 [Pierre](#pierre) 跟随 `colorScheme`，不需要主题样式表。

<span id="options"></span>
<span id="defaults-and-shared-options"></span>
<span id="默认值与共用配置"></span>

## 选项

创建组件时传入选项。Mantine 通过 `codeBlock` prop 传入：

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

| 选项                        | 默认值  | Mantine       | 说明                              |
| --------------------------- | ------- | ------------- | --------------------------------- |
| `highlighter`               | 无      | 来自 Provider | 代码使用的[高亮器](#highlighters) |
| `defaultExpanded`           | `true`  | `true`        | 默认展开                          |
| `autoDetectUnknownLanguage` | `true`  | `true`        | 检测未标注的语言                  |
| `formatJson`                | `false` | `true`        | 为完整的 JSON 添加缩进            |
| `expandNestedJson`          | `false` | `true`        | 同时展开字符串中的 JSON           |
| `highlightIntervalMs`       | `50`    | `50`          | 流式追加代码时的高亮间隔（毫秒）  |
| `labels`                    | 英文    | 英文          | [按钮文字](#button-labels)        |

`defaultExpanded: false` 作用于每个代码块，与长度无关：

- **高度**：折叠后的代码在 Mantine 中最高 320 px，在 React 和 Vue 中最高为基础字号的 20 倍，并且可以滚动。
- **较短的代码**：仍然有展开按钮。Mantine 还会在代码末尾显示渐隐效果。

要在整个应用中共用选项，设置 `AIMarkdownBehaviorsProvider` 的 `codeBlock` 分组。组件上的选项优先。在 Mantine 中，`codeBlock` prop 会替换整个分组。

<span id="highlighters"></span>

## 高亮器

更换 `highlighter` 对象即可更换高亮器。在 Mantine 中通过 `codeBlock.highlighter` 传入。

| 高亮器       | 适用场景         | 颜色来源             |
| ------------ | ---------------- | -------------------- |
| highlight.js | 简单的配置       | 主题样式表           |
| Shiki        | 编辑器主题       | 加载的主题           |
| Pierre       | 流式输出的长代码 | 传入的浅色和深色主题 |

只需要工具栏而不需要颜色时，注册同一路径下现成的 `MarkdownCodeBlock`。

<span id="使用-shiki"></span>

### Shiki

在单独的模块中创建高亮器，列出需要的语言和主题：

<!-- framework-tabs -->

**React**

```bash
pnpm add shiki @ai-markdown/styles
```

```ts
// shiki-highlighter.ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/react/components/code/plain';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
export const highlighter: CodeHighlightAdapter = {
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

````tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';
import { highlighter } from './shiki-highlighter';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: createMarkdownCodeBlock({ highlighter }) };
const content = '```ts\nconst answer: number = 42;\n```';

export function CodeAnswer({ colorScheme }: { colorScheme: 'light' | 'dark' }) {
  return <AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
}
````

**Vue**

```bash
pnpm add shiki @ai-markdown/styles
```

```ts
// shiki-highlighter.ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/vue/components/code/plain';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
export const highlighter: CodeHighlightAdapter = {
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

```ts
// markdown-code.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';
import { highlighter } from './shiki-highlighter';

export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ colorScheme: 'light' | 'dark' }>();
const components = { pre: AppCodeBlock };
const content = '```ts\nconst answer: number = 42;\n```';
</script>

<template>
  <AIMarkdown :content="content" :color-scheme="colorScheme" :custom-components="components" />
</template>
````

**React + Mantine**

Mantine 自带用于 Provider 的 Shiki 适配器，内置浅色和深色主题。`languageFormat` 让它收到 Shiki 的语言名称：

```bash
pnpm add shiki
```

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createShikiAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createShikiAdapter(async () => {
  const { createHighlighter } = await import('shiki');
  return createHighlighter({ langs: ['tsx', 'typescript', 'vue'], themes: [] });
});
const codeBlock = { languageFormat: MantineLanguageFormat.Shiki };
const content = '```ts\nconst answer: number = 42;\n```';

export function CodeAnswer() {
  return (
    <MantineProvider defaultColorScheme="auto">
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} codeBlock={codeBlock} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

<!-- /framework-tabs -->

- 没有加载的语言显示为普通文字。
- 顶层 `await` 需要 ES2022 或更高的构建目标，Vite 7 默认满足。

<span id="pierre-highlights"></span>

### Pierre

代码增长时，Pierre 只高亮新增的部分。

```bash
pnpm add @pierre/highlights
```

<!-- framework-tabs -->

**React**

```ts
import { createMarkdownCodeBlock, createPierreHighlightAdapter } from '@ai-markdown/react/components/code/plain';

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
const components = { pre: createMarkdownCodeBlock({ highlighter }) };
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPierreHighlightAdapter } from '@ai-markdown/vue/components/code/plain';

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
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

**React + Mantine**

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
const codeBlock = { highlighter };
```

把 `codeBlock` 传给 `MantineAIMarkdown`。

<!-- /framework-tabs -->

- 在浏览器中加载，服务端输出普通代码。
- 内容结束时把 `streaming` 设为 `false`，以便释放内存。
- 代码块很多时，设置 `incremental: false` 可以减少内存占用。

<span id="custom-highlighter"></span>

### 自定义高亮器

实现 `CodeHighlightAdapter`，写法参考[第一个示例](#highlighting-and-copying)。`highlight` 返回 `html` 或 `tokens`。HTML 会原样插入页面，因此必须先转义。参见[高亮器契约](component-toolkit.md#preparation-and-lifecycle)。

<span id="language-names"></span>
<span id="highlighter-language-names"></span>
<span id="高亮器语言名称"></span>

### 语言名称

工具栏显示转为小写的围栏语言，未标注时显示检测结果。`languageFormat` 把这个名称转换为高亮器使用的名称。例如，围栏上的 `ObjC` 在工具栏显示为 `objc`，传给 highlight.js 时是 `objectivec`，传给 Shiki 时是 `objective-c`。

| 高亮器       | `languageFormat`                         |
| ------------ | ---------------------------------------- |
| highlight.js | `CodeLanguageFormat.HighlightJs`（默认） |
| Shiki        | `CodeLanguageFormat.Shiki`               |
| Pierre       | 由适配器设置                             |
| 自定义       | 返回名称的函数                           |

## JSON

`formatJson` 为完整的 JSON 添加缩进，数字保持原样。`expandNestedJson` 还会展开字符串中的对象和数组：

<!-- framework-tabs -->

**React**

```tsx
const components = { pre: createMarkdownCodeBlock({ highlighter, formatJson: true, expandNestedJson: true }) };
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter, formatJson: true, expandNestedJson: true });
```

**React + Mantine**

```tsx
const codeBlock = { formatJson: true, expandNestedJson: false };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

<span id="button-labels"></span>
<span id="translate-buttons"></span>

## 按钮文字

只传入需要修改的文字，其余保持英文：

<!-- framework-tabs -->

**React**

```tsx
const components = {
  pre: createMarkdownCodeBlock({ labels: { copy: 'Copier', copied: 'Copié', expand: 'Déplier', collapse: 'Replier' } }),
};
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({
  labels: { copy: 'Copier', copied: 'Copié', expand: 'Déplier', collapse: 'Replier' },
});
```

**React + Mantine**

```tsx
const codeBlock = { labels: { copy: 'Copier', copied: 'Copié', copyTooltip: 'Copier', copiedTooltip: 'Copié' } };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

- 需要在运行时切换语言时，传入函数。
- 全部条目和完整的中文配置见[本地化与无障碍](interface-text.md#all-entries)。

<span id="complete-example"></span>

## 完整示例

在一个组件中同时使用代码高亮、Mermaid 图表和翻译后的按钮。React 和 Vue 从包含 [Mermaid](diagrams.md) 的 `components/code` 导入：

<!-- framework-tabs -->

**React**

```bash
pnpm add highlight.js mermaid@^12.4.1 @ai-markdown/styles
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const CodeBlock = createMarkdownCodeBlock({
  highlighter,
  labels: {
    copy: 'Copier',
    copied: 'Copié',
    expand: 'Déplier',
    collapse: 'Replier',
    showSource: 'Afficher le code',
    showPreview: 'Afficher le diagramme',
  },
  diagramLabels: { waiting: 'Diagramme en attente…', retry: 'Réessayer' },
});
const components = { pre: CodeBlock };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

**Vue**

```bash
pnpm add highlight.js mermaid@^12.4.1 @ai-markdown/styles
```

```ts
// markdown-code.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code';
import hljs from 'highlight.js/lib/common';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const AppCodeBlock = createMarkdownCodeBlock({
  highlighter,
  labels: {
    copy: 'Copier',
    copied: 'Copié',
    expand: 'Déplier',
    collapse: 'Replier',
    showSource: 'Afficher le code',
    showPreview: 'Afficher le diagramme',
  },
  diagramLabels: { waiting: 'Diagramme en attente…', retry: 'Réessayer' },
});
```

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ content: string; streaming: boolean }>();
const components = { pre: AppCodeBlock };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

**React + Mantine**

[快速开始](quick-start.md?framework=mantine)中安装的包已经足够：

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);
const codeBlock = {
  labels: { copy: 'Copier', copied: 'Copié', copyTooltip: 'Copier', copiedTooltip: 'Copié' },
  mermaidLabels: { showCode: 'Afficher le code', showCodeTooltip: 'Afficher le code', retry: 'Réessayer' },
};

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} streaming={streaming} codeBlock={codeBlock} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

<span id="custom-rendering-for-a-language"></span>
<span id="extend-a-code-language"></span>
<span id="replace-pre-or-restore-it"></span>
<span id="扩展代码语言"></span>
<span id="替换-pre-与恢复默认"></span>

## 自定义某种语言的渲染

`renderers` 为一种语言指定组件。以下示例渲染 `status` 代码块：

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

自定义语言预览使用 React 的工具栏。保留[快速开始](quick-start.md?framework=mantine)中的 Provider 和样式，并[补装与 `@ai-markdown/react` 同版本的 `@ai-markdown/styles`](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';
import '@ai-markdown/styles/components/code.css';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

export function StatusAnswer() {
  return <MantineAIMarkdown content={'~~~status\nReady\n~~~'} customComponents={components} />;
}
```

<!-- /framework-tabs -->

- 预览显示在工具栏下方，可通过工具栏切换回源码。
- 接收 `code`、`language`、`streaming`、`colorScheme`、`active` 和 `resetKey`。
- `active` 变为 `false`、`resetKey` 变化或组件卸载时，停止定时器和请求。
- 只有围栏上写明的语言才会触发预览。匹配前会去掉键名两端的空格并转为小写。
- 自定义组件会替换该语言的内置组件。设为 `false` 可停用内置组件，设为 `undefined` 则保留。
- `mermaidEngine: false` 会同时停用 `mermaid` 围栏的内置预览和自定义预览。

图表使用内置的[图表渲染器](diagrams.md)。要替换整个代码块，见[自定义代码块](custom-components.md#custom-code-block)。

<span id="behavior-while-streaming"></span>
<span id="copying-and-language-detection"></span>
<span id="language-auto-detection"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>
<span id="复制与语言检测"></span>
<span id="语言自动检测"></span>
<span id="流式代码源码展示与异步任务"></span>

## 流式输出时的行为

- **复制**：始终使用最新的源码。
- **高亮**：默认每 50 毫秒合并一次追加的代码。把 `highlightIntervalMs` 设为 `0` 可显示每次更新。语言变化、内容替换或流式输出结束时立即更新。
- **语言检测**：未标注语言的代码块随代码增长而检测，连续 300 毫秒没有新代码时再次检测。无法识别时，代码保持纯文本。React 和 Vue 默认显示 `text` 标签，Mantine 不显示语言标签。
- **内容被替换**：重新检测语言，并清除“已复制”状态。

内容结束时，把 `streaming` 设为 `false`。围栏上写明的语言优先于检测，检测的[准确率有限](verification.md#language-detection)。

<span id="mantine-code-block-on-its-own"></span>
<span id="use-only-the-code-block"></span>
<span id="只使用代码块"></span>

## 单独使用 Mantine 代码块

仅适用于 Mantine 项目。在 React 基础组件和自己的排版中使用 Mantine 代码块：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react-mantine/components/code/independent';

const components = { pre: createMarkdownCodeBlock({ mermaidEngine: false }) };

<AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
```

外层需要保留两个 Mantine Provider，并传入 `colorScheme`，因为 `AIMarkdown` 不会从 Mantine 读取配色。

<span id="faq"></span>
<span id="fix-common-problems"></span>

## 常见问题

<span id="the-toolbar-is-missing"></span>

### 没有工具栏

需要把组件注册到 `pre`。内部含有其他标签的 HTML `<pre>` 不会增强。

<span id="the-buttons-have-no-styling"></span>

### 按钮没有样式

在 React 和 Vue 中导入 `@ai-markdown/styles/components/code.css`。Mantine 的[自定义语言预览](#custom-rendering-for-a-language)也需要这份样式。

<span id="code-has-no-colors"></span>

### 代码没有颜色

设置支持该语言的高亮器，并加载它的主题。

<span id="colors-are-wrong-in-light-or-dark-mode"></span>

### 浅色或深色模式下颜色不对

同时启用了两个 highlight.js 主题。参见[浅色与深色主题](#light-and-dark-themes)。

<span id="blocks-lose-their-state-on-every-update"></span>

### 每次更新后代码块状态丢失

组件是在渲染过程或 `<script setup>` 中创建的。请在模块中创建一次。

<span id="the-build-cannot-find-mermaid"></span>

### 构建时找不到 `mermaid`

从 `components/code/plain` 导入。Mantine 的做法见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out)。

<span id="a-custom-code-component-is-ignored"></span>

### 自定义的 `code` 组件不生效

注册代码块组件后，围栏代码块由 `pre` 处理。自定义的 `code` 组件仍作用于行内代码和未增强的 `<pre>` 中的 `<code>`。
