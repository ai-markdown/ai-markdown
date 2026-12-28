/**
 * WHOLE SESSIONS — the `core` soak leg.
 *
 * The engine's legs check each incremental part on its own. An adapter runs
 * them as one chain: text preprocessing, label scan, registration, phantom
 * targets, parse session, math preview, block planner, block reuse and
 * publication, for every chunk of a document, with each publication waking
 * the others. Each link keeps state and hands objects to the next, so a
 * frame can be wrong although every link is right by itself.
 *
 * After every step of a random session this leg rebuilds the page from
 * nothing and compares every link's output with it. The rebuild shares no
 * state with the session and does not use the pipeline session at all:
 * trees come from the engine's plain parse, and the registries are filled
 * from the chunks' final text. (The session's own non-incremental mode is no
 * reference: both modes recover from a swallowed suffix through the same
 * code.)
 *
 * It also counts blocks drawn again for the same result. Such a frame looks
 * right, so nothing else would notice that reuse stopped working.
 *
 * Scale with FUZZ_RUNS / FUZZ_SEED. Copy a shrunk counterexample into the
 * test file of the link it broke as a fixed regression.
 */
import { isDeepStrictEqual } from 'node:util';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import fc from 'fast-check';
import { soakParams, soakTimeout } from '../../engine/src/components/incrementalParse/soakTelemetry';
import type { Element, Root as HastRoot, RootContent } from 'hast';
import type { Nodes as MdastNodes, Root as MdastRoot } from 'mdast';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  buildCrossChunkHandlers,
  buildPhantomSuffix,
  collectDefLabels,
  createDefLabelScanner,
  createIncrementalLatexPreprocessor,
  createRegistry,
  definitionList,
  highlight,
  normalizeForMatch,
  pangu,
  parseStage,
  phantomSuffixCloser,
  preprocessAIMDFrame,
  removeComments,
  renderMathPreview,
  sanitizeSchema,
  smartypants,
  transformStage,
  type ChunkAnchor,
  type DefLabels,
  type MathPreviewTail,
  type RegistryController,
} from '@ai-markdown/engine';
import { soakBeat } from '../../engine/src/components/incrementalParse/soakHeartbeat';
import {
  sessionArb,
  sessionStates,
  STEP_KINDS,
  type SessionChunk,
  type StepKind,
} from '../../../tests/sessions/sessions';
import {
  buildAggregateTree,
  buildBlocks,
  buildContributionChain,
  createBlockCache,
  createBlockPlanner,
  createContributionSession,
  createMathPreviewSession,
  createPipelineSession,
  deriveCoordinationPolicy,
  derivePhantomTargets,
  displayPlan,
  hastShape,
  reuseBlocks,
  type BlockDocument,
  type BuildBlocksResult,
  type CoordinationPolicy,
  type PhantomTargets,
  type PipelineFrameOptions,
  type PipelineTrees,
  type RenderedBlock,
} from './index';

// Every planner lookup reserializes and throws if a carried block changed in place.
(globalThis as { __AIM_VERIFY_BLOCK_SHAPES__?: boolean }).__AIM_VERIFY_BLOCK_SHAPES__ = true;

const RUNS = Number(process.env.FUZZ_RUNS ?? 40);
const SEED = Number(process.env.FUZZ_SEED ?? 20261223);
const TIMEOUT_MS = soakTimeout(Math.max(300_000, RUNS * 10_000));

const ENGINE_PLUGINS = { highlight, definitionList, removeComments, smartypants, pangu };
const PROVENANCE = 'sessions';
const NO_LABELS: DefLabels = { footnoteLabels: new Set(), linkLabels: new Set() };
/** Labels whose subscribers are watched: all a generated text can define. */
const LABELS = ['A', 'B', 'SPEC', 'Z'];

/** A drawn block: its output as text and what its marks resolved to, by
 *  label. One object per draw. */
interface Drawn {
  text: string;
  resolved: ReadonlyArray<readonly [label: string, value: string]>;
}

const prefixOf = (documentId: string) => `${documentId}-`;
const ordered = (labels: ReadonlySet<string>) => [...labels].sort();

/** What a chunk's parse and policy are built from. Rebuilt when a setting
 *  changes and kept otherwise, as the adapters memoize it. */
function chainOf(chunk: SessionChunk) {
  const enginePlugins = chunk.plugins.map((name) => ENGINE_PLUGINS[name]);
  const defListEnabled = chunk.plugins.includes('definitionList');
  return {
    enginePlugins,
    defListEnabled,
    remarkPlugins: buildCoreRemarkPlugins(enginePlugins, chunk.math),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, prefixOf(chunk.documentId), {
      provenance: PROVENANCE,
      math: chunk.math,
    }),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(defListEnabled),
  };
}
const chainKey = (chunk: SessionChunk) => `${chunk.math} ${chunk.plugins.join()} ${chunk.documentId}`;

/** Draw a block the way a renderer does: its nodes, plus what its
 *  references resolve to in the document at that moment. */
const drawer =
  (document: BlockDocument | null) =>
  (node: RootContent): Drawn => {
    const resolved: Array<[string, string]> = [];
    const visit = (el: RootContent) => {
      if (el.type !== 'element') return;
      const { label } = el.properties;
      if (document && typeof label === 'string') {
        if (el.tagName === 'footnote-sup')
          resolved.push([normalizeForMatch(label), String(document.registry.globalNumber(label))]);
        if (el.tagName === 'cross-chunk-link' || el.tagName === 'cross-chunk-image') {
          const def = document.registry.resolveLinkDef(label);
          resolved.push([normalizeForMatch(label), JSON.stringify(def && [def.url, def.title])]);
        }
      }
      el.children.forEach(visit);
    };
    visit(node);
    return { text: hastShape(node), resolved };
  };

// ── the session ─────────────────────────────────────────────────────────

