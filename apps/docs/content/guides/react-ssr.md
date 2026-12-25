# React server rendering

`AIMarkdown` renders on the server and hydrates in the browser. No option is needed.

- **Full output** - the server parses the complete content and returns finished HTML.
- **No replay** - existing content appears at once, also with [smooth output](smooth-streaming.md). Only later additions animate.
- **Client component** - the package entry carries `'use client'`.
- **Node** - `>=22.12.0` on servers and in builds.

<span id="use-a-client-boundary-in-rsc-applications"></span>

## React Server Components

Wrap the renderer in a client component. It is still part of the server HTML:

```tsx
'use client';

import AIMarkdown from '@ai-markdown/react';

export function MarkdownAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} />;
}
```

- Pass serializable data, such as `content`, from server components.
- Keep callbacks, component maps and preprocessors inside the client component.

<span id="render-a-stable-initial-document"></span>

## Initial render

Use the same `content`, `documentId` and options on the server and in the first client render. A different string causes a hydration error, and React renders the content again.

- Do not compute the initial content from browser-only values.
- Read layout and browser storage in an effect, also in custom components.

<span id="load-styles-and-choose-the-first-theme"></span>

## Styles and initial theme

Import the stylesheets where your framework allows global CSS, so that they load with the server HTML. In the Next.js App Router, this is usually the [root layout](chat.md?framework=react#nextjs).

Pass the same `colorScheme`, `variant` and `fontSize` on both sides:

```tsx
<AIMarkdown content={content} colorScheme={schemeFromCookie} />
```

- **Theme in a cookie** - read it on the server and pass it as a prop.
- **Theme known only to the browser** - render the default, then change the prop in an effect.
- **Different values** - React keeps the value of the server, so the page can stay light although the client asked for `dark`.

<span id="start-requests-after-mounting"></span>

## Start requests

Render the saved text first, then continue the answer in an effect. Effects do not run on the server:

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

`resumeAnswer` is a function of your application. It calls the third argument with the full text so far, resolves at the end and passes `signal` to its request.

Use a `key`, so that another answer starts with its own state:

```tsx
<Answer key={answer.id} id={answer.id} initialContent={answer.text} complete={answer.complete} />
```

- If the source sends only new text, [append it](streaming-input.md#tell-deltas-from-snapshots) to `initialContent`.
- Strict Mode starts the effect twice in development. The server has to accept a repeated request.

<span id="account-for-shared-references"></span>

## Shared references

With [split rendering](documents-and-references.md), references to another section resolve after mounting. Section 1 contains `See [route][r].` and section 2 defines `[r]: /route-a`:

| Moment              | Section 1 shows                 |
| ------------------- | ------------------------------- |
| Server HTML         | `See [route][r].` as text       |
| First client render | The same text                   |
| After mounting      | “route” as a link to `/route-a` |

To resolve every reference in the server HTML, pass the complete content to one component.

<span id="own-mutable-state-per-consumer"></span>

## State isolation

- Keep answer state in the request or component that owns it. A module variable on the server is shared by all visitors.
- Do not publish registry changes from render in your own wrappers. See [core contracts](api/core-engine-contracts.md).

<span id="check-the-first-frames-before-release"></span>

## Verification

Test with an answer that is still being generated. Use a production build, except for step 2:

| Step                | Check                                                                                   | Expected result                                     |
| ------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1. Server HTML      | Open the page source                                                                    | It contains the rendered text                       |
| 2. Hydration        | Open the console in a development build                                                 | No warning, no change of text or theme              |
| 3. First update     | Select the first paragraph in the Elements panel, run `$0.isConnected` after the update | `true`, and the new text appears once               |
| 4. Completed answer | Reload the page                                                                         | The full answer is in the HTML and does not animate |
| 5. Leaving the page | Navigate away during the answer                                                         | The request is cancelled                            |

To check isolation, request two answers at the same time and search one for text of the other:

```sh
curl -s http://localhost:3000/answers/a > a.html &
curl -s http://localhost:3000/answers/b > b.html &
wait
grep -c 'text that only answer B contains' a.html
```

The last command prints `0`. For failures, see [hydration problems](troubleshooting.md#server-html-and-hydration-differ).
