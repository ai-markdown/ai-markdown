# Vue server rendering

`AIMarkdown` renders on the server and hydrates in the browser with Vue `^3.5.13`. No option is needed.

- **Full output** - the server parses the entire message and renders Vue VNodes to HTML without `v-html`.
- **Matching IDs** - generated IDs come from `useId()` and agree on both sides.
- **No replay** - existing content appears at once and is not animated again, also with [smooth output](smooth-streaming.md?framework=vue).
- **Automatic cleanup** - watchers, controllers and cursor observers are released on unmount.

## Usage

[Install the packages](quick-start.md?framework=vue#installation) in a Vite project with `@vitejs/plugin-vue`. Both entries create the same application with the same content:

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

The page contains the HTML and the content for hydration:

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

The server fills in both. Run it with `node server.js` and open `http://localhost:3000`:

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

- **Styles** - import them in the client entry, so that the bundler handles them. Node cannot load CSS: an import in a file that runs without a bundler fails with `ERR_UNKNOWN_FILE_EXTENSION`.
- **Content in the page** - replace `<`, so that a message containing `</script>` cannot end the element.
- **Development only** - Vite adds the styles with JavaScript here, so the page is unstyled for a moment.

### Production build

Build the browser and the server entry, then start `server.prod.js` with `node`:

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

- **Styles** - the built `dist/client/index.html` links the stylesheet, so the first screen is styled without JavaScript.
- **More options** - see [Vite SSR](https://vite.dev/guide/ssr#building-for-production).

## Nuxt

Register the stylesheets in the configuration:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  css: ['katex/dist/katex.min.css', '@ai-markdown/styles/markdown.css'],
});
```

Load the saved message with `useFetch`. The data is part of the page, so the browser hydrates with the same content:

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

To stream a new message, use the [Vue chat component](chat.md?framework=vue#chat-message-component) and save the [server route](chat.md?framework=vue#server-route) as `server/utils/chat-route.ts`. This endpoint calls it:

```ts
// server/api/chat.post.ts
import { POST } from '../utils/chat-route';

export default defineEventHandler((event) => {
  const controller = new AbortController();
  event.node.res.once('close', () => controller.abort());
  return POST(new Request(toWebRequest(event), { signal: controller.signal }));
});
```

- **Cancellation** - the `close` event stops the generation when the reader leaves. Without it, Nuxt lets the stream run to the end.
- **Continue a saved message** - use the component from [State and lifecycle](#state-and-lifecycle) in the page.
- **Tested versions** - Nuxt 4.7.1 with Vue 3.5.48, in development and in the production build.

<span id="server-output"></span>
<span id="what-the-server-renders"></span>

## Initial render and request isolation

Use the same component tree, `content`, `documentId` and rendering options on the server and in the first client render. Match the theme props `fontSize`, `variant` and `colorScheme` too.

- Create the application and its state for each request, as `render` does above.
- A `ref` at module level on the server is shared by all visitors.

<span id="own-state-at-the-right-lifetime"></span>

## State and lifecycle

Render the saved text in `setup` and start the request in `onMounted`:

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

`resumeMessage` is a function of your application. It passes `signal` to the request and calls the third argument with the full text, including `initialContent`. Use `:key="message.id"` when switching messages.

| Work                           | Place                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------- |
| Initial content, IDs and theme | `setup`, with the same values on both sides                                  |
| Smooth composables             | `setup`, with a [getter](smooth-streaming.md?framework=vue#complete-example) |
| Requests and browser storage   | `onMounted`                                                                  |
| Cancelling requests            | `onBeforeUnmount`                                                            |

The component never cancels your request. In wrapper components around [core](api/core-engine-contracts.md), keep trees, registries and coordinators in `shallowRef`.

<span id="hydration"></span>
<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>

## Shared references

With [split rendering](documents-and-references.md?framework=vue), references to another section resolve after mounting:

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

|              | Server HTML and first client render         | After mounting                              |
| ------------ | ------------------------------------------- | ------------------------------------------- |
| Section 1    | `A claim[^source] and [site][url].` as text | Footnote mark 1 and a link on “site”        |
| Section 2    | Its own footnote list, without return links | The shared footnote list, with return links |
| Footnote IDs | Temporary, separate for each section        | Shared by the document                      |

- Keep `blockMemo` enabled for shared references. A custom source panel should wait until it mounts before reading other sections. See [Subscribe to updates](api/document-registry.md?framework=vue#subscribe-to-updates).
- Do not save the temporary footnote IDs as permalinks.
- To resolve every reference in the server HTML, pass the complete content to one component.

<span id="hide-and-restore-a-section-with-keepalive"></span>

## KeepAlive

A cached section leaves the document and returns to its place:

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

| Moment                    | Text                | Footnote list          |
| ------------------------- | ------------------- | ---------------------- |
| Server HTML and hydration | Alpha¹ Beta¹ Gamma¹ | One list per section   |
| After mounting            | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |
| Beta hidden               | Alpha¹ Gamma²       | Note A, Note C         |
| Beta restored             | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |

With `AIMarkdownSmoothStream`:

- **Partly revealed** - hiding stops the reveal and lets the next section start. It continues from the same text on return.
- **Still waiting** - the section keeps waiting for its turn after it returns.
- **Changed after its stream finished** - the new text appears in full, without `smoothDrained`.
- **Cursor** - it stops while hidden and is measured again on return.

Content keeps arriving in your state while a section is hidden. Use `onDeactivated` to stop it.

<span id="load-a-section-behind-suspense"></span>

## Suspense

An async section joins the document when it resolves, and the footnote numbers are updated. With smooth output, text received while loading appears at once unless the section started empty and joined the [queue](smooth-streaming.md?framework=vue#reveal-sections-in-order). In that case it waits for its turn.

## Unmount and switch documents

Unmounting a section releases its definitions, footnote numbers and place in the queue. Changing `documentId` does the same for the old document and registers with the new one. Neither cancels a request.

<span id="supported-integration-evidence"></span>

## Test coverage

- Tests cover hydration, shared references, switching documents, smooth output and the cursor in Chromium, Firefox and WebKit.
- The published packages are tested with ESM, CJS, type declarations, CSS and server rendering.
- The automated tests use Vue's own server renderer. [Nuxt](#nuxt) was checked by hand: server HTML, styles, hydration, streaming and leaving the page.
- With other frameworks, check the server HTML, hydration and one update in your application.

See the [Vue reference](../reference/vue.md#verification-and-scope).
