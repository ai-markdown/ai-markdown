/**
 * The `react` and `vue` soak legs. Both adapters run this file against their
 * own renderer; each has its own leg because the part under test, how an
 * update travels from the reuse decision to the page, is written twice.
 *
 * A mounted page follows a random session step by step. After every step it
 * must show what a page mounted from nothing with the same props shows. The
 * reference parses in full and holds no block cache; a single renderer also
 * takes the `blockMemo={false}` path, which has no block plan at all.
 *
 * Equal output is half of it. A renderer that repaints everything passes
 * that half, so the legs also watch which blocks were drawn again although
 * neither their output nor their place changed.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import fc from 'fast-check';
import { soakParams, soakTimeout } from '../../packages/engine/src/components/incrementalParse/soakTelemetry';
import type { Node } from 'unist';
import { extendSanitizeSchema } from '../../packages/engine/src/components/extendSanitizeSchema';
import { soakBeat } from '../../packages/engine/src/components/incrementalParse/soakHeartbeat';
import { styledMarkup } from '../blocks/visibleMarkup';
import { sessionArb, sessionStates, type Session, type SessionChunk, type StepKind } from './sessions';

export interface SessionPage {
  container: HTMLElement;
  /** Hidden chunks stay mounted the way the framework keeps them. Resolves
   *  once publications between the chunks have settled and the animation
   *  frames that this asked for have run ({@link runFrames}). */
  render(state: PageState): Promise<void>;
  unmount(): void;
}

export interface PageState {
  chunks: readonly SessionChunk[];
  /** Whether the documents wrapper keeps notes that nothing cites. */
  preserveOrphans: boolean;
}

export interface SessionPageOptions {
  /** Put the chunks in one documents wrapper. */
  documents: boolean;
  /** Mount the reference: a full parse, and no block cache when alone. */
  reference: boolean;
}

/** Tags the adapters map to components of their own. */
export const COUNTED_TAGS = ['p', 'h1', 'blockquote', 'ul', 'table', 'a', 'li', 'td', 'strong', 'sup'] as const;

/** Elements the counted components drew since the list was last emptied. */
export const drawn = new Set<Element>();

/** The position a component's node carries, printed so that a stale node
 *  shows even where the text around it is the same. */
export const positionOf = (node: Pick<Node, 'position'> | undefined) =>
  node?.position ? `${node.position.start.offset}-${node.position.end.offset}` : '-';

/** Applying this twice shows, as does applying it to another step's result. */
const versioned = (url: string) => `${url}?v=1`;
const shouting = (url: string) => url.toUpperCase();
export const URL_TRANSFORMS = [undefined, versioned, shouting] as const;
export const SCHEMAS: ReadonlyArray<ReturnType<typeof extendSanitizeSchema> | undefined> = [
  undefined,
  extendSanitizeSchema((schema) => ({
    ...schema,
    tagNames: schema.tagNames?.filter((tag) => tag !== 'strong'),
    attributes: { ...schema.attributes, a: (schema.attributes?.a ?? []).filter((name) => name !== 'title') },
  })),
];
export const PREPROCESSORS = [undefined, [(text: string) => `processed\n\n${text}`]];
export const METADATA = [{ value: 0 }, { value: 1 }, { value: 2 }] as const;
export const LABELS = {
  footnotes: 'Notes',
  footnoteBackref: (number: number, occurrence: number) => `Back ${number}/${occurrence}`,
};

// React's sources declare a `process` with little in it.
const { env, stdout } = process as unknown as NodeJS.Process;
const RUNS = Number(env.FUZZ_RUNS ?? 15);
const SEED = Number(env.FUZZ_SEED ?? 20261223);
const TIMEOUT_MS = soakTimeout(Math.max(300_000, RUNS * 30_000));

/** Steps that reach a chunk's text or its neighbours, not its settings. */
const TEXT_STEPS: readonly StepKind[] = [
  'append',
  'rewrite',
  'edit',
  'swap',
  'cite',
  'undo',
  'insert',
  'remove',
  'reorder',
];

/** Diagnostics that report a defect the page may not show. */
const DEFECTS = /same key|duplicate key|incremental parse failed|unbalanced release|unhandled error/i;

const ROOT = '.aimd-typography-root';

