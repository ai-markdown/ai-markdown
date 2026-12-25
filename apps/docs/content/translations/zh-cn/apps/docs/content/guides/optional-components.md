# 可选组件

表格、图片和围栏代码默认渲染成普通 HTML。这些组件为它们加上交互，只需注册用得到的几个，不用增加 Provider。

<span id="choose-by-effect"></span>
<span id="component-list"></span>
<span id="按效果选择"></span>

## 组件列表

| 想要的效果                                         | 元素     | 导入路径                      | 另外安装                   |
| -------------------------------------------------- | -------- | ----------------------------- | -------------------------- |
| [复制表格或下载 CSV](tables.md)                    | `table`  | `components/table`            | 无                         |
| [全屏预览图片](images.md)                          | `img`    | `components/image`            | 无                         |
| [复制、折叠并高亮代码](code-blocks.md)             | `pre`    | `components/code/plain`       | 需要颜色时，自选一个高亮器 |
| [画出 Mermaid 图表](diagrams.md)                   | `pre`    | `components/code`             | `mermaid`                  |
| [换用其他图表引擎](diagrams.md#use-another-engine) | `pre`    | `components/code/independent` | 所选的引擎                 |
| [全部启用](#register-all-components)               | 三者都要 | `components`                  | `mermaid`                  |

路径写在包名之后，例如 `@ai-markdown/react/components/table` 或 `@ai-markdown/vue/components/table`。

使用 `@ai-markdown/react-mantine` 时，代码高亮和图表已经接好，表格和图片从 React 包加入。

高亮和图表是两个独立的选择。导入路径决定代码块是否自带图表引擎，颜色来自你传入的高亮器。

<span id="register-all-components"></span>
<span id="react"></span>
<span id="vue"></span>

## 一次注册全部组件

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

这个导入路径需要安装 `mermaid@^12.4.1`。

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string; streaming: boolean }>();
const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

这个导入路径需要安装 `mermaid@^12.4.1`。

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

Mantine 保留自己的 `pre`，代码和图表不用在这里注册。

<!-- /framework-tabs -->

映射表在渲染函数之外创建一次。在 Vue 中，带选项的组件要在单独的模块里创建，因为 `<script setup>` 会为每个实例运行一次。

<span id="import-without-mermaid"></span>
<span id="imports-without-mermaid"></span>
<span id="不安装-mermaid"></span>

## 不安装 Mermaid 时的导入方式

`mermaidEngine: false` 这样的选项能让图表不再绘制，但打包时仍然要能找到 `mermaid` 包。如果不想安装它，请选择导入路径：

| 导入路径                                            | 是否需要 `mermaid`                 |
| --------------------------------------------------- | ---------------------------------- |
| `components`、`components/code`                     | 需要                               |
| `components/code/plain`                             | 不需要，`mermaid` 围栏显示为源码   |
| `components/code/independent`、`components/diagram` | 只有你自己的加载函数导入它时才需要 |
| `components/image`、`components/table`              | 不需要                             |

Mantine 的做法见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out)。

<span id="import-the-styles"></span>
<span id="mantine-and-styling"></span>
<span id="mantine-与默认样式"></span>

## 导入样式

组件本身不会导入 CSS。`@ai-markdown/styles/components.css` 包含全部组件的样式，每个组件也有单独的样式表：

| 样式表                                       | 包含的样式                       |
| -------------------------------------------- | -------------------------------- |
| `@ai-markdown/styles/components/table.css`   | 表格和按钮                       |
| `@ai-markdown/styles/components/image.css`   | 图片、加载与出错状态、全屏预览   |
| `@ai-markdown/styles/components/code.css`    | 代码块、工具栏和图表             |
| `@ai-markdown/styles/components/diagram.css` | 只有图表，供你自己的图表界面使用 |

修改 `--aimd-color-border`、`--aimd-color-surface` 和 `--aimd-color-surface-text` 可以更换面板颜色。尺寸和间距跟随回答的[设计变量](design-tokens.md)。全部样式表见 [styles 包](../../../../packages/styles/README.md)。

<span id="fix-common-problems"></span>
<span id="check-the-result"></span>
<span id="检查结果"></span>
<span id="common-problems"></span>

## 常见问题

| 看到的现象                       | 检查什么                                                            |
| -------------------------------- | ------------------------------------------------------------------- |
| 没有按钮或工具栏                 | 组件是否注册在 `table`、`img` 或 `pre` 下。只导入样式表不会出现按钮 |
| 按钮没有样式，或预览没有铺满屏幕 | 是否导入了对应组件的样式表                                          |
| 构建时找不到 `mermaid`           | 安装它，或换用[其他导入路径](#import-without-mermaid)               |
| 代码没有颜色                     | 是否设置了高亮器、它是否支持这种语言、主题是否已加载                |
| 每次更新后组件的状态都丢失       | 组件是否只创建一次，并且在渲染函数和 `<script setup>` 之外          |

修改按钮文字见[界面文字](interface-text.md)。要在同一套逻辑上编写自己的组件，见[组件开发工具](component-toolkit.md)。