/** What the sessions reached. */
interface Reached {
  states: number;
  /** Frames of one chunk; the rest count within them. */
  frames: number;
  /** Frames of new text whose parse kept the first block's tree. */
  carried: number;
  blocks: number;
  reused: number;
  /** Blocks drawn again under the same key with the same output. */
  wasted: number;
  /** The same in standalone documents, where references are keyed apart. */
  alone: { blocks: number; wasted: number };
  /** Frames after a change of text that still reused a block. */
  reusedAfter: Partial<Record<StepKind, number>>;
  /** Frames whose text did not extend the one before, blocks reused. */
  rewinds: number;
  /** Frames with labels only another chunk defines, and with fewer of them. */
  phantoms: number;
  withdrawn: number;
  /** Suffixes swallowed by an open construct, whatever the closer did. */
  swallowed: number;
  previews: number;
  /** Frames that drew the open formula. */
  formulas: Record<MathPreviewTail['kind'], number>;
  /** The same where the open formula changed how earlier dollars pair. */
  corrected: number;
  /** States where only the session or only a fresh start sees an open formula. */
  tails: number;
  /** Sessions with a formula in clean text that stays source text. */
  refused: number;
  /** Frames caused by another chunk's publication alone. */
  woken: number;
  emptied: number;
}

/** Documents by id, dropped when their last chunk leaves. */
class Page {
  readonly registries = new Map<string, RegistryController>();
  /** Selector results as a component that only listens to its label sees them. */
  readonly watched = new Map<RegistryController, Map<string, string>>();
  order: readonly string[] = [];

  acquire(documentId: string): RegistryController {
    let registry = this.registries.get(documentId);
    if (!registry) {
      registry = createRegistry(() => {
        if (this.registries.get(documentId) === registry) this.registries.delete(documentId);
      });
      this.registries.set(documentId, registry);
      const live = registry;
      const seen = new Map<string, string>();
      for (const kind of ['footnote', 'link'] as const)
        for (const label of LABELS) {
          const read = () => seen.set(`${kind} ${label}`, selectors(live, kind, label));
          read();
          live.subscribeLabel(kind, label, read);
        }
      this.watched.set(live, seen);
    }
    return registry;
  }

  /** Where a chunk sits in the page, as its element would say. */
  anchor(key: string): ChunkAnchor & { key: string } {
    const isConnected = this.order.includes(key);
    return {
      key,
      isConnected,
      compareDocumentPosition: (other) =>
        this.order.indexOf((other as unknown as { key: string }).key) > this.order.indexOf(key) ? 4 : 2,
    };
  }
}

function selectors(registry: RegistryController, kind: 'footnote' | 'link', label: string): string {
  if (kind === 'link')
    return JSON.stringify([registry.canonicalLinkFor(label)?.description, registry.resolveLinkDef(label)]);
  return JSON.stringify([
    registry.canonicalFootnoteFor(label)?.description,
    registry.globalNumber(label),
    registry.getRefsForLabel(label),
    registry.chunkOrder
      .map((sym) => [sym.description, registry.globalOccurrenceForRef(sym, label, 1)])
      .filter(([, occurrence]) => occurrence !== null),
  ]);
}

/** One mounted renderer, link by link. Everything it keeps is what an
 *  adapter keeps. */
class LiveChunk {
  readonly pipeline = createPipelineSession();
  readonly planner = createBlockPlanner();
  readonly publisher = createContributionSession();
  readonly page: Page;
  readonly coordinated: boolean;
  props: SessionChunk;
  dirty = true;
  text = '';
  tail: MathPreviewTail | undefined;
  /** The tail the last animation frame released. */
  ready: MathPreviewTail | undefined;
  /** The open formula a preview of this frame shows: the last frame's. */
  previewed: MathPreviewTail | undefined;
  labels: DefLabels = NO_LABELS;
  registry: RegistryController | null = null;
  sym: symbol | null = null;
  targets: PhantomTargets | undefined;
  trees!: PipelineTrees;
  built!: BuildBlocksResult;
  display!: HastRoot;
  rendered: RenderedBlock<Drawn>[] = [];
  private policy: CoordinationPolicy | undefined;
  private key = '';
  private chain!: ReturnType<typeof chainOf>;
  private latex: ReturnType<typeof createIncrementalLatexPreprocessor> | undefined;
  private scanner!: ReturnType<typeof createDefLabelScanner>;
  private preview!: ReturnType<typeof createMathPreviewSession>;
  private cache = createBlockCache<Drawn>();
  private cacheInputs: readonly unknown[] = [];
  private registered: readonly unknown[] = [];
  private unsubscribe = () => {};

  constructor(page: Page, coordinated: boolean, props: SessionChunk) {
    this.page = page;
    this.coordinated = coordinated;
    this.props = props;
  }

