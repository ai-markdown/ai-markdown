# Chinese, Japanese and Korean text

The Markdown component adds spaces between Chinese and Latin text, turns straight quotes into curly ones, and recognizes `**「重点」**` as bold. This works without setup. You choose the font, the line height and the language of the page.

<span id="see-what-changes-in-one-message"></span>

## What changes by default

```markdown
他说"用React19重构",运行`npm run build`。
注音：<ruby>漢<rt>kan</rt></ruby>字，**「重点」**已完成。
```

| Setting               | First line in the page                        |
| --------------------- | --------------------------------------------- |
| Default               | 他说 “用 React19 重构”, 运行`npm run build`。 |
| Without `pangu`       | 他说“用React19重构”,运行`npm run build`。     |
| Without `smartypants` | 他说 "用 React19 重构", 运行`npm run build`。 |
| Without both          | 他说"用React19重构",运行`npm run build`。     |

Code is never changed. The ASCII comma stays an ASCII comma. If your style guide asks for `，`, change it in the prompt.

<span id="what-works-out-of-the-box"></span>

### What is on

| Feature                                                                     | Can be turned off  |
| --------------------------------------------------------------------------- | ------------------ |
| Spaces between CJK characters and Latin letters or digits                   | Yes, `pangu`       |
| Curly quotes, dashes and ellipses                                           | Yes, `smartypants` |
| Bold, italic and strikethrough beside CJK punctuation                       | No                 |
| A web address without brackets ends at CJK punctuation such as `，` or `。` | No                 |
| A line break in the source is a line break in the page                      | No                 |

<span id="fonts-and-css"></span>
<span id="line-height-for-cjk"></span>
<span id="quick-recipe-chinese-first-layout"></span>
<span id="font-family-override-forgetting-font-family-on-the-root"></span>

## Set the font and line height

The text uses the font of your page, or the font of your Mantine theme. Chinese is easier to read with more space between the lines than the default of 1.55. `lang` tells the browser which language it is, which affects the font it picks and how a screen reader speaks. Use `zh-Hans`, `zh-Hant`, `ja` or `ko`.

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

Loading a web font is up to your application. Headings use the same font as the text. To give them another, set `--aimd-font-family-headings`, or `headings.fontFamily` in the Mantine theme. See [Design tokens](design-tokens.md) for all variables.

If a character looks different from its neighbors, the first font has no such character and the browser used another one. The browser's inspector shows the font that was really used.

<span id="what-pangu-spacing-does"></span>
<span id="hair-space-vs-ascii-space-confusion"></span>

## Spaces between CJK and Latin text

`今天我用React19重构了项目` is shown as `今天我用 React19 重构了项目`. The space is a normal space (`U+0020`) in the text, so readers also copy it. Where there is already a space, no second one is added.

<span id="turning-pangu-off"></span>
<span id="when-to-keep-pangu-off"></span>
<span id="disabling-pangu-when-content-is-already-pre-spaced"></span>
<span id="engineplugins-replaces-the-array"></span>

### Turn the spaces off

Do this if your style guide does not use them, as in many Japanese and Korean texts, or if your text is already spaced:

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

`enginePlugins` replaces the whole list. An empty list would also turn off `==marks==`, definition lists and curly quotes.

<span id="quotes-beside-cjk-text"></span>

## Quotes

Straight quotes beside CJK text are paired:

| Source                 | In the page              |
| ---------------------- | ------------------------ |
| `中文"引号"中文`       | `中文 “引号” 中文`       |
| `中文'引号'中文`       | `中文‘引号’中文`         |
| `他说："你好。"`       | `他说：“你好。”`         |
| `中文"多"个"引号"了`   | `中文 “多” 个 “引号” 了` |
| `English "quote" 中文` | `English “quote” 中文`   |
| `台北's population`    | `台北’s population`      |
| `'90s的音乐`           | `’90s 的音乐`            |

Code, formulas and raw HTML tags keep their straight quotes. While an answer is being written, a quote without its partner is shown as an opening quote. `用's` first shows an apostrophe and changes to an opening quote when the rest of `用's'表示` arrives.

