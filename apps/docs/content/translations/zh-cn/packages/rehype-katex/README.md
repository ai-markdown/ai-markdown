# @ai-markdown/rehype-katex

使用应用安装的 KaTeX，在 [rehype](https://github.com/rehypejs/rehype) 语法树中渲染行内与块级数学公式。任何 unified 项目均可独立使用本插件，无需安装 ai-markdown 或框架适配器。

ai-markdown 的 React、Vue 和 Mantine 渲染器已内置本插件。使用其中任何一个时，请直接看[数学与不完整的输入](../../apps/docs/content/guides/markdown-features.md#math-and-incomplete-input)。

<span id="install"></span>

## 安装

```sh
npm install @ai-markdown/rehype-katex katex@^0.19
```

支持 Node.js 22.12 及以上版本，提供 ESM、CommonJS 和 TypeScript 声明。KaTeX 是必需的对等依赖（`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`）。建议新项目选用含最新修复的版本。服务端和浏览器应使用相同版本。显示 HTML 公式时，在客户端入口引入一次样式表。

```js
import 'katex/dist/katex.min.css';
```

这份样式表来自 KaTeX。缺少它时，公式可能出现两遍，一遍是 MathML，一遍是没有样式的文字。

<span id="render-markdown"></span>

## 渲染 Markdown

运行 `npm install unified remark-parse remark-math remark-rehype rehype-stringify` 安装示例所用的流水线。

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

第一个公式在段落内生成 `span.katex`，第二个单独成行，生成 `span.katex-display`。

## API

默认导出接受 [KaTeX 选项](https://katex.org/docs/options.html)。可从本包导入 `Options` 类型。插件根据标记决定 `displayMode` 并控制 `throwOnError`，以便在遇到无效输入后继续渲染。

- `math-inline` 和 `math-display` 分别表示行内与块级公式。两者同时出现时优先使用块级模式。
- `math` 围栏代码块生成 `pre > code.language-math`，插件将整个代码块替换为块级公式。独立的 `language-math` 标记默认为行内公式。
- 错误会记录在 `file.messages` 中，来源为 `rehype-katex`。页面会显示错误内容，并继续渲染后面的公式。

省略 `macros` 时，各公式独立渲染。传入 `macros: {}` 或包含初始宏定义的对象后，同一篇文档中的公式可以共享 `\gdef` 等全局定义。默认使用 `macroScope: 'document'`，每次运行处理器都会复制一份初始宏定义。

处理不受信任的 Markdown 时，请保留 KaTeX 默认的信任策略。如果使用 rehype-sanitize，请放在本插件之前，并在 code 元素上放行公式标记类名。

<span id="migrating-from-rehype-katex"></span>

## 从 rehype-katex 迁移

将导入路径改为 `@ai-markdown/rehype-katex`，在应用中直接声明 KaTeX 依赖。默认导出和 `Options` 类型沿用 7.0.1 的接口。CommonJS 也可使用具名导出。

```js
const { rehypeKatex } = require('@ai-markdown/rehype-katex');
```

插件使用宿主提供的渲染器，Markdown 流水线中的其他包可能仍有自己的 KaTeX 依赖。渲染器版本变化可能影响生成的标记与类名。例如，0.18 为多个内部类名添加了 `katex-` 前缀。

如果应用依赖 7.0.1 将宏定义写回 `macros` 对象的行为，请传入 `{ macros, macroScope: 'shared' }`。每组独立文档应使用各自的宏对象，避免在不同用户或请求之间共享。

替换公式块后，插件会跳过块内剩余的节点，避免重复调用回调或产生多余的诊断。即使回调抛出的值无法转换为字符串，插件也会记录诊断并继续渲染。

<span id="credits"></span>

## 致谢

基于 Junyoung Choi 及贡献者开发的 [rehype-katex 7.0.1](https://github.com/remarkjs/remark-math/tree/rehype-katex@7.0.1/packages/rehype-katex) 移植为 TypeScript，遵循 [MIT 许可证](https://github.com/ai-markdown/ai-markdown/blob/main/packages/rehype-katex/LICENSE)。
