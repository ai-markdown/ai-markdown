# 交互示例

[打开站内示例](examples:)，可以在 React、Vue 和 Mantine 之间切换，也可以从下面直接进入某个效果。示例都在浏览器中运行，无需安装。

<span id="playgrounds-try-your-own-markdown"></span>
<span id="playgrounds体验自定义-markdown"></span>
<span id="try-your-own-markdown"></span>

## 换成自己的 Markdown

打开 Playground，修改 `content` 控件里的文本：

- [React Playground](storybook:react/?path=/story/playground--default)
- [Vue Playground](storybook:vue/?path=/story/playground--interactive)
- [Mantine Playground](storybook:react/?path=/docs/integrations-mantine-playground--docs)

例如，粘贴这条回答：

```markdown
**今天下雨**。有两条路线可选：

| 路线 | 分钟 |
| ---- | ---- |
| A    | 15   |
| B    | 24   |
```

开头的文字会加粗，两条路线显示为表格。这是基础组件的效果。

再把同一段文本粘贴到 [React](storybook:react/?path=/story/customization-rich-components--direct-registration) 或 [Vue](storybook:vue/?path=/story/customization-rich-components--direct-registration) 的富组件示例。表格会多出 **Copy table** 和 **Download CSV** 按钮，因为这个示例注册了表格组件。要在自己的应用里实现，参见[表格导出](guides/rich-components.md#table-export)。

示例名称和控件目前是英文，下表保留了按钮的原文。

<span id="choose-an-effect"></span>

## 按效果选择示例

| 效果                   | 打开                                                                                                                                                                            | 观察什么                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 文字逐步到达           | [React](storybook:react/?path=/story/playground--streaming) · [Vue](storybook:vue/?path=/story/streaming-streaming-basics--accumulated-source)                                  | 在 React 中点击 **Restart**，在 Vue 中点击 **Replay corpus**。没写完的代码和表格会随文字增加逐渐成形。 |
| 平滑显示               | [React](storybook:react/?path=/story/streaming-smooth-streaming--demo) · [Vue](storybook:vue/?path=/story/streaming-smooth-streaming--smooth-reveal)                            | 成批到达的文字以更均匀的速度出现。                                                                     |
| 流式光标               | [React](storybook:react/?path=/story/streaming-streaming-cursor--demo) · [Vue](storybook:vue/?path=/story/streaming-streaming-cursor--default-indicator)                        | 光标跟在最后一段可见文字后面。                                                                         |
| 没写完的公式           | [React](storybook:react/?path=/story/basics-math--streaming-math) · [Vue](storybook:vue/?path=/story/basics-math--streaming-math)                                               | 结束分隔符到达之前，公式就已经开始排版。                                                               |
| 代码、图表、图片和表格 | [React](storybook:react/?path=/story/customization-rich-components--direct-registration) · [Vue](storybook:vue/?path=/story/customization-rich-components--direct-registration) | 不同内容各有自己的按钮、图片预览或图表视图。                                                           |
| 自定义元素             | [React](storybook:react/?path=/story/customization-custom-components--custom-link-and-pre) · [Vue](storybook:vue/?path=/story/customization-custom-components--scoped-slots)    | 只有选定的元素发生变化，其余保持默认渲染。                                                             |
| 多个段落共享脚注       | [React](storybook:react/?path=/story/documents-cross-chunk-coordination--two-chunks) · [Vue](storybook:vue/?path=/story/documents-cross-chunk-coordination--late-definitions)   | 一段里的引用能找到另一段里的定义。在 Vue 中点击 **Deliver definitions**。                              |
| Mantine 代码块         | [Mantine](storybook:react/?path=/story/integrations-mantine-code-blocks--language-tabs)                                                                                         | 每个代码块都有语言标签、高亮和复制按钮。                                                               |
| Mantine 图表           | [Mantine](storybook:react/?path=/story/integrations-mantine-mermaid-diagrams--flowchart-and-sequence)                                                                           | 图表可以切换回源码。                                                                                   |

要浏览全部示例，打开完整的 [React](storybook:react/) 或 [Vue](storybook:vue/) 目录。Mantine 示例在 React 目录的 **Integrations** 下。

<span id="if-the-links-open-a-setup-page"></span>

## 链接打开的是安装说明

这表示当前站点没有配置在线示例目录。按[本地 Storybook 说明](guides/storybook.md)操作，或在仓库根目录运行 `pnpm storybook`。合并目录在 6006 端口，React 在 6007，Vue 在 6008。

<span id="use-it-in-your-app"></span>

## 用到自己的应用里

接着看 [React](guides/react-quick-start.md)、[Vue](guides/vue-quick-start.md) 或 [React + Mantine](guides/react-mantine-quick-start.md) 快速开始。具体属性和导入路径见 [React](reference/react.md)、[Vue](reference/vue.md) 或 [Mantine](reference/react-mantine.md) 参考。
