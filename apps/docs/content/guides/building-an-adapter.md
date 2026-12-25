# Build a framework adapter

Use this guide to render AI Markdown in a framework other than React or Vue. Core and engine provide parsing and document coordination. Your adapter owns host rendering, lifecycle, subscriptions and DOM measurement. If you are wrapping the React package for a design system, use [Build a React integration](extending-via-subpackage.md) instead.

Build it in three stages, and stop at the first one that covers your needs:

1. [Parse and convert one message](#begin-with-a-standalone-parse-session). This is enough for a renderer whose messages do not share references.
2. [Coordinate several chunks](#add-coordination-at-the-host-lifecycle-boundary) when one answer is split into parts that share links and footnotes.
3. [Match server and hydration output](#match-the-server-and-hydration-renders) if the framework renders on the server.

Core has no styles. To reuse the default typography and the rich-component look, import the stylesheets of [`@ai-markdown/styles`](../../../../packages/styles/README.md).

## Begin with a standalone parse session

Install matching train versions of `@ai-markdown/core` and `@ai-markdown/engine`. This example also uses `unist-util-visit` to apply final URL policy to a render-owned tree.

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex unist-util-visit
```

Create one host per independent Markdown unit. The following function returns HAST for your framework converter; it does not publish document contributions or create DOM nodes.

```ts
import { cloneHastForRender, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  buildTransform,
  defaultEnginePlugins,
  defaultUrlTransform,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { visit } from 'unist-util-visit';

export function createMarkdownHost(documentId: string, clobberPrefix: string) {
  const session = createPipelineSession();
  const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
  const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, clobberPrefix);
  const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
  const targetPhantoms = { missingFootnotes: new Set<string>(), missingLinks: new Set<string>() };
  const transform = buildTransform({
    urlTransform: defaultUrlTransform,
    allowedElements: undefined,
    disallowedElements: undefined,
    allowElement: undefined,
    skipHtml: true,
    unwrapDisallowed: undefined,
  });

  return {
    render(source: string, incrementalParse = false) {
      const trees = session.parse({
        content: preprocessAIMDContent(source),
        targetPhantoms,
        remarkPlugins,
        rehypePlugins,
        remarkRehypeOptions,
        preserveForBodyHarvest: false,
        documentId,
        provenance: 'standalone-example',
        incrementalParse,
        defListEnabled: true,
      });
      const tree = cloneHastForRender(trees.hast);
      visit(tree, transform);
      return tree;
    },
    reset() {
      session.reset();
    },
  };
}
```

Supply a stable, unique, attribute-safe clobber prefix for the document, such as `answer-1-`. Use the same identity on the server and hydration render. The constant provenance above is only for this standalone path: a coordinated adapter needs a per-instance credential shared by its verifier and coordinated handlers.

This host defaults to full parsing, suitable for server output. A client can retain the host and pass `true` for subsequent incremental frames. It uses stateless preprocessing, so custom full-string transforms and preprocessing costs still need profiling. Reset retained state when replacing the host's parse policy; keep plugin arrays and schema identity stable while the policy is unchanged.

To check this stage, render `Hello`, then `Hello **world**` with `incrementalParse` set to `true`, then a different message. Each tree must match the one a new host produces for the same text.

## Convert borrowed trees safely

Pipeline trees belong to the session. Clone before render-time mutation, as above. The structural clone does not recursively copy arbitrary nested plugin data. Your converter must map HAST to the framework's element model, forward allowed attributes deliberately and handle SVG namespaces correctly. Custom components are trusted application code; their output is not automatically sanitized again.

A block planner is optional. React and Vue pass its plan to `reuseBlocks` (not available in 3.13.2 and earlier), which compares reference dependencies, positions and output shape, and returns the previous value of each unchanged block. Stable block keys alone do not establish validity. `reuseBlocks` cannot see your URL policy, plugins or component map: start with a new `createBlockCache()` when they change, or track them per block as Vue does.

## Add coordination at the host lifecycle boundary

| Phase                   | Adapter responsibility                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Prepare a frame         | Derive phantom targets and coordination policy; parse and plan without publishing                                  |
| Commit/mount            | Register the current chunk with its current document registry, subscribe, and publish only committed contributions |
| Read references         | Use the shared resolver so late destinations receive sanitization, rebasing and final per-attribute URL policy     |
| Render footnotes        | Let the last eligible chunk render the aggregate tree; do not mutate registry-owned bodies                         |
| Switch document/unmount | Unsubscribe and pair every registration with release; release smooth coordinator membership too                    |

To place an unindexed chunk in page order, pass a getter for its current root node as the final argument to `registerChunk` or `allocateSymbol`. A DOM node implements the engine’s exported `ChunkAnchor` interface. Without a usable anchor the registry falls back to registration order.

Read [Core and engine contracts](api/core-engine-contracts.md) before implementing this phase. It explains who owns each object and when it may be released.

### Try the lifecycle without a framework

The following module runs one coordinated chunk without any host framework. Save it as `mount-chunk.ts`. It parses and publishes in the same call for brevity; in your adapter, parse while preparing the frame and publish only after the host commits it.

```ts
import {
  buildContributionChain,
  createContributionSession,
  createPipelineSession,
  deriveCoordinationPolicy,
  derivePhantomTargets,
} from '@ai-markdown/core';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  createDefLabelScanner,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
  type RegistryController,
} from '@ai-markdown/engine';

interface ChunkIdentity {
  chunkId: string;
  documentId: string;
  clobberPrefix: string;
}

function createCredential() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function mountChunk(
  registry: RegistryController,
  { chunkId, documentId, clobberPrefix }: ChunkIdentity,
  initialSource: string
) {
  const provenance = createCredential();
  const session = createPipelineSession();
  const publisher = createContributionSession();
  const scanner = createDefLabelScanner({ math: true, definitionList: true });
  const { handlers, preserveForBodyHarvest } = deriveCoordinationPolicy({
    coordinated: true,
    registered: true,
    preserveOrphanReferences: true,
  });
  const policy = {
    remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, clobberPrefix, { provenance }),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
    handlers,
    preserveForBodyHarvest,
    documentId,
    provenance,
  };

  let content = preprocessAIMDContent(initialSource);
  let ownLabels = scanner.scan(content);
  const sym = registry.registerChunk(chunkId, ownLabels.footnoteLabels, ownLabels.linkLabels);

  function commit() {
    const targetPhantoms = derivePhantomTargets({ content, ownLabels, labels: registry.labelSet });
    const pipeline = session.parse({
      ...policy,
      content,
      targetPhantoms,
      incrementalParse: true,
      defListEnabled: true,
      gfmTaskListItems: true,
      mathFlow: true,
    });
    publisher.commit({
      pipeline,
      ownLabels,
      registry,
      targetPhantoms,
      sym,
      clobberPrefix,
      chain: buildContributionChain({ ...policy, clobberPrefix }),
    });
    return pipeline.hast;
  }

  return {
    commit,
    update(source: string) {
      content = preprocessAIMDContent(source);
      ownLabels = scanner.scan(content);
      registry.contributeLabels(sym, ownLabels.footnoteLabels, ownLabels.linkLabels);
      return commit();
    },
    unmount() {
      registry.releaseSymbol(chunkId);
    },
  };
}
```

Drive two chunks through mount, append, replacement and unmount:

```ts
import { createRegistry } from '@ai-markdown/engine';
import { mountChunk } from './mount-chunk';

const registry = createRegistry();
const identity = { documentId: 'answer-1', clobberPrefix: 'answer-1-' };

const answer = mountChunk(registry, { ...identity, chunkId: 'answer' }, 'Take [the bus][route].');
answer.commit(); // Plain text: nothing defines `route` yet.

const sources = mountChunk(registry, { ...identity, chunkId: 'sources' }, '[route]: /route-a');
sources.commit();
answer.commit(); // A `cross-chunk-link` placeholder; `route` resolves to /route-a.

answer.update('Take [the bus][route]. It leaves at nine.'); // Append: the placeholder stays.
sources.update('[route]: /route-b'); // Replace: `route` resolves to /route-b.

sources.unmount();
await Promise.resolve(); // Release finishes in a microtask.
registry.resolveLinkDef('route'); // null
answer.commit(); // Plain text again.

const next = mountChunk(registry, { ...identity, chunkId: 'sources' }, 'No sources this time.');
next.commit();
registry.resolveLinkDef('route'); // Still null: the old definition did not return.
```

A `cross-chunk-link` in the returned tree is a placeholder. When converting it, call `resolveDocumentReference` so that the final URL passes the consuming chunk's policy. Use `buildFootnoteMark` for `footnote-sup` placeholders, and `buildAggregateTree` for the footnotes under the last chunk.

This driver calls `answer.commit()` by hand after another chunk changes. A real adapter subscribes to the registry and schedules that render itself. If `route` still resolves after `sources` unmounts, look for a registration without a matching release.

If your adapter reveals text gradually, give the chunks of a document one `createSmoothCoordinator()`. Register each chunk when it mounts and release it on unmount, so a removed chunk cannot block those after it.

## Match the server and hydration renders

The first client render must produce the server's output. Until the chunk has mounted:

- parse with `incrementalParse: false` on the server, and use the same document ID, clobber prefix and chunk IDs on both sides;
- do not read the registry, because mounted siblings may already have published definitions that the server did not have;
- when several chunks share a document, pass each tree through [`scopeLocalFootnotes`](../../../../packages/core/README.md#footnotes-before-document-registration), so their local footnote IDs do not collide.

After mounting, register the chunk and let the next render use shared references. Create sessions and registries per request; never share them between users or unrelated documents.

## Verify the adapter, not only the parser

Run each sequence below in the actual host framework. After every step, compare the page with a fresh mount of the same input and full parsing. Use the DOM the user sees; matching trees do not prove that a component was updated.

| Sequence                                             | What must hold                                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Mount, append in small pieces, finish                | Every intermediate frame matches; a failed incremental parse still shows the full output |
| Replace the text with an unrelated answer            | Nothing from the previous answer remains                                                 |
| Change plugins, sanitization or the URL callback     | Blocks whose source did not change also follow the new policy                            |
| Add, change and remove a definition in another chunk | Links and footnote numbers follow; the reference becomes text again after removal        |
| Switch `documentId`, or unmount and mount again      | The old document gets no more updates, and its definitions do not come back              |
| Render on the server, then hydrate                   | No mismatch warning; shared references appear after mounting                             |

Add browser tests for cursor geometry and focus. Test the packed package outside the monorepo as well, including its public imports, types and styles.

The repository's own checks answer different questions. [Core tests](core-testing.md) cover shared state and cleanup, and [soak coverage](soak-coverage.md) lists the randomized comparisons. Neither proves that your converter, subscriptions or hydration are correct. The React and Vue adapters are useful working examples; [Architecture](architecture.md) maps their source files.
