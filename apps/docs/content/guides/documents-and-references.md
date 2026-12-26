# Split rendering

`AIMarkdownDocuments` lets several Markdown components act as one document. They share link definitions, image definitions and footnotes. Use it when a tool card or another component sits between two parts of a message.

- **Shared references** - a source in the last section resolves citations in the first.
- **One footnote list** - numbered across all sections and shown at the end.
- **Separate messages** - each `documentId` is its own document.
- **Reveal in order** - [smooth sections](#reveal-sections-one-after-another) can take turns.

Most messages need only one component, however many network packets they arrive in. Accumulate the text as described in [Streaming input](streaming-input.md).

<span id="split-around-a-tool-card"></span>
<span id="add-and-withdraw-a-late-source"></span>
<span id="implement-it-in-your-framework"></span>
<span id="share-definitions-across-sections"></span>

## Usage

Wrap the sections in one `AIMarkdownDocuments`, and give each the same `documentId`. In this example, the button adds and removes the section with the sources:

<!-- framework-tabs -->

**React**

```tsx
import { useState } from 'react';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};

export default function IncidentAnswer() {
  const [hasSources, setHasSources] = useState(false);
  const parts = hasSources ? [...body, sources] : body;

  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AIMarkdownDocuments>
        {parts.map((part) =>
          part.kind === 'text' ? (
            <AIMarkdown key={part.id} content={part.markdown} documentId="answer-1" />
          ) : (
            <aside key={part.id}>{part.summary}</aside>
          )
        )}
      </AIMarkdownDocuments>
    </>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};
const hasSources = ref(false);
const parts = computed(() => (hasSources.value ? [...body, sources] : body));
</script>

<template>
  <button type="button" @click="hasSources = !hasSources">
    {{ hasSources ? 'Remove sources' : 'Add sources' }}
  </button>
  <AIMarkdownDocuments>
    <template v-for="part in parts" :key="part.id">
      <AIMarkdown v-if="part.kind === 'text'" :content="part.markdown" document-id="answer-1" />
      <aside v-else>{{ part.summary }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

**React + Mantine**

Render `IncidentAnswer` inside the providers shown in [Render Markdown](quick-start.md?framework=mantine#render-markdown).

```tsx
import { useState } from 'react';
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};

export default function IncidentAnswer() {
  const [hasSources, setHasSources] = useState(false);
  const parts = hasSources ? [...body, sources] : body;

  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AIMarkdownDocuments>
        {parts.map((part) =>
          part.kind === 'text' ? (
            <MantineAIMarkdown key={part.id} content={part.markdown} documentId="answer-1" />
          ) : (
            <aside key={part.id}>{part.summary}</aside>
          )
        )}
      </AIMarkdownDocuments>
    </>
  );
}
```

<!-- /framework-tabs -->

- Without the sources, `[^log]` and `[runbook][rb]` stay as text.
- With them, both citations become 1, the runbook becomes a link, and one footnote list appears at the end.
- Removing the section returns the citations and the link to text.

<span id="when-to-use"></span>
<span id="approach-a-re-rendering-the-same-aimarkdown-with-growing-content"></span>
<span id="approach-b-one-aimarkdown-per-logical-markdown-chunk-chunked"></span>
<span id="choose-between-one-and-several-renderers"></span>
<span id="choose-the-boundary-deliberately"></span>
<span id="streaming-patterns"></span>
<span id="wrap-the-sections-of-one-answer"></span>

## When to split

| Content                                   | Rendering                                             |
| ----------------------------------------- | ----------------------------------------------------- |
| One message in many packets               | One component                                         |
| Several messages with their own citations | One component per message, without a shared ID        |
| A tool card between complete sections     | One component per section, with the same `documentId` |
| Server HTML with every reference resolved | One component with the complete text                  |

For server events that describe sections, see [Streaming chat](chat.md#split-rendering).

<span id="check-that-each-section-can-stand-alone"></span>

### Requirements

Each section must be complete Markdown on its own. A code block, table, list, formula or emphasis cannot continue in the next section. This split breaks both parts:

````text
Run the build:

```sh
pnpm install
````

````text
pnpm build

