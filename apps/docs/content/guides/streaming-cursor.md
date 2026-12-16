# Streaming cursor

The cursor is opt-in in both React and Vue. Pass a shell component to `streamingCursor` to mount it while streaming. The built-in `AIMarkdownStreamingCursor` positions an indicator after the last supported text anchor.

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return (
    <div aria-busy={!done}>
      <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
    </div>
  );
}
```

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

Keep `content` equal to the actual accumulated Markdown. The cursor is separate from the parser input, so copying text, extracting code, and incremental append checks receive the original source. React and Vue share the same default indicator. The dot and stalled ring use `@ai-markdown/styles/cursor.css` for motion and remain visible without it. Both `@ai-markdown/styles/markdown.css` and `@ai-markdown/react-mantine/styles.css` include the animation. When streaming ends the slot unmounts; when no supported anchor exists it remains hidden even if streaming is still active.

For a smooth-stream wrapper, the inner streaming flag remains active until the reveal drains. For a response that has not produced its first character, render a waiting placeholder outside the Markdown component.

## Why not append a cursor character?

Appending a character with `content={content + '▍'}` during streaming affects parsing and rendering in three ways.

1. **It defeats incremental parsing on every frame.** The [prefix-freeze engine](streaming-and-performance.md#incremental-parse-prefix-freeze)'s append gate requires each frame's content to be a pure append of the previous frame's. `c1 + '▍'` → `c1 + delta + '▍'` is never a pure append (the `▍` is removed and re-added), so every frame silently falls back to a full parse.
2. **The character lands inside source-sensitive constructs.** Inside an unclosed `$$` block it breaks the KaTeX parse; inside a streaming mermaid fence it corrupts the diagram source (text-extracting renderers see it).
3. **It invalidates the last block's memo cache every frame**, even when the real content didn't change.

`streamingCursor` avoids all three by construction: the markdown source, the parse pipeline, and the block-memo cache are untouched. The cursor exists purely at the DOM layer.

## How it works

In React the renderer, shell, and indicator divide the work as follows. For Vue positioning details, see [Cursor behavior](../reference/vue.md#cursor-behavior).

1. **The slot** (`streamingCursor?: ComponentType` on `<AIMarkdown>`): the React adapter renders the given component after the content — inside the typography wrapper and both context providers — only while `streaming === true`. No props are injected; the slot controls only _when_ and _where_ the component mounts. Like `Typography`, it is compared by identity: **define it at module scope**.

2. **The positioner shell** (`<AIMarkdownStreamingCursor />`): a zero-height overlay that finds the last text node of the rendered content (a whitelist DOM walk), measures its final character with the Range API (surrogate-pair aware, so emoji tails measure correctly), and imperatively translates an absolutely-positioned holder to sit right after it. Repositioning is driven by three pre-paint signals — a MutationObserver on the content root (tokens, tail-block morphs), a ResizeObserver (container reflow), and `document.fonts.ready` (font swap) — so positioning responds to content and geometry changes without routing x/y coordinates through React state. Actual observer and paint timing remains browser-dependent. Pixels move, not DOM nodes: the cursor never enters the text flow, so select-all/copy never picks it up.

3. **The indicator** (the actual visual): swappable via the shell's `indicator` prop, fed by a three-field contract (see [Custom indicators](#custom-indicators)).

### The default indicator

A blinking dot sized to the current line (taller on headings, smaller on body text). After **5 seconds** without content mutations it cross-fades into a two-tone spinner ring — "still alive, but the stream looks stalled" — and springs back to the dot when tokens resume. Implementation notes that matter to integrators:

- Pure CSS animation (opacity/transform only — no layout properties), so it keeps moving during stalls with **zero re-renders**.
- `aria-hidden="true"` — see [Accessibility](#accessibility).
- Honors `prefers-reduced-motion: reduce`: blink/spin/transitions are disabled; the static dot vs. ring still distinguishes the two states.

## When the cursor hides

Detection is deliberately conservative: if the content tail can't anchor a cursor safely, the cursor hides for those frames and reappears when a text tail returns (the next mutation re-detects). Hiding triggers:

| Tail situation                                                            | Why                                                                                                                                                                                            |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fenced code / inline code (`pre`, `code`)                                 | These are intentionally excluded anchors; a code renderer may own scrolling or replace source text with a different presentation. The overlay itself does not inject text into the code source |
| KaTeX output (`.katex`)                                                   | Position-less generated markup                                                                                                                                                                 |
| SVG (rendered mermaid)                                                    | Not text                                                                                                                                                                                       |
| Raw-HTML-produced unknown elements                                        | Whitelist walk — unknown structure is not entered                                                                                                                                              |
| Void elements (`hr`, `br`, `img` as last node)                            | Nothing to anchor after                                                                                                                                                                        |
| An unfinished image (the "Generating…" pill)                              | The pill declares `data-aimd-cursor="deny"`, so an image tail hides the cursor while it is generating as it does once it is done                                                               |
| An element that declares `data-aimd-cursor="deny"`                        | Its component says the text inside is not prose — see [cursor entry](#cursor-entry-for-your-own-elements-370)                                                                                  |
| Empty content (before the first token)                                    | No text at all — render your own placeholder next to `<AIMarkdown>` if you need one                                                                                                            |
| Vertical writing modes                                                    | Not supported                                                                                                                                                                                  |
| A streaming link-reference definition (`[label]: …` at the tail)          | Renders nothing — there is no glyph to point at                                                                                                                                                |
| A streaming footnote definition whose footer entry lives in another chunk | Under cross-chunk coordination the aggregate footer belongs to the last chunk; the cursor cannot truthfully point into another chunk's DOM                                                     |

Everything else — paragraphs, headings, list items, table cells, blockquotes, definition lists, inline formatting — anchors normally. The rich `MarkdownTable` and `MarkdownCodeBlock` wrap their content in elements the cursor does not enter, so it hides while the tail is inside them.

### Definition-aware anchoring (2.2.1+)

The tail is derived from the **mdast**, not by looking backwards through the DOM. When the text being streamed belongs to a footnote definition (`[^n]: the body streams here…`), the cursor follows it into the footer: it anchors inside that footnote's `<li>` in the (local or aggregate) footer, so the blinking glyph sits where the new characters actually appear. Nested definitions resolve to the deepest one on the last-child chain — a definition inside another definition's body renders in its own `<li>`. When the definition ends and prose resumes, the cursor returns to the body.

## Cursor entry for your own elements (3.7.0+)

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

The shell owns detection/positioning; the indicator owns pixels. Swap the visual without re-implementing any mechanics:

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

In Vue, bind the same `indicator` prop when defining the shell component.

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

Contract semantics:

- `height` / `width` — rendered size of the anchor character, equality-short-circuited: they update when the measured dimensions differ. A different glyph, font, or layout can change them even at the same font size; equality avoids updates when the measurements stay equal.
- **Vertical centering is the indicator's job.** The shell top-aligns its holder to the anchor character's box; an indicator shorter than `height` renders at the top of the line unless it centers itself — e.g. `marginTop: Math.round((height - size) / 2)` for a `size`-tall dot (exactly what the default indicator does). Full-`height` visuals (like the bar in the example above) need nothing.
- `lastMutationAt` — starts when the indicator appears and updates once per relevant DOM mutation batch. Mutation batches and transport tokens do not have a one-to-one relationship. It's a leaf component, so this is negligible — and it's what lets a plain `useEffect` implement stall timers with no subscription machinery.
- Position (x/y) is **not** in the contract. It changes every token and must land in the same frame as the content change, so the shell applies it imperatively. Indicators never need to know where they are.

## Behavior details

- **RTL**: the anchor side follows the anchor paragraph's computed `direction` — in RTL text the cursor sits to the visual left of the last glyph, growing away from the text. Mixed-direction content anchors per-paragraph.
- **Ancestor `transform: scale`** (entrance animations, zoom wrappers) is compensated; rotation/skew ancestors are not supported (position drifts, self-heals on the next mutation).
- **SSR**: the shell renders only an inert, invisible wrapper on the server — detection needs a real DOM. No hydration mismatch, no visible jump.
- **Chunked mode** (`<AIMarkdownDocuments>`): pass `streamingCursor` only to the actively-appending chunk (typically the last). The slot renders wherever `streaming === true`; setting it on a non-final chunk draws a cursor mid-document at that chunk's tail. Unless a footnote definition is streaming (see definition-aware anchoring above), the detector skips the aggregate footnote footer, so the cursor marks the end of the _body_, not the appendix; a streaming definition whose footer entry is rendered by another chunk hides the cursor for those frames.
- **Stall clock semantics**: any DOM mutation under the content root (except the cursor's own) counts as activity — a mermaid repaint or a coordinated footer re-render resets the 5 s clock. The signal means "this message is alive", not strictly "new tokens arrived".

### Accessibility

The cursor is `aria-hidden` in both frameworks. Set `aria-busy` on your application’s message container to communicate streaming activity to assistive technology.

```vue
<div :aria-busy="!done">
  <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
