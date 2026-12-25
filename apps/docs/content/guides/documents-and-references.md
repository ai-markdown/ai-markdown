# Split answers and shared references

An answer usually needs one Markdown component, however many network packets it arrives in. Split it only when something else has to sit between two parts of the text, such as a tool card. The parts can then share links, images and footnotes.

<span id="when-to-use"></span>
<span id="streaming-patterns"></span>
<span id="choose-between-one-and-several-renderers"></span>
<span id="approach-a-re-rendering-the-same-aimarkdown-with-growing-content"></span>
<span id="approach-b-one-aimarkdown-per-logical-markdown-chunk-chunked"></span>

## Choose the boundary deliberately

| What you have                                                              | How to render it                                                                       |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| One message arriving in many packets                                       | One component. [Accumulate the text](streaming-input.md) and update `content`          |
| Several chat messages, each with its own citations                         | One component per message, with no shared ID                                           |
| One answer with a tool card or collapsible panel between complete sections | One component per section inside `AIMarkdownDocuments`, all with the same `documentId` |
| Server HTML that must contain every resolved reference                     | One component with the complete text                                                   |

Sharing references adds work on each update. It has no benefit when all the text is in one component. The [chat guide](streaming-chat-example.md#approach-b-chunked-rendering-with-aimarkdowndocuments) shows server events for an answer in sections.

### Check that each section can stand alone

Each component parses its own text. A code fence, table, list, formula or emphasis that starts in one component cannot end in another. This split is broken in both parts:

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

Shared references can supply a missing definition. They cannot close the fence. Split between complete blocks, or keep the text in one component.

<span id="wrap-the-sections-of-one-answer"></span>
<span id="share-definitions-across-sections"></span>
<span id="add-and-withdraw-a-late-source"></span>
<span id="implement-it-in-your-framework"></span>

## Split around a tool card

This answer pauses while a tool looks up the logs, and its sources arrive last. Put the sections in one `AIMarkdownDocuments` and give each one the answer's ID. The button adds and removes the section with the sources.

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

With Mantine, use `MantineAIMarkdown` for the sections. `AIMarkdownDocuments` still comes from `@ai-markdown/react`.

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

<!-- /framework-tabs -->

| Change                                                           | What the reader sees                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The sources have not arrived                                     | `[^log]` and `[runbook][rb]` appear as typed                                                                        |
| The sources arrive                                               | Both citations become 1, the runbook becomes a link, and one footnote list with two return links appears at the end |
| The link definition is edited                                    | The link in the first section uses the new address                                                                  |
| The source section is removed                                    | The citations and link return to plain text, and the footnote list disappears                                       |
| A second answer, `answer-2`, cites `[^log]` without a definition | Its citation stays plain text. It does not use the first answer's source                                            |
| `answer-2` adds `[^log]: Billing export.`                        | It shows its own footnote 1 with its own list                                                                       |

<span id="the-documentid-rule"></span>
<span id="forgetting-to-share-documentid-across-chunks"></span>
<span id="sharing-documentid-without-the-wrapper"></span>
<span id="using-a-non-stable-documentid"></span>
<span id="identity-order-and-isolation"></span>
<span id="give-each-section-a-stable-identity"></span>

## Give sections stable keys and one `documentId`

The key identifies a section. The `documentId` identifies the answer it belongs to. Take both from your data, such as a database ID. Models often reuse labels such as `[^1]`, so give each answer its own `documentId`.

| In your code                                            | Result                                                 |
| ------------------------------------------------------- | ------------------------------------------------------ |
| Same non-empty ID, inside one wrapper                   | Sections share references                              |
| No ID or an empty ID, even inside the wrapper           | The component stays independent                        |
| Same ID, no wrapper                                     | Nothing is shared, and footnote HTML IDs can collide   |
| Different IDs in one wrapper, or separate wrappers      | Separate documents                                     |
| A section's ID changes                                  | Its definitions and citations move to the new document |
| A new ID on every render, such as one with `Date.now()` | Registrations are torn down and rebuilt every time     |

Keep `blockMemo` on (the default). Without it, the component renders independently.

<span id="long-ids-are-auto-hashed"></span>
<span id="auto-generated-ids"></span>

### Long IDs are shortened in HTML

An ID longer than 16 characters is shortened for the HTML `id` and `href` attributes. `useAIMarkdownDocument()` returns the ID you passed as `documentId` and the actual attribute prefix as `clobberPrefix`. A component without an ID gets one from the framework, which keeps the footnotes of different messages apart and is stable across server rendering.

<span id="what-gets-coordinated"></span>
<span id="let-earlier-sections-read-later-sources"></span>
<span id="late-definitions-and-footnotes"></span>

## What the sections share

| Markdown                                   | What the sections share                                 |
| ------------------------------------------ | ------------------------------------------------------- |
| `[^label]` and `[^label]: text`            | Number, links in both directions, and one footnote list |
| `[text][label]` and `[label]: url "title"` | URL and title                                           |
| `![alt][label]` and `[label]: url "title"` | URL and title                                           |

- **A definition arrives later.** Citations in earlier sections resolve once its section has mounted.
- **A definition changes or disappears.** Its citations follow. If another section defines the same label, that definition takes over.
- **A label is defined twice.** The first definition in document order is used. Links and images use the same labels. Footnote labels are separate.
- **The footnote list.** The last section shows one list for the whole document.

Footnotes can cite each other. In this text, the main text cites `b` once and footnote `a` cites it twice more:

```md
First[^a] and second[^b].

[^a]: See [^b] and [^b] again.

[^b]: Details.
```

The list contains `a` and `b` once each. All three citations of `b` show the same number. The three return links on `b` lead to the main text first, then to the two citations in `a`. A footnote cited only by other footnotes is numbered after those cited in the main text.

Each section applies its own `urlTransform` and `sanitizeSchema`, even to a definition from another section. Pass the same policy to every section unless you intend a difference. See [cross-chunk URL policy](url-sanitization.md#cross-chunk-symmetry).

The optional image component opens the images of all sections in one gallery. Your own components can group sections the same way with `useAIMarkdownDocument().scope`, an object shared by the sections of one document. In Vue, `scope` is a computed ref. To build a source panel or a citation count, [read the shared references](api/document-registry.md).

<span id="variant-hybrid-chunked--virtualization"></span>
<span id="cache-and-restore-a-section"></span>

## Reorder and remove sections

Sections take their place in page order when they mount. This order decides the footnote numbers, which definition wins and which section shows the list. You need nothing more for a list that grows at the end, inserts sections or mounts them again.

Pass `documentIndex` to **every** section when page order is not enough:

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

- Keyed sections move without mounting again.
- A portal or Vue `<Teleport>` displays the content somewhere else, or a virtualized list positions rows in a different order from the DOM.
- The sections are in DOM roots that cannot be compared.
- A custom typography component does not give its ref to a DOM element (React), or its element is missing when the section registers.

Sections with an index come before those without one. Equal indices keep the order in which they registered. Without an index, a section that has no comparable DOM element goes to the end, and one that is deactivated and quickly reactivated can keep its old position.

**Only mounted sections count.** When a virtualized list removes the only definition of a label, its citations become plain text again. Keep sections with definitions mounted, or use one component. Put `AIMarkdownDocuments` above the virtualized rows, so that scrolling does not remove it.

**A section cached by Vue `<KeepAlive>` leaves the document.** The remaining footnotes are renumbered, and the next smooth section can take its turn. When the section returns, it goes back to its place on the page, and a partly revealed one continues where it stopped. Try the [KeepAlive example](vue-ssr.md#keepalive).

<span id="add-smooth-output-and-turns"></span>
<span id="coordinate-smooth-sections"></span>

## Reveal sections one after another

Use `AIMarkdownSmoothStream` for the sections. Each one waits until the sections before it have ended and are fully visible:

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

type LivePart =
  | { id: string; kind: 'text'; markdown: string; status: 'waiting' | 'streaming' | 'done' }
  | { id: string; kind: 'tool'; summary: string };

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

type LivePart =
  | { id: string; kind: 'text'; markdown: string; status: 'waiting' | 'streaming' | 'done' }
  | { id: string; kind: 'tool'; summary: string };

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

Sections that mount or are reactivated in the same update take their turns in page order. Those without a connected DOM element come last.

<!-- /framework-tabs -->

- Add a later text part as soon as you know it is coming, with `markdown: ''` and `status: 'waiting'`. A part that first renders with text shows that text immediately.
- Set `status` to `'done'` when a part completes, fails or is stopped, even if it is empty. Otherwise the parts after it stay hidden.
- The tool card appears as soon as you add it. If it should follow the text before it, wait for that text to be [fully visible](smooth-streaming.md#know-when-all-text-is-visible).
- Turns follow mount order. `documentIndex` changes the order of references only.
- A finished section does not queue again. For a new sequence, use new keys.

[Turn-taking](smooth-streaming.md#multi-chunk-documents-turn-taking) covers opting out and custom wrappers.

<span id="vue-specific-behavior"></span>

## `<AIMarkdownDocuments>` props

In a Vue template, write the names with hyphens, such as `:smooth-turn-taking="false"`.

| Prop                       | Type      | Default | Purpose                                                                                     |
| -------------------------- | --------- | ------- | ------------------------------------------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean` | `true`  | Keeps footnote definitions that nothing cites yet. Overrides the same prop on every section |
| `smoothTurnTaking`         | `boolean` | `true`  | Lets smooth sections of one document take turns. `false` reveals them independently         |

<span id="nesting-aimarkdowndocuments"></span>
<span id="nested-wrappers-throw-dev--degrade-prod"></span>

### Do not nest wrappers

`AIMarkdownDocuments` cannot contain another one. Development builds throw. Production builds log an error and use the outer wrapper. One wrapper can hold any number of documents, so place it once above the messages or once per message.

<span id="lifecycle-how-chunks-register-with-the-registry"></span>
<span id="when-shared-references-become-available"></span>
<span id="server-rendering-and-the-first-client-frame"></span>
<span id="what-the-server-html-contains"></span>
<span id="account-for-server-rendering"></span>

## Server rendering

Sections publish their definitions and citations after they mount. The server and the first hydration render therefore use only the text of each section: citations defined elsewhere stay unresolved, and each section has its own footnote list. After mounting, the sections switch to shared numbers and one list.

Footnote IDs change at that point, so do not save the earlier ones as permanent links. If the server HTML must be complete, render the whole text in one component. See [React SSR](react-ssr.md#account-for-shared-references) or the [first two frames in Vue](vue-ssr.md#first-two-frames).

## Accessible names

Screen readers announce footnotes, their return links and unnamed task checkboxes. The default names are in English. Translate them with `accessibilityLabels`:

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} accessibilityLabels={labels} />
```

**Vue**

```vue
<AIMarkdown :content="content" :accessibility-labels="labels" />
```

<!-- /framework-tabs -->

Pass the same labels to every section of a document, on both the server and the client.

Footnote numbers and occurrences start at 1. In the tool card example, the second return link is announced as occurrence 2 of footnote 1. `task` is used only when a task has no text or image description. Names written by the author take precedence, and omitted fields keep the English defaults.

<span id="footguns"></span>
<span id="checking-a-coordinated-integration"></span>

## Check your integration

1. Add a definition after its citation. The citation should resolve without remounting its section.
2. Change the definition's URL and title, then remove it. The link should follow and then return to plain text.
3. Insert a section with a new footnote at the top. Later footnotes should be renumbered.
4. Render a second answer that uses the same footnote label under another ID. Each answer should keep its own source and list.
5. Remove a section and mount it again. Its footnotes should return to their place.
6. If you use smooth output, let the first section finish while the second waits, and finish a section with no text. The second should still appear.

Adapter authors can read the [registration contract](api/core-engine-contracts.md).
