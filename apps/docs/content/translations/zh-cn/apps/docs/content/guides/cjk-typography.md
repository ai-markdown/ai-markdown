# 中日韩排版

Markdown 组件会在中文与英文、数字之间加空格，把直引号换成弯引号，并能把 `**「重点」**` 识别为粗体，这些都不需要设置。字体、行高和页面语言由你决定。

<span id="see-what-changes-in-one-message"></span>
<span id="用一条消息对照排版变化"></span>
<span id="default-behavior"></span>

## 默认行为

```markdown
他说"用React19重构",运行`npm run build`。
注音：<ruby>漢<rt>kan</rt></ruby>字，**「重点」**已完成。
```

| 设置               | 页面中的第一行                                |
| ------------------ | --------------------------------------------- |
| 默认               | 他说 “用 React19 重构”, 运行`npm run build`。 |
| 去掉 `pangu`       | 他说“用React19重构”,运行`npm run build`。     |
| 去掉 `smartypants` | 他说 "用 React19 重构", 运行`npm run build`。 |
| 两者都去掉         | 他说"用React19重构",运行`npm run build`。     |

代码不会改变。半角逗号仍是半角逗号，如果你的规范要求 `，`，请在提示词中说明。

<span id="what-works-out-of-the-box"></span>
<span id="开箱即用特性"></span>
<span id="default-features"></span>

### 默认功能

| 功能                                       | 能否关闭          |
| ------------------------------------------ | ----------------- |
| 中日韩文字与英文字母、数字之间的空格       | 能，`pangu`       |
| 弯引号、破折号和省略号                     | 能，`smartypants` |
| 识别中日韩标点旁的粗体、斜体和删除线       | 不能              |
| 直接写出的网址遇到 `，`、`。` 等标点就结束 | 不能              |
| 原文换行，页面也换行                       | 不能              |

<span id="fonts-and-css"></span>
<span id="line-height-for-cjk"></span>
<span id="quick-recipe-chinese-first-layout"></span>
<span id="font-family-override-forgetting-font-family-on-the-root"></span>
<span id="字体与-css"></span>
<span id="cjk-行高调整"></span>
<span id="快速实践中文优先布局方案"></span>
<span id="覆盖字体时遗漏了根节点的-font-family"></span>
<span id="font-and-line-height"></span>

## 字体与行高

正文使用页面的字体，搭配 Mantine 时使用主题中的字体。默认行高是 1.55，中文稍大一些更易读。`lang` 告诉浏览器这是什么语言，会影响浏览器选用的字体和屏幕阅读器的发音。可以填 `zh-Hans`、`zh-Hant`、`ja` 或 `ko`。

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

网页字体需要由你的应用加载。标题与正文使用同一种字体，要单独设置，请使用 `--aimd-font-family-headings`，或 Mantine 主题中的 `headings.fontFamily`。全部变量见[设计变量](design-tokens.md)。

如果某个字与旁边的字样子不同，说明第一个字体里没有这个字，浏览器改用了别的字体。浏览器的检查器会显示实际使用的字体。

<span id="what-pangu-spacing-does"></span>
<span id="hair-space-vs-ascii-space-confusion"></span>
<span id="盘古之白pangu空格机制"></span>
<span id="极细空格hair-space与-ascii-空格的区别"></span>
<span id="spacing-between-cjk-and-latin-text"></span>

## 中英文间距

`今天我用React19重构了项目` 会显示为 `今天我用 React19 重构了项目`。这是写进文本的普通空格（`U+0020`），所以复制时也会带上。原来就有空格的地方不会再加一个。

<span id="turning-pangu-off"></span>
<span id="when-to-keep-pangu-off"></span>
<span id="disabling-pangu-when-content-is-already-pre-spaced"></span>
<span id="engineplugins-replaces-the-array"></span>
<span id="关闭盘古空格"></span>
<span id="适合保持关闭-pangu-的场景"></span>
<span id="在文本已完成预加空格时关闭-pangu"></span>
<span id="engineplugins-采用整组替换机制"></span>
<span id="turn-off-automatic-spacing"></span>

### 关闭自动间距

如果你的规范不使用这种空格（许多日文和韩文内容就是这样），或者文本已经加好空格，可以关闭它：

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

`enginePlugins` 会替换整个列表。传入空列表的话，`==标记==`、定义列表和弯引号也会一起关闭。

<span id="quotes"></span>
<span id="quotes-beside-cjk-text"></span>
<span id="cjk-文本两侧的引号处理"></span>

## 引号

中日韩文字旁的直引号会成对转换：

| 原文                   | 页面中                   |
| ---------------------- | ------------------------ |
| `中文"引号"中文`       | `中文 “引号” 中文`       |
| `中文'引号'中文`       | `中文‘引号’中文`         |
| `他说："你好。"`       | `他说：“你好。”`         |
| `中文"多"个"引号"了`   | `中文 “多” 个 “引号” 了` |
| `English "quote" 中文` | `English “quote” 中文`   |
| `台北's population`    | `台北’s population`      |
| `'90s的音乐`           | `’90s 的音乐`            |

代码、公式和原始 HTML 标签中的直引号不变。回答还在生成时，没有配对的引号先显示为开引号。`用's` 会先显示撇号，等 `用's'表示` 的其余部分到达后再变成开引号。

