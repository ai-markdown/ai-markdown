// @vitest-environment jsdom
/** Hold the release microtask until B's layout effect. This exercises eviction
 * after B has rendered with the old registry and before its passive effects
 * register the chunk, independently of when React yields on a busy runner. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, memo, useEffect, useLayoutEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { RegistryController } from '@ai-markdown/engine';
import AIMarkdown, { AIMarkdownDocuments } from '..';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Created = RegistryController & { chunkOrder: symbol[] };
const created: Created[] = [];
/** Event trace — the proof that the interleaving actually happened. */
const events: string[] = [];
vi.mock('@ai-markdown/engine', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@ai-markdown/engine')>();
  return {
    ...mod,
    createRegistry: (onEmpty?: () => void) => {
      const index = created.length + 1;
      const registry = mod.createRegistry(() => {
        events.push(`onEmpty R${index}`);
        onEmpty?.();
      }) as Created;
      const registerChunk = registry.registerChunk.bind(registry);
      registry.registerChunk = (reactId, footnotes, links, documentIndex) => {
        events.push(`register R${index} chunk=${documentIndex}`);
        return registerChunk(reactId, footnotes, links, documentIndex);
      };
      const releaseSymbol = registry.releaseSymbol.bind(registry);
      registry.releaseSymbol = (reactId) => {
        events.push(`release R${index}`);
        releaseSymbol(reactId);
      };
      created.push(registry);
      return registry;
    },
  };
});
/** Every chunk's render resolves its registry through this hook; the
 *  wrapper records WHICH registry a render got. */
vi.mock('./AIMarkdownDocuments', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./AIMarkdownDocuments')>();
  return {
    ...mod,
    useDocumentRegistry: (documentId: string | undefined, explicit?: boolean) => {
      const registry = mod.useDocumentRegistry(documentId, explicit);
      if (registry) events.push(`resolve R${created.indexOf(registry as Created) + 1}`);
      return registry;
    },
  };
});

const CHUNK_A = 'Alpha.';
const CHUNK_B = 'Beta.\n\n[^n]: Body';
const CHUNK_C = 'See[^n].';

// B must not re-render when C mounts, or it would re-resolve the scope on
// that render and hide a split by migrating itself.
const ChunkB = memo(function ChunkB() {
  useLayoutEffect(() => {
    vi.runAllTicks();
  }, []);
  return <AIMarkdown content={CHUNK_B} documentId="doc" documentIndex={1} />;
});

/** The test drives the phase through this handle; it is assigned from an
 *  effect, never during render. */
const handle: { setPhase: Dispatch<SetStateAction<number>> } = { setPhase: () => {} };

function Harness() {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    handle.setPhase = setPhase;
  }, []);
  return (
    <AIMarkdownDocuments>
      {phase === 0 && <AIMarkdown content={CHUNK_A} documentId="doc" documentIndex={0} />}
      {phase >= 2 && <ChunkB />}
      {phase >= 3 && <AIMarkdown content={CHUNK_C} documentId="doc" documentIndex={2} />}
    </AIMarkdownDocuments>
  );
}

describe('document scope cache: release / render / onEmpty interleaving', () => {
  let container: HTMLElement;
  let root: Root;

  beforeEach(() => {
    created.length = 0;
    events.length = 0;
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  test('eviction between render and registration does not split the document', async () => {
    root = createRoot(container);
    await act(async () => root.render(<Harness />));
    expect(created).toHaveLength(1);
    expect(created[0].chunkOrder).toHaveLength(1);

    vi.useFakeTimers({ toFake: ['queueMicrotask'] });
    try {
      act(() => handle.setPhase(1));
      act(() => handle.setPhase(2));
      act(() => {
        vi.runAllTicks();
      });
    } finally {
      vi.useRealTimers();
    }
    expect(container.textContent).toContain('Beta.');

    // B must have rendered with R1 between A's release and R1's eviction.
    const trace = events.join(' | ');
    const release = events.indexOf('release R1');
    const doomedRender = events.indexOf('resolve R1', release);
    const evicted = events.indexOf('onEmpty R1');
    expect(release, trace).toBeGreaterThanOrEqual(0);
    expect(doomedRender, trace).toBeGreaterThan(release);
    expect(evicted, trace).toBeGreaterThan(doomedRender);

    // Mount C without re-rendering B.
    await act(async () => handle.setPhase(3));
    expect(container.textContent).toContain('See');

    // Both chunks must share the current registry so C can resolve B's definition.
    const evidence = `${created.map((r, i) => `R${i + 1}:${r.chunkOrder.length}`).join(' ')} — ${events.join(' | ')}`;
    const live = created.filter((r) => r.chunkOrder.length > 0);
    expect(live, evidence).toHaveLength(1);
    expect(live[0], evidence).toBe(created[created.length - 1]);
    expect(live[0].chunkOrder, evidence).toHaveLength(2);
    expect(container.querySelector('sup a[data-footnote-ref]'), evidence).not.toBeNull();
  });
});
