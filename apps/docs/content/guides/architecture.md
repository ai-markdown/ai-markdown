# Architecture Overview

This guide is for people changing this repository. It traces an input through the packages and names the source files that own each step. Applications do not need it; to build on the public interfaces, use [Core and engine contracts](api/core-engine-contracts.md) instead.

| Question                                             | Go to                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| Which package owns this behavior?                    | [One footnote through every layer](#one-footnote-through-every-layer)     |
| What happens between new text and the page?          | [The render pipeline](#the-render-pipeline)                               |
| How do React and Vue differ?                         | [Shared core and framework adapters](#shared-core-and-framework-adapters) |
| Why was this block reused, or not?                   | [Block memoization invariants](#block-memoization-invariants)             |
| The output is wrong. Which file and test come first? | [Where to investigate a defect](#where-to-investigate-a-defect)           |

The repository separates Markdown computation from React and Vue rendering. `@ai-markdown/engine` owns normalization, parsing, tree transformation, incremental state, and document registries. The shared `@ai-markdown/core` adds pipeline sessions, block planning, contribution publishing, aggregate footnote HAST and smooth reveal coordination. `@ai-markdown/react` consumes those results as a React adapter, supplies contexts and slots, and manages render caches. `@ai-markdown/react-mantine` composes the React adapter's public API to provide Mantine typography and code/diagram UI.

The important distinction is between an input changing, a syntax tree being recomputed, a block plan being rebuilt, and a React consumer rendering. Those are separate events with different dependencies. A context update need not reparse Markdown, and a successful incremental parse does not make all remaining work proportional to the latest token.

## One footnote through every layer

An answer is split into two chunks of one document. Chunk A says `It costs 20[^cost].` Chunk B arrives later with `[^cost]: Price list, May.`

| Step               | What happens                                                                                                                            | Source                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| A is alone         | No chunk defines `cost`, so the parser leaves `[^cost]` as text                                                                         | Engine: `pluginChain.ts`, `incrementalParse/`                                                                                          |
| B is scanned       | The label scanner finds `cost` in B's own text                                                                                          | Engine: `collectDefLabels.ts`                                                                                                          |
| B is committed     | B's adapter registers the chunk and its labels, then publishes the definition body. Subscribers are notified                            | Adapter lifecycle: `useRegistryContribution.ts` (React), `useMarkdownChunk.ts` (Vue). Shared: `contribution.ts`, `documentRegistry.ts` |
| A prepares again   | `cost` becomes a missing target. A phantom definition lets the parser recognize the reference, and a `footnote-sup` placeholder results | Core: `coordinationPreparation.ts`, `pipelineSession.ts`. Engine: `customMdastHandlers.ts`                                             |
| A renders the mark | The placeholder reads its number from the registry                                                                                      | Core: `documentRendering.ts`. Adapters: `crossChunkPlaceholders.tsx`, `MarkdownReference.ts`                                           |
| The footer appears | The last chunk of the document renders every collected footnote                                                                         | Core: `aggregateFootnotes.ts`                                                                                                          |
| B unmounts         | A microtask removes its definition. A returns to plain text and the footer disappears                                                   | Adapter cleanup and `documentRegistry.ts`                                                                                              |

A's source text never changed, but its tree did. A definition can therefore require a new parse in another chunk even when that chunk received no input.

## Shared core and framework adapters

The legacy v2.14.1 release completed the private-runtime split. In stable 3.0.0, that implementation is the public `@ai-markdown/core`, while the React implementation is `@ai-markdown/react`. Core depends on engine; adapters declare both core and engine as exact-version external dependencies. Mantine is a peer-based integration over React. [The migration guide](framework-transition.md) lists consumer import and stylesheet changes.

Shared core owns computation sessions, not React lifecycle. `MarkdownContent` keeps one pipeline session and planner per instance, resets retained state on render-policy invalidation, and delegates parsing without moving registration into render. `useRegistryContribution` invokes the shared publisher only after commit. React still owns cached nodes, context subscriptions, SSR/hydration behavior (a hydration render reads no registry state, so a chunk whose Suspense boundary hydrates after its siblings still matches the server) and cursor DOM measurement. The [shared core module map](../../../../packages/core/README.md#responsibility-and-dependency-direction) is the source guide for this layer.

## Vue adapter

React and Vue share pipeline sessions, contribution preparation and document rendering rules. Core’s `buildFootnoteMark` creates a fresh `sup` and anchor. `resolveDocumentReference` applies the consuming chunk’s URL policy and selects an element or fallback. The adapters reuse that result so each resolved URL is transformed once per render. A later definition change can trigger another render.

Both adapters use `hast-util-to-jsx-runtime` for attribute names, styles, table alignment and sibling keys. Vue’s JSX factory creates VNodes and passes a function as a component’s default slot. The `markdownComponents.ts` module handles code block and image defaults and consumes private document placeholders. An element slot takes precedence over a mapped component. A missing override keeps the default.

Both adapters plan blocks and ask core's `reuseBlocks` which ones to keep. React caches the rendered nodes. Vue keeps a record per block, and a `MarkdownBlock` component converts it, so each block has its own reactive dependencies. Vue keeps trees and registries out of deep reactive proxies. A change to another chunk triggers work only when it changes a definition or reference this chunk needs. The renderer publishes after mount. A direct `useDocumentRegistry` read during SSR can return an empty registry inside the document wrapper.

In Vue, descendants can read the document, metadata, state, theme and behavior groups without importing the document wrapper. This keeps the standalone rich components independent of the parser. See [shared configuration](../reference/vue.md#application-state-and-shared-configuration) and the [core API contracts](api/core-engine-contracts.md).

## The React component tree

```text
<AIMarkdown>
  <AIMarkdownMetadataProvider>          ← Context for opaque user metadata
    <AIMarkdownProvider>                ← Four per-system contexts: document / state / theme / behaviors
      <Typography>                      ← Configurable wrapper (default | Mantine | custom)
        <ExtraStyles?>                  ← Optional CSS-scope wrapper
          <AIMarkdownContent>           ← The actual markdown renderer
            ↳ react-markdown (vendored) with remark/rehype pipeline
            ↳ block-level memoization
            ↳ cross-chunk placeholder resolution
        </ExtraStyles?>
      </Typography>
    </AIMarkdownProvider>
  </AIMarkdownMetadataProvider>
</AIMarkdown>
```

Each layer has a single, documented responsibility:

| Layer                          | Responsibility                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `<AIMarkdown>`                 | Single-point flat-prop resolution against shipped defaults, preprocessing pipeline orchestration, the stability firewall                      |
| `<AIMarkdownMetadataProvider>` | Isolate opaque user data from the render-facing contexts                                                                                      |
| `<AIMarkdownProvider>`         | Hold the resolved document/state/theme/behaviors payloads (four contexts; state and behaviors merge outer additive-Provider groups)           |
| `<Typography>`                 | The default `div.aimd-typography-root` sets `data-aimd-variant`, `data-aimd-color-scheme`, and inline `font-size` and `--aimd-font-size-root` |
| `<ExtraStyles>`                | Optional CSS-scope wrapper (used by Mantine integration for em-based token overrides)                                                         |
| `<AIMarkdownContent>`          | Vendor-forked react-markdown pipeline + block memoization + cross-chunk resolution                                                            |

---

## Why five contexts?

The resolved values are split into five per-system contexts — document, metadata, state, theme, behaviors — each with its own narrow hook (`useAIMarkdownDocument()`, `useAIMarkdownMetadata()`, `useAIMarkdownState()`, `useAIMarkdownTheme()`, `useAIMarkdownBehaviors()`), plus the aggregate `useAIMarkdown()` that subscribes to all five.

The split matches change frequency. **Metadata** (user callbacks, ids, app-level data) typically rebuilds every render — a parent rebuilding `metadata={{ onCopy, messageId }}` is normal React usage — so it lives alone and the markdown body doesn't subscribe to it. **`streaming`** is the most frequently flipping field in the library, so it lives in the state context and a flip wakes only `useAIMarkdownState()` subscribers. Theme values, behavior switches, and document identity change rarely and don't ride along with either.

If everything lived in one context (the v1.x render-state design), every metadata change or `streaming` flip would re-render every consumer. With the split, components re-render only when their own system changes, and block-level memoization stays effective.

See [Metadata Context](metadata-context.md) for the consumer-side implications.

---

## The render pipeline

The shipped path has a render phase and a commit phase. Parsing and planning compute the current output. Effects publish committed contributions to the cross-chunk registry, which can cause another render with newly available definitions.

1. **Preprocess.** Built-in LaTeX normalization runs first. It knows which text was only appended. Your string preprocessors follow, in order.
2. **Look up shared labels.** In coordinated mode, scan this chunk's definition labels, read the labels registered so far and work out the phantom suffix.
3. **Parse and transform.** Either the whole text, or a verified prefix plus the parsed tail. The order is remark parse, remark transforms, remark-rehype, raw HTML expansion, engine-tag provenance check, sanitize schema, footer adornment, hash rebasing, image unwrapping and KaTeX. The result is the mdast and hast of the full document.
4. **Plan blocks.** Plans of a retained prefix are reused where possible.
5. **Render.** Cached blocks are returned as they are. The others are converted to React elements, and `urlTransform` runs during that conversion. Local or aggregate footnotes and the source-tail signal follow.
6. **Commit.** Effects register the chunk and publish changed references and definitions. The registry notifies the affected consumers, which render again.

### Stage A: Content preprocessing

With `math` enabled, React and Vue keep an incremental LaTeX preprocessor per renderer. `preprocessAIMDFrame` returns the formal text and, during streaming, optional metadata about the active formula. Core uses `createMathPreviewSession` to update a display copy. It protects ambiguous currency and auto-closed fences synchronously and releases safe formula previews after mount. Only formal trees feed the block planner and shared reference registry. Disabling math skips normalization, math syntax and KaTeX, and updates the scanner grammar.

Caller preprocessors receive the normalized complete string and run in order. They can alter source positions and the append relationship between consecutive parser inputs. A source append does not guarantee a parser-input append if a preprocessor rewrites earlier text or removes a synthetic closer. See [content preprocessors](content-preprocessors.md).

### Stage B: Parse and transform

`buildCoreRemarkPlugins` defines the canonical order: GFM and math; selected highlight and definition-list syntax; breaks, emoji, paragraph squeezing and the two CJK parsing extensions; then selected comment removal, SmartyPants (preceded by the engine's CJK-aware quote pairing, so a straight quote beside CJK text is curled in the right direction before SmartyPants runs) and pangu transforms. The caller's `enginePlugins` array chooses membership, not ordering.

`remark-rehype` converts Markdown nodes to HTML nodes. Custom handlers preserve orphan footnote bodies when requested and emit coordinated reference placeholders when a registry is present. Phantom definitions allow the Markdown parser to recognize references whose definitions are currently supplied by another chunk. They are auxiliary parser input, not caller-authored content.

The rehype chain expands raw HTML, checks engine-placeholder provenance, sanitizes, normalizes footnote presentation, rebases hash links, unwraps image-only paragraphs, and renders KaTeX. Sanitization precedes KaTeX: the schema preserves the math marker classes that KaTeX consumes, not a full allowlist of the generated formula markup.

With incremental parsing enabled, `advanceIncrementalParse` owns both parse and transform. It may retain a verified prefix and run these stages only for the tail. On a failed gate or unsupported seam, it returns a full parse. The output contract includes node positions, because downstream cache keys and custom components can read them.

### Stage C: Cross-chunk contributions

The definition scan is coordinated-mode-only and append-aware. Registration and publication happen in effects, not during the syntax-tree calculation. The registration effect allocates the chunk symbol and records its ordering and own labels. A subsequent committed render can publish the parsed references and definition bodies under that symbol.

`useRegistryContribution` commits through a runtime contribution session, which compares a fingerprint of references, definitions, labels and phantom targets, together with the parse-policy dependency tuple. Equal contributions are not republished. Footnote bodies are harvested from post-pipeline hast so their math, raw HTML, and definition-list formatting survives aggregation. Link destinations enter the registry raw; the consuming renderer applies its own final-element policy.

### Stage D: Block planning

`buildBlocks` uses top-level hast and mdast attribution to build render items. It tracks source text, position, duplicate occurrence, reference dependencies, and special footer/inline output. Generated nodes without usable source positions cannot simply be discarded; raw HTML can also make one source block own multiple HTML siblings or swallow later source.

`createBlockPlanner` reuses plans only where retained mdast and hast node identities establish a compatible prefix. Reference-bearing prefixes can be reused, but their tail planning receives full-document reference context so ranks and occurrence counts remain correct. Raw HTML and definition regions use conservative complete planning. Top-level traversal remains proportional to the block count. The reference context is read from a per-node list of reference and definition nodes that the planner keeps across frames, so a frame walks only the top-level nodes that are new; the context passes cost the block count plus the number of reference nodes, not the document size.

### Stage E: Per-block render + memoization

The per-instance cache keys a rendered subtree by source identity, position and relevant context. The renderer builds a new live cache while consulting the previous one, so blocks removed from the new plan do not stay retained indefinitely. Output-policy changes invalidate the cache synchronously before it is read; waiting for an effect would allow one stale committed frame.

A hit returns a previously created React node. This skips JSX conversion for the unchanged block, but descendants remain ordinary React components: local state, context updates, or external-store subscriptions can still render them. Block memoization caches conversion work, not all future behavior of that subtree.

### Stage F: Per-attribute URL transform

The URL callback executes during the conversion traversal for a cache miss, before the resulting React element renders. It is not a separate pass after React has rendered the document. Gate 1 already filtered the tree through `rehype-sanitize`; Gate 2 receives the surviving URL attribute and can rewrite it.

Coordinated link/image placeholders resolve after the main tree's rehype passes, so their final `a` or `img` repeats the equivalent schema and URL-policy steps at resolution time. This includes tag/attribute/ancestor constraints and hash rebasing. The registry is shared data, not a shared permission policy; each consuming chunk uses its own props.

## `documentId` and clobber prefix

Markdown footnotes and hash links emit `<li id="…">` and `<a href="#…">` with auto-generated ids. Without namespacing, two `<AIMarkdown>` instances on the same page would collide:

```html
<!-- Message 1 -->
<a href="#user-content-fn-1">[1]</a>
<li id="user-content-fn-1">…definition A…</li>

<!-- Message 2 -->
<a href="#user-content-fn-1">[1]</a>
<!-- ← scrolls to message 1's footnote! -->
<li id="user-content-fn-1">…definition B…</li>
```

The fix: prefix every clobberable attribute with a per-document namespace. `<AIMarkdown>` accepts `documentId` (or generates one via `useId()`) and derives `clobberPrefix` from it:

```ts
clobberPrefix = `${encodeURIComponent(shortenDocumentId(documentId))}-user-content-`;
```

Long ids (>16 chars) are hashed via MurmurHash3 → Base62 before encoding, to keep the rendered HTML compact when consumers pass UUIDs/nanoids. The shortening only affects the rendered prefix — `useAIMarkdownDocument().documentId` retains the raw value, so registry keying and consumer code reading `documentId` see the original. Ill-formed UTF-16 ids (unpaired surrogates, e.g. from a string truncated mid-emoji upstream) are always hashed regardless of length — over their raw UTF-16 code units with a domain-separating seed — so they derive a valid prefix instead of throwing `URIError`, and distinct corrupted ids keep distinct prefixes (up to the same 2^32 hash bound long ids always had). The raw value in `useAIMarkdownDocument().documentId` is still untouched, and dev builds log a warning pointing at the upstream corruption.

**Chunks of the same logical document share `documentId`**, so their prefixes align. This is the bridge between [`<AIMarkdownDocuments>`](documents-and-references.md) and cross-chunk anchor navigation.

---

## The cross-chunk registry

Located at `packages/engine/src/components/documentRegistry.ts` (framework-agnostic; React re-exports its read-side public types). Key invariants:

1. **Per-`documentId` partitioning**. The wrapper holds a `Map<documentId, Registry>`. Each unique id gets its own registry.
2. **Symbol-keyed contributions**. Each chunk allocates a `Symbol(reactId)` on mount and contributes to the registry under that symbol. The symbol is the chunk's identity for the registry's lifetime.
3. **Refcount + microtask cleanup**. `releaseSymbol` decrements a refcount and schedules deletion via `queueMicrotask`. This survives React 19 Strict Mode (mount → unmount → mount within a frame) without losing the chunk's identity.
4. **Monotonic version counter**. A notifying mutation bumps `version`; global subscribers wake via microtask-coalesced fanout. Label subscribers compare indexed selector snapshots and wake only for their affected label.
5. **labelSet derivation**. `labelSet.{footnoteLabels, linkLabels}` is the union of own-def labels across all live chunks. Used by Stage B's phantom-def injection to know which orphan refs to protect.
6. **Last-chunk eviction**. When the final chunk releases its symbol and the registry becomes empty, an `onEmpty` callback fires, removing the registry from the wrapper's Map. The next mount with the same id allocates a fresh registry. Registry and smooth-coordinator caches use weak references, so allocations from abandoned renders do not remain strongly owned by the wrapper. Mounted consumers retain live scopes; finalization removes collected cache keys with an identity guard.

Application hooks such as `useDocumentRegistry` return the read-only `Registry` interface. The write methods (`registerChunk`, `allocateSymbol`, `releaseSymbol`, `contributeLabels`, `contributeChunkData`) belong to `RegistryController`, which the engine's `createRegistry()` returns to adapter authors. Reference counts and subscriber containers are on `RegistryInternal`, which no package exports. See the [registry contract](api/core-engine-contracts.md#engine-registry-readwrite-boundaries).

---

## Block memoization invariants

Shared planning and fingerprints live in `packages/core/src/blockPlan.ts` and `blockPlanner.ts`, and the reuse decision in `blockReuse.ts`. `packages/react/src/components/blockMemo.ts` and `packages/vue/src/useMarkdownBlocks.ts` apply it. Plan items use framework-neutral `key` values. The invariants:

1. **Planning is hast-driven with mdast attribution.** Only actual HTML-side output becomes a render item. Positions, ranges, generated nodes and raw-HTML ownership determine how that output maps to source; do not assume every mdast child produces exactly one element.
2. **Two-tier offset lookup**. Position metadata (`startOffset`, `startLine`) goes into the cache key so identical content at different positions doesn't false-cache.
3. **Swap-and-discard semantics**. The plan is rebuilt every render; the prior cache is consulted by key, then discarded blocks are dropped.
4. **Synchronous dependency invalidation.** The main G3 check compares 12 render-policy dependencies; a separate orphan-policy check also clears affected cached output. The important invariant is timing: invalidate before this render reads cached nodes.
5. **`globalCtx` is the union of ref/def contributors.** Tainted blocks include this in their cache key, with two narrower keys: coordinated renders use the block's registry fingerprint, and a standalone block whose only dependencies are references (no definitions or raw HTML) uses the url and title of the link definitions it cites plus, when it cites footnotes, the footnote references and definitions before it (`referenceCtx`). A reference list streaming in then re-renders only the blocks that cite the definition being written, and a footnote definition's body only re-renders the footer.
6. **Every block is also keyed by its output shape.** What parse5 and mdast make of a block can depend on more than its source: earlier raw HTML, formatting elements parse5 copies across blocks, generated content folded in as text, image alt text flattened from bracketed labels. `foreignCtx` (`hastShape`) records the block's hast, with node `data` left out and URLs as they were before the renderer's URL transform, and is compared in every mode. The planner computes and caches each shape on first read. React can skip this comparison when the planner reuses the same immutable block record. The trees must stay unchanged apart from the URL transform.

These invariants are enforced by tests (`byteEquivalence.test.tsx` is the harness that verifies byte-identical output across every plugin permutation and `blockMemo` on/off).

Before changing planning or rendering, read the [shared core contracts](../../../../packages/core/README.md#planning-and-rendering-contracts). They document cache identity, ownership and commit timing; no untracked local design file is required.

---

## Sanitization architecture

The library default schema deep-clones and freezes an extension of `rehype-sanitize`'s `defaultSchema`. Its renderer-specific material includes:

- The `<mark>` tag for `==highlight==`.
- `math-inline` and `math-display` classes on `<code>` (the markers `remark-math` emits before `@ai-markdown/rehype-katex` consumes them). KaTeX's own output classes (`katex`, `katex-html`, …) are not in this allowlist — they survive because `@ai-markdown/rehype-katex` runs after `rehype-sanitize` in the rehype chain.
- Cross-chunk coordination tags: `cross-chunk-link`, `cross-chunk-image`, `footnote-sup`.

Hand-rolling a schema via `{ ...defaultSchema, … }` silently drops these. `extendSanitizeSchema` always works on a deep clone of the **library**'s default (not `rehype-sanitize`'s), so the additions survive.

The library default is **not** exported as a value from `@ai-markdown/react` — only the helper. This prevents the shallow-spread footgun by construction on the consumer-facing surface: there's no `sanitizeSchema` constant in the React API to shallow-spread _from_. (`@ai-markdown/engine` does export the singleton for adapters to build their pipeline from; it is deep-frozen, so use the extension helper to obtain a mutable independent draft.)

See [URL Sanitization & Custom Schemes](url-sanitization.md) for the two-gate model.

---

## The Mantine integration

`@ai-markdown/react-mantine` is a thin wrapper that:

1. Ships the `codeBlock` behavior group (`defaultExpanded`, `autoDetectUnknownLanguage`, `languageFormat`, `formatJson`, `expandNestedJson`, `highlightIntervalMs`, `mermaidIntervalMs`, `mermaidTheme`, `mermaidLook`) — contributed through the additive `AIMarkdownBehaviorsProvider`, read via `useMantineCodeBlockOptions()`.
2. Provides `MantineAIMarkdownTypography` (uses Mantine's `<Typography>`).
3. Provides `MantineAIMDefaultExtraStyles` (CSS scoping for em-based Mantine token overrides).
4. Overrides `customComponents.pre` with its `MarkdownCodeBlock`, which renders through `MantineAIMPreCode` (CodeHighlight + Mermaid + JSON pretty-print) and identifies unlabelled blocks with `@ai-markdown/code-language-detector` when `autoDetectUnknownLanguage` is on.
5. Auto-detects the color scheme from Mantine's provider (`useMantineColorScheme`), resolving `auto` against the system query with `useSyncExternalStore` so the first client frame is already correct.

The default entry loads Mermaid on demand. `@ai-markdown/react-mantine/independent` builds the same wrapper through `createMantineMarkdown.tsx`, but leaves the diagram engine to the caller. Both use public extension points of the React adapter; see [Build a React integration](extending-via-subpackage.md) for the template.

---

## React 19 specifics

- `useId()` powers the auto-generated `documentId` — SSR-safe, stable across re-renders, distinct per component instance.
- React 19's Strict Mode double-mount semantics are handled by the microtask-deferred cleanup in `documentRegistry` (releaseSymbol → microtask → identity check → maybe delete).
- React 19 is the declared peer requirement. The implementation also uses `useSyncExternalStore` for registry/controller subscriptions; the presence of an older Hook is not evidence of support for an older React major.

---

## Why a vendored `react-markdown`?

The library imports `react-markdown` as an internal module, split along the engine boundary: the pure pipeline half (processor, transform, the parse/transform stages) lives in `packages/engine/src/components/markdown/`, and the React half (`renderHastSubtree`, the `<Markdown>` component) stays in `packages/react/src/components/markdown/`. This is a vendored fork: source is bundled and adapted for the library’s needs, with the repository’s attribution retained:

- Block-level memoization needs control over the conversion stage (`toJsxRuntime`) that the upstream component encapsulates.
- The pipeline is exposed as **three independent stages** (parse, plan, render) so block memoization can intercept between stages.
- Cross-chunk placeholder elements need custom handlers in the mdast → hast conversion that aren't available on the upstream component.

The fork is intentional and the surface area is small. Consumers don't need to install `react-markdown` themselves — the library's wrapper is the only required dependency.

---

## Interactive architecture snapshots

These two diagrams were generated with [Birdview](https://github.com/Qiuner/birdview) 0.2.1 on September 21, 2026, from an agent-authored map checked against source revision `b3473a473236ac643e26656897e0a12e5badb6e6`. They record the modules at that revision and are not a live dependency analysis.

- [Product runtime architecture](../../public/architecture/birdview/runtime.html): the seven product modules and their runtime dependencies.
- [Development and delivery](../../public/architecture/birdview/development.html): examples, documentation, benchmarks, corpus and release tooling, with product packages shown as a single reference node.

Both viewers support Chinese and English and work offline. Use their language selector to switch the diagram content. The [source data and provenance](../../public/architecture/birdview/README.md) are retained alongside the HTML; viewing or building this documentation does not require Birdview. The source code and maintained explanation below take precedence if a snapshot becomes stale.

## Module layout

### `packages/engine/src`

| File                                                                                                                  | Purpose                                                                                          |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `index.ts`                                                                                                            | explicit public algorithm exports for core and adapters                                          |
| `plugins/catalog.ts`                                                                                                  | the five sealed engine plugins + defaultEnginePlugins                                            |
| `plugins/defs.ts`                                                                                                     | AIMarkdownEnginePlugin type + seal brand                                                         |
| `preprocessors/index.ts`                                                                                              | preprocessing pipeline orchestrator                                                              |
| `preprocessors/defs.ts`                                                                                               | AIMDContentPreprocessor type                                                                     |
| `preprocessors/latex.ts`                                                                                              | built-in LaTeX normalizer                                                                        |
| `preprocessors/remend.ts`                                                                                             | remend streaming-repair preprocessor                                                             |
| `fixtures/`                                                                                                           | shared streaming payload fixtures (tests + stories)                                              |
| `experiments/prefixFreeze/`                                                                                           | freeze-boundary measurement study                                                                |
| `components/incrementalParse/`                                                                                        | splice engine + arbiter harness + fuzz batteries                                                 |
| `components/incrementalParse/computeFreezeBoundary.ts`                                                                | resume orchestration and boundary selection                                                      |
| `components/incrementalParse/freezeScanState.ts`, `freezeLineSyntax.ts`, `freezeLineTransition.ts`                    | Line scanning for the freeze boundary                                                            |
| `components/incrementalParse/spliceParse.ts`                                                                          | splice orchestration and fallback order                                                          |
| `components/incrementalParse/prefixInjection.ts`, `spliceCoordinates.ts`, `spliceHtmlGuards.ts`, `prefixAlignment.ts` | Definitions carried into the tail, position mapping and splice guards                            |
| `components/markdown/`                                                                                                | pure pipeline half of the vendored react-markdown (processor, transform, parse/transform stages) |
| `components/smoothStream/controller.ts`                                                                               | framework-agnostic pacing controller                                                             |
| `components/pluginChain.ts`                                                                                           | remark/rehype chain assembly                                                                     |
| `components/collectDefLabels.ts`                                                                                      | def-label scanner                                                                                |
| `components/extractDefBodiesFromHast.ts`, `extractContributions.ts`                                                   | What a chunk contributes to its document                                                         |
| `components/documentRegistry.ts`                                                                                      | cross-chunk shared state (pure data structure)                                                   |
| `components/sanitizeSchema.ts`                                                                                        | library default schema                                                                           |
| `components/extendSanitizeSchema.ts`                                                                                  | public schema-extension helper                                                                   |
| `components/crossChunkUrlSanitize.ts`                                                                                 | cross-chunk URL filter                                                                           |
| `components/customMdastHandlers.ts`                                                                                   | mdast → hast handlers (phantom defs, footnote sup, …)                                            |
| `components/rehypeRebaseHashLinks.ts`, `rehypeFooterAdorn.ts`                                                         | In-page links and the footnote area                                                              |
| `components/remarkInjectPhantomDefs.ts`                                                                               | Adds definitions known from other chunks                                                         |
| `components/hastPredicates.ts`                                                                                        | shared hast detection helpers                                                                    |
| `components/normalizeId.ts`, `shortenDocumentId.ts`, `devStageTimings.ts`                                             | IDs and stage timing in development builds                                                       |

### `packages/core/src`

| File                              | Purpose                                                              |
| --------------------------------- | -------------------------------------------------------------------- |
| `index.ts`                        | explicit public orchestration exports                                |
| `coordinationPreparation.ts`      | phantom targets and shared policy decisions                          |
| `pipelineSession.ts`              | one consumer’s parse session                                         |
| `blockPlan.ts`, `blockPlanner.ts` | neutral plan and retained-plan reuse                                 |
| `contribution.ts`                 | committed publication                                                |
| `aggregateFootnotes.ts`           | aggregate footer HAST                                                |
| `blockReuse.ts`                   | which blocks to reuse between frames                                 |
| `documentRendering.ts`            | footnote marks and final reference decisions                         |
| `cloneHastForRender.ts`           | render-owned structural clone                                        |
| `smoothCoordinator.ts`            | document reveal queue                                                |
| `cursorAnchor.ts`                 | where the streaming cursor goes                                      |
| `mathPreview.ts`                  | preview of a formula that is still open                              |
| `tailSignal.ts`                   | source-tail classification                                           |
| `components/`                     | framework-neutral parts of the rich components (`/components` entry) |

### `packages/vue/src`

| File                    | Purpose                                         |
| ----------------------- | ----------------------------------------------- |
| `index.ts`              | components, composables and shared helpers      |
| `AIMarkdown.ts`         | props and Vue lifecycle                         |
| `useMarkdownChunk.ts`   | per-chunk parsing and registry contributions    |
| `documents.ts`          | provider and document scopes                    |
| `useMarkdownBlocks.ts`  | block planning and reuse                        |
| `MarkdownBlock.ts`      | converts one block                              |
| `MarkdownReference.ts`  | follows one registry label                      |
| `render.ts`             | HAST to VNodes, components and slots            |
| `markdownComponents.ts` | default elements and document placeholders      |
| `smooth.ts`             | smooth component and composables                |
| `context.ts`            | document, metadata, state, theme and behaviors  |
| `define.ts`             | configuration factories                         |
| `plugins/`              | plugin catalog entry                            |
| `typography.ts`         | DefaultTypography shell                         |
| `cursor.ts`             | DOM cursor and observer lifecycle               |
| `rich/`                 | optional rich components (`components` entries) |
| `types.ts`              | public props and element context                |

### `packages/react/src`

| File                                    | Purpose                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `index.tsx`                             | `<AIMarkdown>` + public API re-exports                                      |
| `defs.ts`                               | prop payload types, variant/scheme types                                    |
| `resolveFlatProps.ts`                   | single-point flat-prop resolution vs shipped defaults                       |
| `context.tsx`                           | five contexts + narrow hooks + additive Providers                           |
| `define.ts`                             | defineTheme / defineBehaviors / definePipeline factories                    |
| `plugins/index.ts`                      | /plugins subpath (re-exports the engine catalog)                            |
| `hooks/useStableRecord.ts`              | stability firewall (table-driven, policy per prop)                          |
| `hooks/useStableValue.ts`               | deep-equal reference stabilizer                                             |
| `hooks/useReferenceFlipWarning.ts`      | dev-only identity-flip detector                                             |
| `components/MarkdownContent.tsx`        | the actual markdown renderer                                                |
| `components/markdown/`                  | React half of the vendored react-markdown (renderHastSubtree, `<Markdown>`) |
| `components/typography/`                | DefaultTypography shell                                                     |
| `components/blockMemo.ts`               | block-level memoization                                                     |
| `components/AIMarkdownDocuments.tsx`    | cross-chunk wrapper (React shell over the registry)                         |
| `components/crossChunkPlaceholders.tsx` | placeholder element renderers                                               |
| `components/streamingCursor/`           | streaming cursor feature                                                    |
| `components/smoothStream/`              | useSmoothStream / useDocumentSmoothStream / coordinator                     |
| `rich/`                                 | optional rich components (`components` entries)                             |
| `typings/`                              | ambient type shims                                                          |

### `packages/react-mantine/src`

| File                                          | Purpose                                                |
| --------------------------------------------- | ------------------------------------------------------ |
| `index.tsx`                                   | barrel                                                 |
| `defs.tsx`                                    | codeBlock group type + shipped defaults, metadata type |
| `define.ts`                                   | defineMantineBehaviors (widened factory)               |
| `createMantineMarkdown.tsx`                   | wrapper factory (firewall + behaviors Provider)        |
| `MantineAIMarkdown.tsx`                       | default component, with the Mermaid loader             |
| `independent.tsx`                             | `/independent` entry; the caller chooses the engine    |
| `components.tsx`                              | `/components` entry                                    |
| `rich/`                                       | code block and image components and their factories    |
| `components/typography/MantineTypography.tsx` | Typography on top of Mantine                           |
| `components/extra-styles/DefaultExtraStyles/` | Style scope for em-based tokens                        |
| `components/customized/PreCode.tsx`           | CodeHighlight + JSON                                   |
| `components/customized/MermaidCode/`          | diagram view and controls                              |
| `hooks/useMantineCodeBlockOptions.ts`         | Reads the code block options and fills in defaults     |
| `hooks/useMantineAIMarkdownMetadata.ts`       | Typed access to metadata                               |

The packages above share a release version with `packages/styles`. Applications import stylesheets directly from this CSS-only package. The React adapter exposes `@ai-markdown/react/plugins` as an export subpath.

The following packages have independent versions.

- `packages/rehype-katex` renders math in the engine's rehype pipeline using the application's KaTeX installation.
- `packages/remark-mark-highlight` adds `==mark==` syntax to the engine's remark pipeline.
- `packages/code-language-detector` provides dependency-free language detection and highlighter name mapping for the shared code components in core, React, Vue and Mantine.

Storybook apps live in `apps/storybook-{hub,react,vue}`, with shared helpers in `tooling/storybook-kit`. Those workspaces, the corpus, benchmarks and archived prototypes are private. See [development commands](development-commands.md) for package-filtered builds and tests.

## Package boundary and verification ownership

Engine and core expose documented public adapter contracts that follow semantic versioning from 3.0.0. Core pins the engine to its exact release-train version. A React design-system wrapper should import the React adapter's stable props, hooks and helper re-exports. A non-React adapter that imports engine primitives owns the assembly and validation of its pipeline.

The principal verification layers answer different questions:

| Layer                              | Question                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| React byte-equivalence tests       | Does memoized standalone rendering match the non-memoized path?                       |
| Engine splice equivalence          | Do incremental mdast/hast, including positions, match a fresh full parse?             |
| Boundary direction and conformance | Can an accepted prefix change under a later hazard?                                   |
| Sensitivity / anti-vacuity checks  | Would a planted error be caught, and did the optimization actually run?               |
| Browser stories                    | Do contexts, cursor placement, queues and DOM output work through real React commits? |
| Browser benchmarks                 | What cost and responsiveness does a particular workload exhibit?                      |

A performance measurement is not an equivalence proof, and a green equivalence test is not a bound on latency. Current release verification is described in [soak coverage](soak-coverage.md); historical experiments retain the evidence and limitations of their original measurements.

## Where to investigate a defect

Find the first stage whose output is wrong. Everything after it only repeats the mistake.

| Symptom                                                 | Compare or inspect                                                      | Start with these tests                                                                                 |
| ------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A character is missing or changed                       | Preprocessed text with the source                                       | `packages/engine/src/preprocessors/*.test.ts`                                                          |
| An element has the wrong structure while streaming      | Incremental with full parse output, before any framework conversion     | `packages/engine/src/components/incrementalParse/spliceEquivalence.test.ts`                            |
| A block stays old after a policy or definition change   | Block context keys, synchronous invalidation, contribution fingerprints | `packages/core/src/blockReuse.test.ts`, `packages/core/src/contribution.test.ts`                       |
| A reference or footnote in another chunk is wrong       | Registry labels, chunk order and pairing of registration with release   | `packages/engine/src/components/documentRegistry.test.ts`, the adapters' `documents*.dom.test.*` files |
| Trees are correct, but the page is not                  | The custom component and the contexts or slots it reads                 | `packages/react/src/components/updateScope.dom.test.tsx`, `packages/vue/src/updateScope.dom.test.ts`   |
| The output is correct, but too much of the page updates | Which blocks were drawn again without a change                          | The same `updateScope` tests                                                                           |

[Core testing](core-testing.md#locate-a-failure) walks through one failing sequence. For the checks to run after a fix, see [development commands](development-commands.md#start-from-your-change).

Keep the original accumulated frame sequence when reporting a stream defect. Two streams with the same final text can take different intermediate boundaries; a final document alone may not reproduce a seam error. Include plugin selection, schema, preprocessors, `documentId`, chunk order, and whether the behavior survives `incrementalParse={false}`. Do not disable `blockMemo` when testing whether coordinated output is equivalent: that changes the coordination path itself.