`smartypants` 还会把 `--` 变成破折号，把 `...` 变成省略号。`--verbose` 这样的命令请写成代码，或者像 `pangu` 那样把 `smartypants` 从列表中去掉。

<span id="bold-strikethrough-and-marks"></span>

## 粗体、删除线和标记

`前面**「重点」**后面` 会显示为粗体，`~~「旧」~~` 会显示删除线。按标准 Markdown 的规则，标记内侧是标点、外侧是文字时，标记会原样显示出来。

`==标记==` 沿用标准规则，这样在其他工具里的效果也相同。因此 `前面==「重点」==后面` 会显示等号。可以把标点放到外面，写成 `前面「==重点==」后面`，或者在两侧都加上空格。

<span id="url-boundaries"></span>

### URL 边界

`见 https://example.com，然后` 只会链接 `https://example.com`。遇到 `。．，、？！：；（）【】「」『』〈〉《》“”‘’` 中的任何一个，网址就结束。`<https://example.com，然后>` 和 `[文字](https://example.com，然后)` 则按写出的完整地址处理。如果网址后面没有标点、直接跟着中文，请看[网址后面紧跟中文](content-preprocessors.md#separate-urls-from-chinese-text)。

<span id="line-breaks"></span>
<span id="line-breaking-semantics"></span>
<span id="换行语义"></span>

## 换行

段落内的换行会保留：

| 原文                         | 页面中              |
| ---------------------------- | ------------------- |
| `这是一段\n中文内容`         | 两行，中间是 `<br>` |
| `English with\na soft break` | 两行，中间是 `<br>` |

`\n` 表示换行。如果原文只是为了控制行宽而换行，请[在解析前](content-preprocessors.md)把它们连起来，但不要动代码块、表格和列表。

长行在哪里折行由浏览器决定。韩文可以用 `word-break: keep-all` 避免拆开单词，参见[气泡内的换行](custom-typography.md#wrapping-inside-a-chat-bubble)。

<span id="ruby-text"></span>
<span id="ruby-annotations-furigana--zhuyin"></span>
<span id="旁注标记-ruby注音--假名"></span>

## 注音

`<ruby>漢<rt>kan</rt></ruby>字` 不需要设置，`<rt lang="ja">` 会保留语言。class 会像其他元素上的一样被去掉。要按 class 设置注音样式，请放行它：

```ts
import { extendSanitizeSchema } from '@ai-markdown/react'; // or '@ai-markdown/vue'

export const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.rt = [['className', 'reading']];
});
```

作为 `sanitizeSchema` 传入后，`<rt lang="ja" class="reading">` 的两个属性都会保留。参见[允许更多 HTML](url-sanitization.md#extend-the-html-allowlist)。

<span id="whats-intentionally-not-done"></span>
<span id="明确不做的事项"></span>
<span id="unsupported-features"></span>

## 不支持的功能

- **竖排。**请在自己的 CSS 中给父元素设置 `writing-mode: vertical-rl`。
- **标点转换**，例如把 `,` 换成 `，`。
- **避头尾等折行规则**，由浏览器处理。

<span id="fix-common-problems"></span>
<span id="footguns"></span>
<span id="asserting-on-exact-byte-content-in-tests"></span>
<span id="diagnosing-multilingual-output"></span>
<span id="避坑指南"></span>
<span id="在自动化测试中断言严格的逐字节内容"></span>
<span id="多语言排版问题排查定位"></span>
<span id="common-problems"></span>
<span id="解决常见问题"></span>

## 常见问题

| 看到的现象               | 原因                                     | 怎么处理                                              |
| ------------------------ | ---------------------------------------- | ----------------------------------------------------- |
| 多出空格                 | `pangu`                                  | [关闭空格](#turn-off-automatic-spacing)               |
| 引号或破折号变了         | `smartypants`                            | 把文字写成代码，或去掉这个插件                        |
| 显示出 `==`              | 标记内侧紧挨着标点                       | [把标点移到外面](#bold-strikethrough-and-marks)       |
| 一行没写满就换行         | 原文中有换行                             | [把行连起来](#line-breaks)                            |
| 只有标题换了字体         | `--aimd-font-family-headings` 只用于标题 | 在组件外层[设置 `font-family`](#font-and-line-height) |
| 测试找不到 `今天用React` | 页面中是 `今天用 React`                  | 按显示的文字断言，或在测试中关闭这两个插件            |

<span id="quote-pairing-rules"></span>

## 引号配对规则

位于块开头、空格后或开括号后的引号是开引号。位于块结尾、空格或闭标点之前，或者在非中日韩的字母、数字之后的引号是闭引号。其他位置的引号开闭交替。一对引号可以跨越粗体和链接，但不能跨越两个段落或表格单元格。

中日韩文字与拉丁字母之间的单引号也可能是撇号。只有当前没有未闭合的单引号，并且同一块后面还有闭引号时，它才是开引号。

源码：[`remarkCjkQuotes.ts`](../../../../packages/engine/src/components/remarkCjkQuotes.ts)、[`remarkCjkAutolinkBoundary.ts`](../../../../packages/engine/src/components/remarkCjkAutolinkBoundary.ts)、[`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts) 和 [`typography.css`](../../../../packages/styles/typography.css)。
