# React 服务端渲染

`AIMarkdown` 可以在服务端渲染，然后在浏览器中完成“水合”（hydration），不需要额外选项。

- **完整输出**：服务端解析全部内容，返回完成的 HTML。
- **不重播**：已有内容直接显示，使用[平滑输出](smooth-streaming.md)时也不会重播。
- **Server Components**：包入口自带 `'use client'`，服务端组件可以直接导入。
- **Node**：服务端和构建环境需要 `>=22.12.0`。

<span id="usage"></span>

## 用法

在已配置 `@vitejs/plugin-react` 的 Vite 项目中[安装依赖](quick-start.md?framework=react#installation)。两个入口用相同的内容渲染同一个组件：

```tsx
// src/App.tsx
import AIMarkdown from '@ai-markdown/react';

export function App({ content }: { content: string }) {
  return <AIMarkdown content={content} documentId="message-1" />;
}
```

```tsx
// src/entry-server.tsx
import { renderToString } from 'react-dom/server';
import { App } from './App';

export const render = (content: string) => renderToString(<App content={content} />);
```

```tsx
// src/entry-client.tsx
import { hydrateRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import { App } from './App';

const content: string = JSON.parse(document.getElementById('content')!.textContent!);

hydrateRoot(document.getElementById('root')!, <App content={content} />);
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
    <script type="module" src="/src/entry-client.tsx"></script>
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
      const { render } = await vite.ssrLoadModule('/src/entry-server.tsx');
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
pnpm vite build --outDir dist/server --ssr src/entry-server.tsx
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

<span id="react-server-components"></span>
<span id="use-a-client-boundary-in-rsc-applications"></span>
<span id="在-rsc-应用中划分客户端边界"></span>

## Next.js

在根布局中导入样式表：

```tsx
// app/layout.tsx
import type { ReactNode } from 'react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

服务端组件可以直接渲染 `AIMarkdown`：

```tsx
// app/messages/[id]/page.tsx
import AIMarkdown from '@ai-markdown/react';
import { getMessage } from '../../messages';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const message = await getMessage((await params).id);
  return <AIMarkdown content={message.text} documentId={message.id} />;
}
```

`getMessage` 由你的应用提供，用于读取已保存的消息。

- **只传字符串等可序列化的 props**：像上面那样，直接在服务端组件中使用。
- **用到 state、回调或自定义组件**：文件要以 `'use client'` 开头，并向它传入 `content` 等可序列化的数据。它的内容仍会出现在服务端 HTML 中。参见[继续未完成的消息](#continue-an-unfinished-message)。
- **自己的 CSS**：`globals.css` 等文件放在包的样式之后导入。

<span id="initial-render"></span>
<span id="render-a-stable-initial-document"></span>
<span id="渲染稳定的初始文档"></span>

## 初始渲染

服务端和客户端首次渲染要使用相同的 `content`、`documentId` 和选项。渲染出的文字不一致时，React 会报告水合错误并重新渲染内容。

- 不要用只有浏览器才有的值计算初始内容。
- 在 effect 中读取布局和浏览器存储，自定义组件也一样。

<span id="styles-and-initial-theme"></span>
<span id="load-styles-and-choose-the-first-theme"></span>
<span id="加载样式并确定首屏主题"></span>

## 样式与首屏主题

在服务端 HTML 中链接样式表，首屏才有样式，[生产构建](#production-build)会自动完成。两端传入相同的 `colorScheme`、`variant` 和 `fontSize`：

```tsx
<AIMarkdown content={content} colorScheme={schemeFromCookie} />
```

- **主题存在 cookie 中**：在服务端读取，再作为 prop 传入。
- **只有浏览器知道主题**：先渲染默认主题，再在 effect 中修改 prop。
- **两端的值不同**：React 保留服务端的值，客户端要求 `dark` 时页面可能仍是浅色。

<span id="continue-an-unfinished-message"></span>
<span id="start-requests"></span>
<span id="start-requests-after-mounting"></span>
<span id="挂载后再开始请求"></span>

## 继续未完成的消息

先渲染已保存的文字，再在 effect 中继续输出。effect 不会在服务端运行：

```tsx
// SavedMessage.tsx
'use client';

import { useEffect, useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import { resumeMessage } from './resume-message';

interface SavedMessageProps {
  id: string;
  initialContent: string;
  complete: boolean;
}

export function SavedMessage({ id, initialContent, complete }: SavedMessageProps) {
  const [content, setContent] = useState(initialContent);
  const [streaming, setStreaming] = useState(!complete);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (complete) return;
    const controller = new AbortController();
    const { signal } = controller;
    resumeMessage(id, signal, (fullText) => {
      if (!signal.aborted) setContent(fullText);
    })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!signal.aborted) setStreaming(false);
      });
    return () => controller.abort();
  }, [id, complete]);

  return (
    <>
      <AIMarkdown content={content} documentId={id} streaming={streaming} />
      {failed && <p role="alert">The message could not be completed.</p>}
    </>
  );
}
```

`resumeMessage` 由你的应用提供。它把目前收到的全文传给第三个参数，在结束时完成 Promise，并把 `signal` 传给请求。

设置 `key`，让另一条消息使用自己的状态：

```tsx
<SavedMessage key={message.id} id={message.id} initialContent={message.text} complete={message.complete} />
```

- 如果数据源只发送新增文字，请把它[追加](streaming-input.md#tell-deltas-from-snapshots)到 `initialContent` 后面。
- 开发环境的 Strict Mode 可能启动两次 effect。若请求会保存消息，请用同一个请求 ID 在服务端去重。

<span id="shared-references"></span>
<span id="account-for-shared-references"></span>
<span id="处理跨-chunk-共享引用"></span>

## 共享引用

使用[分段渲染](documents-and-references.md)时，指向其他分段的引用在挂载之后才会解析。分段 1 包含 `See [route][r].`，分段 2 定义 `[r]: /route-a`：

| 时刻           | 分段 1 显示                       |
| -------------- | --------------------------------- |
| 服务端 HTML    | 文字 `See [route][r].`            |
| 客户端首次渲染 | 相同的文字                        |
| 挂载之后       | “route”成为指向 `/route-a` 的链接 |

- 共享引用需要保持 `blockMemo` 开启。如果服务端 HTML 中就要解析全部引用，请把完整内容交给一个组件。
- 即使其他分段已挂载，`Suspense` 内的分段水合时也只使用自己的引用。自定义来源面板的写法见[订阅更新](api/document-registry.md?framework=react#subscribe-to-updates)。

<span id="state-isolation"></span>
<span id="own-mutable-state-per-consumer"></span>
<span id="状态隔离与生命周期管理"></span>

## 状态隔离

- 消息状态要放在所属的请求或组件中。服务端的模块变量会被所有访问者共用。

<span id="verification"></span>
<span id="check-the-first-frames-before-release"></span>
<span id="上线前检查首屏和第一次更新"></span>

## 验证

用一条仍在生成的消息测试。除第 2 步外都使用生产构建：

| 步骤            | 检查方法                                                | 预期结果                      |
| --------------- | ------------------------------------------------------- | ----------------------------- |
| 1. 服务端 HTML  | 查看页面源代码                                          | 包含渲染后的文字              |
| 2. 水合         | 在开发构建中打开控制台                                  | 没有警告，文字和主题不变      |
| 3. 首次更新     | 在 Elements 面板选中第一段，更新后运行 `$0.isConnected` | 返回 `true`，新文字只出现一次 |
| 4. 已完成的消息 | 重新加载页面                                            | HTML 中有完整内容，不重播动画 |
| 5. 离开页面     | 输出期间离开页面                                        | 请求被取消                    |

请用按 ID 读取消息的路由检查请求隔离。上面的 Vite 示例对所有 URL 都返回相同内容。将消息 `a` 和 `b` 的内容分别设为 `PurpleKite` 和 `GreenMoon`，再同时请求两条消息。

```sh
curl -fsS http://localhost:3000/messages/a > a.html &
a=$!
curl -fsS http://localhost:3000/messages/b > b.html &
b=$!
wait "$a" && wait "$b" &&
  grep -Fq 'PurpleKite' a.html && ! grep -Fq 'GreenMoon' a.html &&
  grep -Fq 'GreenMoon' b.html && ! grep -Fq 'PurpleKite' b.html &&
  echo 'Passed'
```

只有两个响应都包含各自的消息且不含另一条消息时，才会输出 `Passed`。出现问题时，参见[水合问题](troubleshooting.md#server-html-and-hydration-differ)。
