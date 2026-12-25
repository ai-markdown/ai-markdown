# Content Preprocessors

Preprocessing runs in the shared engine. The examples use React imports; Vue exports `createRemendPreprocessor` and `AIMDContentPreprocessor` from `@ai-markdown/vue` and accepts `:content-preprocessors`. See the [Vue guide](../reference/vue.md#component-props) and [package setup](getting-started.md).

A content preprocessor is a synchronous `(content: string) => string` function. It runs before Markdown parsing and is suitable for source-format cleanup: removing a known frontmatter header, translating an application marker, or normalizing a controlled dialect. It receives text, not syntax nodes or React context. Perform asynchronous work before supplying `content`.

## Start with an unfinished answer

A streamed answer often stops in the middle of a construct. The optional [tail repair](#built-in-optional-streaming-tail-repair-createremendpreprocessor) preprocessor closes it for display. Compare the same answer as it grows:

| `content` so far                                                          | Without repair                                        | With repair                               |
| ------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| `Read **the imp`                                                          | Read \*\*the imp                                      | Read **the imp**                          |
| `Read **the important** part and [the gui`                                | Read **the important** part and \[the gui             | Read **the important** part and the gui   |
| `Read **the important** part and [the guide](https://exam`                | `[the guide](` as text, then a link to `https://exam` | Read **the important** part and the guide |
| `Read **the important** part and [the guide](https://example.com/guide).` | The finished link                                     | The same finished link                    |

Repair guesses which markers are unfinished, so turn it off when the answer ends. `Pass **kwargs to the function.` is finished text; repair would make everything after `**` bold.

### Stream-only repair with explicit completion behavior

Select between stable arrays at the call site.

**React**

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return <AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/vue';

defineProps<{ content: string; pending: boolean }>();
const REPAIR = [createRemendPreprocessor()];
</script>

<template>
  <AIMarkdown :content="content" :streaming="pending" :content-preprocessors="pending ? REPAIR : undefined" />
</template>
```

The final update intentionally re-evaluates the original source without synthetic closers. If that source ends in incomplete syntax, the final visual result can change. Keep repair active after completion only when completing such syntax is part of your application's contract.

With smooth streaming, decide whether repair follows source completion or visible-reveal completion. Applying it after `useSmoothStream` with the returned `streaming` flag keeps intermediate revealed prefixes repaired while the backlog drains. Applying it before pacing repairs a different string and can produce different intermediate frames.

## Keep the original separate from the parsed text

A preprocessor changes only what the parser receives. The renderer does not modify `content` or return the processed string. Three versions of one answer can therefore differ:

| Text                    | Example while streaming | Use it for                                          |
| ----------------------- | ----------------------- | --------------------------------------------------- |
| Your accumulated source | `Read **the imp`        | Saving, retrying and copying the answer as Markdown |
| Text sent to the parser | `Read **the imp**`      | Rendering this frame only                           |
| Displayed text          | Read the imp            | Reading, and what a reader copies by selecting it   |

Always append the next network chunk to the source. Appending to a repaired string leaves the synthetic closer in the middle of the answer. When a message is regenerated, replace the source and pass the new string; built-in preprocessing discards its state for the old text. See [Streaming input](streaming-input.md) for completion, replacement and cancellation.

## Execution order

React and Vue remove leading byte order marks (U+FEFF), run LaTeX normalization when `math` is enabled (the default), then call your preprocessors in array order. With `math: false` your first callback receives the source after BOM removal.

```ts
// With contentPreprocessors={[a, b, c]}:
const result = c(b(a(latexNormalizedContent)));
```

For example, the source `Mean: $x$ ok` reaches your callback as `Mean: $$x$$ ok`. Do not assume that it receives the original dollar spelling.

### Leading byte order marks

The BOM strip runs before every other stage and removes the whole run of U+FEFF characters at the start of the content, however many there are. The Markdown parser ignores one leading BOM but reports node positions as if it were not there, while the incremental parser, the block planner and the definition scanner pair those positions with the source string; stripping the characters first keeps both coordinate systems identical. Removing the whole run is a deliberate preprocessing contract rather than raw-parser equivalence: a raw parse of `\uFEFF\uFEFF# Heading` keeps the second BOM as text and yields a paragraph, whereas the pipeline treats a run of leading BOMs as an encoding artifact and renders the heading, and the result no longer depends on how many BOMs a re-encoded file or a re-prefixed stream frame carried. A U+FEFF anywhere else is ordinary text and passes through unchanged. Your preprocessors never see the leading BOMs.

### Callbacks and the formula preview

The [streaming formula preview](markdown-features.md#math-and-incomplete-input) runs separately. No preview marker or temporary TeX completion is passed to your callbacks. If a transform changes the context, for example by wrapping the source in a code fence, the renderer keeps the transformed result and skips the preview when the location is uncertain.

Returning the input unchanged preserves the preview. The preview never restores text your callback received and removed in the current frame. While a display opened by `$$` on its own line remains unclosed, your callback receives only the normalized text before it (possibly an empty string). The preview may still show the unfinished formula, even after a rewind. For excerpts or to limit what readers can see, trim or filter the raw input before passing it as `content`.

### Math normalization details

The built-in stage recognizes supported math delimiters and currency, protects code regions, normalizes bracket-delimited math, and escapes math pipes so they do not become GFM table separators. Inline `$x$` and `\(x\)` normalize to the inline `$$x$$` representation consumed by the configured `remark-math` instance (`singleDollarTextMath: false`). Display math uses line-oriented delimiters.

Known HTML tags are protected from math processing as well (`<span>$</span>100` keeps its dollar). A tag has to parse as one — CommonMark attribute syntax, with `>` allowed nowhere inside it — and never crosses a blank line, so `a<b` in prose does not shield the formula after it.

The literal-content tags `<code>`, `<pre>`, `<kbd>`, `<samp>`, `<math>` and `<svg>` protect their whole paired region, and an opening tag whose closer has not arrived protects everything after it to the end of the input. That is the streaming contract: the closer may still be on its way, and converting a `$` inside the region before it lands would rewrite bytes that later turn out to be code. The same rule applies to a tag that never closes, so in `Use the <code> tag. Then $x^2$` the formula stays literal text for the rest of the document. Mention such a tag as inline code (`` `<code>` ``) or escape it (`&lt;code&gt;`) and the math after it renders.

The stage is inert until the document contains a math delimiter: a `$`, `\[` or `\(` anywhere in the input. Other LaTeX commands are not triggers, because outside a delimited formula they are prose. One visible consequence: the underscore in `\text{a_b}` is escaped only once a delimiter exists somewhere in the document; before that, the input is returned unchanged, and the incremental preprocessor transforms the earlier text when the first delimiter arrives. Both entries produce the same bytes for the same complete input.

Inline math is line-local. A single `$` that is still unpaired when its line ends (`quoted in US$ per unit`) is literal text: it does not open a formula, and pipes on later lines — a table three paragraphs down — are left alone. Only an unpaired `$` on the last line of the input, the streaming tail, has the pipes after it escaped until the line completes.

With math enabled, the source grammar determines whether the formal input truncates an unclosed display. The `streaming` prop enables a separate display preview. It can therefore affect an incomplete static document too. Since the line-start fixes, a doubled dollar in the middle of a prose line is not treated as an opening display block merely because it is unpaired. Such a mid-line `$$` is also bounded by its paragraph, as in remark-math: if the paragraph ends (a blank line) before a closing `$$` arrives, it is literal text and does not pair with the opener of a later display block, so `It costs $$100 per month.` followed by a real `$$ … $$` block no longer truncates that block. Only a line-start `$$` runs on across blank lines, and only such a block, still open at the end of the input, is truncated.

When a display opens with `$$` on its own line, a closing `$$` at the end of the formula moves to its own line. If no valid closer follows, the preprocessor can also remove excess indentation from a standalone `$$` or recover a trailing `% $$`. A percent sign immediately after a digit displays literally, as in `r = 50% $$`. Recovery works at the end of a message and before the next line of text. A later valid closer takes precedence unless that would leave a separate display unpaired.

When a multiline display ends in `$$` or `\]` followed only by sentence punctuation, the punctuation stays outside the formula. A paragraph after `$$.` remains ordinary text. For matched environments such as `$$\begin{aligned}` through `\end{aligned}$$`, both commands stay in the formula body. The same holds for any formula text written on the opening `$$` line, such as `$$\frac{a}{b}` or `$$ E = mc^2` followed by more lines: TeX or an algebraic expression there becomes the first line of the formula, also in block quotes and list items, while plain words stay remark-math metadata (`$$ label`). The streaming preview shows the same lines.

For reliable streaming, put each display delimiter on its own line. In blockquotes and list items, keep the container prefix or indentation on both delimiter lines. Automatic recovery of misplaced closers does not cover blockquotes, a display that starts on a list marker line, deep list indentation, or a closing `$$` followed by prose on the same line.

A multiline display starting with `\[` at the beginning of a line keeps the formula text on that line when `\]` ends the last line. Paired `\[` and `\]` on their own lines can also enclose blank lines and indented math. In a table formula, `\verb|x|` keeps the literal `x` in one cell, including inside inline HTML such as `<b>`.

Inside a display formula, the `$$` in `\verb+$$+` is literal. A line containing `$$` in a Markdown indented code block is also code. The formula, following text and code block are preserved when a streamed message is opened again.

Each mounted React or Vue renderer owns an incremental LaTeX preprocessor. Appending indented lines reuses Markdown block parsing state. Replacing earlier text or changing `enginePlugins` resets the state. The result must match `preprocessLaTeX(text, { enginePlugins })` on the same complete input. Both paths enable definition lists by default, so an indented line inside a definition can still contain a formula. Your functions still receive the entire normalized string on every content change, so each full-string pass still has a cost.

Both adapters skip preprocessing for empty input. Render an empty-message placeholder in the application.

## Built-in optional: streaming tail repair (`createRemendPreprocessor`)

The library ships an opt-in factory wrapping [`remend`](https://www.npmjs.com/package/remend) (the markdown-termination engine extracted from Vercel's Streamdown; zero-dependency, Apache-2.0) that repairs recognized incomplete constructs. The [opening example](#start-with-an-unfinished-answer) shows its effect and how to stop it at completion. To keep repair on for the whole life of a component:

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

// Module scope — see “Reference stability” below.
const PREPROCESSORS = [createRemendPreprocessor()];

<AIMarkdown content={streamed} streaming contentPreprocessors={PREPROCESSORS} />;
```

The factory is opt-in at runtime. Whether unused repair code is removed from a particular application bundle depends on the published build and the consuming bundler; inspect the built bundle before claiming a size reduction.

What it repairs: bold/italic/bold-italic, inline code, strikethrough, links, images, setext-heading ambiguity, stray `>`/`~` false positives. An unfinished HTML tag at the end is held back, so `x <div` displays as `x`. It is intended to preserve already complete Markdown, but its repair rules are dependency-version-specific. Keep representative completed and intentionally incomplete inputs in your integration checks when upgrading it.

Two defaults differ from stock `remend`, one overridable and one not:

- `linkMode: 'text-only'` (overridable; `undefined` keeps it) — remend's own default substitutes a `streamdown:incomplete-link` placeholder URL for half-streamed links, but this library's URL sanitizer strips unknown protocols, which would leave a dead `<a>` for the duration of the stream. Text-only renders the link text plainly until the real URL arrives. Pass `{ linkMode: 'protocol' }` if you handle the placeholder scheme yourself: allow the `streamdown` protocol in `urlTransform` and `sanitizeSchema`, and render it in a custom `a` component.
- `katex`/`inlineKatex`: forced **off** (not overridable, removed from the option type) — when enabled, the built-in LaTeX preprocessor runs first and already owns `$`/`$$` handling, including truncating unclosed `$$` tails. Two writers on the same delimiters would fight.

### Streaming images

On frames where remend recognizes an unfinished image and emits its marker, the engine produces an `img` node with the original `alt`, `data-status="generating"`, and no `src`. React and Vue show an image icon beside **Generating…** in a pill. Once the inline image syntax is complete, the image component receives the sanitized `src`, the generating attribute disappears, and the browser can start the download.

The pill depends on `streaming`. While `streaming` is true, an unfinished image is still generating. Once the message has ended, its URL will never arrive, so the pill is gone and the image is one that failed. The default renderer outputs a plain `<img>` with the `alt` and no `src`, which the browser presents like any image it could not load. The rich `MarkdownImage` shows its image box in the failed state, the same one it shows for an image that could not be loaded: the error icon, `labels.loadFailed` with the `alt`, and `role="alert"`. Pass `streaming` whenever content is still arriving; without it an image shows as failed on every frame in which its URL is incomplete. A custom image component receives `data-status="generating"` in both cases and decides with the `streaming` it reads itself (`useAIMarkdownState().streaming` in React and Vue; Vue also passes it to components that declare a `streaming` prop).

A frame ending in `![alt]` can be a valid shortcut reference. It displays as source text when it has no matching definition. A reference-style image receives its `src` as soon as its definition is valid, even if the next frame extends the URL.

Custom image renderers can handle both generating and complete images. Read the attribute from React props or Vue `attrs`. Both can use `isGeneratingImage` from `@ai-markdown/core/components` to avoid a literal string comparison.

```tsx
import AIMarkdown, {
  type AIMarkdownCustomComponents,
  createRemendPreprocessor,
  useAIMarkdownState,
} from '@ai-markdown/react';

const preprocessors = [createRemendPreprocessor()];
const components: AIMarkdownCustomComponents = {
  img: function Image({ node: _node, ...props }) {
    const { streaming } = useAIMarkdownState();
    if (!('data-status' in props) || props['data-status'] !== 'generating') return <img {...props} />;
    return streaming ? (
      <span role="status" data-aimd-cursor="deny">
        Generating…
      </span>
    ) : (
      <img alt={props.alt} />
    );
  },
};

<AIMarkdown
  content={streamed}
  streaming={pending}
  contentPreprocessors={preprocessors}
  customComponents={components}
/>;
```

In Vue, an image component can read the attribute from `attrs`.

```vue
<script setup>
import { defineComponent, h } from 'vue';
import { AIMarkdown, createRemendPreprocessor, useAIMarkdownState } from '@ai-markdown/vue';

defineProps({ streamed: String, pending: Boolean });
const preprocessors = [createRemendPreprocessor()];
const components = {
  img: defineComponent({
    inheritAttrs: false,
    setup(_, { attrs }) {
      const state = useAIMarkdownState();
      return () => {
        if (attrs['data-status'] !== 'generating') return h('img', attrs);
        return state.streaming
          ? h('span', { role: 'status', 'data-aimd-cursor': 'deny' }, 'Generating…')
          : h('img', { alt: attrs.alt });
      };
    },
  }),
};
</script>

<template>
  <AIMarkdown
    :content="streamed"
    :streaming="pending"
    :content-preprocessors="preprocessors"
    :custom-components="components"
  />
</template>
```

For built-in loading and error feedback, register `MarkdownImage` from the adapter’s `/components/image` entry and import `@ai-markdown/styles/components/image.css`. To translate the chip, register `createMarkdownImage({ labels: { generating: '生成中…' } })` as the image component. Its `placeholder` icon option also applies during generation. The pill is `.aimd-image-generating` in both, present during SSR, styled by `@ai-markdown/styles/image-generating.css`, which `@ai-markdown/styles/markdown.css`, `@ai-markdown/styles/components/image.css` and Mantine’s `styles.css` include.

The marker travels as `data-status` through the sanitizer. A `sanitizeSchema` that is not derived with `extendSanitizeSchema`, or that replaces the `img` allowlist, drops it, and an unfinished frame then renders an `img` without `src`.

### Interactions with the streaming optimizations

- **Block-level memoization** (`blockMemo`, default on): zero conflict. Repairs only affect the tail; earlier blocks' bytes — and therefore their memoized hast — are untouched.
- **Incremental parsing** (`incrementalParse`): partial discount. A frame whose tail was repaired is not a byte-append of the previous frame, so the engine's append gate falls back to a full parse for exactly the frames sitting inside an unterminated construct. The fallback is per-frame, not sticky — splicing resumes as soon as the construct closes in the real bytes. Typical prose streams degrade on a minority of frames; heavily-inline content degrades more. Both flags stay correct in combination; you are trading some splice hits for mid-stream visual completeness.

### Footguns

- **Create the preprocessor once** (module scope or `useMemo`). A fresh factory call per render defeats `contentPreprocessors`' stable-value memoization and re-runs the whole pipeline every frame.
- **Measure repair cost over the whole input.** The caller slot invokes remend with the complete string on each update. Profile long prose, code-heavy input, and incomplete inline syntax under your actual reveal cadence.
- **Don't apply it to static content.** Finished text can contain an opening marker with no closer. Repair makes the end of `Pass **kwargs to the function.` bold, turns the end of `Set the _private field` italic and displays `Index a[0` as `Index a0`. Reserve it for streaming UIs, or [swap it out when the stream ends](#stream-only-repair-with-explicit-completion-behavior).
- **Unfinished emphasis around a formula hides its preview.** For `**Mean: $\frac{a+b}{c`, repair adds `**` after the open formula. The renderer then cannot place the preview, so the TeX source appears in bold until the closing `$` arrives. A formula outside unfinished emphasis keeps its preview.
- **Repair runs after `preprocessLaTeX`** (it lives in the caller slot). In the rare mid-stream frame where an unterminated code span contains currency (`` `$100 and… ``), the LaTeX pass may escape the `$` before the span is closed by the repair — a transient artifact on that frame only; it self-heals when the real closing backtick streams in.

---

## Recipes

### Strip YAML frontmatter

```tsx
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/react';

const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end < 0 ? content : content.slice(end + 5);
};
const PREPROCESSORS = [stripFrontmatter];

<AIMarkdown content={raw} contentPreprocessors={PREPROCESSORS} />;
```

| Input                            | While streaming or complete                         |
| -------------------------------- | --------------------------------------------------- |
| `---⏎title: Report`              | The unfinished header is shown: a rule and its text |
| `---⏎title: Report⏎---⏎`         | Nothing; the header is complete and removed         |
| `---⏎title: Report⏎---⏎# Result` | The heading "Result"                                |

`⏎` stands for a newline. The unfinished header is visible for a few frames because the function cannot know yet whether a closing marker will arrive. If that matters, hold the header back before passing `content`, and release it as text if the stream ends without a closing marker.

The opening check limits this transform to a header at offset zero, and the closing search avoids consuming a partial header. Add explicit CRLF or end-of-file closing-marker support if your source format requires it. Neither this implementation nor an arbitrary regex is a general frontmatter parser.

### Normalize curly quotes back to straight

The library enables SmartyPants by default, which converts straight quotes to curly. If your downstream tooling (e.g. an `<input>` autocomplete) expects straight quotes, undo it _before_ the pipeline sees them by filtering `smartypants` out of `enginePlugins` (see [the filter idiom](cjk-typography.md#engineplugins-replaces-the-array)) — preprocessors run too early to undo decisions the remark plugins haven't made yet.

### Auto-link bare URLs that the model emitted without `<…>`

Most bare URLs need no preprocessor. GFM already leaves the final period out of `see https://example.com.`, and the engine ends a link at fullwidth punctuation, so `见 https://example.com，然后` links `https://example.com` only.

The remaining case is Chinese text attached directly to the URL. In `见https://example.com然后`, the words after the address join the link. If your source never contains URLs with unencoded Chinese characters, rewrite the address as an explicit autolink:

```ts
// Matches only when Han text, or one ASCII punctuation mark and Han text, directly follows the URL.
const GLUED_URL = /(?<![<([\w])https?:\/\/[!#-;=?-~]*[\w/](?=[.,;:!?]?\p{Script=Han})/gu;
const separateGluedUrls: AIMDContentPreprocessor = (content) => content.replace(GLUED_URL, '<$&>');
```

The example becomes `见<https://example.com>然后`, and only the address is linked. URLs already inside `<…>` or a Markdown link destination are left alone. The cost is that `https://zh.wikipedia.org/wiki/数学` is cut before `数学`, and a matching URL in a code block is rewritten too.

### Convert `\n\n\n+` (too many blank lines) to standard paragraph breaks

```ts
const normalizeBlankLines: AIMDContentPreprocessor = (content) => content.replace(/\n{3,}/g, '\n\n');
```

Apply this only to a source format where those blank lines are expendable. The global replacement also changes fenced code and can affect list layout and source positions. Fewer source bytes do not by themselves establish a cache improvement; benchmark the resulting stream, including transitions as a blank-line run grows.

### Replace `[[wikilink]]` syntax with standard markdown links

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

A common request for assistants that produce Obsidian-style output. `See [[Release notes]].` becomes a link to `/wiki/Release%20notes`, which still passes through sanitization and your custom link component. The same text inside a code fence is rewritten too; see [the limits of text transforms](#when-a-preprocessor-is-the-wrong-tool).

### Translate LLM-specific markers ("[end of stream]", citation tags, etc.)

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

Useful when an upstream LLM emits sentinels you don't want surfaced.

### Multi-step pipeline

```ts
const pipeline: AIMDContentPreprocessor[] = [
  stripFrontmatter,
  normalizeBlankLines,
  stripStreamMarkers,
  wikiLinks,
];

<AIMarkdown content={raw} contentPreprocessors={pipeline} />
```

Compose by ordering, not by combining functions inside one preprocessor — this keeps each step testable in isolation.

---

## Reference stability

`contentPreprocessors` is a **`WARN_ONLY`** prop in the stability firewall (see [streaming and performance → the function-valued exception](streaming-and-performance.md#the-function-valued-exception-urltransform-contentpreprocessors)): a function array cannot be deep-compared, so there is no deep-equal safety net. An inline array is a fresh identity every render — it re-runs preprocessing on a parent render even when source text is unchanged; downstream work is invalidated when the resulting string or other dependencies actually change; development builds warn after a few identity flips within a short window. Use a stable module binding for fixed transforms, or `useMemo`/`useCallback` with complete dependencies for dynamic ones:

```ts
// ✅ Stable identity — the chain runs only when `content` changes.
const PREPROCESSORS: AIMDContentPreprocessor[] = [stripFrontmatter, normalizeBlankLines];

function App({ content }) {
  return <AIMarkdown content={content} contentPreprocessors={PREPROCESSORS} />;
}
```

A function declaration is stable only if its enclosing scope is stable. A function declared inside a component is recreated on that component's render. Memoize a closure when it must capture state; do not freeze an old closure merely to keep a cache warm.

---

## When a preprocessor is the wrong tool

Preprocessors operate on raw text. They can't see the parsed AST or tell a code block from a paragraph. The `wikiLinks` recipe above receives this input:

````markdown
See [[Release notes]].

```text
[[Release notes]]
```
````

It changes both lines, so the code sample displays `[Release notes](/wiki/Release%20notes)` instead of the syntax it was meant to show. Choose the layer by what you need to change:

- **Source text** in a format you control: a preprocessor.
- **Appearance or behavior of an element**: [React custom components](custom-components.md) or [Vue mapped components and slots](vue-customization.md). They receive the parsed element and never confuse it with code text.
- **Shipped optional syntax**: [`enginePlugins`](markdown-features.md#selectable-engine-plugins).
- **New syntax**: an AST-aware pipeline with its own correctness tests.

React and Vue expose a sealed plugin selection, not arbitrary remark/rehype injection. The boundary scanner and equivalence tests cover that selected grammar. A [React integration package](extending-via-subpackage.md) composes public slots and providers; it does not open a hidden plugin slot. Propose a new syntax feature upstream, or own a separate engine integration and its validation when a different grammar is required.

---

## Footguns

### Mutating shared state inside a preprocessor

Preprocessors are called during render. Mutating module-level state from inside one causes inconsistencies under React's concurrent rendering (an aborted render may have partially mutated and never rolled back):

```ts
// ⚠️ Mutating shared state inside a preprocessor.
let callCount = 0;
const counting: AIMDContentPreprocessor = (content) => {
  callCount++; // visible to other parts of the app, not safe under concurrent rendering
  return content;
};

// ✅ Preprocessors should be pure.
```

### Preprocessor that depends on streaming-state

If your transformation differs based on `streaming === true/false`, encoding that into a preprocessor is awkward — preprocessors don't receive render state. Two cleaner options:

1. **Keep the transformation in the preprocessor unconditionally.** Most cleanup transforms (frontmatter strip, blank-line normalize) are safe to run on partial streamed input.
2. **Move the decision to the call site.** Pre-compute the desired `content` string upstream of `<AIMarkdown>`.

```tsx
function StreamingDoc({ rawContent, isStreaming }) {
  const content = useMemo(() => (isStreaming ? rawContent : finalCleanup(rawContent)), [rawContent, isStreaming]);
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

### Preprocessor that's expensive on long inputs

The library re-runs the preprocessor chain whenever `content` changes — which during streaming is on every chunk. A preprocessor that does `O(n²)` work per call will be the dominant cost.

For very large documents, use cheap, single-pass regex transforms; profile with React DevTools before optimizing.

## Verification and source locations

For each transform, test empty input, partial headers or markers, a completed document, and the same text inside code fences. For streaming use, compare a sequence of accumulated prefixes rather than independent deltas. Include a replacement update: append-aware functions must discard stale state when a message is regenerated.

The orchestration lives in [`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts), with the per-instance wrapper created in [`react/src/index.tsx`](../../../../packages/react/src/index.tsx). [`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) owns normalization and its incremental implementation; [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts) fixes the repair options. The LaTeX entry-equivalence and soft-atom differential suites test the built-in implementations against their reference paths. They do not validate arbitrary caller functions.
