# Documents and references

Use one renderer for one message unless your layout needs independently mounted sections. Document coordination lets those sections share links, images and footnotes. It does not concatenate their Markdown before parsing.

## Choose the boundary deliberately

| Input                                                    | Recommended rendering                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A message arriving in network packets                    | Accumulate one string and update one renderer                                  |
| Separate chat messages with unrelated citations          | Independent renderers with independent document identities                     |
| One answer displayed as independently parseable sections | Multiple renderers inside a document provider, sharing an explicit document ID |
| Server-only output requiring all references resolved     | One renderer receiving the complete logical document                           |

A fence, table row, emphasis span or formula split across renderer boundaries is still split syntax. The registry can supply a definition from another section; it cannot repair such boundaries.

## Identity, order and isolation

Both adapters export their own `AIMarkdownDocuments`. Put coordinated renderers inside the provider from the same framework and give them the same explicit `documentId`. Automatically generated IDs keep standalone renderers independent. In both frameworks, reference coordination requires a nonempty ID and `blockMemo` enabled (the default).

Use stable component keys. By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list.

Set `documentIndex` on **every chunk** when their DOM roots cannot be compared, when keyed rows move without remounting, or when the typography node is missing at registration. Also supply indices if React custom typography does not attach its ref to a DOM element (including class components), or if a portal or Vue `<Teleport>` displays the content elsewhere.

A chunk with no comparable DOM node is appended when it registers. If only some chunks have usable nodes, registration timing can affect their order. A chunk deactivated and reactivated before its registration is released can also keep its old position. Use explicit indices if that move must take effect.

Only mounted rows contribute to numbering. Scrolling the only definition out of a virtualized window can leave a reference unresolved. Smooth turns follow their own queue in registration order.

Different document IDs and different provider instances remain independent. Changing a section's document ID or unmounting it releases its old registration. Keep a provider scoped to the application area that owns those documents.

The optional image component follows the same boundary: the images of one document form one preview gallery, across its sections. A component of your own can do the same with `useAIMarkdownDocument().scope`, an object that is shared by the renderers of one coordinated document and private to a standalone renderer. React and Vue both export the function; in Vue `scope` is a computed ref.

## Late definitions and footnotes

A reference can appear before its definition is available. Once mounted contributions commit, the registry supplies shared destinations and global footnote numbering. Updating or removing a definition updates its readers. The last chunk in registry order owns the aggregate footnote footer; `documentIndex` can change that order.

For example, the main text cites `b` once and footnote `a` cites it twice more.

```md
First[^a] and second[^b].

[^a]: See [^b] and [^b] again.

[^b]: Details.
```

The footer lists `a` and `b` once each. All three citations of `b` show the same footnote number. The three backlinks on `b` return to the main text first, then to each citation in `a` in order.

Server rendering and the first hydration render use local content and local footnotes. Each coordinated chunk uses temporary footnote IDs so that references and backlinks stay within that chunk even when labels repeat. Registration switches the links to document-wide IDs and a shared footer. Avoid storing the temporary IDs as permalinks. Definitions contributed only by other chunks are not pre-resolved in server HTML. If a complete server-rendered document is required, pass all of its source to a single renderer.

## Accessible names

React, Mantine and Vue share the `accessibilityLabels` prop. In Vue templates use `:accessibility-labels="labels"`. Pass the same labels to every chunk on both the server and client.

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

Both the footnote number and the occurrence of a reference start at 1. After registration they use document order. `task` applies only when an item has no usable text or image alternative. Author-provided names take precedence. Omitted fields keep the English defaults.

## Implement it in your framework

- [React document coordination](cross-chunk-coordination.md) covers the provider, registry hooks, ordering and cleanup.
- [Vue document coordination](vue-documents.md) covers Vue component keys, props and mounted contributions.
- [Core and engine contracts](api/core-engine-contracts.md) describe registration, publication and release for adapter authors.

Reference coordination and smooth turn-taking solve separate problems. Only smooth participants join the reveal queue. A section mounted with existing content keeps that content visible; an empty section can wait for an earlier smooth section to finish producing and draining.
