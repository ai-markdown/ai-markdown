# Your first Markdown answer

AI Markdown displays a growing answer in React or Vue. Each time your app receives more text, pass the **complete answer so far** to one component. It renders the text, code, tables and math.

<span id="choose-your-framework"></span>

## Show one answer

<nav class="framework-paths not-content" aria-label="Quick starts">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>Render an answer with JSX</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>Render an answer in a single-file component</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>Use Mantine typography and highlighted code</span></a>
</nav>

Each guide goes from installation to an answer you can see and update. The Mantine integration is for React applications.

**Or go straight to:** [find a package](guides/index.md#find-a-package) · [interactive examples](examples:) · [validation and measurements](guides/verification.md) · [find a symptom](guides/index.md#find-a-symptom)

<span id="build-a-streaming-experience"></span>

## Keep it updated while the answer arrives

| Text that arrives | What you pass as `content` | What the reader sees |
| ----------------- | -------------------------- | -------------------- |
| `Rain **to`       | `Rain **to`                | Rain \*\*to          |
| `day**`           | `Rain **today**`           | Rain **today**       |

A packet can end in the middle of a word, a bold phrase or a formula. Add it to the same string and update the same component. If the text is already complete, such as a saved message or a report, pass it once.

To connect a real response:

1. **Read the response.** [Read SSE events](guides/reading-sse.md) turns network bytes into text. If your SDK already gives you text, check whether it sends [deltas or snapshots](guides/streaming-input.md#tell-deltas-from-snapshots).
2. **Build the chat message.** Follow the example for [React](guides/chat.md?framework=react), [Vue](guides/chat.md?framework=vue#build-the-chat-message) or [Mantine](guides/chat.md?framework=mantine#build-the-chat-message).
3. **Handle the ending.** Decide what happens when the answer [finishes, is cancelled or starts again](guides/streaming-input.md#finish-cancel-and-start-again).
4. **Smooth the display, if you want to.** Text that arrives in bursts can appear at a steady pace in [React](guides/smooth-streaming.md) or [Vue](guides/smooth-streaming.md#in-vue).

If a tool card or other interface splits one answer into several sections, those sections can still [share links and footnotes](guides/documents-and-references.md). An ordinary message needs only one component.

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>

## Add one thing to an existing page

| You want to…                                   | Go to                                                                                                                       |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Let readers copy a table or download it as CSV | [Table export](guides/tables.md)                                                                                            |
| Highlight code or draw Mermaid diagrams        | [React and Vue components](guides/optional-components.md) or [Mantine code blocks](guides/code-blocks.md?framework=mantine) |
| Replace a link, heading or other element       | [Custom components](guides/custom-components.md)                                                                            |
| Change fonts, spacing or colors                | [CSS variables](guides/design-tokens.md) or [custom typography](guides/custom-typography.md)                                |
| Control links and raw HTML                     | [URL and HTML policies](guides/url-sanitization.md)                                                                         |
| Render on the server                           | [React SSR](guides/react-ssr.md) or [Vue SSR](guides/vue-ssr.md)                                                            |

By default, React and Vue show fenced code as plain code text. Highlighting, diagrams and table buttons are components you add.

<span id="find-the-right-level-of-detail"></span>
<span id="go-deeper"></span>

## Find a specific answer

- **You know the task:** [Find a guide by task](guides/index.md).
- **Something looks wrong:** [look up the symptom](guides/index.md#find-a-symptom).
- **You know the package name:** [look up the package](guides/index.md#find-a-package).
- **You need a prop or an export:** open the [React](reference/react.md), [Vue](reference/vue.md) or [Mantine](reference/react-mantine.md) reference.

## Decide whether it fits

- [Open the interactive examples](examples:) and replace the sample with your own Markdown.
- [Compare packages and version requirements](guides/getting-started.md) before you install.
- [Read what has been tested and measured](guides/verification.md), including the conditions and limits of each result.

<span id="build-an-adapter"></span>

You can also use parts of the project without React or Vue. The [math plugin](../../../packages/rehype-katex/README.md), [`==mark==` syntax plugin](../../../packages/remark-mark-highlight/README.md) and [code language detector](../../../packages/code-language-detector/README.md) each work alone. To support another framework, start with [building an adapter](guides/building-an-adapter.md).