With `smartypants`, `--` becomes a dash and `...` becomes an ellipsis. Put commands such as `--verbose` in code, or filter `smartypants` out of the list in the same way as `pangu`.

## Bold, strikethrough and marks

`前面**「重点」**后面` is bold, and `~~「旧」~~` is struck through. Standard Markdown would show the markers, because there is punctuation on the inside and a character on the outside.

`==marks==` follow the standard rule, so that they look the same as in other tools. `前面==「重点」==后面` shows the equal signs. Put the punctuation outside, as in `前面「==重点==」后面`, or put a space on both sides.

### Web addresses

`见 https://example.com，然后` links `https://example.com` only. Any of `。．，、？！：；（）【】「」『』〈〉《》“”‘’` ends the address. In `<https://example.com，然后>` and `[text](https://example.com，然后)`, the address is taken as written. If Chinese text follows without punctuation, see [Chinese text directly after a URL](content-preprocessors.md#chinese-text-directly-after-a-url).

<span id="line-breaking-semantics"></span>

## Line breaks

A line break inside a paragraph is kept:

| Source                       | In the page                         |
| ---------------------------- | ----------------------------------- |
| `这是一段\n中文内容`         | Two lines, with `<br>` between them |
| `English with\na soft break` | Two lines, with `<br>` between them |

`\n` stands for a line break. If your source breaks lines only to keep them short, join them [before parsing](content-preprocessors.md), but leave code blocks, tables and lists alone.

Long lines wrap where the browser allows it. For Korean, `word-break: keep-all` keeps words together. See [Wrapping inside a chat bubble](custom-typography.md#wrapping-inside-a-chat-bubble).

<span id="ruby-annotations-furigana--zhuyin"></span>

## Ruby text

`<ruby>漢<rt>kan</rt></ruby>字` works without setup, and `<rt lang="ja">` keeps its language. A class is removed, like on all elements. To style readings by class, allow it:

```ts
import { extendSanitizeSchema } from '@ai-markdown/react'; // or '@ai-markdown/vue'

export const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.rt = [['className', 'reading']];
});
```

Pass it as `sanitizeSchema`. `<rt lang="ja" class="reading">` then keeps both. See [Allow more HTML](url-sanitization.md#allow-more-html).

<span id="whats-intentionally-not-done"></span>

## Not included

- **Vertical text.** Set `writing-mode: vertical-rl` on a parent element in your own CSS.
- **Conversion of punctuation**, for example from `,` to `，`.
- **Line breaking rules** beyond those of the browser.

<span id="footguns"></span>
<span id="asserting-on-exact-byte-content-in-tests"></span>
<span id="diagnosing-multilingual-output"></span>

## Fix common problems

| What you see                       | Reason                                                 | What to do                                                              |
| ---------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| Additional spaces                  | `pangu`                                                | [Turn the spaces off](#turn-the-spaces-off)                             |
| Changed quotes or dashes           | `smartypants`                                          | Put the text in code, or filter the plugin out                          |
| `==` as text                       | Punctuation just inside the marks                      | [Move it outside](#bold-strikethrough-and-marks)                        |
| Lines end too early                | Line breaks in the source                              | [Join the lines](#line-breaks)                                          |
| Only headings have the new font    | `--aimd-font-family-headings` applies to headings only | [Set `font-family`](#set-the-font-and-line-height) around the component |
| A test does not find `今天用React` | The page contains `今天用 React`                       | Expect the displayed text, or turn both plugins off in the test         |

## How quotes are paired

A quote opens at the start of a block, after a space or after an opening bracket. It closes at the end of a block, before a space or closing punctuation, or after a letter or digit that is not CJK. Elsewhere, opening and closing quotes alternate. Pairs can span bold text and links, but not two paragraphs or table cells.

A single quote between a CJK character and a Latin letter can also be an apostrophe. It opens a quotation only if none is open and a closing quote follows in the same block.

Source: [`remarkCjkQuotes.ts`](../../../../packages/engine/src/components/remarkCjkQuotes.ts), [`remarkCjkAutolinkBoundary.ts`](../../../../packages/engine/src/components/remarkCjkAutolinkBoundary.ts), [`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts) and [`typography.css`](../../../../packages/styles/typography.css).
