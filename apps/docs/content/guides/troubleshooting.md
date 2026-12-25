# FAQ

Find the cause by symptom. Start with a fixed message, which shows whether the problem is in the application code, or in the styles and the installation.

<span id="find-a-symptom"></span>
<span id="start-with-a-fixed-message"></span>

## Basic check

List the installed versions. These packages should all have the same one:

```sh
pnpm list @ai-markdown/react @ai-markdown/vue @ai-markdown/react-mantine @ai-markdown/styles
```

Then render a fixed message in the place where the problem appears:

```md
It is **raining**. See the [forecast](https://example.com/forecast).
```

- If it looks right, check how the application builds `content`.
- If it looks wrong, check the stylesheets, custom components and installation.

For errors after an upgrade, see [Migration](framework-transition.md#look-up-an-error).

## Repeated or mixed text

The SDK returns the full text on every update, and the application appends it. Assign it instead:

```ts
// Before: content += update;
content = update;
```

See [Deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots). Other causes:

- **Two requests** - React Strict Mode runs effects twice in development. Cancel the first request in the cleanup function and ignore its late updates.
- **Text from an older message** - give each message its own request, abort the previous one and check its signal before every update. See [Streaming chat](chat.md#chat-message-component).

<span id="the-answer-ends-early"></span>

## Output ends early

Compare the end of the stored text with the page:

- **The stored text is incomplete** - the connection closed early, or the client treats one network read as the end. Use the [SSE tests](reading-sse.md#client-checks).
- **The stored text is complete** - look for an unclosed code fence, formula or HTML tag. An open display formula can disappear when `streaming` becomes `false`. See [Formulas](incomplete-markdown.md#formulas).

## Text is still appearing after the response finished

- **The stored text no longer grows** - [smooth output](smooth-streaming.md#stop-show-now-or-replace) is revealing text that arrived earlier. Call `flush` to show it at once.
- **The stored text still grows** - the request is still running. Abort it and ignore later updates. `streaming={false}` does not cancel a request.

## The streaming cursor is hidden

- Pass `AIMarkdownStreamingCursor` to `streamingCursor` and set `streaming` to `true`. Both are required in React and Vue.
- The cursor hides after code, formulas, images and some custom components. See [Cursor position](streaming-cursor.md#cursor-position).
- If the dot does not blink, import `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`. Reduced motion in the system also stops it.

<span id="markdown-or-math-has-no-styling"></span>

## Missing styles

Import the stylesheets for your package:

- **React and Vue** - `@ai-markdown/styles/markdown.css`
- **Mantine** - `@ai-markdown/react-mantine/styles.css`, after the Mantine styles
- **Formulas** - `katex/dist/katex.min.css`. Without it, a formula can appear twice.

For overrides, fonts and deployment, see [`@ai-markdown/styles`](../../../../packages/styles/README.md#missing-styles).

## The build cannot find `@ai-markdown/styles`

The stylesheets of the [optional components](optional-components.md), such as `@ai-markdown/styles/components/table.css`, are in a separate package. The Mantine package does not install it. Add the version of your framework package:

```sh
pnpm add @ai-markdown/styles
```

## The build cannot find `mermaid`

The code block component loads diagrams from `mermaid`, which must be installed. Without it, some bundlers stop the build. Vite 7 finishes it, and the page shows "Diagram engine could not load."

- **With diagrams** - run `pnpm add mermaid@^12.4.1`.
- **Without diagrams** - use an [import path without Mermaid](optional-components.md#import-without-mermaid).

## Pale text on a light page

`colorScheme="dark"` changes the colors of the text and of the components. The page keeps its own background. Set a dark one on the container, or pass `light`:

```css
.message {
  background: #0d1117;
}
```

To follow the system or your theme switch, see [Dark mode](custom-typography.md#dark-mode).

<span id="a-table-or-code-block-has-no-buttons"></span>

## Missing table or code buttons

Tables, and code blocks in React and Vue, have no buttons by default. Register the component for [tables](tables.md), [code blocks](code-blocks.md) or [images](images.md).

- If the buttons work but look unstyled, import the stylesheet of the component.
- If they do not appear, look for another `table` or `pre` entry, or a Vue slot, that replaces the component.
- Mantine includes code block buttons. Tables still need `MarkdownTable`.

<span id="a-reference-stays-literal-or-a-footnote-is-missing"></span>

## Missing references or footnotes

Render the complete message in one component to find the cause:

- **It works in one component** - the definition is in another section. Put all sections in one `AIMarkdownDocuments`, with the same `documentId`, stable keys and `blockMemo` enabled. See [Split rendering](documents-and-references.md).
- **It still fails** - a definition such as `[r]: /route-a` must be its own paragraph, outside a code block. Leave a blank line before it. Directly below a footnote such as `[^1]: …`, it becomes part of the footnote. Check that the labels match too.

A code fence or other syntax cannot be split between components. In server HTML, a reference to another section can appear as text until the page has loaded.

<span id="a-link-or-image-url-disappears"></span>

## Missing link or image URLs

Inspect the element:

| HTML                 | Cause                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `<a>` without `href` | Removed by `sanitizeSchema`, or `urlTransform` returned `null` or `undefined` |
| `<a href="">`        | `urlTransform` returned an empty string                                       |

A custom protocol must be allowed in both. See [Links and HTML safety](url-sanitization.md#find-where-a-url-was-lost).

## Server HTML and hydration differ

`content`, `documentId`, `colorScheme` and the other props must be equal on the server and in the first client render. Read browser values, such as saved text, the window size or the system theme, after mounting.

See [React server rendering](react-ssr.md#check-the-first-frames-before-release) or [Vue server rendering](vue-ssr.md).

<span id="long-streamed-documents-slow-down"></span>

## Slow long content

Define options outside render, append text without changing earlier parts, and avoid very long tables. [Performance](rendering-and-performance.md#diagnose-performance-problems) lists symptoms and their causes.

## Deep HTML appears as plain text

HTML nested more than 256 levels deep is shown as text, usually because opening tags are repeated. Normal rendering returns in the next update after the nesting is reduced.

<span id="a-vue-smooth-wrapper-stops-reacting"></span>

## Vue smooth output does not update

Pass a getter to `useSmoothStream`, so that it reads the current values:

```ts
const { content, streaming } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
}));
```

An object created once from `source.value` keeps the first text. The returned fields are computed refs. Read them with `.value` in script.

<span id="prepare-a-reproduction"></span>

## Report a problem

Reduce the problem to one component and one message, remove private content and open a [bug report](https://github.com/ai-markdown/ai-markdown/issues/new/choose) with this information:

```text
Framework and package versions:
Browser, and whether it is a production build:
Complete Markdown source:
Updates in order, including completion or Stop:
Component props, custom components and stylesheets:
Expected result:
Actual result:
```

Report a way around link or HTML sanitization [privately](https://github.com/ai-markdown/ai-markdown/security/advisories/new).
