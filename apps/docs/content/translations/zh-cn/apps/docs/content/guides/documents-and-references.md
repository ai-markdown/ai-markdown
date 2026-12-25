# 文档与引用

无论一条回答分多少个网络包到达，通常只用一个 Markdown 组件。只有正文中间需要插入别的内容时才拆开，例如工具卡片。拆开后的分段仍可以共享链接、图片和脚注。

<span id="choose-the-boundary-deliberately"></span>
<span id="谨慎选择渲染边界"></span>

## 先决定要不要拆分

| 你的内容                                       | 怎样渲染                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| 一条消息，分很多个包到达                       | 一个组件。[累积文本](streaming-input.md)并更新 `content`              |
| 多条聊天消息，各有各的引用                     | 每条消息一个组件，不共用 ID                                           |
| 一条回答，完整的分段之间夹着工具卡片或折叠面板 | 每个分段一个组件，放进 `AIMarkdownDocuments`，使用相同的 `documentId` |
| 服务端 HTML 必须包含全部解析好的引用           | 一个组件，传入全文                                                    |

共享引用会增加每次更新的工作量。全文都在一个组件里时，用它没有好处。

<span id="check-that-each-section-can-stand-alone"></span>

### 确认每一段都能单独解析

每个组件只解析自己的文字。代码围栏、表格、列表、公式或强调在一个组件里开始，就不能在另一个组件里结束。下面这样拆，两段都会出错：

````md
Run the build:

```sh
pnpm install
```
````

````md
pnpm build

```

Then deploy.
```
````

共享引用能补上缺少的定义，但不能替你闭合围栏。请在完整的块之间拆分，或者把文字留在同一个组件里。

<span id="split-around-a-tool-card"></span>

## 用工具卡片隔开两段正文

下面的回答中途调用工具查询日志，来源最后才到。用三个 Markdown 组件渲染，都传入 `documentId="answer-1"`，把卡片放在前两个组件之间：

```md
Errors began at 14:05.[^log] Follow the [runbook][rb].
```

_工具卡片：找到 3 条日志_

```md
Service recovered at 14:20.[^log]
```

```md
[^log]: Gateway log, 14:05 to 14:20 UTC.

[rb]: https://example.com/runbook
```

最后一段变化时，读者会依次看到：

| 变化                                            | 结果                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| 来源还没到                                      | `[^log]` 和 `[runbook][rb]` 按原文显示                                       |
| 来源到达                                        | 两处引用都变成 1，runbook 变成链接，末尾出现一份脚注列表，其中有两个返回链接 |
| 修改链接定义                                    | 第一段中的链接改用新地址                                                     |
| 移除来源所在的分段                              | 引用和链接变回原文，脚注列表消失                                             |
| 第二条回答 `answer-2` 引用 `[^log]`，但没有定义 | 引用仍按原文显示，不会用到第一条回答的来源                                   |
| `answer-2` 加入 `[^log]: Billing export.`       | 它有自己的脚注 1 和脚注列表，两条回答互不影响                                |

模型常在每条回答里重复使用 `[^1]` 这样的标签，所以每条回答都要有自己的 ID。如果两条回答都用 `answer-1`，文档顺序中的第一个定义会同时供两边使用，“Billing export” 就不会出现。

完整代码见 [React 文档协调](cross-chunk-coordination.md)和 [Vue 文档协调](vue-documents.md)。

<span id="identity-order-and-isolation"></span>

## 身份、顺序与隔离

**身份。** 把各分段放进同一个 `AIMarkdownDocuments`，从所用框架的包中导入，并给每段传入相同的非空 `documentId`。`blockMemo` 保持开启（默认值）。没有 ID 的组件即使在包装组件内也保持独立。ID 不同，或不在同一个包装组件内，都不会共享定义。

给每个分段一个稳定的 key。更改它的 `documentId` 或把它移除，都会撤回它的定义和引用。

