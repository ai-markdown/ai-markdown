# 中日韩排版

React、Vue 和 Mantine 都支持中文、日文和韩文，不需要设置。

- **间距**：汉字或假名与拉丁字母、数字相邻时，自动添加空格。
- **引号**：把直引号转换为配对的弯引号。
- **强调**：能识别中日韩标点旁的粗体、斜体和删除线。
- **自动链接**：直接写在文中的网址在中日韩标点之前结束。

字体、行高和页面语言由应用设置。

<span id="default-behavior"></span>
<span id="see-what-changes-in-one-message"></span>
<span id="what-works-out-of-the-box"></span>
<span id="用一条消息对照排版变化"></span>
<span id="开箱即用特性"></span>

## 默认行为

```markdown
他说"用React19重构",运行`npm run build`。
```

| 设置               | 渲染结果                                      |
| ------------------ | --------------------------------------------- |
| 默认               | 他说 “用 React19 重构”, 运行`npm run build`。 |
| 关闭 `pangu`       | 他说“用React19重构”,运行`npm run build`。     |
| 关闭 `smartypants` | 他说 "用 React19 重构", 运行`npm run build`。 |

行内代码保持原样。上例中，引号后的逗号保持半角，但 `pangu` 会把 `中文,英文` 转成 `中文，英文`。要保留半角逗号，请[关闭自动间距](#turn-off-automatic-spacing)。

<span id="font-and-line-height"></span>
<span id="fonts-and-css"></span>
<span id="line-height-for-cjk"></span>
<span id="quick-recipe-chinese-first-layout"></span>
<span id="font-family-override-forgetting-font-family-on-the-root"></span>
<span id="字体与-css"></span>
<span id="cjk-行高调整"></span>
<span id="快速实践中文优先布局方案"></span>
<span id="覆盖字体时遗漏了根节点的-font-family"></span>

## 字体与行高

文字使用页面或 Mantine 主题的字体。把 `lang` 设为 `zh-Hans`、`zh-Hant`、`ja` 或 `ko`，浏览器和读屏软件才能使用正确的语言：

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

已有 `MantineProvider` 时，直接把 `theme` 传给它。需要代码高亮或公式时，请保留[渲染 Markdown](quick-start.md?framework=mantine#render-markdown) 中的 Provider 和样式表。

```tsx
import { createTheme, MantineProvider } from '@mantine/core';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@mantine/core/styles.css';
import '@ai-markdown/react-mantine/styles.css';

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

- 网络字体由应用加载。
- 标题使用相同的字体。需要修改时，设置 `--aimd-font-family-headings`，或 Mantine 主题的 `headings.fontFamily`。
- 其他变量见[设计变量](design-tokens.md)。

<span id="spacing-between-cjk-and-latin-text"></span>
<span id="what-pangu-spacing-does"></span>
<span id="hair-space-vs-ascii-space-confusion"></span>
<span id="盘古之白pangu空格机制"></span>
<span id="极细空格hair-space与-ascii-空格的区别"></span>

## 中英文间距

`pangu` 插件添加普通空格（`U+0020`），复制时也会带上。已有空格时不会重复添加。

| 源码                        | 渲染结果                    |
| --------------------------- | --------------------------- |
| `今天我用React19重构了项目` | 今天我用 React19 重构了项目 |
| `今日はReact19です`         | 今日は React19 です         |
| `한국어React19입니다`       | 한국어React19입니다         |

<span id="turn-off-automatic-spacing"></span>
<span id="turning-pangu-off"></span>
<span id="when-to-keep-pangu-off"></span>
<span id="disabling-pangu-when-content-is-already-pre-spaced"></span>
<span id="engineplugins-replaces-the-array"></span>
<span id="关闭盘古空格"></span>
<span id="适合保持关闭-pangu-的场景"></span>
<span id="在文本已完成预加空格时关闭-pangu"></span>
<span id="engineplugins-采用整组替换机制"></span>

### 关闭自动间距

从默认插件中过滤掉 `pangu`：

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

在[字体与行高](#font-and-line-height) 示例的 `MantineProvider` 内渲染下面的 `Answer`。

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown content={text} enginePlugins={withoutPangu} />;
}
```

<!-- /framework-tabs -->

`enginePlugins` 会替换整个列表，因此空数组也会关闭[其他插件](markdown-features.md#optional-plugins)。

<span id="quotes"></span>
<span id="quotes-beside-cjk-text"></span>
<span id="cjk-文本两侧的引号处理"></span>

## 引号

`smartypants` 插件转换引号、破折号和省略号：

| 源码                   | 渲染结果             |
| ---------------------- | -------------------- |
| `中文"引号"中文`       | 中文 “引号” 中文     |
| `他说："你好。"`       | 他说：“你好。”       |
| `English "quote" 中文` | English “quote” 中文 |
| `台北's population`    | 台北’s population    |
| `'90s的音乐`           | ’90s 的音乐          |
| `--`、`...`            | —、…                 |

流式输出时，后续文字可能改变引号的方向，也可能让撇号变成前引号。

| 目前收到的内容 | 渲染结果   |
| -------------- | ---------- |
| `他说"`        | 他说”      |
| `他说"你好`    | 他说 “你好 |
| `用's`         | 用’s       |
| `用's'表示`    | 用‘s’表示  |

代码、公式和 HTML 标签不会改变。`--verbose` 这类参数请写成行内代码。要关闭 `smartypants`，参见[选择插件](markdown-features.md#select-plugins)。

<span id="bold-strikethrough-and-highlighted-text"></span>
<span id="bold-strikethrough-and-marks"></span>
<span id="粗体删除线和标记"></span>

## 粗体、删除线和文本高亮

| 源码                     | 渲染结果                          |
| ------------------------ | --------------------------------- |
| `前面**「重点」**后面`   | 前面<strong>「重点」</strong>后面 |
| `前面~~「旧」~~后面`     | 前面<del>「旧」</del>后面         |
| `前面==「重点」==后面`   | 前面 ==「重点」== 后面            |
| `前面「==重点==」后面`   | 前面「<mark>重点</mark>」后面     |
| `前面 ==「重点」== 后面` | 前面 <mark>「重点」</mark> 后面   |

`**` 和 `~~` 的中日韩标点规则不适用于 `==`。请把标点放在高亮范围外，或在开头的 `==` 前和结尾的 `==` 后各加一个空格。

<span id="url-boundaries"></span>

## URL 边界

直接写在文中的网址遇到 `。．，、？！：；（）【】「」『』〈〉《》“”‘’` 就结束。用尖括号或 Markdown 链接标明范围时，保留完整地址。

| 源码                                | 链接地址                    |
| ----------------------------------- | --------------------------- |
| `见 https://example.com，然后`      | `https://example.com`       |
| `https://example.com/a(b)，然后`    | `https://example.com/a(b)`  |
| `<https://example.com，然后>`       | `https://example.com，然后` |
| `[text](https://example.com，然后)` | `https://example.com，然后` |

网址后直接连着文字、没有标点时，见[分隔 URL 与中文](content-preprocessors.md#separate-urls-from-chinese-text)。

<span id="line-breaks"></span>
<span id="line-breaking-semantics"></span>
<span id="换行语义"></span>

## 换行

源码中的换行会保留。如果源码按固定宽度折行，请在[解析之前](content-preprocessors.md)合并。

韩文可以用 `word-break: keep-all` 避免在词中换行。参见[聊天气泡中的换行](custom-typography.md#wrapping-inside-a-chat-bubble)。

<span id="ruby-text"></span>
<span id="ruby-annotations-furigana--zhuyin"></span>
<span id="旁注标记-ruby注音--假名"></span>

## 注音

`<ruby>漢<rt>kan</rt></ruby>字` 渲染为 <ruby>漢<rt>kan</rt></ruby>字。类名默认会被移除。要保留 `<rt>` 上的类名，扩展清洗规则并作为 `sanitizeSchema` 传入：

```ts
import { extendSanitizeSchema } from '@ai-markdown/react'; // or '@ai-markdown/vue'

export const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.rt = [['className', 'reading']];
});
```

参见[扩展 HTML 白名单](url-sanitization.md#extend-the-html-allowlist)。

<span id="unsupported-features"></span>
<span id="whats-intentionally-not-done"></span>
<span id="明确不做的事项"></span>

## 不支持的功能

- **竖排文字**：没有内置选项，可在父元素上设置 `writing-mode: vertical-rl`。
- **断行规则**：只使用浏览器自带的规则。

<span id="quote-pairing-rules"></span>

## 引号配对规则

- 位于块的开头、空格之后或左括号之后时，为前引号。
- 位于块的末尾、空格或右侧标点之前，或者西文字母、数字之后时，为后引号。
- 其他位置前后引号交替出现。
- 配对可以跨越粗体和链接，不能跨越段落和单元格。
- 中日韩文字后、拉丁字母前的单引号通常是撇号。只有当前没有待闭合的单引号，且同一块的后文有配对的后引号时，它才是前引号。

<span id="faq"></span>
<span id="footguns"></span>
<span id="asserting-on-exact-byte-content-in-tests"></span>
<span id="diagnosing-multilingual-output"></span>
<span id="fix-common-problems"></span>
<span id="避坑指南"></span>
<span id="在自动化测试中断言严格的逐字节内容"></span>
<span id="多语言排版问题排查定位"></span>
<span id="解决常见问题"></span>

## 常见问题

<span id="unwanted-spaces-appear"></span>

### 出现多余的空格

空格来自 `pangu` 插件。参见[关闭自动间距](#turn-off-automatic-spacing)。

<span id="only-headings-use-the-new-font"></span>

### 只有标题使用了新字体

`--aimd-font-family-headings` 只作用于标题。请在父元素上设置 [`font-family`](#font-and-line-height)。

<span id="some-characters-look-different"></span>

### 个别字的样式不同

首选字体中没有这个字，浏览器使用了下一个字体。在元素检查器中可以看到实际使用的字体。

<span id="a-test-does-not-find-the-text"></span>

### 测试找不到文字

`今天用React` 会渲染为 `今天用 React`。请与渲染后的文字比较，或在测试中关闭 `pangu` 和 `smartypants`。
