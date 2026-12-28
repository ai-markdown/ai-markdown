# @ai-markdown/remark-mark-highlight

[文档](https://ai-markdown.github.io/docs/plugins/highlight/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/remark-mark-highlight latest](https://img.shields.io/npm/v/@ai-markdown/remark-mark-highlight/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight?activeTab=versions)
[![@ai-markdown/remark-mark-highlight monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/remark-mark-highlight?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/remark-mark-highlight)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/remark-mark-highlight/LICENSE)

通过 [remark](https://github.com/remarkjs/remark) 将 `==text==` 转成 `<mark>text</mark>`。插件还能[将高亮内容写回 Markdown](#markdown-output)，也支持 CommonJS。

AI Markdown 的 React 和 Vue 渲染器默认启用[文本高亮](https://ai-markdown.github.io/docs/guides/markdown-features/#highlighted-text-code-and-formulas)。代码围栏内的语法高亮参见[代码高亮器](https://ai-markdown.github.io/docs/guides/code-blocks/#highlighters)。

<span id="install"></span>

## 安装

运行下面的 Markdown 转 HTML 示例时，一次装好插件和 unified 工具。

```bash
pnpm add @ai-markdown/remark-mark-highlight unified remark-parse remark-rehype rehype-stringify
```

已有 remark 流程时，只需运行 `pnpm add @ai-markdown/remark-mark-highlight`。

<span id="usage"></span>
<span id="use"></span>
<span id="使用"></span>

## 用法

将下面的代码保存为 `mark.mjs`，运行 `node mark.mjs`。在 `remarkParse` 之后、`remarkRehype` 之前注册 `remarkMarkHighlight`，无需自定义处理函数。

```js
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { remarkMarkHighlight } from '@ai-markdown/remark-mark-highlight';

const html = unified()
  .use(remarkParse)
  .use(remarkMarkHighlight)
  .use(remarkRehype)
  .use(rehypeStringify)
  .processSync('==**bold** inside==');

console.log(String(html));
// <p><mark><strong>bold</strong> inside</mark></p>
```

- 本包不含 CSS。浏览器默认以黄色背景显示 `<mark>`。
- 使用 rehype-sanitize 时，把 `mark` 加入允许的标签。

<span id="syntax-tree-only"></span>

### 仅生成语法树

没有编译器时，调用 `parse` 和 `run`：

```ts
const processor = unified().use(remarkParse).use(remarkMarkHighlight);
const tree = processor.runSync(processor.parse('==hi=='));
// tree contains: { type: 'mark', data: { hName: 'mark' }, children: [...] }
```

<span id="markdown-output"></span>
<span id="writing-markdown"></span>
<span id="footguns"></span>
<span id="写回-markdown"></span>
<span id="避坑指南"></span>

### 输出 Markdown

运行 `pnpm add remark-stringify`，把 HTML 示例中的 `remarkRehype` 和 `rehypeStringify` 换成 [remark-stringify](https://github.com/remarkjs/remark/tree/main/packages/remark-stringify)。

```ts
import remarkStringify from 'remark-stringify';

const markdown = unified().use(remarkParse).use(remarkMarkHighlight).use(remarkStringify).processSync('==hi== a = b');

console.log(String(markdown));
// ==hi== a \= b
```

- 普通文字中的每个 `=` 都会转义为 `\=`，保证高亮能够往返转换。渲染不受影响。
- 为保持嵌套，写回时可能把高亮两侧的 `*` 换成 `_`。`_==*x*==_` 写回为 `*==_x_==*`。
- 由自己的代码修改过的、较大且嵌套较深的语法树，请重新解析结果并进行比较。寻找安全写法的次数有限。

<span id="syntax"></span>
<span id="syntax-at-a-glance"></span>
<span id="behavior-contract"></span>
<span id="语法速览"></span>
<span id="行为契约"></span>

## 语法

| Markdown                   | HTML                                        |
| -------------------------- | ------------------------------------------- |
| `==text==`                 | `<mark>text</mark>`                         |
| `==**bold** inside==`      | `<mark><strong>bold</strong> inside</mark>` |
| `\==not a mark==`          | `==not a mark==`                            |
| `` `==code==` ``           | `<code>==code==</code>`                     |
| `=single=`、`===triple===` | 保持不变，必须恰好是两个 `=`                |

- 两侧的 `==` 要紧贴需要高亮的文字。
- 高亮内可以换行。
- `前面==「重点」==后面` 在 React 和 Vue 中也只会显示为普通文字。请把标点移到高亮范围外，写成 `前面「==重点==」后面`。参见[中日韩排版](https://ai-markdown.github.io/docs/guides/cjk-typography/#bold-strikethrough-and-highlighted-text)。

<span id="api-列表"></span>

## API

| 导出                        | 说明                                                                 |
| --------------------------- | -------------------------------------------------------------------- |
| `remarkMarkHighlight`       | remark 插件。`remarkMark` 是沿用原名的别名                           |
| `markHighlight()`           | micromark 语法扩展                                                   |
| `markHighlightFromMarkdown` | 用于解析的 mdast 扩展                                                |
| `markHighlightToMarkdown`   | 用于写回的 mdast 扩展                                                |
| `Mark`（类型）              | 节点类型，已注册到 mdast 的 `PhrasingContentMap` 和 `RootContentMap` |

`mark` 节点与 `strong` 一样包含子节点。请保留它的 `data.hName`，remark-rehype 据此决定生成的元素。

<span id="compatibility"></span>

## 兼容性

本包延续了 [`remark-mark-highlight`](https://www.npmjs.com/package/remark-mark-highlight) 的维护工作。

- remark 15 及以上（micromark 4）
- Node.js `>=22.12.0`
- ESM 和 CommonJS，附带 TypeScript 声明
- 解析结果和 HTML 与 `remark-mark-highlight@0.1.1` 一致，改变这一行为需要升级主版本。

<span id="development"></span>
<span id="integration-boundaries-and-verification"></span>
<span id="集成边界与验证"></span>

## 开发

参见[开发命令](https://ai-markdown.github.io/docs/guides/development-commands/)。

<span id="versioning"></span>
<span id="版本策略"></span>

## 版本

本包使用独立的版本号。`@ai-markdown/engine` 依赖它，React 和 Vue 应用会自动获得。

<span id="license"></span>
<span id="开源协议"></span>

## 许可证

MIT。源自 MIT 许可的 `remark-mark-highlight` 和 `micromark-extension-highlight-mark` / `mdast-util-highlight-mark`，归属信息参见 [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/remark-mark-highlight/LICENSE)。
