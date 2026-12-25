# 流式输入

React 与 Vue 适配器在每次更新时都接收当前完整的 Markdown 字符串。由应用负责接收并解码传输文本、累积源文本，并向渲染器告知生成端是否仍在输出。

<span id="use-one-renderer-per-message"></span>
<span id="单条消息使用单一渲染器"></span>

## 每条消息使用一个渲染器

对于常见的对话回答，从空字符串开始，并将解码后的文本持续追加到应用状态中。把这一累积的完整字符串传给 `content`。网络数据包可能在单词、代码块标记或数学公式中间截断；接收到的网络 chunk 不是独立的 Markdown 组件。

| 术语                               | 含义                                                 |
| ---------------------------------- | ---------------------------------------------------- |
| 传输增量（Transport delta）        | 传输层完成解码与分帧后最新接收到的文本片段           |
| 累积源文本（Accumulated source）   | 当前消息接收到的全部文本；即传递给渲染器的 `content` |
| 可见前缀（Visible prefix）         | 启用平滑呈现（smooth reveal）时当前已显示的部分      |
| Markdown 渲染单元（Markdown unit） | 单个独立解析渲染的组件实例；通常对应整条消息         |
| 逻辑文档（Logical document）       | 有意共享引用定义的一个或多个 Markdown 渲染单元       |

渲染器本身不包含 Fetch 请求、SSE 分帧、UTF-8 字符解码、请求取消或网络重试。特别需要注意，Fetch 读取器每次产出的一段字节（chunk）不一定是完整的 SSE 事件。[读取 SSE 事件](reading-sse.md)提供了两个框架都能使用的读取器。

如果回答的各部分可以独立解析，并且需要单独的控件，拆分前请先阅读[多段回答与共享引用](documents-and-references.md)。

<span id="tell-deltas-from-snapshots"></span>
<span id="deltas-and-snapshots"></span>
<span id="区分增量与快照"></span>

## 增量与快照

先确认 SDK 或传输层给出的是哪一种。打印同一条回答的连续两次更新：

| 数据形式 | 第一次更新 | 第二次更新 | 更新方式         |
| -------- | ---------- | ---------- | ---------------- |
| 增量     | 今天       | 下雨       | 追加每次更新     |
| 快照     | 今天       | 今天下雨   | 替换之前的字符串 |

```ts
// 每次更新只包含新增文本。
content += update;

// 每次更新都是截至目前的完整回答。
content = update;
```

两种形式最后都得到「今天下雨」。把快照当作增量追加，会得到「今天今天下雨」；用增量替换全文，则只剩「下雨」。无论哪种形式，传给渲染器的始终是当前全文。

<span id="separate-producer-state-from-displayed-state"></span>
<span id="区分生产端状态与展示端状态"></span>
<span id="producer-state-and-displayed-state"></span>
<span id="区分生成端状态与展示端状态"></span>

## 生成状态与显示状态

`streaming` 描述生成端是否还在输出。增量解析由独立的 `incrementalParse` 控制，两个适配器在客户端默认均设为 `true`。

基础渲染器直接呈现当前的源文本。平滑渲染器在生成端结束后，可能仍有积压文本在排队显示，其内部流式状态会保持到积压排空为止。因此，由网络传输层驱动请求完成状态；由平滑 Hook 或组合式函数返回的状态驱动自定义的呈现 UI。

平滑渲染在开始时直接显示已有内容，包括服务端渲染（SSR）和重新挂载的内容。后续追加的文本才播放动画；直接替换源文本时则立即显示新内容。如果希望新消息在后续追加时播放平滑动画，挂载时应将初始内容设为空字符串。不要期望挂载已生成的完整回答会重新播放动画。

<span id="finish-cancel-and-start-again"></span>
<span id="结束取消与重新开始"></span>

## 完成、取消与重新开始

生成正常结束时，将传入的 `streaming` 设为 `false`。若操作被取消，请中止网络请求并停止更新文本，随后清除 `streaming` 状态。此时已接收到的文本仍会通过平滑渲染器自然显示完毕。应用可以根据业务需求决定取消时是保留还是丢弃已接收文本。

支持直接替换 `content`。如果新消息要重新参与协调，请让组件重新挂载，例如换一个 `key`。协调器一旦把某次注册标记为完成，在它注销之前不会恢复。详见[多段回答与共享引用](documents-and-references.md)。

<span id="choose-the-framework-recipe"></span>
<span id="related-pages"></span>
<span id="选择框架集成方案"></span>

## 相关文档

如果拿到的是原始 SSE 字节，先复制[共享的协议与读取器](reading-sse.md)。

- **React：** [SSE 聊天](chat.md?framework=react)、[平滑渲染](smooth-streaming.md)、[流式光标](streaming-cursor.md)。
- **Vue：** [SSE 聊天](chat.md?framework=vue#chat-message-component)、[平滑输出](smooth-streaming.md?framework=vue)、[流式光标](streaming-cursor.md)。
- **Mantine：** [SSE 聊天](chat.md?framework=mantine#chat-message-component)、[平滑流式输出](../reference/react-mantine.md#smooth-streaming)、[代码展示节奏](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)。

使用专用的光标组件或插槽，不要将光标字符拼入 Markdown 源文本中。这样光标就不会进入解析、复制和保存的内容。