```

Then deploy.
````

<span id="the-documentid-rule"></span>
<span id="forgetting-to-share-documentid-across-chunks"></span>
<span id="give-each-section-a-stable-identity"></span>
<span id="give-sections-stable-keys-and-one-documentid"></span>
<span id="identity-order-and-isolation"></span>
<span id="sharing-documentid-without-the-wrapper"></span>
<span id="using-a-non-stable-documentid"></span>

## Keys and `documentId`

Take both from your data. The key identifies the section, and `documentId` identifies the message.

| Setup                           | Result                                                     |
| ------------------------------- | ---------------------------------------------------------- |
| Same ID in one document wrapper | References are shared                                      |
| No ID or an empty ID            | The section is independent                                 |
| Same ID without a wrapper       | Nothing is shared, and footnote HTML IDs can collide       |
| Different IDs                   | Separate documents                                         |
| Same ID in separate wrappers    | Nothing is shared, but footnote HTML IDs can still collide |
| A new ID on every render        | Shared references are rebuilt every time                   |

Give every message on the page a distinct `documentId` so that `[^1]` always links to the right message. Keep `blockMemo` on (the default) to share references.

<span id="long-ids-are-auto-hashed"></span>
<span id="auto-generated-ids"></span>

### Long IDs

An ID of more than 16 characters is shortened in HTML `id` and `href` attributes. `useAIMarkdownDocument()` returns the original as `documentId` and the attribute prefix as `clobberPrefix`. A component without an ID gets a stable one from the framework.

<span id="what-gets-coordinated"></span>
<span id="late-definitions-and-footnotes"></span>
<span id="let-earlier-sections-read-later-sources"></span>

## What is shared

| Markdown                                   | Shared                                     |
| ------------------------------------------ | ------------------------------------------ |
| `[^label]` and `[^label]: text`            | Number, return links and the footnote list |
| `[text][label]` and `[label]: url "title"` | Address and title                          |
| `![alt][label]` and `[label]: url "title"` | Address and title                          |

- Citations resolve when the section with the definition is mounted, and follow later changes.
- If a label is defined twice, the first definition in document order is used.
- A footnote cited several times has one number and one return link per citation.
- Footnotes can cite each other. Those cited only by other footnotes are numbered last.
- Each section applies its own `urlTransform` and `sanitizeSchema`, also to definitions from other sections. Pass the same policy to all of them. See [URL policy](url-sanitization.md#cross-chunk-symmetry).
- The [image component](images.md) opens the images of all sections in one gallery.

To build a source panel or a citation count, see [Shared references](api/document-registry.md).

<span id="variant-hybrid-chunked--virtualization"></span>
<span id="cache-and-restore-a-section"></span>

## Reorder and remove sections

By default, sections take their place in DOM order when they mount. To control the order of references and footnotes, pass `documentIndex` to every section.

<!-- framework-tabs -->

**React**

```tsx
{
  sections.map((section, index) => (
    <AIMarkdown key={section.id} content={section.markdown} documentId={answerId} documentIndex={index} />
  ));
}
```

**Vue**

```vue
<AIMarkdown
  v-for="(section, index) in sections"
  :key="section.id"
  :content="section.markdown"
  :document-id="answerId"
  :document-index="index"
/>
```

<!-- /framework-tabs -->

Use `documentIndex` when:

- keyed sections move without mounting again
- a portal, `<Teleport>` or a virtualized list places sections elsewhere in the DOM
- a [custom typography component](custom-typography.md) does not pass its ref to a DOM element

Indexed sections come before unindexed ones. For equal indices, the first section to register comes first.

<span id="lifecycle-how-chunks-register-with-the-registry"></span>

### Unmount and remount

Only mounted sections contribute references and definitions. The last one in document order shows the footnote list.

- Unmounting a section or changing its `documentId` removes it from the old document. Footnotes are renumbered. References use the next available definition or return to plain text.
- In a virtualized list, put `AIMarkdownDocuments` above the rows and keep sections with definitions mounted. An index alone cannot keep a definition available.
- Sections hidden by React [Activity](../reference/react.md#section-order) or cached by Vue [KeepAlive](vue-ssr.md#keepalive) leave the document and rejoin when shown.
- After the last section is released, a later mount starts with a fresh registry. See [One frame from preparation to release](api/core-engine-contracts.md#one-frame-from-preparation-to-release).

<span id="add-smooth-output-and-turns"></span>
<span id="coordinate-smooth-sections"></span>

## Reveal sections one after another

Mount `AIMarkdownSmoothStream` with empty content to wait until earlier sections finish receiving and displaying text. Text already present at mount appears immediately.

Start with [Split rendering](chat.md#split-rendering) in the streaming chat. Change the renderer in `MessageParts` and keep its props, including the `pending && !part.done` condition for `streaming`.

<!-- framework-tabs -->

**React**

```diff
 // MessageParts.tsx
-import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
+import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

-          <AIMarkdown
+          <AIMarkdownSmoothStream
```

**Vue**

```diff
 <!-- MessageParts.vue -->
-import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
+import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

