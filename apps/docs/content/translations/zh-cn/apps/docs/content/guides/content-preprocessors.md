# 内容预处理器（Content Preprocessors）

预处理逻辑由共享的 engine 执行。下文使用 React 示例；Vue 同样导出 `createRemendPreprocessor` 和 `AIMDContentPreprocessor`，通过 `:content-preprocessors` 传入。参见 [Vue 指南](../reference/vue.md#component-props)和[安装配置](getting-started.md)。

内容预处理器是一个同步函数，类型为 `(content: string) => string`。它在 Markdown 解析前处理文本，例如移除 Frontmatter、把业务标记转换成标准 Markdown，或规范已知的输入格式。它只能读取字符串，不能访问语法树或 React Context。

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

这个示例仅处理以 LF 换行的特定 Frontmatter 格式，未闭合的头部会原样保留；它不是通用 YAML 解析器。函数和数组只需定义一次；如果依赖应用配置，请对其进行记忆化。预处理器不支持异步返回值，远程请求等异步操作应在传入 `content` 前完成。

<span id="execution-order"></span>

## 执行顺序

React 和 Vue 会先移除文本开头的字节顺序标记（BOM，U+FEFF），在 `math` 开启时执行 LaTeX 规范化，再按数组顺序执行自定义预处理器。设置 `math: false` 后，第一个回调收到移除 BOM 后的原文。

```ts
// 当 contentPreprocessors={[a, b, c]} 时：
const result = c(b(a(latexNormalizedContent)));
```

BOM 的移除先于其他所有阶段，会去掉文本开头连续的全部 U+FEFF 字符，无论有多少个。Markdown 解析器会忽略第一个 BOM，但节点坐标不计入它；增量解析器、块规划器和定义扫描器又需要把坐标对应到源文本。先移除 BOM，可以让两者使用一致的坐标。移除整个序列是预处理层有意设定的规则，与直接解析原文有所不同：原生解析 `\uFEFF\uFEFF# Heading` 时，第二个 BOM 会保留为文本，得到一个段落；本库则把开头的连续 BOM 视为编码残留，移除后渲染出标题。因此结果不受转码文件或重新加前缀的流式帧带入的 BOM 数量影响。其他位置的 U+FEFF 是普通文本，原样保留。自定义预处理器不会收到开头的 BOM。

[流式公式预览](markdown-features.md#math-and-incomplete-input)独立计算。用户回调不会收到占位符或临时补全的 TeX。如果预处理器把正文包进代码围栏等结构，导致无法确认原公式位置，组件保留处理后的正式结果并跳过本次预览。

回调原样返回输入时，预览会保留。预览不会恢复回调在当前帧收到并删除的文字。以独占一行的 `$$` 开始的块级公式尚未闭合时，回调只收到公式之前的规范化文本（可能是空字符串）。预览仍可能显示这段未闭合的公式，回退到未闭合状态时也是如此。要生成摘要或限制显示范围，请先裁剪或过滤原始输入，再将结果作为 `content` 传入。

LaTeX 预处理器识别数学分隔符和货币符号，保护代码区域，规范括号形式的公式，并转义公式中的竖线，避免它被当成 GFM 表格分隔符。行内 `$x$` 和 `\(x\)` 会转换成 `$$x$$`，交给配置了 `singleDollarTextMath: false` 的 `remark-math` 处理；块级公式按行识别分隔符。因此，自定义预处理器收到的美元符号写法可能已被规范化。

已知 HTML 标签也会受到保护，例如 `<span>$</span>100` 会保留美元符号。标签必须符合 CommonMark 属性语法、内部不能包含 `>`，也不能跨越空行。因此，正文中的 `a<b` 不会使后面的公式跳过处理。

字面内容标签 `<code>`、`<pre>`、`<kbd>`、`<samp>`、`<math>` 和 `<svg>` 会保护整个配对区域；如果开始标签的闭合标签尚未到达，则从该标签起直到输入末尾的全部内容都受保护。这是流式渲染的约定：闭合标签可能还在路上，若在它到达前就转换区域内的 `$`，会改写之后才被确认为代码的字节。永远不闭合的标签同样适用这条规则，所以在 `Use the <code> tag. Then $x^2$` 中，公式在文档余下部分都会保持为普通文本。把这类标签写成行内代码（`` `<code>` ``）或转义（`&lt;code&gt;`），后面的公式就能正常渲染。

只有当文档中出现数学分隔符（任意位置的 `$`、`\[` 或 `\(`）时，这一阶段才会生效。其他 LaTeX 命令不是触发条件，因为在公式分隔符之外它们只是普通文本。一个可见的结果是：`\text{a_b}` 中的下划线只有在文档某处存在分隔符后才会被转义；在此之前输入原样返回，增量预处理器会在第一个分隔符到达时再转换前面的文本。对同一份完整输入，两个入口产生的字节完全一致。

行内公式只在当前行内匹配。如果一行结束时单个 `$` 仍未配对，例如 `quoted in US$ per unit`，它会作为普通文本：不会开启公式，后续行的竖线（比如三段之后的表格）也不受影响。只有输入最后一行（即流式尾部）中未配对的 `$` 会使其后的竖线暂时转义，直到这一行完成。

开启公式渲染后，正式输入是否截断未闭合的块级公式取决于源文本语法。`streaming` 控制独立的显示预览，所以不完整的静态文档也可能被截断。行首判定修复之后，正文行中间的 `$$` 不会仅因为未配对就被当作块级公式的起始。这类行中 `$$` 还以所在段落为界，与 remark-math 一致：如果段落在闭合 `$$` 到达前结束（遇到空行），它会作为普通文本，也不会与后面公式块的起始符配对。因此，`It costs $$100 per month.` 后面真正的 `$$ … $$` 公式块不会再被截断。只有行首 `$$` 可以跨空行继续匹配；也只有这类公式块在输入结束时仍未闭合，才会被截断。

如果块级公式以独占一行的 `$$` 开始，预处理器会将公式正文行尾的闭合符 `$$` 移到单独一行。找不到有效闭合符时，预处理器还会尝试修复缩进过深的独立 `$$` 或行尾的 `% $$`。紧接数字的百分号会按字面显示，例如 `r = 50% $$`。即使消息到此结束，或下一行紧接正文，也会尝试修复。后续输入若补上有效闭合符，优先使用该闭合符，除非这样会拆开后面一对完整的块级公式。

多行块级公式以 `$$` 或 `\]` 结束，后面仅有句末标点时，标点会保留在公式外。例如 `$$。` 后另起一段的正文仍是普通段落。对于 `$$\begin{aligned}` 到 `\end{aligned}$$` 这样的成对环境，起始行和结束行的命令都会保留在公式内。写在起始 `$$` 同一行的公式内容同样如此，例如 `$$\frac{a}{b}` 或 `$$ E = mc^2` 后面还有其他行：这一行的 TeX 或代数式会成为公式的第一行，在引用块和列表项中也是如此；普通文字仍作为 remark-math 元数据（如 `$$ label`）。流式预览显示的行与此一致。

流式输出时，建议让块级公式的起止分隔符各占一行。在引用块和列表项中，两行都应保留相应的引用前缀或缩进。引用块、与列表标记同行开始的公式、深层缩进的列表项，以及闭合符 `$$` 后同行还有正文的情况，都不在闭合符自动修复的范围内。

跨行公式以行首的 `\[` 开始、以行尾的 `\]` 结束时，预处理器会保留起始行的公式内容。成对且各自独占一行的 `\[` 和 `\]` 还可以包含空行和缩进的公式内容。表格公式中的 `\verb|x|` 会保留字面文本 `x`，即使公式被 `<b>` 等行内 HTML 标签包裹，也不会拆开单元格。

块级公式中 `\verb+$$+` 内的 `$$` 按字面显示。Markdown 缩进代码块中单独一行的 `$$` 也属于代码。重新打开流式消息时，公式、后续正文和代码块都会保留。

每个挂载的 React 或 Vue 渲染器都有独立的增量 LaTeX 预处理器。追加缩进行时会复用 Markdown 块解析状态，修改前文或更换 `enginePlugins` 时会重置。结果必须与对同一份完整输入调用 `preprocessLaTeX(text, { enginePlugins })` 一致。两种调用方式默认都启用定义列表，定义中的缩进正文仍可包含公式。自定义预处理器每次仍会收到完整的规范化文本，每次遍历全文也仍有相应的计算开销。

两个适配器在输入为空时都会跳过预处理。请在应用组件中渲染空消息占位。

<span id="built-in-optional-streaming-tail-repair-createremendpreprocessor"></span>

## 可选的流式尾部修复（`createRemendPreprocessor`）

流式内容的末尾经常是不完整语法，例如 `**bold`、未闭合的 `` `code `` 或 `[link](url`。默认情况下，它们会保留字面符号，直到闭合字符到达。本库提供可选的 `createRemendPreprocessor`，封装了从 Vercel Streamdown 提取的 Markdown 修复库 [`remend`](https://www.npmjs.com/package/remend)（零依赖，Apache-2.0），用于修复它能识别的不完整语法：

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

// 放在模块作用域——见下文“引用稳定性”。
const PREPROCESSORS = [createRemendPreprocessor()];

<AIMarkdown content={streamed} streaming contentPreprocessors={PREPROCESSORS} />;
```

该功能需要显式启用。未使用的修复代码能否从产物中移除，取决于发布构建和应用的打包工具；请以实际构建结果判断体积变化。

支持修复粗体、斜体、粗斜体、行内代码、删除线、链接、图片、Setext 标题歧义，以及零散 `>` 和 `~` 的误判。它的设计目标是不改动已经完整的 Markdown，但修复规则随依赖版本变化；升级时，请在集成检查中保留有代表性的完整输入和刻意不完整的输入。

有两项默认值与原生 `remend` 不同，其中一项可以覆盖，另一项不可以：

- `linkMode: 'text-only'`（可覆盖；传 `undefined` 仍使用它）：remend 默认使用 `streamdown:incomplete-link` 作为未完成链接的占位 URL，但本库的 URL 清洗会移除未知协议，流式期间只会留下一个无效的 `<a>`。`text-only` 会在真实 URL 到达前显示普通文本；如果应用自行处理该占位协议，可以传入 `{ linkMode: 'protocol' }`：需要在 `urlTransform` 和 `sanitizeSchema` 中放行 `streamdown` 协议，并用自定义的 `a` 组件渲染它。
- `katex`/`inlineKatex`：**强制锁定关闭**（不可覆盖，且已从配置类型中移除）——启用时，内置 LaTeX 预处理器优先运行，负责 `$`/`$$` 的处理以及未闭合 `$$` 尾部的截断。若两个处理器同时争夺对同一套数学分隔符的改写权，会相互干扰。

<span id="streaming-images"></span>

### 流式图片

在 remend 识别并输出未完成图片标记的帧中，engine 会输出带有原始 `alt`、`data-status="generating"` 且没有 `src` 的 `img` 节点。React 和 Vue 默认显示带图片图标和 **Generating…** 文案的胶囊。行内图片语法完整后，图片组件会收到经过清洗的 `src`，表示生成中的属性随之消失，浏览器即可开始下载。

胶囊的状态取决于 `streaming`。`streaming` 为 true 时，未完成的图片仍在生成。消息结束后它的 URL 不会再到达，因此胶囊消失，这张图片成为一张失败的图片。默认渲染器输出带 `alt`、没有 `src` 的普通 `<img>`，浏览器按加载失败的图片来呈现。富组件 `MarkdownImage` 显示处于失败状态的图片框，与加载失败的图片相同：错误图标、带 `alt` 的 `labels.loadFailed`，以及 `role="alert"`。只要内容还在到达就要传入 `streaming`；不传的话，图片在 URL 尚未完整的每一帧都会显示为失败。自定义图片组件在两种情况下收到的都是 `data-status="generating"`，由它根据自己读取的 `streaming` 决定（React 和 Vue 中都是 `useAIMarkdownState().streaming`；Vue 也会将它传给声明了 `streaming` prop 的组件）。

以 `![alt]` 结尾的帧可能是合法的快捷引用。没有匹配的定义时，它显示为原文。含嵌套括号的地址也可能暂时显示为原文，例如 `![a](x(y)`，再收到一个 `)` 后才成为图片。引用式图片一旦获得合法定义就会收到 `src`，即使下一帧还会延长地址。

自定义图片组件可以接管生成和完成两种图片状态。React 从图片 props 读取状态，Vue 从 `attrs` 读取。两者都可以使用 `@ai-markdown/core/components` 的 `isGeneratingImage` 判断状态，省去字符串比较。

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

在 Vue 中，可通过组件的 `attrs` 读取状态。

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

如需内置的加载中和加载失败反馈，从适配器的 `/components/image` 入口注册 `MarkdownImage`，并导入 `@ai-markdown/styles/components/image.css`。要翻译胶囊上的文案，可以把 `createMarkdownImage({ labels: { generating: '生成中…' } })` 注册为图片组件。它的 `placeholder` 图标选项在生成阶段同样生效。两种渲染器的胶囊类名都是 `.aimd-image-generating`，SSR 时就会输出，外观由 `@ai-markdown/styles/image-generating.css` 提供，`@ai-markdown/styles/markdown.css`、`@ai-markdown/styles/components/image.css` 以及 Mantine 的 `styles.css` 都包含它。

这个标记以 `data-status` 属性的形式通过清洗器。如果 `sanitizeSchema` 不是用 `extendSanitizeSchema` 派生的，或者替换了 `img` 的白名单，该属性就会被移除，未完成的帧会渲染出一个没有 `src` 的 `img`。

<span id="interactions-with-the-streaming-optimizations"></span>

### 与流式优化的关系

- **块级缓存（`blockMemo`，默认开启）**：互不冲突。修复只影响尾部，前面稳定块的字节和缓存的 hast 不变。
- **增量解析（`incrementalParse`）**：收益会打一部分折扣。补入闭合字符后，当前帧可能不再是上一帧的纯追加，解析器会在这些帧回退到全量解析。回退不会持续锁定；真实闭合字符到达后可恢复增量拼接。普通文本通常只有少数帧受到影响，行内语法密集时影响会更多。两项优化可以一起使用，代价是部分拼接机会换成了中间帧的格式完整性。

<span id="footguns"></span>

### 避坑指南

- **预处理器工厂函数仅创建一次**（声明在模块顶层作用域或使用 `useMemo`）。在每次渲染中临时调用工厂函数会破坏 `contentPreprocessors` 的稳定引用校验，导致每一帧都全量重跑整条流水线。
- **在长文本输入下度量修补开销。** 传入的函数在每次内容更新时都会携带完整字符串调用 remend。建议在真实的打字机节奏下，针对长篇文字、重度代码以及残缺行内语法进行充分的性能 Profile 分析。
- **切勿应用于静态固定内容。** 如果一份正规文档本身就合法地以某种未闭合符号结尾（例如末尾刻意留了一个孤立的星号 `*`），它会被无差别强制闭合。请将该特性严格限定在流式交互 UI 中，或在 `streaming` 转为 false 时动态将其卸载（参考下文的状态切换模式）。
- **修补逻辑在 `preprocessLaTeX` 之后执行**（它运行在调用方插槽中）。在极少数流式中间帧中，若尚未闭合的代码片段内部恰好包含了货币符号（如 `` `$100 and… ``），LaTeX 阶段可能会在反引号被修补闭合之前就抢先对 `$` 执行了转义——这仅仅是该单帧内的瞬时短暂现象；一旦真正的闭合反引号流出，格式便会自动自愈。

---

<span id="recipes"></span>

## 常见用法

<span id="strip-yaml-frontmatter"></span>

### 剥除 YAML Frontmatter

```ts
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end === -1 ? content : content.slice(end + 5);
};
```

开头的强校验将该转换严格限制在起始偏移量为 0 的头部区域，闭合标记查找避免了误吞不完整的残缺头部。如果源文本格式需要支持 CRLF 或文件末尾闭合标记，可补充相应逻辑。无论是这个实现还是任意一条正则表达式，都不是通用的 Frontmatter 解析器。

<span id="normalize-curly-quotes-back-to-straight"></span>

### 将弯引号规整恢复为直引号

本库默认开启了 SmartyPants，会自动将直引号转为排版弯引号。如果下游工具（如 `<input>` 自动补全等）严格依赖直引号，请通过在 `enginePlugins` 中过滤移除 `smartypants` 的方式，**在流水线看到它们之前**将其关闭（参考 [过滤模式](cjk-typography.md#engineplugins-replaces-the-array)）——预处理器运行的时机过早，无法逆转 remark 插件后续尚未做出的决策。

<span id="auto-link-bare-urls-that-the-model-emitted-without-"></span>

### 自动链接大模型未包裹 `<…>` 输出的裸 URL

GFM 已经能够自动链接段落文本中的 `https://…`，engine 还会让这类链接在全角标点处结束（`见 https://example.com，然后` 只链接 `https://example.com`），因此 CJK 文本不需要为此使用预处理器。但部分模型输出会把 URL 和 ASCII 标点粘在一起（`see https://example.com.`），GFM 对它的切分不太理想。预处理器可以把这类 URL 改写成显式的自动链接：

```ts
// engine 会在这些标点处结束裸 URL。显式的 `<…>` 自动链接会按原样采用，
// 所以改写也必须在这些标点处停止。
const FULLWIDTH = '。．，、？！：；（）【】「」『』〈〉《》“”‘’';
const BARE_URL = new RegExp(
  `(?<![<\\(\\[\\w])(https?:\\/\\/[^\\s<>"${FULLWIDTH}]+?)(?=[.,;:?!]?(?:\\s|$)|[${FULLWIDTH}])`,
  'g'
);
const explicitAutolinks: AIMDContentPreprocessor = (content) => content.replace(BARE_URL, '<$1>');
```

如果这两处都不加入全角标点，`见 https://example.com，然后` 会变成 `<https://example.com，然后>`，逗号和后面的文字都会并入链接。

<span id="convert-nnn-too-many-blank-lines-to-standard-paragraph-breaks"></span>

### 将 `\n\n\n+`（过多的空行）规整为标准段落换行

```ts
const normalizeBlankLines: AIMDContentPreprocessor = (content) => content.replace(/\n{3,}/g, '\n\n');
```

请仅在空行确实无关紧要的源文本上应用此规则。全局正则替换同样会修改围栏代码块内部的空行，并可能影响列表的疏密布局与源码位置映射。源文本字节数的缩减并不必然带来缓存命中的提升；建议对包含持续增长空行的数据流进行基准测试验证。

<span id="replace-wikilink-syntax-with-standard-markdown-links"></span>

### 将 `[[wikilink]]` 语法替换为标准 Markdown 链接

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

这在对接输出类似 Obsidian 知识库风格语法的 AI 助手时常见。采用预处理器方案能够让整套流水线的其余环节（安全清洗、自定义组件、KaTeX 公式）完全无需改动而保持正常工作。

<span id="translate-llm-specific-markers-end-of-stream-citation-tags-etc"></span>

### 翻译大模型专属标记（如 "[end of stream]"、引文标签等）

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

非常适用于过滤上游大模型输出的特殊控制哨兵字符（Sentinels）。

<span id="multi-step-pipeline"></span>

### 多阶段复合流水线

```ts
const pipeline: AIMDContentPreprocessor[] = [
  stripFrontmatter,
  normalizeBlankLines,
  stripStreamMarkers,
  wikiLinks,
];

<AIMarkdown content={raw} contentPreprocessors={pipeline} />
```

推荐通过数组编排流水线，而不是将所有逻辑杂糅在单个超大函数中——这样每个步骤都可以进行独立的单元测试。

---

<span id="reference-stability"></span>

## 引用稳定性规范

`contentPreprocessors` 在稳定性防火墙中被标记为 **`WARN_ONLY`**（仅告警）级别 prop（参见 [流式与性能 → 函数值例外规范](streaming-and-performance.md#the-function-valued-exception-urltransform-contentpreprocessors)）：由于函数数组无法进行深度内容递归比对，因此没有深度比较作为安全兜底。在 JSX 中直接书写行内数组意味着每一帧渲染都会生成一个全新的数组引用——这会导致父组件即使在源文本完全未变的情况下也强行重跑预处理链；当转换后的字符串或依赖项发生真实变动时，下游的所有工作将被迫重做；在开发环境中，短时间内频繁变动引用会触发控制台告警。对于固定转换，请声明在模块顶层作用域；对于动态依赖应用状态的场景，请使用带有完备依赖项数组的 `useMemo`/`useCallback`：

```ts
// ✅ 引用稳定——只有 `content` 变化时预处理链才会运行。
const PREPROCESSORS: AIMDContentPreprocessor[] = [stripFrontmatter, normalizeBlankLines];

function App({ content }) {
  return <AIMarkdown content={content} contentPreprocessors={PREPROCESSORS} />;
}
```

函数声明仅在其所在的外层作用域本身稳定时才是稳定的。在组件渲染函数内部声明的函数每次都会重新分配。当闭包必须捕获状态时，请对它做记忆化；切勿仅仅为了维系缓存而违背逻辑强行冻结过期闭包。

---

<span id="when-a-preprocessor-is-the-wrong-tool"></span>

## 何时不适合使用预处理器

预处理器仅在纯文本层面上操作。它无法感知解析后的抽象语法树（AST），无法区分当前文本究竟是属于围栏代码块内部还是属于常规正文段落，因此难以避免对代码块内部的内容造成误伤：

````markdown
Look at this output:

```text
---
my-frontmatter-looking-block
---
```
````

如果在此类内容上执行使用 `content.replace(/^---[\s\S]*?---\n/, '')` 的 `stripFrontmatter` 预处理器，虽然在此例中凑巧没事（因为 `---` 并不在文档起始处），但若编写不够严密的正则表达式，极易把代码块内部的代码破坏。对于需要改变 HTML 元素渲染呈现的诉求，请使用能够接收已解析语法树元素的 `customComponents`。真正的语法语义层级转换需要由具备 AST 感知能力的专用插件流水线以及明确的正确性约定来承载。

React 适配器仅提供了一套封闭式插件集，并不支持随意向内注入任意第三方 remark/rehype 插件。边界扫描器与等价性验证套件专门针对这套选定的核心语法保驾护航。[React 扩展子包](extending-via-subpackage.md) 推荐通过组合官方公开的插槽与 Provider 实现定制，而非强行开启隐秘的插件后门。如需引入全新的 Markdown 语法，建议向上游提交功能提案，或者自行基于 engine 构建一套独立的集成层并承担相应的校验测试。

---

<span id="footguns-1"></span>

## 避坑指南

<span id="mutating-shared-state-inside-a-preprocessor"></span>

### 在预处理器内部修改外部共享状态

预处理器是在组件渲染阶段被直接调用的。在函数体内部修改模块级全局状态会导致 React 并发渲染（Concurrent Rendering）模式下出现数据不一致问题（被中断抛弃的渲染帧可能已局部修改了全局状态且永远无法回滚）：

```ts
// ⚠️ 在预处理器内部修改共享状态。
let callCount = 0;
const counting: AIMDContentPreprocessor = (content) => {
  callCount++; // 对应用其他部分可见，在并发渲染下不安全
  return content;
};

// ✅ 预处理器应当是纯函数。
```

<span id="preprocessor-that-depends-on-streaming-state"></span>

### 预处理器逻辑依赖流式状态

如果转换逻辑要随 `streaming === true/false` 而变化，把它写进预处理器会很别扭——预处理器不接收渲染状态。以下两种方式更清晰：

1. **无条件在预处理器中执行转换。** 绝大多数文本清洗操作（剥除 Frontmatter、规整多余空行）在部分输出的流式文本上运行本身就是完全安全的。
2. **将分支决策上移至调用方。** 在 `<AIMarkdown>` 的上游预先计算出期望的 `content` 字符串。

```tsx
function StreamingDoc({ rawContent, isStreaming }) {
  const content = useMemo(() => (isStreaming ? rawContent : finalCleanup(rawContent)), [rawContent, isStreaming]);
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

<span id="preprocessor-thats-expensive-on-long-inputs"></span>

### 在超长输入上运行高 CPU 开销的预处理器

本库在 `content` 发生任何改变时均会重新执行预处理器链——在流式输出期间这意味着每个 chunk 到达时都会全量重跑。如果预处理器的单次执行时间复杂度达到 `O(n²)`，它将成为最主要的开销。

对于超大型长篇文档，请使用轻量级、单次遍历（Single-pass）的正则表达式；在盲目优化前，请使用 React DevTools Profiler 进行真实性能采样。

<span id="stream-only-repair-with-explicit-completion-behavior"></span>

## 仅在流式阶段开启修补并明确完成后的呈现行为

当希望在流式输出结束时彻底停止修补逻辑时，可以在组件调用处基于稳定的数组引用进行条件切换：

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return <AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />;
}
```

最终完成的一帧更新会刻意使用未经人工修补的原始真实源码重新求值。如果上游原始源文本恰好真的以残缺未闭合的语法结尾，最后一帧的视觉呈现可能会发生回退改变。仅当容纳并补全此类残缺语法明确属于你的产品契约一部分时，才建议在流式结束后依然保留修补处理器。

当结合平滑流式输出（Smooth streaming）使用时，需明确语法修补是跟随底层的“数据源到达完毕”还是跟随上层的“视觉渐进呈现完毕”。如果将修补逻辑放置在 `useSmoothStream` 之后、并传入其返回的 `streaming` 标记，可以在缓冲队列排空期间让中间展示的前缀始终处于被修补的美化状态。如果将修补逻辑放在节奏调度之前，处理的是完全不同的源字符串，可能会生成略有出入的中间渲染帧。

<span id="verification-and-source-locations"></span>

## 验证策略与核心源码索引

针对编写的每一个预处理函数，测试用例必须覆盖：空字符串输入、部分残缺的头部或标记、完整的标准文档、以及将相同文本放置在围栏代码块内部的防御测试。针对流式应用场景，请对比一系列逐步追加累积的前缀帧，而不仅是孤立的增量切片。务必包含重置更新的测试场景：当用户点击“重新生成回答”时，感知追加的预处理器必须能够立即清空陈旧状态。

核心编排逻辑位于 [`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts)，每个实例的包装器在 [`react/src/index.tsx`](../../../../packages/react/src/index.tsx) 中创建。[`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) 负责公式规整及其增量解析实现；[`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts) 固化了语法修补的预设选项。LaTeX 等价性测试套件与原子级差分测试套件确保了内置实现与标准参考路径严格对齐。它们不验证调用方自行提供的函数。