  /** The update phase of one frame, then its commit phase. */
  frame(reached: Reached, why: StepKind | 'publication'): void {
    this.dirty = false;
    const { props } = this;
    if (this.key !== chainKey(props)) {
      this.key = chainKey(props);
      this.chain = chainOf(props);
      this.latex = props.math
        ? createIncrementalLatexPreprocessor({
            enginePlugins: this.chain.enginePlugins,
            // Short texts reach the frozen path only when every call may freeze.
            freezeThreshold: 0,
            backoff: false,
          })
        : undefined;
      this.scanner = createDefLabelScanner({ math: props.math, definitionList: this.chain.defListEnabled });
      this.preview = createMathPreviewSession(sanitizeSchema, prefixOf(props.documentId));
    }
    const { chain } = this;
    const source = preprocessAIMDFrame(props.content, {
      streaming: props.streaming,
      math: props.math,
      latexPreprocessor: this.latex,
    });
    const extended = source.text.startsWith(this.text);
    const [first] = source.text === this.text || !this.trees ? [] : this.trees.mdast.children;
    this.text = source.text;
    this.tail = source.tail;
    this.labels = this.coordinated ? this.scanner.scan(source.text) : NO_LABELS;
    const registry = this.coordinated ? this.page.acquire(props.documentId) : null;
    if (registry !== this.registry) this.sym = null;

    const missing = this.targets ? this.targets.missingFootnotes.size + this.targets.missingLinks.size : 0;
    this.targets = derivePhantomTargets(
      { content: source.text, ownLabels: this.labels, labels: registry && registry.labelSet },
      this.targets
    );
    const supplied = this.targets.missingFootnotes.size + this.targets.missingLinks.size;
    if (supplied > 0) reached.phantoms += 1;
    if (supplied < missing) reached.withdrawn += 1;

    this.policy = deriveCoordinationPolicy(
      {
        coordinated: registry !== null,
        registered: this.sym !== null,
        preserveOrphanReferences: props.preserveOrphanReferences,
      },
      this.policy
    );
    const options: PipelineFrameOptions = {
      content: source.text,
      targetPhantoms: this.targets,
      remarkPlugins: chain.remarkPlugins,
      rehypePlugins: chain.rehypePlugins,
      remarkRehypeOptions: chain.remarkRehypeOptions,
      handlers: this.policy.handlers,
      preserveForBodyHarvest: this.policy.preserveForBodyHarvest,
      documentId: props.documentId,
      provenance: PROVENANCE,
      incrementalParse: props.incrementalParse,
      defListEnabled: chain.defListEnabled,
      gfmTaskListItems: true,
      mathFlow: props.math,
    };
    this.trees = this.pipeline.parse(options);
    if (first && this.trees.mdast.children[0] === first) reached.carried += 1;
    this.display = this.preview.project(options, this.trees, source.tail, this.ready);
    this.previewed = this.ready;
    this.ready = source.tail;
    if (this.display !== this.trees.hast && !isDeepStrictEqual(this.display, this.trees.hast)) reached.previews += 1;
    this.built = this.planner(this.trees.mdast, this.trees.hast, source.text, {
      phantomFootnoteLabels: this.targets.missingFootnotes,
    });

    const inputs = [chain, options.preserveForBodyHarvest, registry, this.sym];
    const kept = inputs.every((value, i) => value === this.cacheInputs[i]);
    if (!kept) this.cache = createBlockCache();
    this.cacheInputs = inputs;
    const document = registry && { registry, sym: this.sym, clobberPrefix: prefixOf(props.documentId) };
    const plan = displayPlan(this.built.plan, this.trees.hast, this.display);
    const { cache, rendered } = reuseBlocks(this.cache, { ...this.built, plan }, document, drawer(document));
    const before = new Map(this.rendered.map((block) => [block.key, block.node]));
    this.cache = cache;
    this.rendered = rendered;

    reached.frames += 1;
    if (why === 'publication') reached.woken += 1;
    const inline = new Set(plan.filter((item) => item.kind === 'inline').map((item) => item.key));
    let reused = 0;
    for (const { key, node } of rendered) {
      if (inline.has(key)) continue;
      reached.blocks += 1;
      if (!registry) reached.alone.blocks += 1;
      const old = before.get(key);
      if (old === node) reused += 1;
      else if (kept && old?.text === node.text && isDeepStrictEqual(old.resolved, node.resolved)) {
        reached.wasted += 1;
        if (!registry) reached.alone.wasted += 1;
      }
    }
    reached.reused += reused;
    if (reused > 0) {
      if (why !== 'publication') reached.reusedAfter[why] = (reached.reusedAfter[why] ?? 0) + 1;
      if (!extended) reached.rewinds += 1;
    }

    this.commit(registry);
    if (!registry) return;
    this.publisher.commit({
      pipeline: this.trees,
      ownLabels: this.labels,
      registry,
      targetPhantoms: this.targets,
      sym: this.sym,
      clobberPrefix: prefixOf(props.documentId),
      chain: buildContributionChain({ ...options, clobberPrefix: prefixOf(props.documentId) }),
    });
  }

  /** Register again when what the document knows about the chunk changed.
   *  The new symbol is only usable from the next frame on. */
  private commit(registry: RegistryController | null): void {
    const inputs = [registry, this.labels, this.props.documentIndex];
    if (inputs.every((value, i) => value === this.registered[i])) return;
    const before = this.sym;
    const version = registry?.version;
    this.release();
    this.registered = inputs;
    this.registry = registry;
    if (!registry) return;
    this.unsubscribe = registry.subscribe(() => {
      this.dirty = true;
    });
    const sym = registry.registerChunk(
      this.props.key,
      this.labels.footnoteLabels,
      this.labels.linkLabels,
      this.props.documentIndex,
      () => this.page.anchor(this.props.key)
    );
    // Both adapters compare versions, so they also see what registering changed.
    if (sym !== before || registry.version !== version) this.dirty = true;
    this.sym = sym;
  }

  release(): void {
    this.unsubscribe();
    this.unsubscribe = () => {};
    this.registry?.releaseSymbol(this.props.key);
    this.registry = null;
    this.sym = null;
    this.registered = [];
  }
}

const settle = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

// ── the reference ───────────────────────────────────────────────────────

/** Whether the parse kept every phantom definition as its own node after
 *  the text, i.e. nothing the text left open swallowed them. */
function landed(mdast: MdastRoot, from: number, count: number): boolean {
  const nodes = mdast.children.filter((node) => (node.position?.start.offset ?? -1) >= from);
  return (
    nodes.length === count &&
    nodes[0]?.position?.start.offset === from &&
    nodes.every((node) => node.type === 'definition' || node.type === 'footnoteDefinition')
  );
}