/** React keeps a hidden chunk in the page and turns its display off. */
const isShown = (root: Element) => (root as HTMLElement).style.display !== 'none';
const shownRoots = (container: HTMLElement) => Array.from(container.querySelectorAll(ROOT)).filter(isShown);

function markup(container: HTMLElement, alone: boolean): string {
  const roots = shownRoots(container);
  // The path without blocks renders no marker for the streaming cursor.
  if (!alone || !container.querySelector('[data-aimd-tail-kind]')) return roots.map(styledMarkup).join('\n');
  const copies = roots.map((root) => root.cloneNode(true) as Element);
  for (const copy of copies) copy.querySelector('[data-aimd-tail-kind]')?.remove();
  return copies.map(styledMarkup).join('\n');
}

const footers = (roots: readonly Element[]) =>
  roots.reduce((count, root) => count + root.querySelectorAll('section[data-footnotes]').length, 0);

/** Only a preview has no MathML beside its glyphs. */
const showsPreview = (roots: readonly Element[]) =>
  roots.some((root) => root.querySelectorAll('.katex').length > root.querySelectorAll('.katex-mathml').length);

/** Whether some chunk shows a link whose address only another chunk's text
 * has. Both pages would agree if neither coordinated its chunks. */
const borrowsLink = (roots: readonly Element[], visible: readonly SessionChunk[]) => {
  const texts = visible.map(({ content }) => content.toLowerCase());
  return roots.some((root, i) =>
    Array.from(root.querySelectorAll('a[href]:not([href^="#"])')).some((link) => {
      // As the session's transforms leave it.
      const address = link.getAttribute('href')!.toLowerCase().replace('?v=1', '');
      return (
        !texts[i].includes(address) &&
        texts.some((text, j) => visible[j].documentId === visible[i].documentId && text.includes(address))
      );
    })
  );
};

const frames = new Map<number, FrameRequestCallback>();
/** Run the animation frames the page asked for. Whether there were any. */
export function runFrames(): boolean {
  const due = [...frames.values()];
  frames.clear();
  for (const frame of due) frame(0);
  return due.length > 0;
}

/** The states of the session. The documents wrapper changes its policy once,
 *  on its own. */
function* pageStates(session: Session, turn: number): Generator<PageState & { why: StepKind | 'policy' }> {
  let preserveOrphans = turn % 2 === 0;
  let left = turn;
  for (const state of sessionStates(session)) {
    yield { ...state, preserveOrphans };
    if (!session.coordinated || left-- !== 0) continue;
    preserveOrphans = !preserveOrphans;
    yield { why: 'policy', chunks: state.chunks, preserveOrphans };
  }
}

/** The blocks a counted component drew, by chunk. */
const blocksOf = (roots: readonly Element[], visible: readonly SessionChunk[]) =>
  new Map(
    roots.map((root, i) => {
      const blocks = Array.from(root.children).filter((el) => el.hasAttribute('data-at'));
      return [visible[i].key, new Map(blocks.map((el) => [el, el.outerHTML]))];
    })
  );

