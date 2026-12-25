# Documents and references

An answer usually needs one Markdown component, however many network packets it arrives in. Split it only when something else has to sit between two parts of the text, such as a tool card. The parts can then share links, images and footnotes.

## Choose the boundary deliberately

| What you have                                                              | How to render it                                                                       |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| One message arriving in many packets                                       | One component. [Accumulate the text](streaming-input.md) and update `content`          |
| Several chat messages, each with its own citations                         | One component per message, with no shared ID                                           |
| One answer with a tool card or collapsible panel between complete sections | One component per section inside `AIMarkdownDocuments`, all with the same `documentId` |
| Server HTML that must contain every resolved reference                     | One component with the complete text                                                   |

Sharing references adds work on each update. It has no benefit when all the text is in one component.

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

## Split around a tool card

This answer pauses while a tool looks up the logs. The sources arrive after everything else. Render three Markdown components with `documentId="answer-1"`, and place the card between the first two:

```md
Errors began at 14:05.[^log] Follow the [runbook][rb].
```

_Tool card: 3 log entries found_

```md
Service recovered at 14:20.[^log]
```

```md
[^log]: Gateway log, 14:05 to 14:20 UTC.

[rb]: https://example.com/runbook
```

Follow what the reader sees as the last section changes:

| Change                                                           | Result                                                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The sources have not arrived                                     | `[^log]` and `[runbook][rb]` appear as typed                                                                        |
| The sources arrive                                               | Both citations become 1, the runbook becomes a link, and one footnote list with two return links appears at the end |
| The link definition is edited                                    | The link in the first section uses the new address                                                                  |
| The source section is removed                                    | The citations and link return to plain text, and the footnote list disappears                                       |
| A second answer, `answer-2`, cites `[^log]` without a definition | Its citation stays plain text. It does not use the first answer's source                                            |
| `answer-2` adds `[^log]: Billing export.`                        | It shows its own footnote 1 with its own list. The two answers do not affect each other                             |

Models often reuse labels such as `[^1]` in every answer, so give each answer its own ID. If both answers used `answer-1`, the first definition in document order would serve both, and "Billing export" would not appear.

The code for this layout is in [React document coordination](cross-chunk-coordination.md) and [Vue document coordination](vue-documents.md).

## Identity, order and isolation

**Identity.** Put the sections inside one `AIMarkdownDocuments` from your framework's package and pass the same non-empty `documentId` to each. Keep `blockMemo` on (the default). A component without an ID stays independent, even inside the wrapper. Different IDs and different wrappers never share definitions.

Give each section a stable key. Changing its `documentId`, or removing it, withdraws its definitions and citations.

**Order.** Sections are placed in page order when they mount, and a section that mounts again returns to its place. This order decides the footnote numbers, which definition wins when a label is defined twice, and which section shows the shared footnote list. The last section shows it.

Pass `documentIndex` to **every** section when page order is not enough:

- Keyed sections move without mounting again.
- A portal or Vue `<Teleport>` displays the content somewhere else, or a virtualized list positions rows in a different order from the DOM.
- The sections are in DOM roots that cannot be compared.
- A custom typography component does not give its ref to a DOM element (React), or its element is missing when the section registers.

A section that has no comparable DOM element is added at the end when it registers. If only some sections can be compared, the result can depend on timing. A section that is deactivated and quickly reactivated can also keep its old position.

**Mounted sections only.** If a virtualized list removes the only definition of a label, its citations become plain text again. Keep sections with definitions mounted.

**Display turns are separate.** `documentIndex` orders references. It does not decide which section types first. [Smooth sections take turns](smooth-streaming.md#multi-chunk-documents-turn-taking) in the order in which they mounted, and only empty sections wait.

The optional image component uses the same identity: images in all sections of a document open in one gallery. Your own components can do this with `useAIMarkdownDocument().scope`, an object shared by the sections of one document and private to an independent component. In Vue, `scope` is a computed ref.

## Late definitions and footnotes

A citation can appear before its definition, as in the example above. The component resolves it after the section with the definition has mounted, and updates it when the definition changes.

Footnotes can cite each other. In this text, the main text cites `b` once and footnote `a` cites it twice more:

```md
First[^a] and second[^b].

[^a]: See [^b] and [^b] again.

[^b]: Details.
```

The list contains `a` and `b` once each. All three citations of `b` show the same number. The three return links on `b` lead to the main text first, then to the two citations in `a`.

### What the server HTML contains

The server and the first hydration render use only the text of each section. Citations whose definitions are in another section stay unresolved, and each section has its own footnote list. After mounting, the sections switch to shared numbers and one list.

Footnote IDs change at that point, so do not save the earlier ones as permanent links. If the server HTML must be complete, render the whole text in one component.

## Accessible names

Screen readers announce footnotes, their return links and unnamed task checkboxes. The default names are in English. Set `accessibilityLabels` in React, Mantine or Vue to translate them:

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

In React, pass `accessibilityLabels={labels}`. In a Vue template, use `:accessibility-labels="labels"`. Pass the same labels to every section of a document, on both the server and the client.

Footnote numbers and occurrences start at 1. In the tool card example, the second return link is announced as occurrence 2 of footnote 1. `task` is used only when a task has no text or image description. Names written by the author take precedence, and omitted fields keep the English defaults.

## Implement it in your framework

- [React document coordination](cross-chunk-coordination.md) has a complete tool card example, ordering, and registry hooks.
- [Vue document coordination](vue-documents.md) covers keys, late sources and cached sections.
- [Core and engine contracts](api/core-engine-contracts.md) describe registration for adapter authors.