</div>
```

```tsx
<div aria-busy={!done}>
  <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
</div>
```

## Known boundaries

- **Attribute-only reflow blind spot**: a class/style change that re-wraps text without childList/characterData mutations moves the anchor with no observer callback — the cursor sits at the old spot until the next token (self-healing). `attributes: true` observation is deliberately not enabled.
- **Full-width last line**: the inline cursor takes no layout space; when the last line exactly fills the container, real inline content would wrap but the overlay clamps to the container edge instead. Transient (≤ a few px, a few frames), resolves on the next wrap.

## Footguns

### Inline slot components

```tsx
// ⚠️ New component identity every render — the slot unmounts/remounts each time,
// resetting detection state and the stall clock.
<AIMarkdown streamingCursor={() => <AIMarkdownStreamingCursor indicator={MyIndicator} />} ... />

// ✅ Module scope.
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;
<AIMarkdown streamingCursor={MyCursor} ... />
```

### Going back to `content + '▍'` "because it's inline in code blocks"

The character-append hack does render inside code fences (the built-in cursor hides there instead). If that visual matters more to you than parse-pipeline integrity, understand what you're trading: every streaming frame becomes a full parse (incremental parsing permanently gated off), and the character can corrupt math/mermaid sources mid-stream. The hide-on-code behavior is a deliberate trade, not an oversight.

### Expecting a waiting indicator before the first token

Empty content has nothing to anchor to, so the cursor is hidden until the first text arrives. The pre-first-token spinner is one conditional render in your own component — see [Streaming chat: end-to-end](streaming-chat-example.md) — and by owning it you also control its placement (avatar, message bubble, etc.), which an inline cursor can't do anyway.

### Wrapping the indicator in extra text-flow elements

The indicator renders inside a zero-height, `pointer-events: none` overlay. If your custom indicator renders large content (a label, a toolbar), it will overlay the text below the anchor line — the shell reserves **no** layout space. Keep indicators glyph-sized; anything bigger belongs outside `<AIMarkdown>`.

## Integrating a custom typography wrapper

The shell locates the rendered content through its DOM parent. Preserve a real wrapper around the content and cursor siblings; a Fragment or `display: contents` changes the geometry assumptions even if ordinary Markdown still looks correct. Keep the cursor in the same content scope and avoid placing toolbars after the Markdown where a tail walk could mistake them for document content.

To check positioning, use paragraphs that wrap, a heading-to-paragraph transition, RTL text, a final emoji, an asynchronous font load, and a streaming footnote. Also verify the deliberate hidden states: empty text, a code fence, math, and a final image, both while it is generating and once it is done. A hidden cursor in these states does not imply the request ended; the message's status UI owns that information.

When a paragraph or another nested container scrolls, the cursor follows the last character with a 4px gap where the wrapper allows it. Scrolling and resizing leave the stall clock running. If text measurements are unavailable, the indicator stays hidden and the text remains readable.

The built-in stall clock measures DOM activity under the content root, not transport health. Use your request state for errors, cancellation, and retries; a five-second spinner cannot distinguish those outcomes.
