# CJK typography

Chinese, Japanese and Korean text is supported without setup in React, Vue and Mantine.

- **Spacing** - adds a space between CJK and Latin text.
- **Quotes** - turns straight quotes into curly quotes and pairs them.
- **Emphasis** - recognizes bold, italic and strikethrough next to CJK punctuation.
- **URLs** - end before CJK punctuation.

Fonts, line height and the page language are set in the application.

<span id="see-what-changes-in-one-message"></span>
<span id="what-works-out-of-the-box"></span>

## Default behavior

```markdown
他说"用React19重构",运行`npm run build`。
```

| Setting               | Result                                        |
| --------------------- | --------------------------------------------- |
| Default               | 他说 “用 React19 重构”, 运行`npm run build`。 |
| Without `pangu`       | 他说“用React19重构”,运行`npm run build`。     |
| Without `smartypants` | 他说 "用 React19 重构", 运行`npm run build`。 |

Code is never changed. Punctuation is not converted, so an ASCII comma stays an ASCII comma.

<span id="fonts-and-css"></span>
<span id="line-height-for-cjk"></span>
<span id="quick-recipe-chinese-first-layout"></span>
<span id="font-family-override-forgetting-font-family-on-the-root"></span>

## Font and line height

The text uses the font of the page, or of the Mantine theme. Set `lang` to `zh-Hans`, `zh-Hant`, `ja` or `ko`, so that browsers and screen readers use the right language:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import './chinese.css';

