# React documents and references

Use this guide when one answer is shown by several `<AIMarkdown>` components, for example around a tool card, and the parts share footnotes, links or images. If you are deciding whether to split at all, read [Documents and references](documents-and-references.md) first. For Vue, see [Vue document coordination](vue-documents.md).

<span id="when-to-use"></span>

## Wrap the sections of one answer

Put the sections in `<AIMarkdownDocuments>` and give each one the answer's ID. This example shows two pieces of text with a tool card between them. The button adds and removes the section that holds the sources.

```tsx
import { useState } from 'react';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

function AnswerView({ id, parts }: { id: string; parts: Part[] }) {
  return (
    <AIMarkdownDocuments>
      {parts.map((part) =>
        part.kind === 'text' ? (
          <AIMarkdown key={part.id} content={part.markdown} documentId={id} />
        ) : (
          <aside key={part.id}>{part.summary}</aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}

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
  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AnswerView id="answer-1" parts={hasSources ? [...body, sources] : body} />
    </>
  );
}
```

Before you add the sources, `[^log]` and `[runbook][rb]` appear as typed. Afterwards both citations show 1, the runbook is a link, and one footnote list appears at the end. Remove the sources and the original text returns.

Each section must be [complete Markdown on its own](documents-and-references.md#check-that-each-section-can-stand-alone). For ordinary chat text, accumulate the chunks and update one component.

<span id="the-documentid-rule"></span>

## Give sections stable keys and one `documentId`

The React key identifies a section. The `documentId` identifies the answer it belongs to. Use values from your data for both, and use a different `documentId` for each answer so that two answers can both use `[^1]`.

| In your code                                            | Result                                                  |
| ------------------------------------------------------- | ------------------------------------------------------- |
| Same non-empty ID, inside the wrapper                   | Sections share references                               |
| No ID, an empty string or `null`                        | The component stays independent                         |
| Same ID, no wrapper                                     | Nothing is shared, and footnote HTML IDs can collide    |
| Different IDs in one wrapper                            | Separate documents                                      |
| A new ID on every render, such as one with `Date.now()` | Registrations are torn down and rebuilt on every render |

<span id="forgetting-to-share-documentid-across-chunks"></span>
<span id="sharing-documentid-without-the-wrapper"></span>
<span id="using-a-non-stable-documentid"></span>

```tsx
// ⚠️ No shared ID: the sections stay independent.
<AIMarkdownDocuments>
  {chunks.map((chunk) => <AIMarkdown key={chunk.id} content={chunk.markdown} />)}
</AIMarkdownDocuments>

// ✅ One stable ID for the answer.
<AIMarkdownDocuments>
  {chunks.map((chunk) => <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />)}
</AIMarkdownDocuments>
```

Keep `blockMemo` on (the default). With `blockMemo={false}` the component renders independently.

<span id="auto-generated-ids"></span>

An independent component gets its ID from React's `useId()`. That keeps footnote anchors of different messages apart and is stable across server rendering.

### Long ids are auto-hashed

An ID longer than 16 characters is shortened for the HTML `id` and `href` attributes. `useAIMarkdownDocument()` returns the ID you passed as `documentId` and the actual attribute prefix as `clobberPrefix`. The registry uses your original ID.

<span id="what-gets-coordinated"></span>

## Let earlier sections read later sources

| Markdown                                   | What the sections share                                 |
| ------------------------------------------ | ------------------------------------------------------- |
| `[^label]` and `[^label]: text`            | Number, links in both directions, and one footnote list |
| `[text][label]` and `[label]: url "title"` | URL and title                                           |
| `![alt][label]` and `[label]: url "title"` | URL and title                                           |

Links and images use the same labels. Footnote labels are separate from them. Inline links such as `[text](https://example.com)` need no coordination.

- **A definition arrives later.** Citations in earlier sections resolve once its section has mounted.
- **A definition changes or disappears.** Its citations follow. If another section defines the same label, that definition takes over.
- **A label is defined twice.** The first definition in document order is used.
- **The footnote list.** The last section shows one list for the whole document. It moves when a different section becomes last.

Definitions can be written anywhere, including inside a footnote. A footnote cited only by other footnotes is numbered after those cited in the main text. See the [repeated citation example](documents-and-references.md#late-definitions-and-footnotes).

Each section applies its own `urlTransform` and `sanitizeSchema` to the links and images it shows, even when the definition came from another section. Pass the same policy to every section unless you intend a difference. See [cross-chunk URL policy](url-sanitization.md#cross-chunk-symmetry).

<span id="variant-hybrid-chunked--virtualization"></span>

## Reorder and remove sections

Sections take their place in page order when they mount. For a list that grows at the end, inserts sections or mounts them again, you need nothing more.

React does not mount a keyed section again when it only moves. If your list can be reordered, or a virtualizer positions rows out of DOM order, pass `documentIndex` to every section:

```tsx
function DocumentRow({ id, index, markdown }: { id: string; index: number; markdown: string }) {
  return <AIMarkdown content={markdown} documentId={id} documentIndex={index} />;
}
```

Sections with an index come before those without one. Equal indices keep the order in which they registered. The [full list of cases that need an index](documents-and-references.md#identity-order-and-isolation) includes portals and some custom typography components.

Only mounted sections contribute. When a virtualized list removes the only definition of a label, citations return to plain text, and the footnote list belongs to the last section still mounted. Keep the sections with definitions mounted, or use one component if the whole answer must stay navigable. Put `<AIMarkdownDocuments>` above the virtualized rows, so that scrolling does not remove it.

<span id="reading-the-registry-usedocumentregistry"></span>

## Read shared references in your own component

```ts
function useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null;
```

Use this hook to build a source panel or a citation count. It returns the document's registry inside `<AIMarkdownDocuments>`, or `null` outside it and for an empty ID. `documentIdExplicit` defaults to `true`. In a component rendered inside `<AIMarkdown>`, pass both values from `useAIMarkdownDocument()`, so that an independent component gets `null`.

Reading the registry does not add a section to the document.

<span id="reactively-reading-the-registry"></span>
<span id="expecting-registry-to-update-during-a-render"></span>

### Subscribe to changes

The registry changes after sections commit, outside React state. A component that reads it once can miss definitions that arrive later. Subscribe to `version`:

```tsx
import { useSyncExternalStore } from 'react';
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

function useRegistryVersion(registry: Registry | null): number {
  return useSyncExternalStore(
    (cb) => (registry ? registry.subscribe(cb) : () => {}),
    () => registry?.version ?? 0,
    () => 0 // Server and hydration start before contribution effects.
  );
}

function FootnoteCount({ documentId }: { documentId: string }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry); // re-render when version bumps
  return <span>{registry?.labelSet.footnoteLabels.size ?? 0} footnotes</span>;
}
```

<span id="recipe-backlink-panel-via-resolvelinkdef"></span>

### List the link sources

This panel shows where each label points. Place it inside the same `<AIMarkdownDocuments>`. It uses `useRegistryVersion` from above.

```tsx
import { useDocumentRegistry, defaultUrlTransform } from '@ai-markdown/react';

// urlTransform's third argument is the hast node; a minimal stand-in is fine.
const A_NODE: Parameters<typeof defaultUrlTransform>[2] = {
  type: 'element',
  tagName: 'a',
  properties: {},
  children: [],
};

function SourcePanel({ documentId, labels }: { documentId: string; labels: string[] }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry);

  if (!registry) return null;

  return (
    <aside>
      <h3>References</h3>
      <ul>
        {labels.map((label) => {
          const def = registry.resolveLinkDef(label);
          if (!def) return <li key={label}>{label} — unresolved</li>;
          // def.url is the address as written, for example javascript:alert(1).
          // Apply a URL policy before using it as an attribute.
          const href = defaultUrlTransform(def.url, 'href', A_NODE);
          return (
            <li key={label}>
              <a href={href || undefined} title={def.title}>
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
```

`defaultUrlTransform` is the library's default policy. If your sections use a custom one, apply that here too. See [URL sanitization](url-sanitization.md#trusting-defurl-from-usedocumentregistry-without-sanitizing).

<span id="recipe-per-label-footnote-number-badge"></span>
<span id="recipe-counting-refs-per-label"></span>

### Show a footnote number or count

```tsx
function FootnoteUsage({ documentId, label }: { documentId: string; label: string }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry);
  const number = registry?.globalNumber(label) ?? null;
  const count = registry?.getRefsForLabel(label) ?? 0;
  return number === null ? null : (
    <span>
      [{number}] cited {count}×
    </span>
  );
}
```

`getRefsForLabel` counts footnote citations in the main text. Citations inside other footnotes are numbered but not counted. For links and images, count the entries in `registry.chunkData` yourself.

### Registry surface (read-only)

| Field or method                                     | Returns                                        | Purpose                                                                                      |
| --------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `chunkOrder`                                        | `readonly symbol[]`                            | Mounted sections in document order                                                           |
| `chunkData`                                         | `ReadonlyMap<symbol, ChunkData>`               | References and definitions of each section                                                   |
| `labelSet`                                          | `{ footnoteLabels, linkLabels }` (ReadonlySet) | All labels defined in the document                                                           |
| `version`                                           | `number`                                       | Increases on every change                                                                    |
| `subscribe(cb)`                                     | `() => void`                                   | Calls `cb` after changes; returns unsubscribe                                                |
| `subscribeLabel(kind, label, cb)`                   | `() => void`                                   | Follows one `'link'` or `'footnote'` label; images use `'link'`                              |
| `canonicalFootnoteFor(label)`                       | `symbol \| null`                               | The section whose footnote definition is used                                                |
| `canonicalLinkFor(label)`                           | `symbol \| null`                               | The section whose link definition is used                                                    |
| `globalNumber(label)`                               | `number \| null`                               | Footnote number in the document                                                              |
| `resolveLinkDef(label)`                             | `LinkDef \| null`                              | `identifier`, unsanitized `url` and optional `title`                                         |
| `getRefsForLabel(label)`                            | `number`                                       | Footnote citations in the main text                                                          |
| `globalOccurrenceForRef(chunkSym, label, localIdx)` | `number \| null`                               | Position of one section's citation among all citations of that label; `localIdx` starts at 1 |

`Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord` and `RefKind` are exported as types from `@ai-markdown/react`.

<span id="mutating-registry-returned-objects"></span>

Treat everything the registry returns as read-only. Changing a returned `LinkDef` changes it for every reader.

<span id="label-notification-routing"></span>

#### Follow one label

`subscribeLabel` suits a component that shows a single source. A link listener runs when the definition in use, its URL or its title changes. A footnote listener runs when the definition in use, the number or the citation counts change, including renumbering caused by an earlier section. Changes that cancel out within the same microtask may not notify. Use `subscribe` for footnote text, `chunkData` or a view of the whole document.

### What's NOT exposed

The registry has no public methods to register or change sections, and no hook returns the symbol of the current section. Work with `documentId`, `metadata` and the selectors above. If you are writing a framework adapter, use the [registration contract](api/core-engine-contracts.md).

## Add smooth output and turns

Replace `AIMarkdown` with `AIMarkdownSmoothStream` to reveal the sections one after another:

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

Add a later text part as soon as you know it is coming, with `markdown: ''` and `status: 'waiting'`. A part that first renders with text shows that text immediately. Set `status` to `'done'` when the part completes, fails or is stopped, even if it is empty. Otherwise the parts after it stay hidden.

The tool card appears as soon as you add it. If it should follow the text before it, wait for that text to be [fully visible](smooth-streaming.md#know-when-all-text-is-visible).

References and turns use the same ID but separate orders. `documentIndex` changes footnote order. Turns follow mount order. See [turn-taking](smooth-streaming.md#multi-chunk-documents-turn-taking).

## `<AIMarkdownDocuments>` props

| Prop                       | Type        | Default | Purpose                                                                                     |
| -------------------------- | ----------- | ------- | ------------------------------------------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean`   | `true`  | Keeps footnote definitions that nothing cites yet. Overrides the same prop on every section |
| `smoothTurnTaking`         | `boolean`   | `true`  | Lets smooth sections of one document take turns. `false` reveals them independently         |
| `children`                 | `ReactNode` | —       | Sections and anything placed between them                                                   |

<span id="nesting-aimarkdowndocuments"></span>

### Nested wrappers throw (dev) / degrade (prod)

`<AIMarkdownDocuments>` cannot contain another one. Development builds throw. Production builds log an error and use the outer wrapper. One wrapper can hold any number of documents, so place it once above the messages or once per message.

<span id="streaming-patterns"></span>

## Choose between one and several renderers

<span id="approach-a-re-rendering-the-same-aimarkdown-with-growing-content"></span>

**Growing text in one renderer.** Use this for a normal chat answer. No wrapper is needed.

```tsx
function GrowingMessage({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} />;
}
```

<span id="approach-b-one-aimarkdown-per-logical-markdown-chunk-chunked"></span>

**One renderer per section.** Use this when your data already has complete sections. Set `streaming` only on sections that are still receiving text. The [chat guide](streaming-chat-example.md#approach-b-chunked-rendering-with-aimarkdowndocuments) shows the matching server events and state.

<span id="lifecycle-how-chunks-register-with-the-registry"></span>

## When shared references become available

Sections publish their definitions and citations in effects, after React commits them. Removing a section withdraws them shortly after its cleanup. Strict Mode's repeated setup and cleanup does not lose the section. When the last section of a document is removed, its shared state is released.

### Server rendering and the first client frame

Effects do not run on the server. Each section renders its own definitions and its own footnote list, and citations defined elsewhere stay unresolved. The first hydration render repeats exactly that, including for sections in separate `<Suspense>` boundaries that hydrate later. Once the sections have mounted, references resolve, footnotes get shared numbers, and one list replaces the separate ones.

If the server HTML must contain every resolved reference, render the complete text in one `<AIMarkdown>`. See [React SSR](react-ssr.md#account-for-shared-references).

<span id="footguns"></span>
<span id="checking-a-coordinated-integration"></span>

## Check your integration

1. Add a definition after its citation. The citation should resolve without remounting its section.
2. Change the definition's URL and title, then remove it. The link should follow and then return to plain text.
3. Insert a section with a new footnote at the top. Later footnotes should be renumbered.
4. Use the same label for a link and an image. Both should use the same definition.
5. Render a second answer that uses the same footnote label under another ID. Each answer should keep its own source and list.
6. Remove a section and mount it again. Its footnotes should return to their place.
7. If you use smooth output, let the first section finish while the second waits, and finish a section with no text. The second should still appear.

Source: [document wrapper](../../../../packages/react/src/components/AIMarkdownDocuments.tsx), [registry](../../../../packages/engine/src/components/documentRegistry.ts) and [render lifecycle](../../../../packages/react/src/components/MarkdownContent.tsx).
