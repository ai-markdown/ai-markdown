# Mantine 代码块与图表

请先完成 [Mantine 快速开始](quick-start.md?framework=mantine)：语法高亮代码展示需要正确配置双层 Provider 并引入对应的样式表。本指南介绍内置的 `pre` 元素渲染器。props 默认值请参阅 [Mantine 参考](../reference/react-mantine.md#props-api-reference)。

<span id="choose-an-entry"></span>

## 选择入口

应用可以带上 Mermaid 时，用默认入口即可。要换用其他图表引擎，或者在没有 `mermaid` 包的情况下构建，请选择独立入口。

| 需求                                      | 导入路径                                                 | `mermaid` 包           |
| ----------------------------------------- | -------------------------------------------------------- | ---------------------- |
| 代码高亮和 Mermaid 图表                   | `@ai-markdown/react-mantine`                             | 需要安装               |
| 同样的渲染器，自选图表引擎                | `@ai-markdown/react-mantine/independent`                 | 仅当加载器导入它时需要 |
| 只在 `<AIMarkdown>` 里使用 Mantine 代码块 | `@ai-markdown/react-mantine/components/code/independent` | 仅当加载器导入它时需要 |

选择引擎只影响图表。三种情况下，高亮都来自 `CodeHighlightAdapterProvider`，所以两层 Provider、highlight.js 主题和 Mantine 样式表都要保留。

<span id="highlight-code-without-diagrams"></span>

### 只要代码高亮，不要图表

两个独立工厂都必须传入 `mermaidEngine`。传 `false` 时，`mermaid` 围栏显示为源码：

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

hljs.registerLanguage('javascript', javascript);
const adapter = createHighlightJsAdapter(hljs);
const Markdown = createMantineAIMarkdown({ mermaidEngine: false });

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <Markdown content={'```js\nconst answer = 42;\n```'} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

`const` 应当显示为关键字的颜色，与默认入口一致。工厂函数在模块顶层调用一次。返回的组件在其他方面与 `MantineAIMarkdown` 相同，包括它的 props。

在默认入口上设置 `codeBlock={{ mermaidEngine: false }}` 也能关闭图表。但它是运行时设置，入口里仍有对 Mermaid 的 import，所以这个包还得装着。

<span id="draw-with-another-engine"></span>

### 换用其他图表引擎

把 `false` 换成加载器：

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';

const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

独立入口绝不会回退到 Mermaid。各种加载器的写法和默认入口的回退规则见[选择引擎](rich-components.md#choose-an-engine)。

<span id="use-only-the-code-block"></span>

### 只使用代码块

想在 `<AIMarkdown>` 外保留自己的排版，只取用 Mantine 的代码展示时，自行注册代码块：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react-mantine/components/code/independent';

const components = { pre: createMarkdownCodeBlock({ mermaidEngine: false }) };

<AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
```

外层仍需要两层 Provider。`colorScheme` 也要自己传，`<AIMarkdown>` 不会从 Mantine 读取它。根入口和 `@ai-markdown/react-mantine/components` 都会导入 Mermaid，所以在不含 Mermaid 的构建中，`CodeLanguageFormat` 这类共用名称请从 `@ai-markdown/react/components/code/plain` 导入。

<span id="code-block-rendering"></span>

## 代码块渲染

Mantine 集成包安装了一个默认的 `<pre>` 渲染器（`MantineAIMPreCode`），负责驱动所有代码块特性。针对不同类型的代码块，其渲染行为如下：

| 代码块类型                           | 渲染为                   | 行为说明                                                                                                                                                                                                                                                 |
| ------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 已声明且受支持的语言（如 ` ```ts `） | `<CodeHighlightTabs>`    | 标签页标题 = 按原样书写的语言名称（转换为小写）；交给高亮器的是 `codeBlock.languageFormat` 所选拼写下的名称（` ```objc ` 以 `objectivec` 交给 highlight.js，` ```txt ` 以 `plaintext` 交给 highlight.js）                                                |
| 已声明但未知的语言标识符             | `<CodeHighlightTabs>`    | 标签页标题 = 转换为小写的标识符；`languageFormat` 映射不转换的标识符以小写形式交给高亮器，Mantine 的高亮适配器会将它不支持的语言安全降级为纯文本展示                                                                                                     |
| 未声明任何语言                       | `<CodeHighlight>` 纯文本 | 标签页标题 = `"unknown"`。默认情况下（`codeBlock.autoDetectUnknownLanguage: true`），`@ai-markdown/code-language-detector` 在渲染期间（包括服务端渲染）于证据充分时标注语言，并在流式结束时确定最终结果；检测器放弃判断的代码块保持 `"unknown"`          |
| ` ```mermaid `（大小写不敏感）       | 交互式 Mermaid 图表      | 详见 [Mermaid 图表](#mermaid-diagrams)；语言匹配不区分大小写                                                                                                                                                                                             |
| ` ```json `（大小写不敏感）          | 美化格式化后的 JSON      | 代码块一旦呈现完整形态（以 `}` 或 `]` 结尾且括号在字符串外对称闭合），即会进行解析；字符串中嵌套的 JSON 对象/数组会被展开（原始字面量风格的字符串如 `"true"` 保持为字符串），并以 2 空格缩进排版，同时保留精确的数值 Token；格式化和嵌套展开均可单独关闭 |

无论 JSON 显示如何美化，点击复制按钮均会复制最原始的代码文本（包含尾部换行符）。包含嵌套元素、兄弟文本或额外属性的原生 HTML `<pre>` 结构会保持原生渲染，不会错误进入代码高亮器。

常规代码块携带 `withBorder` 边框与 `withExpandButton` 展开按钮，默认展开。将 `codeBlock.defaultExpanded` 设为 `false` 后，才会以 `maxCollapsedHeight="320px"` 折叠显示。

<span id="code-highlight-adapter"></span>

### 代码高亮适配器

代码高亮要求在组件树外层包裹 `CodeHighlightAdapterProvider`。这是 Mantine 的官方要求——该适配器将高亮器（下例中的 `highlight.js`，或通过 `createShikiAdapter` 接入的 Shiki）桥接到 Mantine 的代码高亮组件中。

```tsx
import type { ReactNode } from 'react';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import 'highlight.js/styles/github.css';

const highlightJsAdapter = createHighlightJsAdapter(hljs);

function CodeProvider({ children }: { children: ReactNode }) {
  return <CodeHighlightAdapterProvider adapter={highlightJsAdapter}>{children}</CodeHighlightAdapterProvider>;
}
```

适配器只负责标记代码，颜色来自 `github.css` 这样的 highlight.js 主题。请在 Mantine 样式表之前导入它，让 Mantine 继续控制代码块的背景和间距。`github.css` 是浅色主题，应用有深色模式时，还要为它加载深色的 highlight.js 主题。

Shiki 的输出自带颜色，不需要 highlight.js 主题。使用 Mantine 的 Shiki 适配器时，还需要把 `codeBlock.languageFormat` 设为 `MantineLanguageFormat.Shiki`，详见[高亮器语言名称](#highlighter-language-names)。

<span id="highlighter-language-names"></span>

### 高亮器语言名称

渲染器无法得知 `CodeHighlightAdapterProvider` 中使用的是哪个适配器，因此由 `codeBlock.languageFormat` 说明语言以哪套名称交给高亮器。它作用于所有带语言的代码块：书写在围栏上的语言和检测出的语言都经过同一个映射函数，即 `@ai-markdown/code-language-detector` 的 `normalizeHighlightJsLanguage` 或 `normalizeShikiLanguage`。模型会写出 `objc`、`txt`、`Makefile`、`console` 这类两个高亮器拼写不同的名称，因此即使不开启自动检测，也应让该选项与适配器保持一致。

| `languageFormat`                              | 适配器                     | 交给高亮器的名称                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MantineLanguageFormat.HighlightJs`（默认值） | `createHighlightJsAdapter` | highlight.js 名称：`objectivec`、`vbnet`、`x86asm`，JSX 对应 `javascript`，TSX 对应 `typescript`，HTML、Vue 与 Svelte 对应 `xml`（其 xml 语法会把 `<script>` 与 `<style>` 作为子语言高亮），`txt` 对应 `plaintext`，`console` 对应 `shell`，`bat` 或 `cmd` 对应 `dos`，`viml` 对应 `vim`，`jinja2` 对应 `django` |
| `MantineLanguageFormat.Shiki`                 | `createShikiAdapter`       | Shiki 语言 id：`objc` 对应 `objective-c`，`txt` 或 `plaintext` 对应 `text`，`makefile` 对应 `make`，`batch` 或 `cmd` 对应 `bat`，`console` 对应 `shellsession`，`coffeescript` 对应 `coffee`                                                                                                                     |

其他名称转换为小写后原样交给高亮器；没有语言的代码块按 `plaintext` 高亮。映射得到的名称并不保证对应的 grammar 已注册或已加载；Mantine 的适配器会把不支持的语言降级为纯文本。

标签页标题保留围栏上书写的语言（转换为小写），或检测出的语言本身的名称；只有代码块没有语言时才显示“unknown”。在默认设置下，` ```objc ` 的标签为 `objc`，按 `objectivec` 高亮；检测出的 Vue 组件标签为 `vue`，按 `xml` 高亮。JSON 美化格式化与 Mermaid 渲染依据的是这个小写名称，而不是映射后的名称。

使用 Shiki 适配器时，请选择 Shiki 名称：

```tsx
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';

const CODE_BLOCK = {
  languageFormat: MantineLanguageFormat.Shiki,
};

<MantineAIMarkdown content={markdown} codeBlock={CODE_BLOCK} />;
```

无法识别的 `languageFormat` 值会回退为默认值。

<span id="language-auto-detection"></span>

### 语言自动检测

自动检测默认开启：未标注语言的代码块在检测器能够判定时会得到标签与语法高亮，否则保持纯文本，标签为“unknown”。如果希望所有未标注语言的代码块都按纯文本渲染，可通过 `codeBlock` prop 关闭：

```tsx
<MantineAIMarkdown content={markdown} codeBlock={{ autoDetectUnknownLanguage: false }} />
```

检测由 [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) 完成。它是 `@ai-markdown/core` 的常规依赖，因此无需提供 highlight.js 实例，也无需额外安装。检测是同步的，在渲染期间执行，包括服务端渲染：检测出的标签页标题直接出现在 SSR 标记中，代码块不会先显示“unknown”再原位升级。证据不足时检测器会放弃判断而不是猜测，被放弃的代码块保持纯文本，标签为“unknown”。检测器永远不会覆盖显式声明的围栏语言。检测出的语言与书写在围栏上的语言经由同一套 [`languageFormat` 映射](#highlighter-language-names)交给高亮器。

`streaming` 为 `true` 期间，检测器在证据充分时才为代码块标注语言，之后只有代码块明显增长才会重新检测。它不会降低已有的置信度；只有新结果的置信度达到额外的优势阈值时，才会在流式中途切换到另一个语言家族。如果新文本不是在旧文本之后追加（例如重新生成，包括长度相同的替换），检测会从头开始。`streaming` 结束时，检测器基于完整代码块确定最终结果。流式输出时请传入 `streaming`，以便应用上述策略。

<span id="preloading-the-on-demand-assets"></span>

### 预加载按需资源

`mermaid` 由图表渲染器惰性加载。如果应用希望在启动时提前承担此项开销——例如首屏即包含图表的文档页，或希望减少首个图表模块加载延迟的聊天界面——可在应用启动时调用导出的预加载函数一次：

```tsx
import { preloadMantineCodeAssets } from '@ai-markdown/react-mantine';

void preloadMantineCodeAssets(); // mermaid；幂等；失败会被静默吞掉，渲染器回退为惰性加载
```

不传参数时，该函数加载 Mermaid。如果设置了其他 `mermaidEngine`，请把同一个加载器传给它。使用独立入口的应用改用该入口导出的 `preloadDiagramEngine(loader)`，并处理它的 Promise 拒绝。语言检测是同步的，随 core 一起安装，因此无需为它预加载任何资源。

应用中的静态导入如果与渲染器的动态导入解析到同一个模块，同样可以预加载 mermaid。如果希望加载本集成的资源而不依赖应用的模块解析方式，请使用该辅助函数。

<span id="mermaid-diagrams"></span>

## Mermaid 图表

声明了 `mermaid` 语言标识的代码围栏会被渲染为交互式 SVG 矢量图表。`mermaid` 模块采用按需加载——首个渲染的图表会承担模块导入开销（在加载期间原样显示为代码块源码），在支持代码分割的打包工具中可将该 chunk 延迟加载。实际加载体验取决于你的打包工具以及是否配置了静态导入或预加载：

````markdown
```mermaid
graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[OK]
  B -->|No| D[Cancel]
```
````

核心特性：

- 随 Mantine 配色方案自动切换亮色/暗色主题
- 支持在渲染后的图表与原始代码之间自由切换
- 提供针对 Mermaid 源码的一键复制按钮
- 顶部操作栏支持在新窗口中打开生成的 SVG；图表本身保留矢量图形语义
- 标题栏清晰展示当前图表类型标识
- 流式生成期间渲染失败时，保留最近一次成功的图表；还没有成功过时显示源码

<span id="when-a-diagram-fails"></span>

### 图表失败时

- **最终源码无法解析。** 代码块显示源码，标签页标题为“Mermaid Render Error”，下方给出原因和重试按钮。
- **引擎下载失败。** 组件每隔 1.5 秒重试一次，最多三次，之后显示源码、“Diagram engine could not load.”和重试按钮。请在网络面板里检查引擎 chunk 的请求。

<span id="installation-and-appearance"></span>

### 安装与外观

`mermaid` 是本包的可选对等依赖。使用默认入口或 Mermaid 回退时，请安装 `mermaid@^12.4.1`；只使用独立入口、搭配其他引擎或传入 `false` 的应用可以不安装。

`codeBlock` 的 `mermaidTheme` 和 `mermaidLook` 选项决定这些图表的主题和画法，与 React、Vue 代码块相同。通过 `mermaid.initialize` 设置的主题和画法不作用于 Markdown 中的图表，其他 Mermaid 配置仍然生效。取值和优先级见 [Mermaid 主题与画法](rich-components.md#mermaid-theme-and-look)。

```tsx
<MantineAIMarkdown content={content} codeBlock={{ mermaidTheme: 'redux', mermaidLook: 'classic' }} />
```

<span id="text-and-translation"></span>

## 文案与翻译

Mantine 的代码块和 Mermaid 图表块从 `codeBlock` 选项读取文字。默认值是英语，库不内置任何翻译。

```tsx
const codeBlock = {
  labels: { copy: '复制代码', copied: '已复制', copyTooltip: '复制', copiedTooltip: '已复制' },
  mermaidLabels: {
    errorTitle: '图表渲染出错',
    showCode: '显示图表源码',
    showCodeTooltip: '显示源码',
    copy: '复制图表源码',
    copyTooltip: '复制',
  },
};

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

- `labels` 是部分的 `MantineCodeBlockLabels`。Mantine 代码块使用 `copy`、`copied`、`copyTooltip`、`copiedTooltip`、`expand` 和 `collapse`。这个类型扩展了中性的 `CodeBlockLabels`，其余条目（`actions`、`plainText`、`copyFailed`、`showSource`、`showPreview`、`previewFailed`）用于包在自定义语言渲染器外面的源码和复制外框。
- `mermaidLabels` 是部分的 `MantineMermaidLabels`。按钮的提示文字和无障碍名称是两个条目，例如 `showCodeTooltip` 和 `showCode`；`expand` 和 `collapse` 是源码视图展开控件的名称。`renderFailed`、`loadFailed` 和 `tooLarge(length, limit)` 是库自己写的错误文字，`retry` 是出错时重试按钮的文字，加载、渲染或解析失败都会显示这个按钮；解析错误的文字是 Mermaid 自己的信息。源码视图的复制按钮不使用 `copy` 和 `copied`，请在 Mantine 主题中为 `CodeHighlight` 设置默认属性 `copyLabel` 和 `copiedLabel`。
- 两个选项都可以是返回部分对象的函数。它在每次渲染的固定位置被调用，所以可以调用 Hook，例如你的 i18n 库提供的 Hook。
- `defaultMantineCodeBlockLabels` 和 `defaultMantineMermaidLabels` 从 `@ai-markdown/react-mantine` 导出。

和所有 `codeBlock` 的值一样，请在组件外定义这个对象，或者对它做记忆化。图片和表格组件就是 React 的组件，使用它们各自的 `labels`，见[文案与翻译](rich-components.md#text-and-translation)。

<span id="streaming-code-source-display-and-asynchronous-work"></span>

## 流式代码：源码、展示与异步任务

常规代码高亮内部严格区分**源码值**与**展示值**。最新的源码会立即同步，以供复制按钮使用；而纯追加的流式展示更新则可以通过 `highlightIntervalMs` 进行时间合并。这是一个有界的挂起更新窗口：新的追加不会无休止地推迟同一个截止时间。当流式结束、文本被替换、语言发生变更或进行非流式更新时，系统会跳过合并间隔，使最终视图瞬间追赶至最新状态。

高亮器仅为相同的代码、语言、配色方案和高亮函数保留最新的计算结果，它不是一个无节制缓存每个流式前缀的无限存储。JSON 格式化首先校验候选串的完整性，随后在不经过 stringify 往返的情况下直接对 Token 进行排版，避免数值文本格式被意外篡改。嵌套的 JSON 字符串仅在包含对象或数组时才会展开；看起来像原始字面量的字符串保持不变。嵌套展开会改变视觉展示结构，因此在需要严格保留原始字面形式时请将其关闭。

Mermaid 拥有完全独立的异步生命周期。初始化、语法解析与渲染操作按序串行化执行，每个实例仅保留最新的挂起请求。流式期间渲染尝试还会按 `codeBlock.mermaidIntervalMs` 节流（默认 300 毫秒，设为 0 则每次更新都尝试）：Mermaid 渲染会同步完成图表布局，仅靠队列在快速流式输入下仍会让主线程连续忙碌。间隔内追加的源码只替换同一个挂起帧而不推迟其截止时间；流结束与整段替换会立即放行，因此最终校正渲染看到的一定是最终源码，源码视图与复制按钮也始终显示最新文本。在未闭合的流式生成过程中，遇到偶发失败时会持续保持展示最近一个有效的合法图表；在产生第一个合法图表之前，则以源码作为回退展示。生成彻底结束后会触发最终的校正渲染。超过 Mermaid `maxTextSize`（站点配置，默认 50 000 字符）的源码会在解析前被拒绝，并以纯文本形式给出包含长度的错误信息，而不是 Mermaid 原本替换进去的占位图表。渲染器强制执行了严格的 Mermaid 安全配置，并独立于常规代码的高亮合并机制进行图表绘制。

只有标准的 pre/code 结构才会被自动替换：即单个承载文本内容的 code 子节点、pre 上无自定义属性、code 上除了语言 class 之外无多余属性。包含嵌套标记、兄弟元素或额外属性的原始 HTML 会保持原生 pre 元素输出，从而完整保留高亮器本会丢弃的结构信息。

<span id="replace-pre-or-restore-it"></span>

## 替换 `pre` 与恢复默认

在 `customComponents` 里写入 `pre`，会替换整个 Mantine 代码块：高亮、复制、JSON 格式化、语言检测和图表都由你的组件负责。只覆盖 `code` 不会影响代码围栏，因为 `pre` 渲染器会先处理它们。

要恢复 Mantine 代码块，去掉这一项或把它设为 `undefined` 即可。

如果只想为某一种语言使用自己的组件，扩展代码块就够了，不必整个替换：

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

<MantineAIMarkdown content={content} customComponents={components} />;
```

现在 ` ```status ` 围栏由 `StatusPreview` 显示，外面带有源码和复制工具栏，其他围栏仍是 Mantine 的样子。导入 `@ai-markdown/styles/components/code.css` 可以为这条工具栏加上样式。不含 Mermaid 的应用请改用 `@ai-markdown/react-mantine/components/code/independent` 的工厂，并加上 `mermaidEngine: false`。