-      <AIMarkdown
+      <AIMarkdownSmoothStream
```

<!-- /framework-tabs -->

- Sections join the queue as they mount. In Vue, sections mounted or reactivated in the same batch join in DOM order. Later batches join at the end.
- `documentIndex` does not change the queue. If text can arrive out of order, first send a `section` event with `text: ''` and `done: false` for each section in the desired order.
- Keep `documentId` stable while a section is mounted. For a new message or retry, use a new key on the message to remount its sections.
- Tool cards appear immediately and take no turn.

### From events to sections

In `ChatMessage`, mount each new text section empty before applying its first event, even when that event already contains the full text. Pass each `section` or `tool` event to `applyPart` so that a tool result updates the existing card at its index.

<!-- framework-tabs -->

**React**

```diff
 // ChatMessage.tsx
 import { useEffect, useRef, useState } from 'react';
+import { flushSync } from 'react-dom';

           if (event.type === 'error') throw new Error(event.message);
+          const isNewSection = event.type === 'section' && !received.some((part) => part.index === event.index);
+          if (isNewSection) {
+            received = applyPart(received, { ...event, text: '', done: false });
+            flushSync(() => setParts(received));
+          }
           received = applyPart(received, event);
-          setParts(received);
+          // Commit a complete first event before the queue releases the section.
+          if (isNewSection && event.done) flushSync(() => setParts(received));
+          else setParts(received);

-    <article aria-busy={pending}>
+    <article>
```

**Vue**

```diff
 <!-- ChatMessage.vue -->
-import { onMounted, ref, watch } from 'vue';
+import { nextTick, onMounted, ref, watch } from 'vue';

           if (event.type === 'error') throw new Error(event.message);
+          if (event.type === 'section' && !parts.value.some((part) => part.index === event.index)) {
+            parts.value = applyPart(parts.value, { ...event, text: '', done: false });
+            await nextTick();
+            if (signal.aborted) return;
+          }
           parts.value = applyPart(parts.value, event);

-  <article :aria-busy="pending">
+  <article>
```

<!-- /framework-tabs -->

- Send the prompt `tool`. The first section keeps its citation, the forecast card updates to `12 mm`, and the final section supplies the footnote.
- An empty section keeps its place while `streaming` is on. To reserve a turn with `streaming` off, set `smoothWaiting` to `true`. Clear it on the first text or when the section ends, including on an empty response, error or stop. See [Empty sections](smooth-streaming.md#empty-chunks-awaiting-their-first-input).
- The example removes `aria-busy` from the message because `pending` tracks the request. Queued text can still appear after the request ends. For actions that need all sections to be visible, check the [completion state](smooth-streaming.md#completion-state).
- With `useChat`, use [Smooth sections](chat.md#smooth-sections). For independent sections and custom components, see [Smooth output](smooth-streaming.md#multi-chunk-documents-turn-taking).

<span id="vue-specific-behavior"></span>

## `<AIMarkdownDocuments>` props

| Prop                       | Type      | Default | Description                                                                                |
| -------------------------- | --------- | ------- | ------------------------------------------------------------------------------------------ |
| `preserveOrphanReferences` | `boolean` | `true`  | Keeps footnote definitions that nothing cites yet. Overrides the same prop on the sections |
| `smoothTurnTaking`         | `boolean` | `true`  | Reveals smooth sections of one document in order                                           |

<span id="nesting-aimarkdowndocuments"></span>
<span id="nested-wrappers-throw-dev--degrade-prod"></span>

### Nesting

`AIMarkdownDocuments` cannot contain another one. Development builds throw. Production builds log an error and use the outer wrapper. One wrapper can hold any number of documents.

<span id="account-for-server-rendering"></span>
<span id="server-rendering-and-the-first-client-frame"></span>
<span id="what-the-server-html-contains"></span>
<span id="when-shared-references-become-available"></span>

## Server rendering

In server HTML and during hydration, each section shows its own footnote list. References defined only in another section stay as text until the sections mount.

- A source panel may hydrate after other sections have registered. Read an empty snapshot until the panel mounts. See [Subscribe to updates](api/document-registry.md#subscribe-to-updates).
- Do not save footnote IDs from the server HTML as permanent links.
- If the server HTML must contain all resolved references, use one component.
- For details, see [React server rendering](react-ssr.md) and [Vue server rendering](vue-ssr.md).

## Accessible names

Pass the same [`accessibilityLabels`](interface-text.md#accessible-names) to every section, on the server and the client.

<span id="verification"></span>
<span id="footguns"></span>
<span id="check-your-integration"></span>
<span id="checking-a-coordinated-integration"></span>

## FAQ

### Citations stay as text

Check that:

- all sections are inside one `AIMarkdownDocuments`
- all sections have the same non-empty `documentId`
- `blockMemo` is not turned off
- the section with the definition is mounted

### Footnotes of two messages are mixed

The messages share a `documentId`. Use the message ID.

### A later section never appears

Check earlier sections for `streaming` or `smoothWaiting` still set to `true`. Set both to `false` when a section finishes, fails or is stopped, even if it received no text.