/** The trees of one chunk from a plain engine parse. */
function parseFresh(
  chunk: SessionChunk,
  chain: ReturnType<typeof chainOf>,
  text: string,
  missing: PhantomTargets,
  coordinated: boolean,
  reached: Reached
): PipelineTrees {
  const all = buildCrossChunkHandlers();
  const handlers = coordinated
    ? all
    : chunk.preserveOrphanReferences
      ? { footnoteDefinition: all.footnoteDefinition }
      : undefined;
  const base = chain.remarkRehypeOptions;
  const parse = (suffix: string): PipelineTrees => {
    const parsed = parseStage({
      children: text + suffix,
      remarkPlugins: chain.remarkPlugins,
      rehypePlugins: chain.rehypePlugins,
      remarkRehypeOptions: handlers
        ? ({
            ...base,
            handlers: { ...base.handlers, ...handlers },
            phantomFootnoteLabels: missing.missingFootnotes,
            phantomLinkLabels: missing.missingLinks,
            preserveOrphan: coordinated || chunk.preserveOrphanReferences,
            documentId: chunk.documentId,
            provenance: PROVENANCE,
          } as typeof base)
        : base,
    });
    return { mdast: parsed.mdast, hast: transformStage(parsed) };
  };
  const definitions = buildPhantomSuffix(missing);
  if (!definitions) return parse('');
  const count = missing.missingFootnotes.size + missing.missingLinks.size;
  const attempt = (closer: string) => {
    const trees = parse(closer + definitions);
    // Two line feeds separate the definitions from what precedes them.
    return landed(trees.mdast, text.length + closer.length + 2, count) ? trees : null;
  };
  const trees = attempt(phantomSuffixCloser(text, chunk.math));
  if (trees) return trees;
  reached.swallowed += 1;
  // Read off the text's own parse what is open: a fence at the top level can
  // still be closed, anything else leaves the references unresolved.
  const plain = parse('');
  const last = plain.mdast.children.at(-1);
  const start = last?.position?.start.offset;
  const fence = last?.type === 'code' && start !== undefined && /^(?:`{3,}|~{3,})/.exec(text.slice(start))?.[0];
  return (fence && attempt((text.endsWith('\n') ? '' : '\n') + fence)) || plain;
}

interface FreshChunk {
  chunk: SessionChunk;
  chain: ReturnType<typeof chainOf>;
  text: string;
  tail: MathPreviewTail | undefined;
  labels: DefLabels;
  missing: PhantomTargets;
  trees: PipelineTrees;
  built: BuildBlocksResult;
  document: BlockDocument | null;
}

/** The page as it would be if it had started with these chunks. The order of
 *  the phantom definitions follows the registry's history and means nothing,
 *  so it is taken from the session; which ones there are is not. */
function rebuild(
  chunks: readonly SessionChunk[],
  coordinated: boolean,
  live: ReadonlyMap<string, LiveChunk>,
  reached: Reached
) {
  const registries = new Map<string, RegistryController>();
  const texts = chunks.map((chunk) => {
    const chain = chainOf(chunk);
    const { text, tail } = preprocessAIMDFrame(chunk.content, {
      streaming: chunk.streaming,
      math: chunk.math,
      latexPreprocessor: chunk.math
        ? createIncrementalLatexPreprocessor({ enginePlugins: chain.enginePlugins, freezeThreshold: Infinity })
        : undefined,
    });
    const labels = coordinated
      ? collectDefLabels(text, { math: chunk.math, definitionList: chain.defListEnabled })
      : NO_LABELS;
    return { chunk, chain, text, tail, labels };
  });
  const fresh = texts.map(({ chunk, chain, text, tail, labels }): FreshChunk => {
    const others = coordinated ? texts.filter((other) => other.chunk.documentId === chunk.documentId) : [];
    const cited = normalizeForMatch(text);
    const targets = live.get(chunk.key)!.targets!;
    const pick = (kind: keyof DefLabels, order: ReadonlySet<string>) => {
      const found = others
        .flatMap((other) => [...other.labels[kind]])
        .filter((label) => !labels[kind].has(label) && cited.includes(label));
      const at = [...order];
      return new Set(found.sort((a, b) => at.indexOf(a) - at.indexOf(b)));
    };
    const missing = {
      missingFootnotes: pick('footnoteLabels', targets.missingFootnotes),
      missingLinks: pick('linkLabels', targets.missingLinks),
    };
    const trees = parseFresh(chunk, chain, text, missing, coordinated, reached);
    let document: BlockDocument | null = null;
    if (coordinated) {
      const { documentId } = chunk;
      const registry = registries.get(documentId) ?? createRegistry();
      registries.set(documentId, registry);
      const sym = registry.registerChunk(
        chunk.key,
        labels.footnoteLabels,
        labels.linkLabels,
        registry.chunkOrder.length
      );
      document = { registry, sym, clobberPrefix: prefixOf(documentId) };
      createContributionSession().commit({
        pipeline: trees,
        ownLabels: labels,
        registry,
        targetPhantoms: missing,
        sym,
        clobberPrefix: prefixOf(documentId),
        chain: [],
      });
    }
    const built = buildBlocks(trees.mdast, trees.hast, text, { phantomFootnoteLabels: missing.missingFootnotes });
    return { chunk, chain, text, tail, labels, missing, trees, built, document };
  });
  return { fresh, registries };
}

/** What a document's references resolve to, read off the chunks' own trees:
 *  the first definition in document order counts, and footnotes are numbered
 *  by their first mark in the text, then by the marks inside the notes. */
function resolution(chunks: readonly FreshChunk[]) {
  const label = (node: { identifier: string }) => normalizeForMatch(node.identifier);
  const links = new Map<string, { key: string; url: string }>();
  const notes = new Map<string, { key: string; marks: string[] }>();
  const marks: string[] = [];
  for (const { chunk, text, trees } of chunks) {
    const visit = (node: MdastNodes, into: string[]) => {
      if ((node.position?.start.offset ?? 0) >= text.length && node.type !== 'root') return;
      let inside = into;
      if (node.type === 'definition') {
        if (!links.has(label(node))) links.set(label(node), { key: chunk.key, url: node.url });
      } else if (node.type === 'footnoteDefinition') {
        inside = [];
        if (!notes.has(label(node))) notes.set(label(node), { key: chunk.key, marks: inside });
      } else if (node.type === 'footnoteReference') into.push(label(node));
      if (!('children' in node)) return;
      // A row's cells past the header's width are not drawn.
      const width = node.type === 'table' ? node.children[0].children.length : Infinity;
      for (const child of node.children)
        if (child.type === 'tableRow') for (const cell of child.children.slice(0, width)) visit(cell, inside);
        else visit(child, inside);
    };
    visit(trees.mdast, marks);
  }
  const numbers = new Map<string, number>();
  const number = (found: readonly string[]) => {
    for (const name of found) if (notes.has(name) && !numbers.has(name)) numbers.set(name, numbers.size + 1);
  };
  number(marks);
  for (const name of numbers.keys()) number(notes.get(name)!.marks);
  return LABELS.map((name) => ({
    name,
    link: links.get(name) ?? null,
    note: notes.has(name) ? { key: notes.get(name)!.key, number: numbers.get(name) ?? null } : null,
  }));
}

/** A plan without the derived views, its lazy shape read. */
const planView = ({ plan, globalCtx, linkDefinitions }: BuildBlocksResult) => ({
  globalCtx,
  linkDefinitions,
  plan: plan.map((item) =>
    item.kind === 'block' ? { ...item, info: { ...item.info, foreignCtx: item.info.foreignCtx } } : item
  ),
});

/** Everything a document's readers can ask its registry. */
const registryView = (registry: RegistryController) => ({
  chunks: registry.chunkOrder.map((sym) => ({ key: sym.description, ...registry.chunkData.get(sym) })),
  footnotes: ordered(registry.labelSet.footnoteLabels),
  links: ordered(registry.labelSet.linkLabels),
  selectors: LABELS.flatMap((label) => [selectors(registry, 'footnote', label), selectors(registry, 'link', label)]),
});

/** Hiding a chunk's own footer gives the container an empty `data` for a
 *  renderer to write to, on the carried tree. It holds nothing. */
function withoutEmptyData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutEmptyData);
  if (!value || typeof value !== 'object' || value instanceof Set || value instanceof Map) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, item]) => key !== 'data' || !isDeepStrictEqual(item, {}))
      .map(([key, item]) => [key, withoutEmptyData(item)])
  );
}

// A different insertion order of HAST properties does not change a node.
// Preserve attribute values, including the order of classes and other arrays.
const attributes = (properties: Element['properties']) =>
  Object.fromEntries(
    Object.keys(properties)
      .sort()
      .map((key) => [key, properties[key]])
  );
const unplaced = (node: RootContent): string =>
  JSON.stringify(node, (key, value: unknown) =>
    key === 'position' ? undefined : key === 'properties' ? attributes(value as Element['properties']) : value
  );
const isFormula = (node: Element): boolean =>
  Array.isArray(node.properties.className) && /^katex(?:-display|-error)?$/.test(String(node.properties.className[0]));

const isFooter = (node: RootContent): boolean => node.type === 'element' && node.properties.dataFootnotes !== undefined;

function withoutFooter<T extends RootContent>(node: T): T {
  if (node.type !== 'element') return node;
  const children = node.children.filter((child) => !isFooter(child)).map(withoutFooter);
  return { ...node, children };
}

/** White space at the end of a block is cut off with an open formula below it,
 * which may leave an image alone in its paragraph. The direction of a quotation
 * mark depends on what follows it. */
const tidy = (text: string): string =>
  text
    .replace(/[ \t\r\n]+/g, ' ')
    .replace(/[\s␊]+(?=<(?:\/(?:p|li|td|dd|h\d|code)>|p ))/g, '')
    // What a stray `</p>` leaves between two blocks shows nothing.
    .replace(/<p \{\}><\/p>/g, '')
    .replace(/(?:<br \{\}><\/br>)+(?=\0\{[^\0]*katex-display)/g, '')
    .replace(/<p \{\}>(<img \{[^}]*\}><\/img>)<\/p>/g, '$1')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

const NOTE_MARK = /<sup \{\}><a [^>]*"dataFootnoteRef"[^>]*>[^<]*<\/a><\/sup>|<footnote-sup [^>]*><\/footnote-sup>/g;

/** A page as its tags, characters and formulas, these between zero bytes, without
 * its footnotes and the white space between blocks. */
const outline = (tree: HastRoot): string => tidy(untidy(tree));

function untidy(tree: HastRoot, fallback?: { formula: Element; literal: string }): string {
  const print = (node: HastRoot | RootContent, inPre: boolean): string => {
    if (fallback && node === fallback.formula) return print({ type: 'text', value: fallback.literal }, inPre);
    if (node.type === 'text') {
      if (inPre) return node.value.replaceAll(' ', '␠').replaceAll('\n', '␊');
      return /^\s*\n\s*$/.test(node.value) ? '' : node.value;
    }
    if (node.type === 'root') return node.children.map((child) => print(child, false)).join('');
    if (node.type !== 'element' || isFooter(node)) return '';
    // The TeX in it may end with a line feed or not.
    if (isFormula(node)) return `\0${unplaced(node).replace(/(?:\\n)+"/g, '"')}\0`;
    const inside = node.children.map((child) => print(child, inPre || node.tagName === 'pre')).join('');
    // A pipe in the TeX adds cells.
    if (node.tagName === 'td' && !inside) return '';
    // A task keeps the name it has without the preview.
    const { ariaLabel, ...properties } = node.properties;
    const shown = node.tagName === 'input' ? properties : { ...properties, ariaLabel };
    return `<${node.tagName} ${JSON.stringify(attributes(shown))}>${inside}</${node.tagName}>`;
  };
  return print(tree, false);
}

/** What the page may show for the formula still open at its end: its source
 * text. Html left open can move the formula, which may then stay as it is. */
function withLiteral(
  { mdast, hast }: PipelineTrees,
  text: string,
  tail: MathPreviewTail,
  display: HastRoot,
  marked?: HastRoot
): string[] {
  let literal: string | undefined;
  const open: string[] = [];
  const visit = (node: MdastNodes) => {
    const formula = node.type === 'math' || (node.type === 'code' && node.lang === 'math');
    // A formula with text below it is complete.
    if (formula && node.position?.start.offset === tail.at && !/[^>\s]/.test(text.slice(node.position.end.offset)))
      literal = node.value || tail.source;
    // Notes are not on the page.
    else if ('children' in node && node.type !== 'footnoteDefinition') node.children.forEach(visit);
    if (node.type === 'html')
      for (const [, slash, name] of node.value.matchAll(/<(\/?)([a-z][\w-]*)/gi))
        if (slash && open.at(-1) === name) open.pop();
        else if (name !== 'br') open.push(name);
  };
  // Without a marker the tail only settles which dollars are prices.
  if (tail.marker) visit(mdast);
  // Substitute before printing. A literal inherits the enclosing pre's
  // whitespace rules even when raw HTML moved the formula into that block.
  function lastFormula(
    node: HastRoot | Element,
    shown?: HastRoot | Element,
    projected?: HastRoot | Element
  ): Element | undefined {
    for (let i = node.children.length - 1; i >= 0; --i) {
      const child = node.children[i];
      if (child.type !== 'element' || isFooter(child)) continue;
      const actual = shown?.children[i];
      const witness = projected?.children[i];
      if (isFormula(child)) {
        // If HTML swallowed the fence, an earlier formula is still on
        // the page. Only substitute where a fresh render shows the marker.
        if (marked && (witness?.type !== 'element' || !isFormula(witness) || !unplaced(witness).includes(tail.marker)))
          continue;
        if (tail.kind === 'fence' && tail.guarded === undefined)
          expect(actual, 'literal of an open math fence').toMatchObject({ type: 'text', value: literal });
        return child;
      }
      const found = lastFormula(
        child,
        actual?.type === 'element' ? actual : undefined,
        witness?.type === 'element' ? witness : undefined
      );
      if (found) return found;
    }
  }
  if (literal === undefined) return [outline(hast)];
  const formula = lastFormula(hast, display, marked);
  if (!formula) return [outline(hast)];
  const protectedPage = tidy(untidy(hast, { formula, literal }));
  return open.length ? [protectedPage, outline(hast)] : [protectedPage];
}

/** Checks what a chunk shows while a formula is open: the page as it would be
 * with the formula closed, or the page without a preview. Returns whether the
 * formula is drawn, or refused though its frame is there. `parse` parses other text of the chunk from scratch. */
function checkPreview(
  chunk: LiveChunk,
  tail: MathPreviewTail,
  parse: (text: string) => PipelineTrees
): 'drawn' | 'refused' | 'waiting' {
  const footnotes = (root: HastRoot) => root.children.filter(isFooter).map(unplaced);
  expect(footnotes(chunk.display), 'footnotes below a preview').toEqual(footnotes(chunk.trees.hast));
  // Corrected dollars may take a footnote reference out of a formula. The page
  // has no note for it, so it stays source text.
  const read = (page: string) =>
    tail.guarded === undefined ? page : page.replace(NOTE_MARK, '[^]').replace(/\[\^[^\]\s\0]+\]/g, '[^]');
  if (tail.guarded !== undefined)
    expect(outline(chunk.display).match(NOTE_MARK), 'references beside a preview').toEqual(
      outline(chunk.trees.hast).match(NOTE_MARK)
    );
  // Html left open moves the space or the break in front of a formula, too.
  const loose = /<[a-z/!]/i.test(chunk.text);
  const plain = (page: string) => (loose ? page.replace(/[ \\]+(?=\0)/g, '') : page);
  const shown = plain(read(outline(chunk.display)));
  const { tex, kind } = chunk.previewed ?? tail;
  const formula = chunk.previewed && renderMathPreview(tex, kind !== 'inline')?.children[0];
  let closed: string | undefined;
  // It draws the formula as last read, if that is still the one at the end.
  const { projection, source } = chunk.previewed ?? {};
  let projected: HastRoot | undefined;
  const project = () => (projected ??= parse(tail.projection).hast);
  if (formula && tail.marker && projection === tail.projection && tail.source.startsWith(source!)) {
    // The projection is the text with the formula closed, a marker as its TeX.
    const parts = read(outline(project())).split('\0');
    const at = parts.findIndex((part, i) => i % 2 === 1 && part.includes(tail.marker));
    closed = at === -1 ? undefined : plain(tidy(parts.with(at, unplaced(formula)).join('\0')));
    if (shown === closed) return 'drawn';
  }
  const marked = loose && tail.kind === 'fence' && tail.marker && tail.guarded === undefined ? project() : undefined;
  const undrawn = withLiteral(chunk.trees, chunk.text, tail, chunk.display, marked);
  if (tail.guarded !== undefined) undrawn.push(...withLiteral(parse(tail.guarded), tail.guarded, tail, chunk.display));
  if (undrawn.map((page) => plain(read(page))).includes(shown)) return closed === undefined ? 'waiting' : 'refused';
  const want = closed ?? read(undrawn.at(-1)!);
  const at = [...shown].findIndex((char, i) => char !== want[i]);
  const near = (text: string) => JSON.stringify(text.slice(Math.max(0, at - 60), at + 300));
  throw new Error(`preview of ${JSON.stringify(tex)} shows\n${near(shown)} for\n${near(want)}`);
}

/** Where two JSON-like values part, for the failure message. */
function difference(a: unknown, b: unknown, path = ''): string {
  if (isDeepStrictEqual(a, b)) return '';
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (a instanceof Set || a instanceof Map || b instanceof Set || b instanceof Map)
      return `${path}: ${JSON.stringify([...(a as Set<unknown>)])} != ${JSON.stringify([...(b as Set<unknown>)])}`;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = difference(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        `${path}.${key}`
      );
      if (found) return found;
    }
  }
  return `${path}: ${JSON.stringify(a)?.slice(0, 300)} != ${JSON.stringify(b)?.slice(0, 300)}`;
}

