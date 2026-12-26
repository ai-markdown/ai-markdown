# React server rendering

`AIMarkdown` renders on the server and hydrates in the browser. No option is needed.

- **Full output** - the server parses the complete content and returns finished HTML.
- **No replay** - existing content appears at once and is not animated again, also with [smooth output](smooth-streaming.md).
- **Server Components** - the package entry carries `'use client'`, so a server component can import it.
- **Node** - `>=22.12.0` on servers and in builds.

## Usage

[Install the packages](quick-start.md?framework=react#installation) in a Vite project with `@vitejs/plugin-react`. Both entries render the same component with the same content:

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

The page contains the HTML and the content for hydration:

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

- **Styles** - import them in the client entry, so that the bundler handles them. Node cannot load CSS: an import in a file that runs without a bundler fails with `ERR_UNKNOWN_FILE_EXTENSION`.
- **Content in the page** - replace `<`, so that a message containing `</script>` cannot end the element.
- **Development only** - Vite adds the styles with JavaScript here, so the page is unstyled for a moment.

### Production build

Build the browser and the server entry, then start `server.prod.js` with `node`:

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

- **Styles** - the built `dist/client/index.html` links the stylesheet, so the first screen is styled without JavaScript.
- **More options** - see [Vite SSR](https://vite.dev/guide/ssr#building-for-production).

<span id="react-server-components"></span>
<span id="use-a-client-boundary-in-rsc-applications"></span>

## Next.js

Import the stylesheets in the root layout:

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

A server component can render `AIMarkdown` directly:

```tsx
// app/messages/[id]/page.tsx
import AIMarkdown from '@ai-markdown/react';
import { getMessage } from '../../messages';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const message = await getMessage((await params).id);
  return <AIMarkdown content={message.text} documentId={message.id} />;
}
```

`getMessage` is a function of your application that loads a saved message.

- **Only strings and other serializable props** - use `AIMarkdown` in a server component, as above.
- **State, callbacks or custom components** - start the file with `'use client'`, and pass it serializable data such as `content`. It is still part of the server HTML. See [Continue an unfinished message](#continue-an-unfinished-message).
- **Your own CSS** - import a file such as `globals.css` after the package styles.

<span id="render-a-stable-initial-document"></span>

## Initial render

Use the same `content`, `documentId` and options on the server and in the first client render. If the rendered text differs, React reports a hydration error and renders the content again.

- Do not compute the initial content from browser-only values.
- Read layout and browser storage in an effect, also in custom components.

<span id="load-styles-and-choose-the-first-theme"></span>

## Styles and initial theme

Link the stylesheets in the server HTML, as the [production build](#production-build) does, so that the first screen is styled. Pass the same `colorScheme`, `variant` and `fontSize` on both sides:

```tsx
<AIMarkdown content={content} colorScheme={schemeFromCookie} />
```

- **Theme in a cookie** - read it on the server and pass it as a prop.
- **Theme known only to the browser** - render the default, then change the prop in an effect.
- **Different values** - React keeps the value of the server, so the page can stay light although the client asked for `dark`.

<span id="start-requests-after-mounting"></span>
<span id="start-requests"></span>

## Continue an unfinished message

Render the saved text first, then continue the message in an effect. Effects do not run on the server:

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

`resumeMessage` is a function of your application. It calls the third argument with all text received so far, resolves at the end and passes `signal` to its request.

Use a `key`, so that another message starts with its own state:

```tsx
<SavedMessage key={message.id} id={message.id} initialContent={message.text} complete={message.complete} />
```

- If the source sends only new text, [append it](streaming-input.md#tell-deltas-from-snapshots) to `initialContent`.
- Strict Mode can start the effect twice in development. If the request saves the message, use a stable request ID to deduplicate writes on the server.

<span id="account-for-shared-references"></span>

## Shared references

With [split rendering](documents-and-references.md), references to another section resolve after mounting. Section 1 contains `See [route][r].` and section 2 defines `[r]: /route-a`:

| Moment              | Section 1 shows                 |
| ------------------- | ------------------------------- |
| Server HTML         | `See [route][r].` as text       |
| First client render | The same text                   |
| After mounting      | “route” as a link to `/route-a` |

- Keep `blockMemo` enabled for shared references. To resolve every reference in the server HTML, pass the complete content to one component.
- A section inside `Suspense` starts with its own references even if other sections have already mounted. For a custom source panel, see [Subscribe to updates](api/document-registry.md?framework=react#subscribe-to-updates).

<span id="own-mutable-state-per-consumer"></span>

## State isolation

- Keep message state in the request or component that owns it. A module variable on the server is shared by all visitors.

<span id="check-the-first-frames-before-release"></span>

## Verification

Test with a message that is still being generated. Use a production build, except for step 2:

| Step                 | Check                                                                                   | Expected result                                      |
| -------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1. Server HTML       | Open the page source                                                                    | It contains the rendered text                        |
| 2. Hydration         | Open the console in a development build                                                 | No warning, no change of text or theme               |
| 3. First update      | Select the first paragraph in the Elements panel, run `$0.isConnected` after the update | `true`, and the new text appears once                |
| 4. Completed message | Reload the page                                                                         | The full message is in the HTML and does not animate |
| 5. Leaving the page  | Navigate away while the message is streaming                                            | The request is cancelled                             |

Test isolation on a route that loads messages by ID. The Vite example returns the same content for every URL. Save `PurpleKite` as message `a` and `GreenMoon` as message `b`, then request both together.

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

The check prints `Passed` only if each response contains its own message and excludes the other. For failures, see [hydration problems](troubleshooting.md#server-html-and-hydration-differ).