export function Answer({ text }: { text: string }) {
  return (
    <div className="answer" lang="zh-Hans">
      <AIMarkdown content={text} />
    </div>
  );
}
```

```css
/* chinese.css */
.answer {
  font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif;
}
.answer [data-aimd-variant] {
  --aimd-line-height: 1.8;
  --aimd-font-family-monospace: 'Fira Code', 'Noto Sans Mono CJK SC', monospace;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import './chinese.css';

defineProps<{ text: string }>();
</script>

<template>
  <div class="answer" lang="zh-Hans">
    <AIMarkdown :content="text" />
  </div>
</template>
```

```css
/* chinese.css */
.answer {
  font-family: 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif;
}
.answer [data-aimd-variant] {
  --aimd-line-height: 1.8;
  --aimd-font-family-monospace: 'Fira Code', 'Noto Sans Mono CJK SC', monospace;
}
```

**React + Mantine**

```tsx
import { createTheme, MantineProvider } from '@mantine/core';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const theme = createTheme({
  fontFamily: "'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif",
  fontFamilyMonospace: "'Fira Code', 'Noto Sans Mono CJK SC', monospace",
  lineHeights: { md: '1.8' },
});

export function Answer({ text }: { text: string }) {
  return (
    <MantineProvider theme={theme}>
      <div lang="zh-Hans">
        <MantineAIMarkdown content={text} />
      </div>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

- Web fonts must be loaded by the application.
- Headings use the same font. To change it, set `--aimd-font-family-headings`, or `headings.fontFamily` in the Mantine theme.
- For other variables, see [Design tokens](design-tokens.md).

<span id="what-pangu-spacing-does"></span>
<span id="hair-space-vs-ascii-space-confusion"></span>

## Spacing between CJK and Latin text

The `pangu` plugin adds a normal space (`U+0020`), which is also copied. Existing spaces are not doubled.

| Source                      | Result                      |
| --------------------------- | --------------------------- |
| `今天我用React19重构了项目` | 今天我用 React19 重构了项目 |

<span id="turning-pangu-off"></span>
<span id="when-to-keep-pangu-off"></span>
<span id="disabling-pangu-when-content-is-already-pre-spaced"></span>
<span id="engineplugins-replaces-the-array"></span>

### Turn off automatic spacing

Filter `pangu` out of the default plugins:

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

**React + Mantine**

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown content={text} enginePlugins={withoutPangu} />;
}
```

<!-- /framework-tabs -->

`enginePlugins` replaces the whole list, so an empty array also turns off [the other plugins](markdown-features.md#optional-plugins).

<span id="quotes-beside-cjk-text"></span>

## Quotes

The `smartypants` plugin converts quotes, dashes and ellipses:

| Source                 | Result               |
| ---------------------- | -------------------- |
| `中文"引号"中文`       | 中文 “引号” 中文     |
| `他说："你好。"`       | 他说：“你好。”       |
| `English "quote" 中文` | English “quote” 中文 |
| `台北's population`    | 台北’s population    |
| `'90s的音乐`           | ’90s 的音乐          |
| `--`, `...`            | —, …                 |

Code, formulas and HTML tags are not changed. While content is streaming, a quote without its partner appears as an opening quote. Put commands such as `--verbose` in code, or filter the plugin out:

```ts
const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);
```

<span id="bold-strikethrough-and-marks"></span>

## Bold, strikethrough and highlighted text

| Source                 | Result                            |
| ---------------------- | --------------------------------- |
| `前面**「重点」**后面` | 前面<strong>「重点」</strong>后面 |
| `前面~~「旧」~~后面`   | 前面<del>「旧」</del>后面         |
| `前面==「重点」==后面` | 前面 ==「重点」== 后面            |
| `前面「==重点==」后面` | 前面「<mark>重点</mark>」后面     |

`==` between text and CJK punctuation, as in `前面==「`, is not recognized as highlighted text. Put the punctuation outside the `==`, or add a space on both sides.

## URL boundaries

A bare URL ends before `。．，、？！：；（）【】「」『』〈〉《》“”‘’`:

| Source                              | Link                   |
| ----------------------------------- | ---------------------- |
| `见 https://example.com，然后`      | `https://example.com`  |
| `[text](https://example.com，然后)` | The address as written |

For text attached without punctuation, see [Separate URLs from Chinese text](content-preprocessors.md#separate-urls-from-chinese-text).

<span id="line-breaking-semantics"></span>

## Line breaks

A line break in the source is kept. If the source wraps lines at a fixed width, join them [before parsing](content-preprocessors.md).

Korean words stay together with `word-break: keep-all`. See [Wrapping inside a chat bubble](custom-typography.md#wrapping-inside-a-chat-bubble).

<span id="ruby-annotations-furigana--zhuyin"></span>

## Ruby text

`<ruby>漢<rt>kan</rt></ruby>字` renders as <ruby>漢<rt>kan</rt></ruby>字. Classes are removed by default. To keep one on `<rt>`, extend the schema and pass it as `sanitizeSchema`:

```ts
import { extendSanitizeSchema } from '@ai-markdown/react'; // or '@ai-markdown/vue'

export const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.rt = [['className', 'reading']];
});
```

See [Extend the HTML allowlist](url-sanitization.md#extend-the-html-allowlist).

<span id="whats-intentionally-not-done"></span>

## Unsupported features

- **Vertical text** - no built-in option. Set `writing-mode: vertical-rl` on a parent element.
- **Punctuation conversion** - for example, from `,` to `，`.
- **Line breaking rules** - beyond those of the browser.

## Quote pairing rules

- A quote opens at the start of a block, after a space or after an opening bracket.
- It closes at the end of a block, before a space or closing punctuation, or after a Latin letter or digit.
- In other positions, opening and closing quotes alternate.
- Pairs can span bold text and links, but not paragraphs or table cells.
- A single quote between a CJK character and a Latin letter is an apostrophe, unless a closing quote follows in the same block.

<span id="footguns"></span>
<span id="asserting-on-exact-byte-content-in-tests"></span>
<span id="diagnosing-multilingual-output"></span>
<span id="fix-common-problems"></span>

## FAQ

### Unwanted spaces appear

They come from the `pangu` plugin. See [Turn off automatic spacing](#turn-off-automatic-spacing).

### Only headings use the new font

`--aimd-font-family-headings` applies to headings only. Set [`font-family`](#font-and-line-height) on a parent element.

### Some characters look different

The first font does not contain them, so the browser uses the next one. The element inspector shows the font in use.

### A test does not find the text

`今天用React` is rendered as `今天用 React`. Compare with the rendered text, or turn off `pangu` and `smartypants` in the test.
