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

````md
Run the build:

```sh
pnpm install
```
````

````md
pnpm build

```

Then deploy.
```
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

| Setup                               | Result                                               |
| ----------------------------------- | ---------------------------------------------------- |
| Same ID in one document wrapper     | References are shared                                |
| No ID or an empty ID                | The section is independent                           |
| Same ID without a wrapper           | Nothing is shared, and footnote HTML IDs can collide |
| Different IDs, or separate wrappers | Separate documents                                   |
| A new ID on every render            | Shared references are rebuilt every time             |

Models often reuse labels such as `[^1]`, so give each message its own `documentId`. Keep `blockMemo` on, which is the default. Without it, a section is independent.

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

Sections follow their order on the page. Pass `documentIndex` to every section when that is not enough:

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

Use it when:

- keyed sections move without mounting again
- a portal, `<Teleport>` or a virtualized list places sections elsewhere in the DOM
- a [custom typography component](custom-typography.md) does not pass its ref to a DOM element

Only mounted sections count:

- In a virtualized list, keep sections with definitions mounted, and put `AIMarkdownDocuments` above the rows.
- A section cached by Vue `<KeepAlive>` leaves the document and returns to its place later. See [KeepAlive](vue-ssr.md#keepalive).

<span id="add-smooth-output-and-turns"></span>
<span id="coordinate-smooth-sections"></span>

## Reveal sections one after another

Use `AIMarkdownSmoothStream` for the sections. Each waits until the ones before it have ended and are fully visible:

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import type { LivePart } from './parts';

export function LiveAnswer({ id, parts }: { id: string; parts: LivePart[] }) {
  return (
    <AIMarkdownDocuments>
      {parts.map((part) =>
        part.kind === 'text' ? (
          <AIMarkdownSmoothStream
            key={part.id}
            documentId={id}
            content={part.markdown}
            streaming={part.status === 'streaming'}
            smoothWaiting={part.status === 'waiting'}
            streamingCursor={AIMarkdownStreamingCursor}
          />
        ) : (
          <aside key={part.id}>{part.summary}</aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import type { LivePart } from './parts';

defineProps<{ id: string; parts: LivePart[] }>();
</script>

<template>
  <AIMarkdownDocuments>
    <template v-for="part in parts" :key="part.id">
      <AIMarkdownSmoothStream
        v-if="part.kind === 'text'"
        :document-id="id"
        :content="part.markdown"
        :streaming="part.status === 'streaming'"
        :smooth-waiting="part.status === 'waiting'"
        :streaming-cursor="AIMarkdownStreamingCursor"
      />
      <aside v-else>{{ part.summary }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

<!-- /framework-tabs -->

- Sections take turns in the order in which they mount. The page order used for footnotes and `documentIndex` have no effect. For a new sequence, use new keys.
- Tool cards appear as soon as they are added.

### From events to sections

Have the server announce each section with an empty start event before its first text. This function turns the events into `parts`:

```ts
// parts.ts
export type LivePart =
  | { id: string; kind: 'text'; markdown: string; status: 'waiting' | 'streaming' | 'done' }
  | { id: string; kind: 'tool'; summary: string };

export type PartEvent =
  | { type: 'text-start'; id: string }
  | { type: 'text'; id: string; text: string }
  | { type: 'text-end'; id: string }
  | { type: 'tool'; id: string; summary: string }
  | { type: 'end' };

export function applyEvent(parts: LivePart[], event: PartEvent): LivePart[] {
  switch (event.type) {
    case 'text-start':
      return [...parts, { id: event.id, kind: 'text', markdown: '', status: 'waiting' }];
    case 'tool':
      return [...parts, { id: event.id, kind: 'tool', summary: event.summary }];
    case 'text':
      return parts.map((part) =>
        part.kind === 'text' && part.id === event.id
          ? { ...part, markdown: part.markdown + event.text, status: 'streaming' }
          : part
      );
    case 'text-end':
      return parts.map((part) => (part.kind === 'text' && part.id === event.id ? { ...part, status: 'done' } : part));
    case 'end':
      return parts.map((part) => (part.kind === 'text' ? { ...part, status: 'done' } : part));
  }
}
```

A section must be on the page while it is still empty. If it mounts with text, that text shows at once, even while an earlier section is still appearing. Render each start event before you apply the text that follows it:

<!-- framework-tabs -->

**React**

```tsx
import { useReducer } from 'react';
import { flushSync } from 'react-dom';
import { applyEvent, type PartEvent } from './parts';

export function useLiveParts() {
  const [parts, dispatch] = useReducer(applyEvent, []);
  const receive = (event: PartEvent) => {
    if (event.type === 'text-start') flushSync(() => dispatch(event));
    else dispatch(event);
  };
  return { parts, receive };
}
```

**Vue**

```ts
import { nextTick, ref } from 'vue';
import { applyEvent, type LivePart, type PartEvent } from './parts';

export function useLiveParts() {
  const parts = ref<LivePart[]>([]);
  async function receive(event: PartEvent) {
    parts.value = applyEvent(parts.value, event);
    if (event.type === 'text-start') await nextTick();
  }
  return { parts, receive };
}
```

Await `receive` for each event before you handle the next one.

<!-- /framework-tabs -->

- Send `end` when the message completes, fails or is stopped. It ends every section, including empty ones.
- If your server has no start event, call `receive` with a `text-start` event yourself before the first text of a new section.
- With the events in [Streaming chat](chat.md#split-rendering), the first `section` event with an empty `text` is the start event.
- With `useChat`, use the [`TextPart`](chat.md#smooth-sections) component. It renders each new section empty first.

For independent sections and custom components, see [Smooth output](smooth-streaming.md#multi-chunk-documents-turn-taking).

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

<span id="lifecycle-how-chunks-register-with-the-registry"></span>
<span id="account-for-server-rendering"></span>
<span id="server-rendering-and-the-first-client-frame"></span>
<span id="what-the-server-html-contains"></span>
<span id="when-shared-references-become-available"></span>

## Server rendering

References are shared after the sections mount. In server HTML and the first client render, citations defined in another section stay as text, and each section has its own footnote list.

- Do not save footnote IDs from the server HTML as permanent links.
- If the server HTML must be complete, use one component.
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

An earlier smooth section still has `streaming` set to `true`. End every section, including empty and failed ones.