function compare(
  why: StepKind,
  page: Page,
  live: ReadonlyMap<string, LiveChunk>,
  chunks: readonly SessionChunk[],
  coordinated: boolean,
  reached: Reached
): void {
  const { fresh, registries } = rebuild(chunks, coordinated, live, reached);
  const same = (what: string, got: unknown, want: unknown, where = '') => {
    if (isDeepStrictEqual(got, want)) return;
    const [a, b] = [withoutEmptyData(got), withoutEmptyData(want)];
    if (isDeepStrictEqual(a, b)) return;
    expect.fail(`${what} differs after ${why} ${where}\n${difference(a, b)}\n${JSON.stringify(chunks)}`);
  };
  for (const { chunk, chain, text, tail: open, labels, missing, trees, built, document } of fresh) {
    const now = live.get(chunk.key)!;
    const where = `in ${chunk.key}`;
    same('preprocessed text', now.text, text, where);
    // Frozen lines are not read again for a formula that reaches over them, so
    // a preview may start or not. What it shows is checked below.
    const { tail } = now;
    if (tail && open) same('math tail', tail, open, where);
    else if (tail || open) reached.tails += 1;
    for (const kind of ['footnoteLabels', 'linkLabels'] as const)
      same(kind, ordered(now.labels[kind]), ordered(labels[kind]), where);
    for (const kind of ['missingFootnotes', 'missingLinks'] as const)
      same(kind, ordered(now.targets![kind]), ordered(missing[kind]), where);
    same('mdast', now.trees.mdast, trees.mdast, where);
    same('hast', now.trees.hast, trees.hast, where);
    same('plan', planView(now.built), planView(built), where);
    if (!tail && now.display !== now.trees.hast) expect.fail(`preview without an open formula after ${why} ${where}`);
    if (tail) {
      const parse = (content: string) => parseFresh(chunk, chain, content, missing, coordinated, reached);
      let drawn: ReturnType<typeof checkPreview>;
      try {
        drawn = checkPreview(now, tail, parse);
      } catch (error) {
        expect.fail(`${(error as Error).message}\nafter ${why} ${where}\n${JSON.stringify(chunks)}`);
      }
      const line = text.slice(text.lastIndexOf('\n', tail.at - 1) + 1, tail.at);
      if (drawn === 'drawn') {
        if (tail.guarded === undefined) reached.formulas[tail.kind] += 1;
        else reached.corrected += 1;
      } else if (drawn === 'refused' && tail.guarded === undefined && !/^(?: {4}| {0,3}\t)/.test(line)) {
        // Html left open may move a formula anywhere.
        if (!/<[a-z/!]/i.test(text)) reached.refused += 1;
      }
    }
    // A preview replaces blocks while its formula is open; the others, and
    // every block afterwards, are drawn as in a fresh start.
    const { rendered } = reuseBlocks(createBlockCache<Drawn>(), built, document, drawer(document));
    const shown = displayPlan(now.built.plan, now.trees.hast, now.display);
    if (now.display !== now.trees.hast) {
      same(
        'blocks of the preview',
        shown.map((item) => item.el),
        now.display.children,
        where
      );
      same(
        'order of the preview',
        now.rendered.map((item) => item.key),
        shown.filter((item) => item.kind !== 'synthetic' || !document).map((item) => item.key),
        where
      );
      const drawn = new Map(now.rendered.map(({ key, node }) => [key, node.text]));
      for (const { kind, key, el } of shown)
        if (kind === 'inline' && !now.built.plan.some((item) => item.el === el))
          same('drawn preview', drawn.get(key), hastShape(document ? withoutFooter(el) : el), where);
    }
    const formal = new Set(now.built.plan);
    const isFormal = new Set(shown.filter((item) => formal.has(item)).map((item) => item.key));
    // Marks listen to their label themselves. Reuse answers only for those a
    // block cites, not for one it swallowed with another block.
    const cited = new Map(
      shown.map((item) => {
        const {
          footnoteRefLabels = [],
          linkRefLabels = [],
          imageRefLabels = [],
        } = (item.kind === 'block' && item.info.taintLabels) || {};
        return [item.key, new Set([...footnoteRefLabels, ...linkRefLabels, ...imageRefLabels])];
      })
    );
    const draw = (blocks: readonly RenderedBlock<Drawn>[]) =>
      blocks
        .filter(({ key }) => isFormal.has(key))
        .map(({ key, node }) => [key, node.text, node.resolved.filter(([label]) => cited.get(key)!.has(label))]);
    same('drawn blocks', draw(now.rendered), draw(rendered), where);
  }
  // Closing a formula or leaving a document must not keep its registry.
  same('documents', [...page.registries.keys()].sort(), [...registries.keys()].sort());
  for (const [documentId, registry] of page.registries) {
    const other = registries.get(documentId)!;
    same(
      `resolution in ${documentId}`,
      LABELS.map((name) => {
        const link = registry.canonicalLinkFor(name);
        const note = registry.canonicalFootnoteFor(name);
        return {
          name,
          link: link && { key: link.description, url: registry.resolveLinkDef(name)!.url },
          note: note && { key: note.description, number: registry.globalNumber(name) },
        };
      }),
      resolution(fresh.filter(({ chunk }) => chunk.documentId === documentId))
    );
    same(`registry ${documentId}`, registryView(registry), registryView(other));
    for (const [name, seen] of page.watched.get(registry)!) {
      const [kind, label] = name.split(' ');
      same(`subscriber of ${name}`, seen, selectors(registry, kind as 'footnote' | 'link', label));
    }
    for (const orphans of [true, false]) {
      const footer = (source: RegistryController) =>
        buildAggregateTree(source, prefixOf(documentId), orphans) as Element | null;
      same(`footer ${documentId}`, footer(registry), footer(other));
    }
  }
}

