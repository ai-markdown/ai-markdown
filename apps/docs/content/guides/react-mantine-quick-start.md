# React + Mantine quick start

Render a Markdown answer with Mantine typography and highlighted code. This package is for React applications. For Vue, use the [Vue quick start](vue-quick-start.md).

You need React and React DOM 19, plus Mantine 9. Keep `@ai-markdown/react-mantine` and `@ai-markdown/react` on the same version and upgrade them together. Servers and build tools that load the packages need Node `>=22.12.0`.

## Installation

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

With npm, run `npm install` with the same package list. In an existing Mantine 9 app, add only the packages you don't have. The default component can draw Mermaid diagrams, and bundlers need `mermaid` to be installed even if your answers contain no diagrams. To leave it out, use the [setup without diagrams](#set-up-without-diagrams).

## Render Markdown

Save this as `Answer.tsx` and render `<Answer />` on a page:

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

You should see a typeset formula and a code block labelled `js`. The keyword `const` and the number `15` have different colors. The sample writes its code fence as `~~~`, which works the same way as three backticks.

If your app already has a `MantineProvider`, keep that one and add `CodeHighlightAdapterProvider` inside it. Create the adapter outside the component, as shown, so that it stays the same between renders.

### What each stylesheet does

Keep the order shown above:

| Stylesheet                              | What it provides                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `highlight.js/styles/github.css`        | Code colors. Import it first so that Mantine keeps control of the code block's background and spacing. |
| `@mantine/core/styles.css`              | Mantine's base styles                                                                                  |
| `@mantine/code-highlight/styles.css`    | The code block's layout and controls                                                                   |
| `@ai-markdown/react-mantine/styles.css` | Markdown spacing, diagrams and the streaming cursor                                                    |
| `katex/dist/katex.min.css`              | Math layout                                                                                            |

`github.css` is a light theme. If your app has a dark mode, load a dark highlight.js theme for it as well. You don't need `@ai-markdown/styles` for this setup.

## Set up without diagrams

To leave out `mermaid`, create the component from the independent entry. In the example above, replace the `MantineAIMarkdown` import with this one:

```tsx
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
```

Then create the component once, next to the adapter:

```tsx
const MantineAIMarkdown = createMantineAIMarkdown({ mermaidEngine: false });
```

The rest of the example stays the same, including code highlighting. A `mermaid` fence appears as source code. Don't import from the root `@ai-markdown/react-mantine` entry elsewhere in the app, because that entry refers to Mermaid.

## Update the answer

`MantineAIMarkdown` takes the same `content` and `streaming` props as the React component. Keep the complete text in React state and add each new piece to it:

```tsx
<MantineAIMarkdown content={content} streaming={streaming} />
```

Set `streaming` to `true` while the answer is being generated and to `false` when it ends. For a complete request with stop and error handling, use the React chat example and [replace its renderer with Mantine](streaming-chat-example.md#render-with-mantine).

<span id="choose-your-next-task"></span>

## Next steps with Mantine

- **Change highlighting, language names or diagrams:** [Mantine code blocks and diagrams](mantine-code-blocks.md).
- **Smooth the text:** [use the React Hook with the Mantine component](../reference/react-mantine.md#smooth-streaming).
- **Replace an element:** [custom components](../reference/react-mantine.md#custom-components). If you replace `pre`, your component takes over copying, highlighting and diagrams.
- **Follow your app's color scheme:** [color scheme integration](../reference/react-mantine.md#color-scheme-integration).
- **Look up an option or import:** [Mantine reference](../reference/react-mantine.md).
