# 给 AI 编程助手的文档

只查一个问题时，把相关页面发给助手就够了。需要一起看示例和 API 时，可以直接发对应包的文档链接。附上框架和已安装的包版本，方便助手核对示例是否适用。

<span id="choose-a-file"></span>

## 选择文件

| 文件                                                                 | 适用场景                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [llms.txt](https://ai-markdown.github.io/zh-cn/llms.txt)             | 按一句话摘要查找主题，再读取对应的 Markdown 页面。                                          |
| [llms-small.txt](https://ai-markdown.github.io/zh-cn/llms-small.txt) | 新建项目或选择接入方式。涵盖安装、流式输入、独立使用 Engine 与 Core，以及链接与 HTML 安全。 |
| [llms-full.txt](https://ai-markdown.github.io/zh-cn/llms-full.txt)   | 建立本地搜索索引或离线查阅。文件较大，版本更新与历史归档放在末尾。                          |

在任意文档页点 **复制为 Markdown**，就能把正文粘贴到对话中。也可以复制 **查看 Markdown** 的链接。例如，[读取 SSE](reading-sse.md) 对应的文件是 [reading-sse.md](https://ai-markdown.github.io/zh-cn/docs/guides/reading-sse.md)。

<span id="by-package"></span>

## 按包查看

每份文件都包含包参考和相关指南。遇到按框架分标签的示例时，React、Vue 和 Mantine 的文件只保留对应框架的示例。

| 包名                                                                                          | 适用场景                                                      |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [react](https://ai-markdown.github.io/zh-cn/llms/react.txt)                                   | 渲染流式消息，查阅 React props 和 Hooks。                     |
| [vue](https://ai-markdown.github.io/zh-cn/llms/vue.txt)                                       | 绑定流式内容，使用 Vue props 和组合式函数。                   |
| [react-mantine](https://ai-markdown.github.io/zh-cn/llms/react-mantine.txt)                   | 配置 Mantine Provider、样式与代码块，查阅继承的 React props。 |
| [styles](https://ai-markdown.github.io/zh-cn/llms/styles.txt)                                 | 选择样式表，调整排版和设计变量。                              |
| [core](https://ai-markdown.github.io/zh-cn/llms/core.txt)                                     | 跨多次更新保留解析状态，规划区块，或把表格导出为 CSV。        |
| [engine](https://ai-markdown.github.io/zh-cn/llms/engine.txt)                                 | 不依赖 UI 框架，把 Markdown 解析为语法树或生成 HTML。         |
| [rehype-katex](https://ai-markdown.github.io/zh-cn/llms/rehype-katex.txt)                     | 在 rehype 管线中用 KaTeX 渲染公式。                           |
| [remark-mark-highlight](https://ai-markdown.github.io/zh-cn/llms/remark-mark-highlight.txt)   | 用 remark 把 `==高亮文字==` 转成 `<mark>`。                   |
| [code-language-detector](https://ai-markdown.github.io/zh-cn/llms/code-language-detector.txt) | 检测代码块语言，查阅检测规则。                                |

<span id="example-request"></span>

## 提问示例

以 Vue 聊天页面为例，把 Vue 文件链接和具体现象一起发给助手。

> 请阅读 [Vue 参考与示例](https://ai-markdown.github.io/zh-cn/llms/vue.txt)，核对项目中安装的 `@ai-markdown/vue` 版本。服务端每次都返回截至当前的完整回答，聊天页面却重复显示前面的内容。请给出能修复这个问题的最小改动，并标出依据的文档小节。

如果助手无法打开链接，可以把[流式输入指南](streaming-input.md)的正文粘贴到对话中。
