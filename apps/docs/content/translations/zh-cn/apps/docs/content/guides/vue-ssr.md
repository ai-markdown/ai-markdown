# Vue 服务端渲染（SSR）与生命周期

Vue 适配器支持 Vue `^3.5.13` 的服务端渲染与水合。服务端与首次客户端渲染要使用相同的初始内容和组件结构。Vue 的 `useId()` 提供应用内的局部 ID，两端可以保持一致。

<span id="what-the-server-renders"></span>
<span id="服务端渲染机制"></span>
<span id="server-output"></span>
<span id="服务端渲染什么"></span>

## 服务端输出

服务端完整解析一次，渲染真实的 Vue VNode，不通过 `v-html` 或 `innerHTML` 插入 Markdown 结果。平滑流式组件会完整显示初始内容，挂载后才对追加的文本播放动画。

服务端渲染选定的排版容器及其主题属性。水合时使用相同的 `fontSize`、`variant` 和 `colorScheme`。在服务端和客户端，后代组件均可在 setup 中读取主题。

<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>
<span id="hydration"></span>
<span id="对照前两帧"></span>

## 水合过程

服务端 HTML 与挂载后的页面有一处可见差别，就是章节之间的引用。在服务端渲染下面的组件，再进行水合：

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

|         | 服务端 HTML 与首次客户端渲染                       | 挂载后                         |
| ------- | -------------------------------------------------- | ------------------------------ |
| 第一段  | `A claim[^source] and [site][url].` 显示为普通文本 | 出现脚注标记 1，“site”变为链接 |
| 第二段  | 自己的脚注列表，没有返回链接                       | 共享的脚注列表，带返回链接     |
| 脚注 ID | 临时 ID，各段互不相同                              | 整份文档共用                   |

首次客户端渲染会有意重复服务端结果，因此 Vue 不会报告水合不匹配。各段在挂载后才注册。请勿把临时脚注 ID 保存为永久链接。

如果搜索引擎或禁用 JavaScript 的读者需要看到解析好的引用，请把完整文本交给一个 `AIMarkdown`。

<span id="own-state-at-the-right-lifetime"></span>
<span id="state-and-lifecycle"></span>
<span id="在正确的生命周期内管理状态"></span>

## 状态与生命周期

| 工作                         | 放在哪里                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------- |
| 初始内容、ID 与主题          | `setup`，服务端与客户端使用相同的值                                                                 |
| 平滑流式组合式函数           | `setup`，传入[读取实时状态的 getter](smooth-streaming.md#build-a-custom-wrapper-with-a-live-getter) |
| 发起回答请求、读取浏览器存储 | `onMounted`，或由用户操作触发                                                                       |
| 取消请求                     | `onBeforeUnmount`，或发起请求的 watch 的清理函数                                                    |

适配器在挂载时创建浏览器控制器与监听器，在卸载时释放。启用光标后，它的观察器和动画帧在客户端创建，并在卸载时释放。适配器不会替你取消请求。

可变的文档状态应归单次请求或拥有它的组件所有。服务端模块顶层的 `ref` 会被所有访问者共用。请为每次请求分别创建应用及其状态，例如在请求处理函数内调用 `createSSRApp`。

同一章节使用稳定的组件 key，新的协调序列使用新的标识。切换文档会释放先前的注册。

如果围绕 core 构建底层封装，请将语法树、注册表与协调器存放在 Vue 的浅层引用中。深层响应式代理会改变对象引用，影响共享层对引用稳定性的判断。详见 [core 与 engine 契约](api/core-engine-contracts.md)。

<span id="hide-and-restore-a-section-with-keepalive"></span>
<span id="用-keepalive-隐藏并恢复章节"></span>

## KeepAlive

这个页面会缓存中间一段：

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

| 时刻      | 页面正文            | 脚注列表               |
| --------- | ------------------- | ---------------------- |
| 初始      | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |
| 隐藏 Beta | Alpha¹ Gamma²       | Note A、Note C         |
| 恢复 Beta | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |

被缓存的章节退出文档，恢复后回到页面上的原位置，组件状态保持不变。

使用 `AIMarkdownSmoothStream` 时，隐藏还会影响文本的显示：

- **只显示了一部分。** 隐藏会暂停显示并让出轮次，下一段可以开始。恢复后从停下的位置继续，即使回答在此期间又有追加或已经结束也一样。
- **仍在排队。** 恢复后继续等待轮次。
- **流结束后又编辑过。** 恢复时直接显示全文，不触发 `smoothDrained`。
- **光标。** 随章节一起停止，恢复后重新测量位置。

网络请求由应用管理：章节隐藏期间，回答仍可继续写入应用状态。如果应当停止，请在 `onDeactivated` 中处理。

<span id="load-a-section-behind-suspense"></span>
<span id="用-suspense-加载章节"></span>

## Suspense

异步章节在所在分支就绪后加入文档。假设上例的中间一段仍在加载，页面显示 Alpha¹ 和 Gamma²；就绪后，编号变为 1、2、3。水合时会复用该分支已有的服务端 HTML。

使用平滑流式时，在 fallback 期间到达的文本会在分支就绪时一次显示，之后追加的文本才播放动画。

<span id="unmount-and-switch-documents"></span>

## 卸载与切换文档

章节卸载时会释放它的定义、脚注编号、轮次、控制器和光标观察器，其他章节随之更新。更改 `documentId` 会先对旧文档做同样的处理，再注册到新文档。这两种操作都不会中止网络请求。

<span id="supported-integration-evidence"></span>

## 验证范围与支持依据

仓库测试在 Chromium、Firefox 与 WebKit 中覆盖独立水合、文档引用与切换、自定义渲染、平滑流式的等待与排空，以及光标行为。所有权与强制垃圾回收的有界检查只在 Chromium 中运行。打包使用测试在工作区外检查 ESM/CJS、类型声明、CSS 和服务端渲染。

这些检查使用 Vue 自带的服务端渲染器，不涉及宿主框架的路由、打包或缓存。Nuxt 专用打包仍需单独验证：请在自己的应用中检查服务端 HTML、水合后的页面和一次追加。测试命令与范围见 [Vue 验证参考](../reference/vue.md#verification-and-scope)。
