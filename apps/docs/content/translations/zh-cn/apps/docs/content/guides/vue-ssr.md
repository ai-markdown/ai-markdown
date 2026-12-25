# Vue 服务端渲染

`AIMarkdown` 可以在服务端渲染，并在浏览器中水合，需要 Vue `^3.5.13`，不需要额外选项。

- **真实元素**：服务端返回渲染后的 VNode，不使用 `v-html`。
- **ID 一致**：自动生成的 ID 来自 `useId()`，两端相同。
- **不重播**：已有内容直接显示，[平滑输出](smooth-streaming.md)也一样，只有之后追加的部分才有动画。
- **自动清理**：卸载时释放侦听器、控制器和光标观察器。

<span id="server-output"></span>
<span id="what-the-server-renders"></span>
<span id="服务端渲染机制"></span>
<span id="服务端渲染什么"></span>

## 服务端输出

服务端和客户端首次渲染要使用相同的 `content`、`documentId`、`fontSize`、`variant` 和 `colorScheme`。每个请求都要创建自己的应用和状态，例如在请求处理函数中调用 `createSSRApp`。模块顶层的 `ref` 会被所有访问者共用。

<span id="state-and-lifecycle"></span>
<span id="own-state-at-the-right-lifetime"></span>
<span id="在正确的生命周期内管理状态"></span>

## 状态与生命周期

在 `setup` 中渲染已保存的文字，在 `onMounted` 中发起请求：

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import { resumeAnswer } from './resume-answer';

const props = defineProps<{ id: string; initialContent: string; complete: boolean }>();
const content = ref(props.initialContent);
const streaming = ref(!props.complete);
const controller = new AbortController();

onMounted(async () => {
  if (props.complete) return;
  try {
    await resumeAnswer(props.id, controller.signal, (fullText) => (content.value = fullText));
  } finally {
    streaming.value = false;
  }
});
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <AIMarkdown :content="content" :document-id="id" :streaming="streaming" />
</template>
```

`resumeAnswer` 由你的应用提供，它把到目前为止的全文传给第三个参数。消息可能切换时，请给组件设置 `:key`。

| 工作                                      | 位置                  |
| ----------------------------------------- | --------------------- |
| 初始内容、ID 和主题                       | `setup`，两端的值相同 |
| [平滑输出组合式函数](smooth-streaming.md) | `setup`，传入 getter  |
| 请求和浏览器存储                          | `onMounted`           |
| 取消请求                                  | `onBeforeUnmount`     |

组件不会取消你的请求。基于 [Core](api/core-engine-contracts.md) 编写封装时，请用 `shallowRef` 保存语法树和注册表。

<span id="hydration"></span>
<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>
<span id="对照前两帧"></span>

## 水合过程

使用[分段渲染](documents-and-references.md)时，指向其他分段的引用在挂载之后才会解析：

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown document-id="report" content="A claim[^source] and [site][url]." />
    <AIMarkdown document-id="report" :content="'[^source]: Shared citation\n\n[url]: https://example.com'" />
  </AIMarkdownDocuments>
</template>
```

|         | 服务端 HTML 与客户端首次渲染             | 挂载之后                   |
| ------- | ---------------------------------------- | -------------------------- |
| 分段 1  | 文字 `A claim[^source] and [site][url].` | 脚注标记 1，“site”成为链接 |
| 分段 2  | 自己的脚注列表，没有返回链接             | 共享的脚注列表，有返回链接 |
| 脚注 ID | 临时 ID，各分段独立                      | 整份文档共用               |

- Vue 不会报告水合不匹配。
- 不要把临时脚注 ID 保存为永久链接。
- 如果服务端 HTML 中就要解析全部引用，请把完整内容交给一个组件。

<span id="hide-and-restore-a-section-with-keepalive"></span>
<span id="用-keepalive-隐藏并恢复章节"></span>

## KeepAlive

被缓存的分段会离开文档，恢复时回到原来的位置：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';

const showBeta = ref(true);
</script>

<template>
  <button type="button" @click="showBeta = !showBeta">Toggle Beta</button>
  <AIMarkdownDocuments>
    <AIMarkdown document-id="notes" :content="'Alpha[^a].\n\n[^a]: Note A'" />
    <KeepAlive>
      <AIMarkdown v-if="showBeta" document-id="notes" :content="'Beta[^b].\n\n[^b]: Note B'" />
    </KeepAlive>
    <AIMarkdown document-id="notes" :content="'Gamma[^c].\n\n[^c]: Note C'" />
  </AIMarkdownDocuments>
</template>
```

| 时刻      | 文字                | 脚注列表               |
| --------- | ------------------- | ---------------------- |
| 初始      | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |
| 隐藏 Beta | Alpha¹ Gamma²       | Note A、Note C         |
| 恢复 Beta | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |

使用 `AIMarkdownSmoothStream` 时：

- **显示了一部分**：隐藏会停止显示，并让下一个分段开始。恢复后从原处继续。
- **仍在等待**：恢复后继续等待轮到自己。
- **结束后又被修改**：新文字完整显示，不触发 `smoothDrained`。
- **光标**：隐藏时停止，恢复后重新测量。

分段隐藏期间，内容仍会继续写入你的状态。需要停止时请使用 `onDeactivated`。

<span id="load-a-section-behind-suspense"></span>
<span id="用-suspense-加载章节"></span>

## Suspense

异步分段在解析完成后加入文档，脚注编号随之更新。使用平滑输出时，加载期间收到的文字会一次显示。

<span id="unmount-and-switch-documents"></span>

## 卸载与切换文档

卸载分段会释放它的定义、脚注编号和显示次序。修改 `documentId` 会先对旧文档做同样的处理，再注册到新文档。两者都不会取消请求。

<span id="supported-integration-evidence"></span>

## 验证范围与支持依据

- 测试在 Chromium、Firefox 和 WebKit 中覆盖水合、共享引用、切换文档、平滑输出和光标。
- 发布的包经过 ESM、CJS、类型声明、CSS 和服务端渲染测试。
- 测试使用 Vue 自带的服务端渲染器，不包括 Nuxt 等框架。请在自己的应用中检查服务端 HTML、水合和一次更新。

参见 [Vue 参考](../reference/vue.md#verification-and-scope)。
