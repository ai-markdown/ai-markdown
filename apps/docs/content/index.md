# Introduction

Render one answer as it arrives. Start with your framework, then add smooth streaming, math, diagrams or shared footnotes.

## Choose your framework

<nav class="framework-paths not-content" aria-label="Framework quick starts">
  <a href="guides/react-quick-start.md"><strong>React 19</strong><span>Render your first message with JSX</span></a>
  <a href="guides/vue-quick-start.md"><strong>Vue 3.5</strong><span>Build a single-file component</span></a>
  <a href="guides/react-mantine-quick-start.md"><strong>Mantine 9</strong><span>Set up React providers and code highlighting</span></a>
</nav>

Not sure which package to install? Start with [installation and framework selection](guides/getting-started.md). Want to try it first? [Open the interactive examples](examples:).

## Build a streaming experience

For a chat response, append incoming text to one string and pass the complete current string to one renderer. The application handles the network connection; AI Markdown handles the rendered content.

1. **Receive text:** understand [input, completion and cancellation](guides/streaming-input.md).
2. **Render a response:** follow the [React chat recipe](guides/streaming-chat-example.md) or [Vue chat recipe](guides/vue-streaming.md#stream-a-chat-response-over-sse).
3. **Control the pace:** add [React smooth streaming](guides/smooth-streaming.md) or the [Vue smooth component](guides/vue-streaming.md#smooth-the-visible-output).

[Document coordination](guides/documents-and-references.md) is for one logical document deliberately displayed in multiple sections. A normal chat message does not need it; network packets are not separate Markdown components.

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>

## Make it fit your application

| You want to…                  | Read next                                                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change rendered elements      | [React custom components](guides/custom-components.md) or [Vue components and styles](guides/vue-customization.md)                                               |
| Adjust typography             | [Custom typography](guides/custom-typography.md), [Vue styles](guides/vue-customization.md) or [Mantine configuration](reference/react-mantine.md#configuration) |
| Handle mixed-language content | [CJK typography](guides/cjk-typography.md)                                                                                                                       |
| Control links and raw HTML    | [URL and HTML policies](guides/url-sanitization.md)                                                                                                              |
| Use server rendering          | [React SSR](guides/react-ssr.md) or [Vue SSR](guides/vue-ssr.md)                                                                                                 |

The base adapters render code fences as code text. For syntax highlighting and Mermaid diagrams, use the [React or Vue code block](guides/rich-components.md), Mantine or your own components.

<span id="build-an-adapter"></span>
<span id="go-deeper"></span>

## Find the right level of detail

Start with [configuration](guides/configuration.md) to choose the right setting. Use [Find a guide](guides/index.md) for a task, or the [React](reference/react.md), [Vue](reference/vue.md) and [Mantine](reference/react-mantine.md) references for an exact API. If something does not work, start with [troubleshooting](guides/troubleshooting.md).

Adapter authors can continue to [Core and Engine contracts](guides/api/core-engine-contracts.md). Development commands, architecture and release archives live under **Contributing**; they are not prerequisites for using the library.
