# @ai-markdown/rehype-katex

[文档](https://ai-markdown.github.io/docs/plugins/rehype-katex/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/rehype-katex latest](https://img.shields.io/npm/v/@ai-markdown/rehype-katex/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex?activeTab=versions)
[![@ai-markdown/rehype-katex monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/rehype-katex?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/rehype-katex)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/rehype-katex/LICENSE)

在 [rehype](https://github.com/rehypejs/rehype) 流程中，用应用安装的 KaTeX 渲染行内和块级公式。公式出错时，插件会显示后备内容，并将错误写入 `file.messages`。

AI Markdown 的 React、Vue 和 Mantine 渲染器已内置这个插件。使用这些渲染器时，参见[数学公式](https://ai-markdown.github.io/docs/guides/markdown-features/#math)。

<span id="install"></span>

## 安装

运行下面的 Markdown 转 HTML 示例时，一次装好解析器、公式语法插件、HTML 转换器和序列化工具。

```bash
pnpm add @ai-markdown/rehype-katex katex@^0.19 \
  unified remark-parse remark-math remark-rehype rehype-stringify
```

如果已有的 rehype 流程能生成[公式元素](#supported-markup)，只需添加 `@ai-markdown/rehype-katex` 和[兼容版本的 KaTeX](#compatibility)。

在展示 HTML 的应用中导入一次配套的样式表。缺少样式时，公式可能出现两遍。

```js
import 'katex/dist/katex.min.css';
```

<span id="usage"></span>
<span id="render-markdown"></span>
<span id="渲染-markdown"></span>

## 用法

将下面的代码保存为 `math.mjs`，运行 `node math.mjs`。`remarkMath` 负责识别公式分隔符，`rehypeKatex` 放在 `remarkRehype` 之后、`rehypeStringify` 之前。

```js
import rehypeKatex from '@ai-markdown/rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const markdown = String.raw`Take $x \in \RR$.

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$`;

const file = unified()
  .use(remarkParse)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex, { macros: { '\\RR': '\\mathbb{R}' } })
  .use(rehypeStringify)
  .processSync(markdown);

console.log(String(file));
```

- `$x \in \RR$` 在段落中渲染为 `span.katex`。
- `$$` 块渲染为单独一行的 `span.katex-display`。

## API

`rehypeKatex` 同时是默认导出和命名导出。它接受除 `displayMode` 和 `throwOnError` 以外的全部 [KaTeX 选项](https://katex.org/docs/options.html)，这两项由插件控制。另有一个自己的选项：

| 选项         | 类型                     | 默认值       | 说明                                       |
| ------------ | ------------------------ | ------------ | ------------------------------------------ |
| `macroScope` | `'document' \| 'shared'` | `'document'` | KaTeX 能否把新的宏写入传入的 `macros` 对象 |

同时导出 `Options` 类型。

### `macros`

为所有公式定义命令：

```js
unified().use(rehypeKatex, { macros: { '\\RR': '\\mathbb{R}' } });
```

- 传入 `macros`（空对象也可以）时，`\gdef` 等定义在同一文档内共享。
- 不传 `macros` 时，每个公式相互独立。

### `macroScope`

在多个文档之间保留新的定义：

```js
const macros = {};
unified().use(rehypeKatex, { macros, macroScope: 'shared' });
```

每组独立的文档使用单独的对象，不要在用户或请求之间共享。

<span id="supported-markup"></span>

## 支持的标记

| 元素                                         | 渲染为                         |
| -------------------------------------------- | ------------------------------ |
| `math-inline` 类                             | 行内公式                       |
| `math-display` 类                            | 块级公式，优先于 `math-inline` |
| `pre > code.language-math`，来自 `math` 围栏 | 块级公式，替换整个代码块       |
| 其他位置的 `language-math` 类                | 行内公式                       |

<span id="errors-and-safety"></span>

## 错误与安全

- 错误记录在 `file.messages` 中，来源为 `rehype-katex`，渲染继续进行。
- 处理不可信的 Markdown 时，保持 KaTeX 默认的信任设置。
- rehype-sanitize 要在本插件之前运行，并在 `code` 元素上允许公式相关的类。

<span id="compatibility"></span>

## 兼容性

- KaTeX `^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`，服务端和浏览器使用相同版本
- Node.js 22.12 及以上
- ESM 和 CommonJS，附带 TypeScript 声明

<span id="migrating-from-rehype-katex"></span>

## 从 rehype-katex 迁移

修改导入路径，并把 KaTeX 加入自己的依赖。默认导出和 `Options` 类型与 7.0.1 一致。在 CommonJS 中使用命名导出：

```js
const { rehypeKatex } = require('@ai-markdown/rehype-katex');
```

- **标记**：较新的 KaTeX 可能改变类名。0.18 为部分内部类添加了 `katex-` 前缀。
- **宏**：7.0.1 会把新的定义写入传入的 `macros` 对象。传入 `macroScope: 'shared'` 可保留这一行为。
- **公式围栏**：被替换的围栏会跳过子节点，不再产生多余的回调或消息。
- **回调错误**：即使抛出的值无法转换为字符串，也会报告。

<span id="credits"></span>

## 致谢

[rehype-katex 7.0.1](https://github.com/remarkjs/remark-math/tree/rehype-katex@7.0.1/packages/rehype-katex) 的 TypeScript 移植版，原作者为 Junyoung Choi 及其他贡献者。以 [MIT 许可证](https://github.com/ai-markdown/ai-markdown/blob/main/packages/rehype-katex/LICENSE)发布。
