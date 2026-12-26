# Vue 服务端渲染

`AIMarkdown` 可以在服务端渲染，然后在浏览器中完成“水合”（hydration），不需要额外选项。Vue 版本要求是 `^3.5.13`。

- **完整输出**：服务端解析整条消息，将 Vue VNode 渲染为 HTML，不使用 `v-html`。
- **ID 一致**：自动生成的 ID 来自 `useId()`，两端相同。
- **不重播**：已有内容直接显示，使用[平滑输出](smooth-streaming.md?framework=vue)时也不会重播。
- **自动清理**：卸载时释放侦听器、控制器和光标观察器。

<span id="usage"></span>

## 用法

在已配置 `@vitejs/plugin-vue` 的 Vite 项目中[安装依赖](quick-start.md?framework=vue#installation)。两个入口用相同的内容创建同一个应用：

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ content: string }>();
</script>

<template>
  <AIMarkdown :content="content" document-id="message-1" />
</template>
```

```ts
// src/entry-server.ts
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import App from './App.vue';

export const render = (content: string) => renderToString(createSSRApp(App, { content }));
```

```ts
// src/entry-client.ts
import { createSSRApp } from 'vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import App from './App.vue';

const content: string = JSON.parse(document.getElementById('content')!.textContent!);

createSSRApp(App, { content }).mount('#root');
```

页面中包含 HTML 和水合所需的内容：

```html
<!doctype html>
<html lang="en">
  <body>
    <div id="root"><!--app--></div>
    <script id="content" type="application/json">
      <!--content-->
    </script>
    <script type="module" src="/src/entry-client.ts"></script>
  </body>
</html>
```

服务端填入这两部分。用 `node server.js` 启动，再打开 `http://localhost:3000`：

```js
// server.js
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createVite } from 'vite';

const vite = await createVite({ server: { middlewareMode: true }, appType: 'custom' });

createServer((request, response) => {
  vite.middlewares(request, response, async () => {
    try {
      const content = '# Report\n\nEuler: $e^{i\\pi} + 1 = 0$'; // Load it from your database.
      const { render } = await vite.ssrLoadModule('/src/entry-server.ts');
      const html = await render(content);
      const template = await vite.transformIndexHtml(request.url, await readFile('index.html', 'utf8'));
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(
        template
          .replace('<!--app-->', () => html)
          .replace('<!--content-->', () => JSON.stringify(content).replaceAll('<', '\\u003c'))
      );
    } catch (error) {
      vite.ssrFixStacktrace(error);
      console.error(error);
      response.statusCode = 500;
      response.end('The page could not be rendered.');
    }
  });
}).listen(3000);
```

- **样式**：在客户端入口中导入，由打包工具处理。Node 不能加载 CSS，不经打包直接运行的文件导入 CSS 时，会报 `ERR_UNKNOWN_FILE_EXTENSION`。
- **页面中的内容**：需要替换 `<`，否则消息中的 `</script>` 会提前结束该元素。
- **仅用于开发**：Vite 在这里用 JavaScript 添加样式，页面会短暂显示无样式的内容。

<span id="production-build"></span>

### 生产构建

分别构建浏览器入口和服务端入口，再用 `node` 启动 `server.prod.js`：

```bash
pnpm add sirv
pnpm vite build --outDir dist/client
pnpm vite build --outDir dist/server --ssr src/entry-server.ts
```

```js
// server.prod.js
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import sirv from 'sirv';
import { render } from './dist/server/entry-server.js';

const template = await readFile('dist/client/index.html', 'utf8');
const assets = sirv('dist/client', { extensions: [] });

createServer(async (request, response) => {
  if (request.url?.startsWith('/assets/')) return assets(request, response);
  try {
    const content = '# Report\n\nEuler: $e^{i\\pi} + 1 = 0$'; // Load it from your database.
    const html = await render(content);
    response.setHeader('content-type', 'text/html; charset=utf-8');
    response.end(
      template
        .replace('<!--app-->', () => html)
        .replace('<!--content-->', () => JSON.stringify(content).replaceAll('<', '\\u003c'))
    );
  } catch (error) {
    console.error(error);
    response.statusCode = 500;
    response.end('The page could not be rendered.');
  }
}).listen(3000);
```

- **样式**：构建后的 `dist/client/index.html` 会链接样式表，不依赖 JavaScript，首屏就有样式。
- **更多选项**：参见 [Vite SSR](https://vite.dev/guide/ssr#building-for-production)。

## Nuxt

在配置中注册样式表：

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  css: ['katex/dist/katex.min.css', '@ai-markdown/styles/markdown.css'],
});
```

用 `useFetch` 读取已保存的消息。数据包含在页面中，浏览器会用相同的内容水合：

```vue
<!-- app/pages/messages/[id].vue -->
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';

const id = String(useRoute().params.id);
const { data: message } = await useFetch(`/api/messages/${id}`);
</script>

<template>
  <AIMarkdown v-if="message" :content="message.text" :document-id="message.id" />
</template>
```

```ts
// server/api/messages/[id].get.ts
export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id') ?? '';
  return { id, text: '# Report\n\nEuler: $e^{i\\pi} + 1 = 0$', complete: true }; // Load it from your database.
});
```

要流式输出新消息，请使用 [Vue 聊天组件](chat.md?framework=vue#chat-message-component)，并把[服务端路由](chat.md?framework=vue#server-route)保存为 `server/utils/chat-route.ts`。由下面的接口调用它：

```ts
// server/api/chat.post.ts
import { POST } from '../utils/chat-route';