**顺序。** 分段挂载时按页面顺序排列，重新挂载后也会回到原位。这个顺序决定脚注编号、标签重复定义时采用哪一个，以及由哪一段显示共享的脚注列表。脚注列表由最后一段显示。

以下情况不能只靠页面顺序，请给**每个**分段传入 `documentIndex`：

- 带 key 的分段移动了位置，但没有重新挂载。
- 内容通过 portal 或 Vue `<Teleport>` 显示在别处，或虚拟列表中各行的显示位置与 DOM 顺序不同。
- 各分段所在的 DOM 根节点无法比较先后。
- 自定义排版组件没有把 ref 交给 DOM 元素（React），或分段注册时该元素还不存在。

没有可比较 DOM 元素的分段，注册时会排到末尾。如果只有部分分段可以比较，结果可能受注册先后影响。停用后很快又激活的分段，也可能保留原来的位置。

**只计算已挂载的分段。** 虚拟列表移除了某个标签唯一的定义后，对应的引用会变回原文。请让包含定义的分段保持挂载。

**显示次序是另一回事。** `documentIndex` 只排列引用，不决定哪一段先逐字显示。[平滑分段](smooth-streaming.md#multi-chunk-documents-turn-taking)按挂载顺序轮流显示，而且只有以空内容挂载的分段才会等待。

可选的图片组件也按文档划分：同一文档各分段中的图片会进入同一个预览画廊。你自己的组件可以用 `useAIMarkdownDocument().scope` 做到这一点。同一文档的分段共享这个对象，独立组件则各有一个。在 Vue 中，`scope` 是计算属性 ref。

<span id="late-definitions-and-footnotes"></span>
<span id="后置定义与脚注"></span>

## 后到的定义与脚注

引用可以先于定义出现，上面的例子就是如此。包含定义的分段挂载后，引用随即解析，定义变化时也会跟着更新。

脚注之间也可以互相引用。下面的正文引用了一次 `b`，脚注 `a` 又引用了两次：

```md
First[^a] and second[^b].

[^a]: See [^b] and [^b] again.

[^b]: Details.
```

列表中 `a` 和 `b` 各出现一次。三处 `b` 的编号相同。`b` 后面有三个返回链接，第一个回到正文，后两个依次回到 `a` 中的两处引用。

<span id="what-the-server-html-contains"></span>

### 服务端 HTML 包含什么

服务端渲染和首次水合只使用各分段自己的文字。定义在其他分段的引用此时尚未解析，每段也只有自己的脚注列表。挂载之后，各分段才换用共享编号和同一份列表。

脚注 ID 会在这时改变，请不要把之前的 ID 存为永久链接。如果服务端 HTML 必须完整，请把全文交给一个组件渲染。

<span id="accessible-names"></span>

## 无障碍名称

读屏软件会读出脚注、返回链接和没有文字的任务框。默认名称是英文，可以在 React、Mantine 或 Vue 中用 `accessibilityLabels` 翻译：

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

React 写 `accessibilityLabels={labels}`，Vue 模板写 `:accessibility-labels="labels"`。同一文档的每个分段都要传入相同的配置，服务端和客户端也要一致。

脚注编号和引用次数都从 1 开始。在工具卡片的例子里，第二个返回链接会读作「返回脚注 1 的第 2 处引用」。`task` 只在任务项没有文字和图片说明时使用。作者写明的名称优先，未配置的字段沿用英文默认值。

<span id="implement-it-in-your-framework"></span>
<span id="在具体框架中实现"></span>

## 在你的框架中实现

- [React 文档协调](cross-chunk-coordination.md)：完整的工具卡片示例、分段顺序和注册表 Hook。
- [Vue 文档协调](vue-documents.md)：key、后到的来源和缓存的分段。
- [Core 与 Engine 契约](api/core-engine-contracts.md)：供适配器作者了解注册过程。
