# React + Mantine 快速开始

用 Mantine 排版和代码高亮显示一条 Markdown 回答。这个包用于 React 应用，Vue 应用请看 [Vue 快速开始](vue-quick-start.md)。

需要 React 和 React DOM 19，以及 Mantine 9。`@ai-markdown/react-mantine` 与 `@ai-markdown/react` 要使用相同版本，并一起升级。加载这些包的服务端和构建工具需要 Node `>=22.12.0`。

<span id="installation"></span>

## 安装

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

使用 npm 时，把同一组包名交给 `npm install`。已有 Mantine 9 应用只需补上缺少的包。默认组件能显示 Mermaid 图表，所以即使回答中没有图表，构建工具也要求安装 `mermaid`。不想安装它时，使用[不带图表的配置](#set-up-without-diagrams)。

<span id="render-markdown"></span>

## 渲染 Markdown

把下面的代码保存为 `Answer.tsx`，在页面中渲染 `<Answer />`：

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css';

const adapter = createHighlightJsAdapter(hljs);
const content = 'Distance: $d = vt$\n\n~~~js\nconst minutes = 15;\n~~~';

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

页面上应当出现排好版的公式，以及标着 `js` 的代码块。关键字 `const` 和数字 `15` 的颜色不同。示例用 `~~~` 书写代码围栏，效果与三个反引号相同。

如果应用里已有 `MantineProvider`，沿用它，再把 `CodeHighlightAdapterProvider` 放在里面。像示例这样在组件外创建适配器，让它在多次渲染之间保持不变。

<span id="what-each-stylesheet-does"></span>

### 每份样式的作用

保持示例中的导入顺序：

| 样式表                                  | 提供什么                                                    |
| --------------------------------------- | ----------------------------------------------------------- |
| `highlight.js/styles/github.css`        | 代码颜色。最先导入，让 Mantine 继续控制代码块的背景和间距。 |
| `@mantine/core/styles.css`              | Mantine 基础样式                                            |
| `@mantine/code-highlight/styles.css`    | 代码块的布局和控件                                          |
| `@ai-markdown/react-mantine/styles.css` | Markdown 间距、图表和流式光标                               |
| `katex/dist/katex.min.css`              | 公式排版                                                    |

`github.css` 是浅色主题。如果应用有深色模式，还要为它加载深色的 highlight.js 主题。这套配置不需要 `@ai-markdown/styles`。

<span id="set-up-without-diagrams"></span>

## 不带图表的配置

不安装 `mermaid` 时，从 independent 入口创建组件。把上面示例中的 `MantineAIMarkdown` 导入换成：

```tsx
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
```

再在适配器旁边创建一次组件：

```tsx
const MantineAIMarkdown = createMantineAIMarkdown({ mermaidEngine: false });
```

示例的其余部分不变，代码高亮也照常工作。`mermaid` 围栏会显示为源码。应用的其他地方也不要从 `@ai-markdown/react-mantine` 根入口导入，因为那个入口会引用 Mermaid。

<span id="update-the-answer"></span>

## 更新回答

`MantineAIMarkdown` 使用与 React 组件相同的 `content` 和 `streaming` 属性。把完整文本保存在 React 状态里，每收到一段就接在后面：

```tsx
<MantineAIMarkdown content={content} streaming={streaming} />
```

回答生成期间把 `streaming` 设为 `true`，结束时设为 `false`。需要包含停止和错误处理的完整请求时，使用 React 聊天示例，再[把渲染器换成 Mantine](streaming-chat-example.md#render-with-mantine)。

<span id="choose-your-next-task"></span>
<span id="下一步"></span>
<span id="next-steps-with-mantine"></span>

## 接下来在 Mantine 中做什么

- **调整高亮、语言名称或图表**：[Mantine 代码块与图表](mantine-code-blocks.md)。
- **平滑显示文字**：[把 React Hook 与 Mantine 组件一起使用](../reference/react-mantine.md#smooth-streaming)。
- **替换某个元素**：[自定义组件](../reference/react-mantine.md#custom-components)。替换 `pre` 后，复制、高亮和图表都由你的组件负责。
- **跟随应用配色**：[配色方案集成](../reference/react-mantine.md#color-scheme-integration)。
- **查询选项或导入路径**：[Mantine 参考](../reference/react-mantine.md)。
