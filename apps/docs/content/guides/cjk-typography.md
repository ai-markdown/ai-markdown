# CJK Typography

React and Vue share parsing, Pangu spacing, typography variants and CSS tokens. Import `pangu` from `@ai-markdown/react/plugins` or `@ai-markdown/vue/plugins`. For `@ai-markdown/vue@3.10.0`, see the [version-specific imports](framework-transition.md#vue-adapter-migration).

CJK rendering combines three separate concerns: recognizing Markdown delimiters beside Chinese, Japanese, or Korean punctuation; adding optional spaces at mixed-script boundaries; and laying out the result with an appropriate font and line height. The library supplies parser extensions and default typography, while your application chooses language, fonts, and editorial spacing policy.

This guide distinguishes those responsibilities so that a punctuation problem is not treated as a CSS problem, and a line-break policy is not attributed to the wrong plugin. It also documents the limits of `==highlight==`, which does not use the CJK emphasis extension's delimiter rules.

## See what changes in one message

This source mixes Chinese, Latin letters, digits, quotes, code and a ruby annotation:

```markdown
他说"用React19重构",运行`npm run build`。
注音：<ruby>漢<rt>kan</rt></ruby>字，**「重点」**已完成。
```

`enginePlugins` changes the first line only:

| Selection             | First line as rendered                        |
| --------------------- | --------------------------------------------- |
| Default               | 他说 “用 React19 重构”, 运行`npm run build`。 |
| Without `pangu`       | 他说“用React19重构”,运行`npm run build`。     |
| Without `smartypants` | 他说 "用 React19 重构", 运行`npm run build`。 |
| Without both          | 他说"用React19重构",运行`npm run build`。     |

In all four cases the text inside the code span is unchanged, the source line ending becomes `<br>`, the ruby annotation is kept and `**「重点」**` is bold. Neither plugin turns the ASCII comma into a fullwidth one. If your style guide requires that, change the source or the prompt.

## What works out of the box

| Feature                                                             | Plugin                                                 | Default                      |
| ------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------- |
| Emphasis delimiter recognition beside CJK punctuation               | `remark-cjk-friendly`                                  | ✅ Always on                 |
| GFM strikethrough delimiter recognition beside CJK punctuation      | `remark-cjk-friendly-gfm-strikethrough`                | ✅ Always on                 |
| Bare URLs end at fullwidth punctuation                              | built into the engine                                  | ✅ Always on                 |
| Auto-insert spaces between CJK and half-width characters (pangu)    | `remark-pangu`                                         | ✅ On by default; toggleable |
| Smart punctuation (SmartyPants) — curly quotes, em-dashes, ellipses | `retext-smartypants` per block, after a CJK quote pass | ✅ On by default; toggleable |
| HTML comment removal                                                | built into the engine (`removeComments`)               | ✅ On by default; toggleable |

A bare URL, `www.` address or email address ends at the first of `。．，、？！：；（）【】「」『』〈〉《》“”‘’`: `见 https://example.com，然后` links `https://example.com` only, and `https://example.com/a、https://example.com/b` is two links. Explicit forms are taken as written: `<https://example.com，然后>` and `[text](https://example.com，然后)` keep the whole destination.

The parser extensions are installed through their `parseOnly` entry points. They affect how Markdown is recognized and do not themselves remove soft line breaks. The selected transforms run when the relevant source is parsed or transformed; incremental parsing can reuse the settled prefix, so this is not necessarily a full-document plugin run on every React render.

---

## What pangu spacing does

CJK characters are full-width; Latin letters and digits are half-width. Without a separator, mixed-script text looks visually cramped:

```text
今天我用React19重构了项目             ← source
今天我用 React19 重构了项目           ← mixed-script spacing
```

`remark-pangu` (controlled by the `pangu` engine plugin) applies its mixed-script spacing rules, inserting regular ASCII spaces at supported CJK/Latin boundaries. The space appears in the rendered HTML; it's not a CSS visual hack, so it survives copy-paste, screen readers, and downstream processing.

### Turning pangu off

Pass `text="今天我用React19重构了项目"` to either component to preserve the original spacing.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

export function Answer({ text }: { text: string }) {
  return <AIMarkdown content={text} enginePlugins={withoutPangu} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

defineProps<{ text: string }>();
const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
</script>

<template>
  <AIMarkdown :content="text" :engine-plugins="withoutPangu" />
</template>
```

<!-- /framework-tabs -->

> Note that a passed `enginePlugins` array **replaces** the default selection wholesale (it isn't merged). The `filter` idiom above is the recommended way to turn off exactly one plugin while keeping the rest.

### When to keep pangu off

- Content that's **already pre-spaced** by an upstream pipeline. Pangu normally preserves existing separation rather than adding a second space, so this may simply be redundant work.
- Content where the model is mid-token-streaming and intermediate states would be jarring — though in practice pangu is fast enough that this rarely matters.
- Tests that need to assert exact byte-for-byte content match without pangu's added whitespace.

Keep the default when its output matches your editorial rules. Japanese and Korean applications may choose a different spacing convention; compare representative sentences and punctuation before deciding.

---

## Quotes beside CJK text

SmartyPants decides whether a straight quote opens or closes from the token before it, and a Han, kana or hangul character is a word to it, so on its own it would make both quotes of `中文"引号"中文` closers. The `smartypants` plugin therefore first pairs straight single and double quotes beside CJK characters (Han, kana, hangul, CJK punctuation and fullwidth forms). SmartyPants handles the remaining quotes and converts TeX punctuation. Pangu then applies its spacing rules around curly double quotes and leaves curly single quotes alone.

| Source                 | Rendered text            |
| ---------------------- | ------------------------ |
| `中文"引号"中文`       | `中文 “引号” 中文`       |
| `中文'引号'中文`       | `中文‘引号’中文`         |
| `中文 '引号' 中文`     | `中文 ‘引号’ 中文`       |
| `中文"English"中文`    | `中文 “English” 中文`    |
| `中文"多"个"引号"了`   | `中文 “多” 个 “引号” 了` |
| `他说："你好。"`       | `他说：“你好。”`         |
| `English "quote" 中文` | `English “quote” 中文`   |
| `it's`, `'90s`         | `it’s`, `’90s`           |
| `台北's population`    | `台北’s population`      |
| `术语're-entry'在此`   | `术语‘re-entry’在此`     |
| `'90s的音乐`           | `’90s 的音乐`            |
| `选中'*90s*'标签`      | `选中‘90s’标签`          |
| ` ``中文'' `           | `“中文”`                 |

A quote opens at the start of a block, after whitespace or after an opening bracket. Otherwise it closes at the end of a block, before whitespace or closing punctuation (`）」，。！？；：`), or after a non-CJK letter or number. Between other characters, quotes of each kind alternate. Pairing spans emphasis, strong, strikethrough, links and line breaks within a paragraph, heading, table cell or definition term. Each block starts with both quote kinds closed. An unclosed quote (`中文"引号`) stays an opening quote until its closer arrives, the normal state of a streaming frame.

A single quote between CJK and a Latin letter or decade (such as `90s`) can be an apostrophe. The same applies to a quote before a decade followed by CJK. It opens only when no single quotation is open and a closer is available later in the block. Otherwise it becomes an apostrophe (`’`), as in `台北’s population` and `他写‘台北’s 夜景’为题`. While a frame streams, `用's` therefore shows an apostrophe until the closing quote of `用's'表示` arrives.

To find an available closer, the plugin reads single quotes from right to left, skipping adjacent pairs. A definite closer adds to the count, and a definite opener uses one if available. Among the remaining marks, the scan skips possible apostrophes. Each other ambiguous quote uses an available closer or supplies one. This lets the quote between `好` and `然` close the mixed-language term in `他说'Python很好'然后走了`.

Two adjacent straight single quotes close and reopen a single quotation, as in `把‘甲’‘乙’连起来`. When no single quotation is open, SmartyPants reads the two marks as a TeX closing double quote.

Code spans, fenced code, raw HTML, math and images keep their straight quotes and count as neither whitespace nor CJK to a quote beside them (`中文"` + a code span + `"中文` pairs around the code). The pass only rewrites text nodes whose content changes, never moves text between nodes and never moves a position, so incremental parsing can reuse a settled prefix.

---

## Line-breaking semantics

The production chain always includes `remark-breaks`. Within a paragraph, a source line ending therefore becomes a rendered `<br>`; the CJK plugins do not join the lines. Both CJK extensions use their parsing-only entry points, which patch delimiter recognition without installing a soft-break removal transform.

| Source inside a paragraph       | Resulting structure                       |
| ------------------------------- | ----------------------------------------- |
| `这是一段\n中文内容`            | `这是一段<br>中文内容`                    |
| `English with\na soft break`    | `English with<br>a soft break`            |
| `中文 mixed with\nEnglish text` | A line break between the two source lines |

Here `\n` denotes an actual newline in the input. A blank line still separates blocks, and code blocks retain their own whitespace semantics. Browser wrapping caused by a narrow container is different again: it depends on CSS, font metrics, and available width. The default typography root sets `word-break: normal`; Korean applications that prefer `keep-all` can restore it as described in [Custom typography](custom-typography.md#wrapping-inside-a-chat-bubble).

The CJK extensions matter for examples such as `前面**「重点」**后面` and the corresponding `~~…~~` form. They let the parser recognize emphasis or strikethrough around punctuation in places where the unpatched delimiter rules would leave literal markers. They do not provide fonts, change East Asian glyph widths, or define a browser line-wrapping algorithm.

There is no public switch for the always-on break or CJK parser plugins. If an upstream source inserts editorial newlines that should not be displayed, normalize that source before rendering using a rule appropriate to its format. Do not remove all newlines indiscriminately: fences, tables, lists, and block boundaries depend on them.

## Fonts and CSS

The default typography variant doesn't pin a specific CJK font — it lets the OS pick from your system fallback chain. This is intentional: rendered Chinese text looks best when it uses each user's preferred system font (e.g. PingFang on macOS, Microsoft YaHei on Windows, Source Han Sans on Linux).

If you want a specific CJK font, override the font-family tokens:

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Han Sans SC', 'Noto Sans CJK SC', sans-serif;
  /* The body font isn't a separate token — set it on the typography root directly: */
  font-family: 'Source Han Sans SC', 'Noto Sans CJK SC', sans-serif;
}
```

For monospace inside code blocks, the existing `--aimd-font-family-monospace` token handles it — but if you want CJK characters inside `<code>` to use a different fallback than Latin chars, browsers handle this automatically via the font's CJK glyphs. The token only matters when your monospace font has no CJK glyphs and you want a CJK-capable fallback:

```css
[data-aimd-variant='default'] {
  --aimd-font-family-monospace: 'Fira Code', 'Noto Sans Mono CJK SC', monospace;
}
```

See [Design tokens](design-tokens.md) for the full token surface.

---

## Line height for CJK

CJK characters are visually denser than Latin — at the same nominal line-height, CJK text looks tighter and harder to read. The default `--aimd-line-height` is tuned for mixed-script content; for **CJK-dominant** layouts (e.g. a Chinese-only blog rendered through `<AIMarkdown>`), bump it slightly:

```css
[data-aimd-variant='default'] {
  --aimd-line-height: 1.8; /* shipped default: 1.55; choose the value for your actual font */
}
```

This is a personal/brand decision; there's no "correct" value.

---

## Ruby annotations (furigana / zhuyin)

`<ruby>`, `<rt>`, and `<rp>` are in `rehype-sanitize`'s `defaultSchema.tagNames`, so they survive the library's sanitization without any extra configuration. Inline HTML in your markdown just works:

```markdown
<ruby>漢<rt>kan</rt></ruby>字
```

Tag support and attribute support are separate decisions. The default schema keeps shared attributes such as `lang`, so `<rt lang="ja">` needs no configuration. It removes `class`. To style annotations by class, extend the schema:

```ts
import { extendSanitizeSchema } from '@ai-markdown/react'; // or '@ai-markdown/vue'

const SCHEMA = extendSanitizeSchema((s) => {
  s.attributes ??= {};
  for (const tag of ['ruby', 'rt', 'rp']) {
    s.attributes[tag] = [...(s.attributes[tag] ?? []), 'className'];
  }
});
```

Pass it as `sanitizeSchema={SCHEMA}` in React or `:sanitize-schema="SCHEMA"` in Vue. With it, `<rt lang="ja" class="reading">` keeps both attributes.

> Browsers without ruby layout support (rare) fall back to the `<rp>` content (`(` / `)` parentheses). This is the HTML spec's intended degradation path — the library doesn't override it.

---

## What's intentionally NOT done

The library does **not**:

- **Vertical writing (`writing-mode: vertical-rl`)** — supported by CSS, but `<AIMarkdown>` doesn't set it. If you want vertical Chinese/Japanese text, apply `writing-mode: vertical-rl` to a parent container (or to the typography root via your own CSS). All the spacing tokens stay valid.
- **CJK-specific syntax extensions** (e.g. 「」 as quote delimiters) — these would diverge from CommonMark and aren't on the roadmap.
- **CJK flanking for `==highlight==`** — `remark-cjk-friendly` patches emphasis (`*`, `_`) and its companion patches GFM strikethrough (`~~`), but nothing patches `==`, so it keeps CommonMark's unpatched delimiter rules. Where full-width punctuation sits immediately inside the delimiters, `**` and `~~` pair and `==` does not: `前面**「重点」**后面` renders bold, `前面==「重点」==后面` renders literal `==`. This is deliberate. `==` is neither CommonMark nor GFM — it is an extension whose value is that the same source renders the same way in Obsidian, VitePress and the rest, and relaxing it here would break exactly that. Two shapes do pair, if you need `==` specifically: put the punctuation outside the delimiters (`前面「==重点==」后面`, `前面==重点==。后面`), or put a space on **both** sides of the delimiters (`前面 ==「重点」== 后面` — one side is not enough). Otherwise use `**` or `~~`, which are patched.
- **Bidi text for Arabic/Hebrew** — unrelated to CJK; bidi is handled by the browser's standard layout rules. Mixing RTL with CJK works at the layout level; the library makes no special accommodation.

If you have a concrete CJK rendering need that's not covered here, opening an issue with the markdown sample is the fastest path to a fix or workaround.

---

## Quick recipe: Chinese-first layout

A complete config for a Chinese-language site, using brand fonts and slightly looser line-height. Both frameworks use the same override stylesheet.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import './my-cjk-overrides.css'; // contains the CSS below

function Article({ content }: { content: string }) {
  return <AIMarkdown content={content} fontSize="1rem" />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import './my-cjk-overrides.css';

defineProps<{ content: string }>();
</script>

<template>
  <AIMarkdown :content="content" font-size="1rem" />
</template>
```

<!-- /framework-tabs -->

```css
/* my-cjk-overrides.css */
[data-aimd-variant='default'] {
  font-family: 'PingFang SC', 'Source Han Sans SC', 'Noto Sans CJK SC', sans-serif;
  --aimd-font-family-headings: 'PingFang SC', 'Source Han Serif SC', serif;
  --aimd-font-family-monospace: 'Fira Code', 'Noto Sans Mono CJK SC', monospace;
  --aimd-line-height: 1.8;
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.15);
}
```

That's the whole setup. The parser extensions, `remark-breaks`, SmartyPants (with its CJK quote pass), and pangu spacing remain active, so a quoted word in CJK prose (`中文"引号"中文`, `中文'引号'中文`) gets an opening and a closing quote rather than two closers. Font loading and the page's `lang` attribute are application responsibilities.

---

## Footguns

### Disabling pangu when content is already pre-spaced

Some content pipelines insert their own CJK/Latin spacing upstream. Running pangu on that content **doesn't double-space** (it's idempotent and won't insert a second space where one already exists) — but it still walks the tree whenever that text is transformed. If your content is reliably pre-spaced, filter `pangu` out of `enginePlugins` to skip the walk. The optimization disappears once you mix in any un-pre-spaced source.

### Asserting on exact byte content in tests

Pangu inserts characters into the rendered text. Test snapshots that assert byte-for-byte equality with the source markdown will fail because `今天用React` becomes `今天用 React` after pangu. Either:

- Disable pangu in the test setup (`enginePlugins` without `pangu` — the `filter` idiom above).
- Use a semantic matcher (`textContent.includes('React')`) instead of strict equality.

The same applies to SmartyPants — and more than quotes: with SmartyPants (`retext-smartypants`), straight quotes curl, `--` becomes an em-dash, and `...` becomes an ellipsis. Assertions on raw CLI-style strings (`--verbose`) will not survive it — both plugins run on by default.

### `enginePlugins` replaces the array

Passing an empty array also turns off optional plugins for features such as highlighting marks and definition lists. To change mixed-script spacing alone, filter `pangu` out of the default list as in the [React and Vue examples](#turning-pangu-off).

### Hair-space vs ASCII space confusion

Pangu in this library inserts a **regular ASCII space** (`U+0020`), not a typographic hair-space (`U+200A`). This is the upstream `pangu` package's behavior. The visible output may look identical, but tools doing byte-level diff or content-equality checks will see a single regular space, not a thin one. If you actually want a hair-space rendering, override the wrapper or post-process the output downstream.

### Font-family override forgetting `font-family` on the root

The `--aimd-font-family-headings` token controls heading fonts. There's no equivalent body-font token; body text inherits from the typography root. So if you want a different body font for a CJK layout, set `font-family` on `[data-aimd-variant="default"]` directly (as shown in the Quick recipe above) — overriding only `--aimd-font-family-headings` will leave body text using the system fallback.

## Diagnosing multilingual output

Start with the smallest source that reproduces the issue and classify the difference:

1. Literal `**` or `~~` beside punctuation indicates delimiter recognition. Compare emphasis and strikethrough separately; `==` has a distinct parser.
2. Extra spaces between scripts usually come from pangu. Remove only `pangu` from the selection and compare `textContent`.
3. Curly quotes or changed dashes come from the `smartypants` plugin (the CJK quote pass followed by SmartyPants). Put command-line examples in code spans or fenced blocks when they must retain punctuation.
4. Visible source newlines come from `remark-breaks`; wrapping at the viewport edge comes from CSS.
5. Missing glyphs or mismatched character heights are font fallback issues. Inspect the font actually used, not just the first family in the CSS declaration.

Use `lang="zh-Hans"`, `lang="zh-Hant"`, `lang="ja"`, or `lang="ko"` on an application container when appropriate to the content. This conveys language to browsers and assistive technology; it does not change the library's plugin selection. Mixed-language messages may need language annotations at a finer level.

For verification, include source with Chinese punctuation next to emphasis, Japanese brackets, Korean/Latin identifiers, currency next to math, inline code, table cells, and ruby annotations. Check both a completed string and prefixes that stop inside a delimiter. A final snapshot alone does not show how intermediate source is interpreted.

The implementation reference is [`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts); default CSS lives in [`typography.css`](../../../../packages/styles/typography.css). These files separate parser configuration from typography rules.
