# FAQ

Find the symptom below, or try a fixed message to check basic formatting and links.

<span id="find-a-symptom"></span>
<span id="start-with-a-fixed-message"></span>

## Basic check

Check the installed packages against the [version requirements](getting-started.md#versions).

```sh
pnpm list "@ai-markdown/*" "@mantine/*"
```

Then render a fixed message in the place where the problem appears:

```md
It is **raining**. See the [forecast](https://example.com/forecast).
```

- If it looks right, check how the application builds `content`.
- If it looks wrong, check the stylesheets, custom components and installation.

For errors after an upgrade, see [Migration](framework-transition.md#look-up-an-error).

## Package version conflicts

If npm reports `ERESOLVE` or pnpm warns about unmet peers, [check the installed versions](#basic-check). An unversioned install may select a newer or older version than your app uses. For example, [pnpm 11](https://pnpm.io/blog/releases/11.0) skips releases less than 24 hours old by default (`minimumReleaseAge`).

- **AI Markdown** - Match `styles` or `core` to the installed React or Vue adapter. Match `react-mantine` to `@ai-markdown/react`. See the [styles example](#the-build-cannot-find-ai-markdownstyles) or [upgrade the packages together](getting-started.md#upgrading).
- **Mantine** - If `@mantine/core` and `@mantine/hooks` are both at `9.9.1`, add the missing highlighter with the command below. Substitute your installed `@mantine/core` version.

```sh
pnpm add --save-exact @mantine/code-highlight@9.9.1
```

If the conflicting package is already in `package.json`, set it to the exact version without `^` or `~` and run `pnpm install`. Run `pnpm list` again to compare installed versions. On pnpm 11, `pnpm peers check` reports missing or incompatible peer dependencies.

## Repeated or mixed text

Check whether the API or SDK field contains [deltas or snapshots](streaming-input.md#tell-deltas-from-snapshots). Append deltas with `content += update` and replace the text with `content = update` for snapshots. Two consecutive updates can look the same in either format.

- **Two requests** - React Strict Mode runs effects twice in development. Cancel the first request in the cleanup function and ignore its late updates.
- **Text from an older message** - route updates by message ID. When you retry or replace a message, abort its previous request and ignore any late updates from it. See [Streaming chat](chat.md#chat-message-component).

<span id="the-answer-ends-early"></span>

## Output ends early

Compare the end of the stored text with the page:

- **The stored text is incomplete** - the connection closed early, or the client treats one network read as the end. Use the [SSE tests](reading-sse.md#client-checks).
- **The stored text is complete** - check for an unclosed code fence, formula or HTML tag.

When the [formula preview](incomplete-markdown.md#formulas) ends, an unfinished inline formula returns to source text. An unfinished display formula disappears if it starts with `$$` on its own line at the top level. Inside a blockquote (`> $$`), a list (`- $$`) or an open `math` fence, the formula so far or a KaTeX error remains visible.

## Text is still appearing after the response finished

- **The stored text still grows** - on Stop, abort the request, ignore late updates and set the input `streaming` to `false`. Changing the prop alone leaves the request running.
- **The stored text no longer grows** - [smooth output](smooth-streaming.md#stop-show-now-or-replace) is still revealing received text. To show the rest at once, call `flush()` after `useSmoothStream` has processed `streaming: false`. To discard the rest on Stop, keep only the visible `content`.

## A later section stays empty

In [split rendering](documents-and-references.md), a queued section waits for earlier sections to finish displaying. While it waits, `useDocumentSmoothStream` returns empty `content` and `streaming: false`. Calling `flush()` cannot skip the queue.

Check the earlier sections. Clear `smoothWaiting` (`waiting` in `useDocumentSmoothStream`) when the first text arrives. On completion, Stop or error, set both `smoothWaiting` and `streaming` to `false`, even for [empty sections](smooth-streaming.md#empty-chunks-awaiting-their-first-input).

## The streaming cursor is hidden

- Pass `AIMarkdownStreamingCursor` to `streamingCursor` and set `streaming` to `true`. Both are required in React and Vue.
- The cursor hides after code, formulas, images and some custom components. See [Cursor position](streaming-cursor.md#cursor-position).
- If the dot does not blink, check the [default animation](streaming-cursor.md#default-animation) stylesheet and the system's reduced motion setting. Mantine includes the animation in `@ai-markdown/react-mantine/styles.css`.

<span id="markdown-or-math-has-no-styling"></span>

## Missing styles

Import the stylesheets for your package:

- **Formulas** - `katex/dist/katex.min.css`. Without it, a formula can appear twice.
- **React and Vue** - `@ai-markdown/styles/markdown.css`, after the KaTeX stylesheet
- **Mantine** - `@ai-markdown/react-mantine/styles.css`, after the Mantine styles

For overrides, fonts and deployment, see [`@ai-markdown/styles`](../../../../packages/styles/README.md#missing-styles).

## The build cannot find `@ai-markdown/styles`

Starting with 3.8.0, install `@ai-markdown/styles` separately. Use the exact version of `@ai-markdown/react` or `@ai-markdown/vue` from the [basic check](#basic-check) in the command below. For older versions, see [Migration](framework-transition.md#look-up-an-error).

```sh
pnpm add --save-exact @ai-markdown/styles@3.13.4
```

Mantine needs this package for [optional components](optional-components.md) such as tables and images.

## The build cannot find `mermaid`

The code block component loads diagrams from `mermaid`, which must be installed. Without it, some bundlers stop the build. Vite 7 finishes it, and the page shows "Diagram engine could not load."

- **With diagrams** - for AI Markdown 3.9.0 and later, run `pnpm add mermaid@^12.4.1`. For older versions, follow the framework package’s `mermaid` peer range or see the [Mermaid 12 upgrade notes](release-highlights.md#mermaid-12-upgrade-notes).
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

- **Only unreferenced footnotes disappear** - check `preserveOrphanReferences`. It defaults to `true`. The setting on `AIMarkdownDocuments` overrides each section's setting.
- **References work only in one component** - put all sections in one `AIMarkdownDocuments`, with the same non-empty `documentId`, stable keys and `blockMemo` enabled. See [Split rendering](documents-and-references.md).
- **It still fails** - a definition such as `[r]: /route-a` must be its own paragraph, outside a code block. Leave a blank line before it. Directly below a footnote such as `[^1]: …`, it becomes part of the footnote. Check that the labels match too.

A code fence or other syntax cannot be split between components. In server HTML, a reference to another section can appear as text until the page has loaded.

<span id="a-link-or-image-url-disappears"></span>

## Missing link or image URLs

Check the address in the Markdown, then inspect `href` or `src`.

- **Missing attribute** - `sanitizeSchema` removed it, or `urlTransform` returned `null` or `undefined`. React also omits an empty `src`.
- **Empty attribute** - the source address is empty, or `urlTransform` returned an empty string.

Custom protocols need both checks to pass. See [Debug a missing URL](url-sanitization.md#find-where-a-url-was-lost).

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

Keep the smallest example that still reproduces the problem. For split rendering, keep the document wrapper, section order and IDs. Remove private content and include the following in a [bug report](https://github.com/ai-markdown/ai-markdown/issues/new/choose).

```text
Framework and package versions:
Browser, and whether it is a production build:
Complete Markdown source:
Updates in order, including completion, Stop or failure:
Component props, custom components and stylesheets:
Expected result:
Actual result:
```

Report a way around link or HTML sanitization [privately](https://github.com/ai-markdown/ai-markdown/security/advisories/new).
