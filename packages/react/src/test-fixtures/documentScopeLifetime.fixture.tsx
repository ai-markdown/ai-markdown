/* eslint-disable react-hooks/immutability -- Browser regression probe records weak observations only; never retain the scope itself. */
import { Activity, Suspense, StrictMode, startTransition, useContext, useEffect, useId, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AIMarkdown, { AIMarkdownDocuments, useDocumentRegistry } from '..';
import { SmoothCoordinatorContext } from '../components/smoothStream/coordinator';
import type { RegistryController } from '@ai-markdown/engine';

declare global {
  interface Window {
    scopeProbe: {
      observed: Record<string, [WeakRef<object>, WeakRef<object>]>;
      attempted: string[];
      identityErrors: string[];
      change: (id: string) => void;
      showActivity: (visible: boolean) => void;
      unmount: () => void;
    };
  }
}
const probe = (window.scopeProbe = {
  observed: {} as Record<string, [WeakRef<object>, WeakRef<object>]>,
  attempted: [] as string[],
  identityErrors: [] as string[],
  change: (_id: string) => {},
  showActivity: (_visible: boolean) => {},
  unmount: () => {},
});
const pending = new Promise<void>(() => {});
function Probe({ id, sibling = false }: { id: string; sibling?: boolean }) {
  const registry = useDocumentRegistry(id) as RegistryController;
  const coordinator = useContext(SmoothCoordinatorContext)!.getCoordinator(id);
  const instance = useId();
  if (sibling) {
    const previous = probe.observed[id];
    if (previous?.[0].deref() !== registry || previous?.[1].deref() !== coordinator) {
      probe.identityErrors.push(id);
    }
  } else probe.observed[id] = [new WeakRef(registry), new WeakRef(coordinator)];
  useEffect(() => {
    registry.registerChunk(instance, new Set(), new Set());
    coordinator.register(instance);
    return () => {
      registry.releaseSymbol(instance);
      coordinator.release(instance);
    };
  }, [registry, coordinator, instance]);
  if (id.startsWith('abandoned')) {
    probe.attempted.push(id);
    throw pending;
  }
  return sibling ? null : <div id="committed">{id}</div>;
}
function App() {
  const [id, setId] = useState('initial');
  const [visible, setVisible] = useState(true);
  probe.showActivity = setVisible;
  probe.change = (next) => startTransition(() => setId(next));
  return (
    <AIMarkdownDocuments>
      <Suspense fallback="waiting">
        <Probe id={id} />
        <Probe id={id} sibling />
      </Suspense>
      <AIMarkdown documentId="activity" content={'First[^a].\n\n[^a]: First note'} />
      <Activity mode={visible ? 'visible' : 'hidden'}>
        <AIMarkdown
          documentId="activity"
          content={'Middle[^b] and shared[^s].\n\n[^b]: Middle note\n\n[^s]: Middle definition'}
        />
      </Activity>
      <div id="last">
        <AIMarkdown
          documentId="activity"
          content={'Last[^c] and shared[^s].\n\n[^c]: Last note\n\n[^s]: Last definition'}
        />
      </div>
    </AIMarkdownDocuments>
  );
}
const root = createRoot(document.getElementById('root')!);
probe.unmount = () => root.unmount();
root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
