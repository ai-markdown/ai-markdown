# Vue SSR and lifecycle

The Vue adapter supports server rendering and hydration with Vue `^3.5.13`. Use the same initial content and application structure on the server and first client render. Vue's `useId()` supplies application-local IDs that can match across that boundary.

<span id="what-the-server-renders"></span>

## Server output

The server uses a full parse and renders actual Vue VNodes. It does not insert the Markdown result through `v-html` or `innerHTML`. Smooth components show their initial content completely; they begin animating future appends after mounting.

The server renders the selected typography shell and its theme attributes. Use the same `fontSize`, `variant` and `colorScheme` for hydration. Descendants can read the theme during setup on both server and client.

<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>

## Hydration

References between sections are the one visible difference between the server HTML and the mounted page. Render this component on the server, then hydrate it:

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

|                | Server HTML and first client render               | After mounting                            |
| -------------- | ------------------------------------------------- | ----------------------------------------- |
| First section  | `A claim[^source] and [site][url].` as plain text | Footnote mark 1 and a link on “site”      |
| Second section | Its own footnote list, without a backlink         | The shared footnote list, with a backlink |
| Footnote IDs   | Temporary, separate for each section              | Shared by the document                    |

The first client render deliberately repeats the server result, so Vue reports no hydration mismatch. Sections register after they mount. Do not save the temporary footnote IDs as permalinks.

If search engines or readers without JavaScript need the resolved references, pass the complete text to a single `AIMarkdown`.

<span id="own-state-at-the-right-lifetime"></span>

## State and lifecycle

| Work                                                 | Where it belongs                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Initial content, IDs and theme                       | `setup`, with the same values on server and client                                                      |
| Smooth composables                                   | `setup`, with a [getter over live state](smooth-streaming.md#build-a-custom-wrapper-with-a-live-getter) |
| Starting the answer request, reading browser storage | `onMounted`, or a user action                                                                           |
| Cancelling the request                               | `onBeforeUnmount`, or the cleanup of the watcher that started it                                        |

The adapter creates browser controllers and watchers on mount and releases them on unmount. When you opt in to the cursor, its observers and animation frames are created on the client and released on unmount. It does not cancel your request.

Keep mutable document state local to its request or owning component. A `ref` at module level on the server is shared by every visitor. Create the application and its state for each request, as in `createSSRApp` inside the request handler.

Use stable component keys for the same section and new identities for new coordinated sequences. A document switch releases the previous registration.

If building a low-level wrapper around core, keep trees, registries and coordinators in shallow Vue references. Deep reactive proxies change identity assumptions used by the shared layer. See [core and engine contracts](api/core-engine-contracts.md).

<span id="hide-and-restore-a-section-with-keepalive"></span>

## KeepAlive

This page caches its middle section:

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

| Moment        | Text on the page    | Footnote list          |
| ------------- | ------------------- | ---------------------- |
| Start         | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |
| Beta hidden   | Alpha¹ Gamma²       | Note A, Note C         |
| Beta restored | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |

A cached section leaves the document and returns to its place on the page. Its component state is kept.

With `AIMarkdownSmoothStream`, hiding also affects the reveal:

- **Partly revealed.** Hiding stops the reveal and gives up the turn, so the next section can start. On return the section continues from the same text, even if the answer grew or finished in the meantime.
- **Still queued.** The section goes on waiting for its turn after it returns.
- **Edited after its stream finished.** The new text appears in full on return, without `smoothDrained`.
- **Cursor.** It stops with the hidden section and is measured again on return.

The transport is yours: an answer can keep arriving in your state while its section is hidden. Use `onDeactivated` if it should stop.

<span id="load-a-section-behind-suspense"></span>

## Suspense

An async section joins when its branch resolves. If the middle section of the example above is still loading, the page shows Alpha¹ and Gamma². Once it resolves, the numbers become 1, 2 and 3. Server HTML for the resolved branch is reused during hydration.

For smooth output, text that arrived behind the fallback is shown at once when the branch resolves. Only later appends animate.

## Unmount and switch documents

Unmounting a section releases its definitions, footnote numbers, turn, controllers and cursor observers. Other sections update without it. Changing `documentId` does the same for the old document, then registers with the new one. Neither aborts a network request.

## Supported integration evidence

Repository tests cover standalone hydration, document references and switching, customization, smooth waiting/drain and cursor behavior in Chromium, Firefox and WebKit. Bounded ownership/forced-GC checks are Chromium-specific. Packed consumers exercise ESM/CJS, declarations, CSS and server rendering outside the workspace.

These checks use Vue’s own server renderer. They do not cover the routing, bundling or caching of a host framework. Nuxt-specific packaging requires separate verification: check the server HTML, the hydrated page and one append in your own application. See the [Vue verification reference](../reference/vue.md#verification-and-scope).
