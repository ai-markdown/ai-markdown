# Troubleshooting

Find your symptom, then run its first check. Each section tells you what the check should show and where to go next.

| Symptom                                        | First check                                | Go to                                                                           |
| ---------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------- |
| Text repeats or an old answer enters a new one | Log two consecutive updates                | [Repeated or mixed text](#repeated-or-mixed-text)                               |
| The answer stops halfway                       | Compare the stored source with the page    | [The answer ends early](#the-answer-ends-early)                                 |
| Text keeps appearing after completion or Stop  | See whether the stored source still grows  | [Text after the end](#text-is-still-appearing-after-the-response-finished)      |
| The cursor is missing or does not blink        | Test with a plain paragraph at the end     | [Streaming cursor](#the-streaming-cursor-is-hidden)                             |
| Text or formulas are unstyled                  | Look for the stylesheet in the page        | [Missing styles](#markdown-or-math-has-no-styling)                              |
| A table or code block has no buttons           | Check which component renders that element | [Missing buttons](#a-table-or-code-block-has-no-buttons)                        |
| `[text][label]` or `[^1]` appears literally    | Render the whole answer in one component   | [References and footnotes](#a-reference-stays-literal-or-a-footnote-is-missing) |
| A link cannot be clicked or an image is empty  | Inspect its `href` or `src`                | [Links and images](#a-link-or-image-url-disappears)                             |
| Hydration warning or a different first screen  | Compare the initial content on both sides  | [Hydration](#server-html-and-hydration-differ)                                  |
| Long answers become slow                       | Record which stage grows                   | [Slow documents](#long-streamed-documents-slow-down)                            |
| HTML tags appear as text                       | Look for deeply nested HTML                | [Deep HTML](#deep-html-appears-as-plain-text)                                   |
| A Vue smooth wrapper no longer updates         | Check what the composable receives         | [Vue wrapper](#a-vue-smooth-wrapper-stops-reacting)                             |
| An import fails after an upgrade               | Find the old import in the migration table | [Failed imports](framework-transition.md#find-a-failed-import-or-prop)          |

<span id="start-with-a-fixed-message"></span>

## Basic check

List the installed versions:

```sh
pnpm list @ai-markdown/react @ai-markdown/vue @ai-markdown/react-mantine @ai-markdown/styles
```

The packages you use should all have the same version. Then pass a constant string to the component where the problem appears:

```md
It is **raining**. See the [forecast](https://example.com/forecast).
```

If this message looks right, the installation works. Check how your application builds `content`. If it already looks wrong, check the stylesheet, your custom components and the installation first.

## Repeated or mixed text

**First check.** Log each update before you store it. Suppose the page shows 今天今天下雨 and the log contains:

```text
"今天"
"今天下雨"
```

The second update begins with the first, so the source sends the full text each time. Appending it repeats 今天.

**Fix.** Replace the stored text with each update:

```ts
// Before: content += update;
content = update;
```

**Expected.** The page shows 今天下雨 once, and the text you save is the same. If the updates are 今天 and 下雨 instead, keep appending them. See [deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots).

If the log looks right but the page still repeats text, look for two chat requests in the Network panel. React Strict Mode runs an effect twice in development, so cleanup must cancel the first request and ignore its late updates.

**An old answer enters a new one.** Send a second question while the first is still running. Only the second answer should grow. If both write to the page, give every answer its own request, abort the previous one, and check its signal before each update. The [chat example](chat.md#chat-message-component) does this.

<span id="the-answer-ends-early"></span>

## Output ends early

**First check.** Log the stored source when the response ends, and compare its last characters with the page.

- **The source also stops there.** The problem is in the transport. The connection may have closed before its completion event, or the client may treat the end of one network read as the end of the answer. Use the [SSE checks](reading-sse.md#client-checks).
- **The source is complete.** Look for an unclosed fence, formula or HTML tag near the cut. A display formula that is still open can disappear when `streaming` becomes `false`. See [unfinished formulas](incomplete-markdown.md#formulas).

**Expected.** After completion, the stored source matches the server's full answer, and `streaming` changes to `false` once.

## Text is still appearing after the response finished

**First check.** Log the length of the stored source after completion or Stop.

- **The length is constant.** A smooth renderer is revealing text that arrived earlier. This is expected. The state returned by the smooth hook or composable stays active until the visible text catches up. Call its `flush` to show the available text at once.
- **The length still grows.** The transport is still writing. Abort the request and ignore later updates. Setting `streaming` to `false` does not cancel a request or discard text.

See [Stop, show now or replace](smooth-streaming.md#stop-show-now-or-replace) and [Streaming input](streaming-input.md).

## The streaming cursor is hidden

**First check.** Set `streaming` to `true`, pass `AIMarkdownStreamingCursor` to the `streamingCursor` prop, and end the content with a plain paragraph. React and Vue both need that component.

**Expected.** A dot follows the last character. If it is visible but does not blink, import `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`. The Mantine stylesheet already includes the animation. A system set to reduced motion also stops it.

If the cursor only disappears with your own content, look at the last element. The cursor hides for code, math and images, including unfinished images, and for a definition whose text appears elsewhere. It also hides inside a custom component whose tag is not a prose container, until the component [declares `data-aimd-cursor="allow"`](streaming-cursor.md#cursor-entry-for-your-own-elements-370). It never moves back to an earlier paragraph. See [Streaming cursor](streaming-cursor.md#when-the-cursor-hides) or [Vue cursor behavior](../reference/vue.md#cursor-behavior).

<span id="markdown-or-math-has-no-styling"></span>

## Missing styles

**First check.** Inspect the outer Markdown element. With the default typography it has the class `aimd-typography-root`, and its rules should come from `markdown.css`.

- **React or Vue:** import `@ai-markdown/styles/markdown.css`.
- **Mantine:** import `@ai-markdown/react-mantine/styles.css` after the Mantine styles.
- **Math:** import `katex/dist/katex.min.css` as well. Without it, a formula can appear twice or lose its layout.

**Expected.** Headings, lists and tables have spacing and borders, and `$x^2$` shows one raised 2. The [Styles package](../../../../packages/styles/README.md#missing-styles) covers overrides, fonts and deployment problems. The [Quick start](quick-start.md) has the exact imports.

<span id="a-table-or-code-block-has-no-buttons"></span>

## Missing table or code buttons

Default tables and React or Vue code blocks have no buttons. Copy and download come from optional components.

**First check.** Look for a `table` or `pre` entry in `customComponents`. For table export, register `MarkdownTable` from `@ai-markdown/react/components/table` or `@ai-markdown/vue/components/table`, and import `@ai-markdown/styles/components/table.css`.

**Expected.** “Copy table” and “Download CSV” appear with the table. If they work but look unstyled, the component stylesheet is missing. If they do not appear, look for a later `table` entry or a Vue `table` slot that replaces the component.

Mantine code blocks include their own controls. A custom `pre` replaces them. Mantine tables still need `MarkdownTable`. See [Tables](tables.md), [Code blocks](code-blocks.md) and [Images](images.md) for complete examples.

<span id="a-reference-stays-literal-or-a-footnote-is-missing"></span>

## Missing references or footnotes

**First check.** Render the complete answer in one component.

- **It works there.** The definition is in another section. Put the sections inside one `AIMarkdownDocuments`, give them the same nonempty `documentId`, use stable component keys and keep `blockMemo` enabled.
- **It still fails.** Check the label and its definition. A definition such as `[r]: /route-a` needs its own line, outside a code block.

**Expected.** After mounting, the reference links to its target and footnotes are numbered in page order. Server HTML can still show `[text][label]` when the definition is in another section.

A document wrapper cannot join a fence or other syntax split between components. Unreferenced definitions also follow the configured orphan policy. See [Split answers and shared references](documents-and-references.md).

<span id="a-link-or-image-url-disappears"></span>

## Missing link or image URLs

**First check.** Inspect the element. A blocked link usually keeps its text:

- `<a>` without `href`: the sanitize schema removed the URL, or your `urlTransform` returned `null` or `undefined`.
- `<a href="">`: `urlTransform` returned an empty string. An intentionally empty link looks the same.

**Expected.** An allowed `https:` link keeps its full `href`. A custom scheme needs permission in both stages. [Find where a URL was lost](url-sanitization.md#find-where-a-url-was-lost) covers images and shows the fix. If your own component builds URLs, apply the policy there too.

## Server HTML and hydration differ

**First check.** Log the `content`, `documentId`, `colorScheme` and other rendering options used on the server and in the first client render. They must be equal.

**Expected.** The browser console shows no hydration warning, and the text is the same before and after JavaScript loads.

If they differ, look for a value read from the browser during render, such as saved text, the window size or the system theme. Read it after mounting. Links defined in another section can also change after mounting, without a warning. Follow [React SSR](react-ssr.md#check-the-first-frames-before-release) or [Vue SSR](vue-ssr.md). Your host framework may need additional integration work.

<span id="long-streamed-documents-slow-down"></span>

## Slow long content

**First check.** Record a slow update in the browser's Performance panel. React development builds also list [each Markdown stage](incremental-rendering.md#built-in-stage-timing-dev-builds-only).

**Expected.** Finished paragraphs are reused, and most work belongs to the part that is still growing. Look for the stage that grows with the message: full-text preprocessors, an unfinished block, framework conversion, highlighting, diagrams or layout. Incremental parsing does not make every update proportional only to new characters.

[Find what is slow](rendering-and-performance.md#diagnose-performance-problems) matches what you see to a cause. For code highlighting, see [while code is still arriving](code-blocks.md#behavior-while-streaming).

## Deep HTML appears as plain text

**First check.** Look for HTML nested more than 256 levels deep, often caused by repeated opening tags.

An engine `EngineRawHtmlDepthError` triggers a plain-text fallback for that frame. The next frame attempts normal parsing.

**Expected.** Normal rendering returns once the nesting is reduced. Errors from plugins and handlers do not use this fallback and can still propagate. See [Core error contracts](api/core-engine-contracts.md#core-factories-and-lifecycles).

<span id="a-vue-smooth-wrapper-stops-reacting"></span>

## Vue smooth output does not update

**First check.** Look at the argument of `useSmoothStream`. It should be a getter that reads the current `.value` each time:

```ts
const { content, streaming } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
}));
```

An object created once from `source.value` keeps the original text.

**Expected.** Changing `source.value` updates the returned `content`. Returned fields are computed refs, so read `.value` in render functions or expose them at the top level of the template. The [Vue example](smooth-streaming.md?framework=vue#stop-show-now-or-replace) shows the complete component.

<span id="prepare-a-reproduction"></span>

## Report a problem

If the problem remains, reduce it to one component and one message. Keep the values together, because a different version or update order can hide the bug.

```text
Framework and package versions:
Browser, and whether it is a production build:
Complete Markdown source:
Updates in order, including completion or Stop:
Component props, custom components and stylesheets:
Expected result:
Actual result:
```

Remove private content, then open a [bug report](https://github.com/ai-markdown/ai-markdown/issues/new/choose). If you found a way around link or HTML sanitization, [report it privately](https://github.com/ai-markdown/ai-markdown/security/advisories/new) instead.