describe(`whole sessions (runs=${RUNS} seed=${SEED})`, () => {
  // The session recovers from an engine error with a full parse, so the
  // output stays right; development builds say so.
  const errors: string[] = [];
  beforeAll(() => {
    vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args.map(String).join(' ')));
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  test('every step equals a page built from nothing', { timeout: TIMEOUT_MS }, async () => {
    const reached: Reached = {
      states: 0,
      frames: 0,
      carried: 0,
      blocks: 0,
      reused: 0,
      wasted: 0,
      alone: { blocks: 0, wasted: 0 },
      reusedAfter: {},
      rewinds: 0,
      phantoms: 0,
      withdrawn: 0,
      swallowed: 0,
      previews: 0,
      formulas: { inline: 0, display: 0, fence: 0 },
      corrected: 0,
      tails: 0,
      refused: 0,
      woken: 0,
      emptied: 0,
    };
    const beat = soakBeat('sessions', RUNS);
    await fc.assert(
      fc.asyncProperty(sessionArb, fc.boolean(), async (session, backwards) => {
        beat.tick();
        errors.length = 0;
        const page = new Page();
        const live = new Map<string, LiveChunk>();
        const update = async (chunks: readonly SessionChunk[], why: StepKind) => {
          page.order = chunks.filter((chunk) => !chunk.hidden).map((chunk) => chunk.key);
          for (const [key, chunk] of live)
            if (!chunks.some((props) => props.key === key)) {
              chunk.release();
              live.delete(key);
            }
          for (const props of chunks) {
            const chunk = live.get(props.key);
            if (!chunk) live.set(props.key, new LiveChunk(page, session.coordinated, props));
            else if (chunk.props !== props) Object.assign(chunk, { props, dirty: true });
            // A hidden chunk keeps its state, but the document forgets it.
            if (props.hidden) chunk?.release();
          }
          for (let round = 0; ; round++) {
            // A chunk that left is only noticed by the others in a microtask.
            await settle();
            const waiting = page.order.map((key) => live.get(key)!).filter((chunk) => chunk.dirty);
            if (waiting.length === 0) break;
            if (round === 20) expect.fail(`chunks keep waking each other after ${why}: ${JSON.stringify(chunks)}`);
            for (const chunk of backwards ? waiting.reverse() : waiting)
              chunk.frame(reached, round === 0 ? why : 'publication');
          }
        };
        const { refused } = reached;
        for (const { why, chunks } of sessionStates(session)) {
          await update(chunks, why);
          reached.states += 1;
          compare(
            why,
            page,
            live,
            chunks.filter((chunk) => !chunk.hidden),
            session.coordinated,
            reached
          );
          const [error] = errors.splice(0);
          if (error) expect.fail(`reported after ${why}: ${error}\n${JSON.stringify(chunks)}`);
        }
        reached.refused = Math.min(reached.refused, refused + 1);
        const documents = page.registries.size;
        await update([], 'remove');
        if (errors.length) expect.fail(`reported after final removal: ${errors.join('\n')}`);
        expect(page.registries.size, 'registries left without chunks').toBe(0);
        reached.emptied += documents;
      }),
      soakParams('sessions', { numRuns: RUNS, seed: SEED }, () => reached)
    );
    beat.finish();
    process.stdout.write(`[sessions] runs=${RUNS} ${JSON.stringify(reached)}\n`);
    // Lowest over 12 seeds of 300 sessions: reuse 0.65 of the blocks, and per
    // session 0.11 for the rarest step, 1.3 rewinds, 4.1 phantom frames, 0.42
    // withdrawals, 0.08 swallowed suffixes, 6.9 frames woken by another chunk,
    // 0.35 previews, 0.08 inline, 0.017 display and 0.02 fenced formulas drawn in
    // them, 0.02 with corrected dollars. Highest: 0.0043 of the blocks drawn
    // again for nothing.
    expect(reached.reused / reached.blocks, 'share of blocks reused').toBeGreaterThan(0.5);
    expect(reached.wasted / reached.blocks, 'share of blocks drawn again unchanged').toBeLessThan(0.015);
    expect(reached.tails, 'open formulas seen by one side').toBeLessThanOrEqual(2 + reached.states * 0.0005);
    // Below a lone image, or between dollars that pair in odd ways.
    expect(reached.refused, 'sessions refusing a preview').toBeLessThanOrEqual(3 + RUNS * 0.003);
    // Keying standalone references by the whole document's context draws the
    // same page. Only the share tells, and only in a long run: 0.0041 to
    // 0.0088 as it is, 0.0089 to 0.0140 without the finer key (2000 sessions).
    if (RUNS >= 2000)
      expect(reached.alone.wasted / reached.alone.blocks, 'the same in standalone documents').toBeLessThan(0.01);
    const atLeast = (name: string, count: number, perSession: number) =>
      expect(count, name).toBeGreaterThanOrEqual(Math.floor(RUNS * perSession));
    for (const kind of STEP_KINDS) atLeast(`frames reusing blocks after ${kind}`, reached.reusedAfter[kind] ?? 0, 0.02);
    atLeast('frames that kept a parsed block', reached.carried, 0.5);
    atLeast('rewinds that reused blocks', reached.rewinds, 0.3);
    atLeast('frames citing another chunk', reached.phantoms, 1);
    atLeast('labels withdrawn', reached.withdrawn, 0.1);
    atLeast('suffixes swallowed', reached.swallowed, 0.004);
    atLeast('formula previews', reached.previews, 0.15);
    atLeast('previews with corrected dollars', reached.corrected, 0.004);
    for (const [kind, count] of Object.entries(reached.formulas))
      atLeast(`${kind} formulas drawn in previews`, count, 0.008);
    atLeast('frames woken by another chunk', reached.woken, 2);
    atLeast('documents emptied', reached.emptied, 0.3);
  });
});