export default defineEventHandler((event) => {
  const controller = new AbortController();
  event.node.res.once('close', () => controller.abort());
  return POST(new Request(toWebRequest(event), { signal: controller.signal }));
});
```

- **取消**：用户离开页面时，`close` 事件会停止生成。没有它，Nuxt 会让数据流一直运行到结束。
- **继续已保存的消息**：在页面中使用[状态与生命周期](#state-and-lifecycle)中的组件。
- **测试版本**：Nuxt 4.7.1 与 Vue 3.5.48，包括开发环境和生产构建。

<span id="initial-render-and-request-isolation"></span>
<span id="server-output"></span>
<span id="what-the-server-renders"></span>
<span id="服务端渲染机制"></span>
<span id="服务端渲染什么"></span>
<span id="服务端输出"></span>

## 首次渲染与请求隔离

服务端和客户端首次渲染要使用相同的组件树、`content`、`documentId` 和渲染选项。主题属性 `fontSize`、`variant` 和 `colorScheme` 也要一致。

- 每个请求都要创建自己的应用和状态，如上面的 `render`。
- 服务端模块顶层的 `ref` 会被所有访问者共用。

<span id="state-and-lifecycle"></span>
<span id="own-state-at-the-right-lifetime"></span>
<span id="在正确的生命周期内管理状态"></span>

## 状态与生命周期

在 `setup` 中渲染已保存的文字，在 `onMounted` 中发起请求：

```vue
<!-- SavedMessage.vue -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import { resumeMessage } from './resume-message';

const props = defineProps<{ id: string; initialContent: string; complete: boolean }>();
const content = ref(props.initialContent);
const streaming = ref(!props.complete);
const failed = ref(false);
const controller = new AbortController();

onMounted(async () => {
  if (props.complete) return;
  try {
    await resumeMessage(props.id, controller.signal, (fullText) => (content.value = fullText));
  } catch {
    failed.value = !controller.signal.aborted;
  } finally {
    streaming.value = false;
  }
});
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <AIMarkdown :content="content" :document-id="id" :streaming="streaming" />
  <p v-if="failed" role="alert">The message could not be completed.</p>
</template>
```

`resumeMessage` 由你的应用提供，它把 `signal` 传给请求，把包含 `initialContent` 在内的全文传给第三个参数。切换消息时，请给组件设置 `:key="message.id"`。

| 工作                | 位置                                                                       |
| ------------------- | -------------------------------------------------------------------------- |
| 初始内容、ID 和主题 | `setup`，两端的值相同                                                      |
| 平滑输出组合式函数  | `setup`，传入 [getter](smooth-streaming.md?framework=vue#complete-example) |
| 请求和浏览器存储    | `onMounted`                                                                |
| 取消请求            | `onBeforeUnmount`                                                          |

组件不会取消你的请求。基于 [Core](api/core-engine-contracts.md) 编写封装组件时，请用 `shallowRef` 保存语法树、注册表和协调器。

<span id="shared-references"></span>
<span id="hydration"></span>
<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>
<span id="对照前两帧"></span>
<span id="水合过程"></span>

## 共享引用

使用[分段渲染](documents-and-references.md?framework=vue)时，指向其他分段的引用在挂载之后才会解析：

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

- 共享引用需要保持 `blockMemo` 开启。自定义来源面板要等自身挂载后再读取其他分段，见[订阅更新](api/document-registry.md?framework=vue#subscribe-to-updates)。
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

| 时刻                   | 文字                | 脚注列表               |
| ---------------------- | ------------------- | ---------------------- |
| 服务端 HTML 与水合首帧 | Alpha¹ Beta¹ Gamma¹ | 每个分段各一份         |
| 挂载后                 | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |
| 隐藏 Beta              | Alpha¹ Gamma²       | Note A、Note C         |
| 恢复 Beta              | Alpha¹ Beta² Gamma³ | Note A、Note B、Note C |

使用 `AIMarkdownSmoothStream` 时：

- **显示了一部分**：隐藏会停止显示，并让下一个分段开始。恢复后从原处继续。
- **仍在等待**：恢复后继续等待轮到自己。
- **结束后又被修改**：新文字完整显示，不触发 `smoothDrained`。
- **光标**：隐藏时停止，恢复后重新测量。

分段隐藏期间，内容仍会继续写入你的状态。需要停止时请使用 `onDeactivated`。

<span id="load-a-section-behind-suspense"></span>
<span id="用-suspense-加载章节"></span>

## Suspense

异步分段在解析完成后加入文档，脚注编号随之更新。使用平滑输出时，加载期间收到的文字会一次显示。初始内容为空且已[加入队列](smooth-streaming.md?framework=vue#reveal-sections-in-order)的分段仍需等到自己的轮次。

<span id="unmount-and-switch-documents"></span>

## 卸载与切换文档

卸载分段会释放它的定义、脚注编号和队列位置。修改 `documentId` 会先对旧文档做同样的处理，再注册到新文档。两者都不会取消请求。

<span id="test-coverage"></span>
<span id="supported-integration-evidence"></span>
<span id="验证范围与支持依据"></span>

## 测试范围

- 测试在 Chromium、Firefox 和 WebKit 中覆盖水合、共享引用、切换文档、平滑输出和光标。
- 发布的包经过 ESM、CJS、类型声明、CSS 和服务端渲染测试。
- 自动测试使用 Vue 自带的服务端渲染器。[Nuxt](#nuxt) 经过手动检查，包括服务端 HTML、样式、水合、流式输出和离开页面。
- 使用其他框架时，请在自己的应用中检查服务端 HTML、水合和一次更新。

参见 [Vue 参考](../reference/vue.md#verification-and-scope)。
