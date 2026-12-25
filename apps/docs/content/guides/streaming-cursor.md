# Streaming cursor

The cursor marks where new text will appear while an answer is being written. It is off by default in React and Vue. Pass `AIMarkdownStreamingCursor` to `streamingCursor` to turn it on.

## Enable the cursor

<span id="react"></span>
<span id="vue"></span>

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return (
    <div aria-busy={!done}>
      <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
    </div>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <div :aria-busy="!done">
    <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
  </div>
</template>
```

**React + Mantine**

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`. The Mantine stylesheet already contains the cursor styles.

<!-- /framework-tabs -->

Keep `content` equal to the Markdown you have received. The cursor is drawn over the page and is never part of the text, so selecting and copying the answer does not pick it up. It is removed when `streaming` becomes false. With [smooth output](smooth-streaming.md) it stays until the last text is visible.

<span id="accessibility"></span>

The cursor is hidden from assistive technology with `aria-hidden`. Set `aria-busy` on your own message container, as above, to report that the answer is still changing.

<span id="expecting-a-waiting-indicator-before-the-first-token"></span>

Before the first character there is no text to follow, so the cursor stays hidden. Show your own waiting indicator beside or instead of the Markdown component until text arrives. The [chat example](chat.md) includes one.

<span id="the-default-indicator"></span>
<span id="choose-the-default-animation-styles"></span>

## Default animation

The built-in indicator is a dot sized to the current line. After five seconds without a change in the rendered content it becomes a ring, and it returns to a dot when the content changes.

| Import                                  | What you get                                                   |
| --------------------------------------- | -------------------------------------------------------------- |
| `@ai-markdown/styles/markdown.css`      | Default typography and the cursor animation                    |
| `@ai-markdown/styles/cursor.css`        | The cursor animation only, for a page with its own typography  |
| `@ai-markdown/react-mantine/styles.css` | The Mantine integration styles, including the cursor animation |
| None of these                           | A visible dot or ring that does not move                       |

Import one of them. See [Styles](../../../../packages/styles/README.md) for the full list of entry points. The animation changes only opacity and transform, and it runs without rendering the Markdown again.

The ring means that the content has not changed for a while. It cannot tell a slow model from a lost connection. Use your request state for errors, retries and cancellation.

<span id="check-reduced-motion"></span>

When the system asks for reduced motion, the default indicator stops blinking and spinning. The dot and the ring still differ in shape.

<span id="where-the-cursor-stops"></span>

## Cursor position

The cursor follows the last visible text when that text is prose: a paragraph, heading, list item, table cell, blockquote, definition list or inline formatting. If the content ends in something else, the cursor hides. It does not move back to an earlier paragraph.

Stream this answer to see both states:

````md
Run this command:

```sh
pnpm build
```

Then open the page.
````

| Received so far                       | Cursor          |
| ------------------------------------- | --------------- |
| `Run this command:`                   | After the colon |
| The fence is open, or has just closed | Hidden          |
| `Then open`                           | After `open`    |

A hidden cursor does not mean that the request ended.

<span id="definition-aware-anchoring-221"></span>

### Footnotes

While a footnote definition such as `[^n]: text` is being written, the cursor follows the new characters into the footnote list, including a footnote nested in another one. Otherwise the footnote list at the end is skipped and the cursor stays at the end of the main text. If another section renders the shared footnote list, the cursor hides until its own section has text to follow.

<span id="when-the-cursor-hides"></span>

### Hide conditions

| The answer ends in                                           | Why the cursor hides                                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Nothing yet                                                  | There is no character to follow                                                                            |
| Fenced or inline code (`pre`, `code`)                        | A code component may scroll or replace its content                                                         |
| A formula (`.katex`)                                         | The output is positioned markup, not running text                                                          |
| An SVG, such as a Mermaid diagram                            | It is not text                                                                                             |
| `hr`, `br` or `img` as the last element                      | There is no text inside to follow                                                                          |
| An unfinished image, shown as "Generating…"                  | Its label declares `data-aimd-cursor="deny"`. A finished image hides the cursor too                        |
| An element that declares `data-aimd-cursor="deny"`           | Its component says that the text is not prose. See [cursor entry](#cursor-entry-for-your-own-elements-370) |
| An unknown element from raw HTML                             | Only known prose elements are entered                                                                      |
| A link definition being written, `[label]: …`                | It produces nothing visible                                                                                |
| A footnote definition whose list is shown by another section | The new text appears outside this component                                                                |

`MarkdownTable` and `MarkdownCodeBlock` place their content in elements that the cursor does not enter, so it is hidden while the answer ends inside them. A plain Markdown table keeps the cursor in its cells.

<span id="cursor-entry-for-your-own-elements-370"></span>

## Control cursor entry (3.7.0+)

The walk to the last text node enters an element only when its tag is on a fixed list of prose containers. A tag name is a guess; a component you supply knows whether its text is prose. It says so with one attribute, `data-aimd-cursor`:

| Value   | Meaning                                                                         |
| ------- | ------------------------------------------------------------------------------- |
| `allow` | The walk may enter this element, whatever its tag                               |
| `deny`  | The walk does not enter this element. When it is the tail, the cursor is hidden |

An element that declares neither is judged by its tag, and never entered when it is KaTeX output.

```tsx
import { AIMarkdown, AIMarkdownStreamingCursor, type AIMarkdownCustomComponents } from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  // An <aside> is not a prose container by tag, but this one holds the
  // model's prose: let the cursor follow the text into it.
  blockquote: ({ children }) => (
    <aside className="callout" data-aimd-cursor="allow">
      {children}
    </aside>
  ),
  // A <span> is a prose container by tag, but this badge is not the
  // model's text: a link at the tail hides the cursor instead of putting
  // it after "external".
  a: ({ children, href }) => (
    <a href={href}>
      {children}
      <span className="badge" data-aimd-cursor="deny">
        external
      </span>
    </a>
  ),
};

<AIMarkdown content={text} streaming streamingCursor={AIMarkdownStreamingCursor} customComponents={components} />;
```

The rules are short:

- **The declaration covers that element only.** Elements inside an `allow` are judged on their own, so a code block, a formula or an image at the tail of a callout still hides the cursor.
- **`deny` ends the walk.** Nothing below it is looked at, so an `allow` further inside has no effect, and the cursor does not fall back to earlier text. This is the same rule every other hiding tail follows.
- **A declared value comes first.** It decides before the tag list and before the KaTeX check. Any value other than `allow` or `deny` is ignored; the values are case-sensitive.
- **The content root is not asked.** The walk starts at the element that holds the rendered Markdown, so an attribute on that element does nothing. Declare on the elements below it.
- **It is read when the cursor is measured.** Changing only the attribute on an element that is already rendered does not move the cursor until the next token arrives, as with any other [attribute-only change](#known-boundaries).
- **The attribute must reach a DOM element.** A React component that does not pass the prop on to the element it renders drops it. In Vue it falls through to a component's single root element, and not when the component sets `inheritAttrs: false` or renders several roots.
- **Markdown content cannot declare.** The default sanitizer schema removes `data-*` attributes from raw HTML, so only your components decide where the cursor goes. A custom schema that lets `data-aimd-cursor` through hands that decision to the content.

The built-in image renderers use the same attribute. The "Generating…" pill of an unfinished image is a `span` with text and declares `deny`, and so does the wrapper `MarkdownImage` draws its loading and error feedback in, which is why an image tail hides the cursor in every state. An `img` component of your own that renders a text placeholder should declare `deny` on it too.

`CURSOR_ENTRY_ATTRIBUTE` (the attribute name) and the `CursorEntry` type (`'allow' | 'deny'`) are exported from `@ai-markdown/react` and `@ai-markdown/vue` for code that sets the attribute programmatically. React and Vue use the same tag allowlist. Both enter table cells and enter a `div` only when it declares `data-aimd-cursor="allow"`. An adapter built on `@ai-markdown/core` that implements its own cursor applies the same decision with `cursorMayEnter(element)` from `@ai-markdown/core/components`. The list is exported as `CURSOR_SAFE_TAGS`; such an adapter can pass its own as the second argument.

## Custom indicators

Pass a component to `indicator` to change what the reader sees. The shell still finds and follows the text. Define both components once, outside the component that renders the message.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/react';

function MyIndicator({ height, width, lastMutationAt }: AIMarkdownStreamingIndicatorProps) {
  // height/width: rendered size (px) of the last character — match the line.
  // lastMutationAt: performance.now() timestamp when the indicator appeared or content last changed —
  // derive your own stall styling from it if you want one.
  return <span style={{ display: 'block', width: 3, height, backgroundColor: 'currentColor' }} />;
}

// Module scope — both bindings must be referentially stable.
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;

<AIMarkdown content={content} streaming={!done} streamingCursor={MyCursor} />;
```

**Vue**

```vue
<script setup lang="ts">
import { defineComponent, h } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const Bar = defineComponent(
  (props: AIMarkdownStreamingIndicatorProps) => () =>
    h('span', {
      style: { display: 'block', width: '3px', height: `${props.height}px`, backgroundColor: 'currentColor' },
    }),
  { props: ['height', 'width', 'lastMutationAt'] }
);
const BarCursor = defineComponent({ setup: () => () => h(AIMarkdownStreamingCursor, { indicator: Bar }) });
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="BarCursor" />
</template>
```

<!-- /framework-tabs -->

The shell passes three values:

- `height` and `width` are the size in pixels of the last character. They update only when the measurement changes, which can happen with a different character even at the same font size.
- `lastMutationAt` is the `performance.now()` time at which the indicator appeared or the content last changed. Several tokens can share one update. Use it in an effect to add your own stalled state.

The shell aligns the indicator with the top of the character. One that is shorter than `height` must center itself. The default dot uses `marginTop: Math.round((height - size) / 2)`. A full-height bar, as above, needs nothing.

The position is not passed, because the shell applies it directly. Respect `prefers-reduced-motion` if your indicator moves.

<span id="behavior-details"></span>
<span id="integrating-a-custom-typography-wrapper"></span>
<span id="check-your-layout"></span>

## Layout checks

The cursor finds the content through its parent element. A [custom typography component](custom-typography.md#children-dom-structure-and-cursor-placement) must keep the content and the cursor together inside one real element. A Fragment or `display: contents` removes the box that positions are measured from. Put toolbars outside the Markdown so that their text is not taken for the end of the answer.

Try these cases with your own styles:

- A paragraph that wraps, then a heading followed by a paragraph
- A final emoji, and right-to-left text, where the cursor sits to the left of the last character
- A font that loads late, a resized window and content that scrolls
- A footnote that is still being written
- The hidden states: no text, code, math and an image

Know these limits:

<span id="known-boundaries"></span>

- **Style-only changes.** If a class or style change moves the text without resizing the content area or changing any text, the cursor stays at the old position until the next update.
- **A full last line.** The cursor takes no space in the line. When text reaches the edge, the cursor is held inside the container until the next wrap.
- **Transforms.** A scaled ancestor is compensated for. Rotation and skew are not supported.
- **Vertical text.** Vertical writing modes are not supported. The cursor still appears, but its position can be wrong.
- **Server rendering.** The server outputs an invisible wrapper. The indicator appears after the browser measures the text.
- **Several sections in one document.** The cursor appears in every section that is streaming and has the slot. Pass `streamingCursor` to the section receiving text, or use [smooth sections](smooth-streaming.md#multi-chunk-documents-turn-taking), which take turns.
- **Unmeasurable text.** If the browser cannot measure the text, the indicator hides and the text stays readable.

## Why not append a cursor character?

Passing `content + '▍'` puts the cursor into the source, which has three effects:

1. **Every update parses the whole message.** [Incremental parsing](incremental-rendering.md#incremental-parse-prefix-freeze) needs each value to extend the previous one. Removing the character and adding it further on is not an extension.
2. **The character becomes part of formulas, diagrams and code.** An unfinished `$$` block can fail to parse, and a Mermaid diagram receives it as source.
3. **The end of the stream changes the text again.** Removing the character updates the last block even though the answer is the same.

<span id="going-back-to-content---because-its-inline-in-code-blocks"></span>

An appended character does show inside code blocks, where the built-in cursor hides. If you need that look, accept these costs, and keep the character out of the text you save or copy.

## How it works

1. **The slot.** The renderer mounts the `streamingCursor` component after the content while `streaming` is true. It passes no props. The component is compared by identity.
2. **The shell.** `AIMarkdownStreamingCursor` finds the last text node, measures its final character with the Range API, and moves an absolutely positioned holder beside it. It measures again when the content, size, scroll position or fonts change. Positions are written to the DOM directly, so they cause no framework render.
3. **The indicator.** This is the part you see. Replace it with the `indicator` prop.

The stall timer restarts on any change to the content's DOM, including a diagram repaint or an update to shared footnotes. Scrolling and resizing do not restart it.

For Vue-specific details, see [Cursor behavior](../reference/vue.md#cursor-behavior).

<span id="footguns"></span>

## Common mistakes

### Inline slot components

```tsx
// ⚠️ New component identity every render — the slot unmounts/remounts each time,
// resetting detection state and the stall clock.
<AIMarkdown streamingCursor={() => <AIMarkdownStreamingCursor indicator={MyIndicator} />} ... />

// ✅ Module scope.
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;
<AIMarkdown streamingCursor={MyCursor} ... />
```

### Wrapping the indicator in extra text-flow elements

The indicator sits in a zero-height layer that ignores pointer events. No space is reserved for it, so a label or toolbar would cover the text below. Keep the indicator about as large as a character and place anything bigger outside the Markdown component.