export function renderSessionTests(mount: (options: SessionPageOptions) => SessionPage) {
  const defects: string[] = [];
  beforeAll(() => {
    // A preview follows its formula a frame later. The page may lag behind a
    // fresh one until then, so frames run before the two are compared.
    let last = 0;
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
      frames.set(++last, frame);
      return last;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    // Invalid nesting is the generator's business; only defects count.
    for (const method of ['error', 'warn'] as const)
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        const text = args.map(String).join(' ');
        if (DEFECTS.test(text)) defects.push(text);
      });
  });
  afterAll(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe(`render sessions (runs=${RUNS} seed=${SEED})`, () => {
    test('every step shows what a fresh page shows', { timeout: TIMEOUT_MS }, async () => {
      const reached = {
        states: 0,
        /** Blocks on the page before and after a change of text. */
        blocks: 0,
        /** Of those, how many were left alone. */
        kept: 0,
        /** Drawn again with the output and place they already had. */
        wasted: 0,
        /** States of several chunks sharing a footer. */
        footers: 0,
        /** States in which a chunk shows a link another chunk defines. */
        borrowed: 0,
        /** States that show an open formula. */
        previews: 0,
        /** States in which some block was left alone, by step. */
        after: {} as Partial<Record<StepKind, number>>,
      };
      const beat = soakBeat('render-sessions', RUNS);
      await fc.assert(
        fc.asyncProperty(sessionArb, fc.nat(9), async (session, turn) => {
          beat.tick();
          defects.length = 0;
          const { coordinated } = session;
          const page = mount({ documents: coordinated, reference: false });
          let previous = blocksOf([], []);
          try {
            for (const { why, ...state } of pageStates(session, turn)) {
              const { chunks } = state;
              const visible = chunks.filter((chunk) => !chunk.hidden);
              drawn.clear();
              await page.render(state);
              const redrawn = new Set(drawn);
              const got = markup(page.container, !coordinated);
              const reference = mount({ documents: coordinated, reference: true });
              let want: string;
              try {
                await reference.render({ ...state, chunks: visible });
                want = markup(reference.container, !coordinated);
              } finally {
                reference.unmount();
              }
              const fail = (what: string) =>
                expect.fail(
                  `${what} after ${why}\nchunks: ${JSON.stringify(chunks)}\n  page:  ${got}\n  fresh: ${want}`
                );
              if (defects.length > 0) fail(defects.join('\n'));
              if (got !== want) fail('page differs from a fresh one');
              // Both pages would agree if neither shared its documents.
              const roots = shownRoots(page.container);
              if (roots.length !== visible.length) fail('expected one root per visible chunk');
              const documents = [...Map.groupBy(roots, (_, i) => visible[i].documentId).values()];
              if (coordinated && documents.some((group) => footers(group) > 1)) fail('a document has several footers');

              reached.states += 1;
              if (
                coordinated &&
                documents.some(
                  (group) => group.length > 1 && group.some((root) => root.querySelector('section[data-footnotes] a'))
                )
              )
                reached.footers += 1;
              if (showsPreview(roots)) reached.previews += 1;
              if (borrowsLink(roots, visible)) reached.borrowed += 1;
              const before = previous;
              previous = blocksOf(roots, visible);
              if (why === 'policy' || !TEXT_STEPS.includes(why)) continue;
              let kept = 0;
              for (const [key, blocks] of previous) {
                // Another chunk can keep an identical block when this one is inserted.
                const prior = before.get(key);
                const seen = new Set(prior?.values());
                for (const [el, html] of blocks) {
                  const old = prior?.get(el);
                  reached.blocks += 1;
                  if (old !== undefined && !redrawn.has(el)) kept += 1;
                  else if (old === html || (old === undefined && seen.has(html))) reached.wasted += 1;
                }
              }
              reached.kept += kept;
              if (kept > 0) reached.after[why] = (reached.after[why] ?? 0) + 1;
            }
          } finally {
            page.unmount();
          }
          if (defects.length) expect.fail(`reported after unmount: ${defects.join('\n')}`);
        }),
        soakParams('sessions', { numRuns: RUNS, seed: SEED }, () => reached)
      );
      beat.finish();
      stdout.write(`[render-sessions] runs=${RUNS} ${JSON.stringify(reached)}\n`);
      // Over 16 seeds of 300 sessions, alike in both adapters: 0.76 of the
      // blocks left alone, at most 0.03 drawn again unchanged, and per session
      // at the lowest 0.1 states for the rarest step, 1.0 shared footers, 0.5
      // previews and 0.2 links from another chunk.
      expect(reached.kept / reached.blocks, 'share of blocks left alone').toBeGreaterThan(0.5);
      expect(reached.wasted / reached.blocks, 'share of blocks drawn again unchanged').toBeLessThan(0.1);
      // A few sessions may miss a rare state.
      if (RUNS < 60) return;
      const atLeast = (name: string, count: number, perSession: number) =>
        expect(count, name).toBeGreaterThanOrEqual(Math.floor(RUNS * perSession));
      for (const kind of TEXT_STEPS)
        atLeast(`states with blocks left alone after ${kind}`, reached.after[kind] ?? 0, 0.01);
      atLeast('states of several chunks sharing a footer', reached.footers, 0.1);
      atLeast('states with a preview of a formula', reached.previews, 0.1);
      // A few sessions hold most of these.
      if (RUNS >= 300) atLeast('states with a link from another chunk', reached.borrowed, 0.05);
    });
  });
}
