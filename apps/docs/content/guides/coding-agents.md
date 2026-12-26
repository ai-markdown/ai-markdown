# AI Markdown for coding agents

For a single question, send your agent the relevant page. For examples alongside an API reference, send the package file. Include the framework and installed package versions so the agent can check the examples against your project.

## Choose a file

| File                                                           | When to use it                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [llms.txt](https://ai-markdown.github.io/llms.txt)             | Find a topic by its one-line summary, then fetch the matching Markdown page.                                                          |
| [llms-small.txt](https://ai-markdown.github.io/llms-small.txt) | Start a project or choose an integration. Covers installation, streaming input, standalone Engine and Core, and link and HTML safety. |
| [llms-full.txt](https://ai-markdown.github.io/llms-full.txt)   | Build a local search index or work offline. This large file ends with release notes and archives for older versions.                  |

Already on the right page? Use **Copy as Markdown** to paste its contents into a chat, or copy the **View Markdown** link. For example, the [SSE guide](reading-sse.md) is available as [reading-sse.md](https://ai-markdown.github.io/docs/guides/reading-sse.md).

## By package

Each file includes the package reference and selected guides. In shared examples with framework tabs, the React, Vue and Mantine files keep only the matching tab.

| Package                                                                                 | Task                                                                               |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [react](https://ai-markdown.github.io/llms/react.txt)                                   | Render a streaming message and check React props and hooks.                        |
| [vue](https://ai-markdown.github.io/llms/vue.txt)                                       | Bind streaming content and use Vue props and composables.                          |
| [react-mantine](https://ai-markdown.github.io/llms/react-mantine.txt)                   | Set up Mantine providers, styles and code blocks, and check inherited React props. |
| [styles](https://ai-markdown.github.io/llms/styles.txt)                                 | Choose stylesheets and customize typography and design tokens.                     |
| [core](https://ai-markdown.github.io/llms/core.txt)                                     | Manage parser state across updates, plan blocks or export a table as CSV.          |
| [engine](https://ai-markdown.github.io/llms/engine.txt)                                 | Parse Markdown into syntax trees or generate HTML without a UI framework.          |
| [rehype-katex](https://ai-markdown.github.io/llms/rehype-katex.txt)                     | Render formulas with KaTeX in a rehype pipeline.                                   |
| [remark-mark-highlight](https://ai-markdown.github.io/llms/remark-mark-highlight.txt)   | Turn `==highlighted text==` into `<mark>` with remark.                             |
| [code-language-detector](https://ai-markdown.github.io/llms/code-language-detector.txt) | Detect a code block's language and check the detection rules.                      |

## Example request

For a Vue chat, give the agent the Vue file and a concrete symptom.

> Read the [Vue reference and examples](https://ai-markdown.github.io/llms/vue.txt). Check the installed version of `@ai-markdown/vue` in my project. My server sends the full answer on every update, and the chat repeats earlier text. Show the smallest change that fixes this and cite the relevant section.

If the agent cannot open links, paste the [streaming input guide](streaming-input.md) into the conversation.
