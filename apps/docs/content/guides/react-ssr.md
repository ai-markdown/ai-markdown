# React SSR and hydration

The React adapter supports server rendering and client hydration. Use the [React quick start](quick-start.md?framework=react) for installation and CSS. Server/build consumers require Node `>=22.12.0`.

If your page already works, go to the [release check](#check-the-first-frames-before-release). It compares the server HTML, the hydrated page and the first update.

<span id="render-a-stable-initial-document"></span>

## Initial render

Pass the same initial `content`, document identity and rendering configuration on the server and first client render. Start applying transport updates after your application has established its client lifecycle. Do not derive the initial Markdown from browser-only values when the server rendered a different string.

For example, if the server renders `It is **raining**.`, the first client render must receive the same string. If it receives `It is **sunny**.`, React reports a hydration error, discards the server's elements and renders them again.

Server rendering uses the full pipeline. Incremental parsing is a client optimization and is effective only with `blockMemo` enabled. Smooth components display initial content immediately, including server output; future appends can animate. Mounting an already completed answer does not replay it.

<span id="use-a-client-boundary-in-rsc-applications"></span>

## React Server Components

The package's React entry retains its `use client` directive. In a React Server Components application, keep application hooks and function-valued renderer configuration inside a client component. Pass serializable source data across the server/client boundary.

```tsx
'use client';

import AIMarkdown from '@ai-markdown/react';

export function MarkdownAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} />;
}
```

A client component can still participate in server-generated initial HTML; the directive identifies the component boundary, not a request to disable SSR.

Keep callbacks, custom component maps and preprocessor functions on the client side of that boundary. The [streaming chat recipe](chat.md?framework=react) separates the application transport from the renderer and includes a server route example.

<span id="load-styles-and-choose-the-first-theme"></span>

## Styles and initial theme

Import global typography and KaTeX styles from the location permitted by your application framework, so that they load with the server HTML. In the Next.js App Router, this is usually the [root layout](chat.md?framework=react#nextjs).

Pass the same `colorScheme`, `variant` and `fontSize` on the server and in the first client render. A different value causes an attribute warning in development, and React keeps the server's value on the element. The page can then stay light although the client asked for `dark`.

If the choice is stored in a cookie, read it on the server and pass it down as a prop. If only the browser knows it, render the default first and change the prop in an effect. The first screen then uses the default theme for a moment.

<span id="start-requests-after-mounting"></span>

## Start requests

Render the saved text first, then continue the answer from an effect. Effects do not run on the server, so the request starts once in the browser.

```tsx
// Answer.tsx
'use client';

import { useEffect, useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import { resumeAnswer } from './resume-answer';

interface AnswerProps {
  id: string;
  initialContent: string;
  complete: boolean;
}

export function Answer({ id, initialContent, complete }: AnswerProps) {
  const [content, setContent] = useState(initialContent);
  const [streaming, setStreaming] = useState(!complete);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (complete) return;
    const controller = new AbortController();
    const { signal } = controller;
    resumeAnswer(id, signal, (fullText) => {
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
      {failed && <p role="alert">The answer could not be completed.</p>}
    </>
  );
}
```

`resumeAnswer` belongs to your application. Here it continues the answer with this `id`, calls the third argument with the full text so far, and resolves when the answer is complete. It must also pass `signal` to its request. If your source sends only new text, [append it](streaming-input.md#tell-deltas-from-snapshots) and make sure it continues exactly where `initialContent` ends.

Render the component with a key, so that another answer starts with its own state:

```tsx
<Answer key={answer.id} id={answer.id} initialContent={answer.text} complete={answer.complete} />
```

In development, Strict Mode starts the effect twice and cancels the first run. The server should accept a repeated resume request.

<span id="account-for-shared-references"></span>

## Shared references

For coordinated sections, the server and hydration render use local reference semantics. Definitions supplied only by other mounted chunks become available after contribution effects commit. A late-hydrating boundary must initially match the server snapshot even if another boundary has already contributed.

Suppose two sections share a `documentId`. The first contains `See [route][r].` and the second defines `[r]: /route-a`:

| Moment             | First section shows             |
| ------------------ | ------------------------------- |
| Server HTML        | `See [route][r].` as text       |
| First client frame | The same text                   |
| After mounting     | “route” as a link to `/route-a` |

If server-only output must resolve all references, pass the complete document to one renderer. Use [document coordination](documents-and-references.md) when independently mounted sections are a layout requirement, and keep React's `blockMemo` enabled for that path.

<span id="own-mutable-state-per-consumer"></span>

## State isolation

Keep application-owned sessions and document state scoped to the request or component that owns them. Custom components must produce compatible initial markup on the server and client. Prefer effects for browser measurements instead of reading layout during render.

The adapter's registry registration and contribution work follows committed React effects. Its server snapshot deliberately hides live cross-chunk registry data during hydration. Custom wrappers should preserve that lifecycle rather than publishing registry changes from render.

See the [React reference](../reference/react.md#integration-checks-and-implementation-boundaries) for integration checks and the [core contracts](api/core-engine-contracts.md) for lower-level ownership rules. The standalone SSR example does not by itself establish every host framework's routing, bundling or deployment configuration.

<span id="check-the-first-frames-before-release"></span>

## Verification

Use an answer that is still being generated, and a production build for every step except hydration. Suppose its saved text is `It is **raining**.`, and the first update adds a second paragraph, `Bring a coat.`

| Step                | How to check                                                                                                        | Expected result                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. Server HTML      | Open the page source, or request the page with `curl`                                                               | It contains `<p>It is <strong>raining</strong>.</p>`              |
| 2. Hydration        | Load the page in a development build with the console open                                                          | No hydration warning, and the text and theme do not change        |
| 3. First update     | Select the first paragraph in the Elements panel before the update. Afterwards, run `$0.isConnected` in the console | The second paragraph appears once, and the command returns `true` |
| 4. Completed answer | Reload the page after completion                                                                                    | The full answer is in the server HTML and does not animate again  |
| 5. Leaving the page | Navigate away while the answer is running                                                                           | The request is cancelled and no other answer changes              |

Then request two different answers at the same time and search each response for text that belongs to the other:

```sh
curl -s http://localhost:3000/answers/a > a.html &
curl -s http://localhost:3000/answers/b > b.html &
wait
grep -c 'text that only answer B contains' a.html
```

Replace the URLs and the text with your own. The last command should print `0`. If it does not, look for answer state stored in a module variable on the server.

If one of the steps fails, start with [hydration problems](troubleshooting.md#server-html-and-hydration-differ).
