import {
  computed,
  defineComponent,
  hasInjectionContext,
  shallowReactive,
  shallowRef,
  onScopeDispose,
  toValue,
  provide,
  renderSlot,
  inject,
  onUnmounted,
  type ComputedRef,
  type DefineComponent,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue';
import { createSmoothCoordinator, type SmoothCoordinator } from '@ai-markdown/core';
import { createRegistry, type Registry, type RegistryController } from '@ai-markdown/engine';
import type { AIMarkdownDocumentsProps } from './types';

export type { Registry, ChunkData, FootnoteDef, LinkDef, RefRecord, RefKind } from '@ai-markdown/engine';

interface DocumentScope {
  acquire(id: string): RegistryController;
  acquireSmooth(id: string): SmoothCoordinator;
  /** Identity token of a document in this wrapper; see `AIMarkdownDocumentInfo.scope`. */
  acquireScope(id: string): object;
  smoothTurnTaking: ComputedRef<boolean>;
  /** The wrapper's orphan policy takes precedence over each chunk's prop. */
  preserveOrphanReferences: ComputedRef<boolean>;
}
const documentScope: InjectionKey<DocumentScope> = Symbol.for('ai-markdown.documents');

// Direct readers can request ids that never register a chunk (including
// during SSR). Weak entries keep those reads from pinning empty documents.
// On last-chunk eviction invalidate just this id, so a mounted reader can
// subscribe to the replacement even when its input hasn't changed.
function createDocumentCache<T extends object>(create: (onEmpty: () => void) => T) {
  if (typeof WeakRef !== 'function' || typeof FinalizationRegistry !== 'function') {
    const strong = shallowReactive(new Map<string, T>());
    return {
      get(id: string): T {
        const current = strong.get(id);
        if (current) return current;
        const entry = create(() => {
          if (strong.get(id) === entry) strong.delete(id);
        });
        strong.set(id, entry);
        return entry;
      },
      clear: () => strong.clear(),
    };
  }
  const entries = shallowReactive(new Map<string, WeakRef<T>>());
  const collected = new FinalizationRegistry<{ id: string; ref: WeakRef<T> }>(({ id, ref }) => {
    // Collection can arrive after a new entry took this id.
    if (entries.get(id) === ref) entries.delete(id);
  });
  return {
    get(id: string): T {
      const existing = entries.get(id)?.deref();
      if (existing) return existing;
      const entry = create(() => {
        if (entries.get(id) === ref) entries.delete(id);
        collected.unregister(ref);
      });
      const ref = new WeakRef(entry);
      entries.set(id, ref);
      collected.register(entry, { id, ref }, ref);
      return entry;
    },
    clear: () => entries.clear(),
  };
}

/** Only a caller-supplied, nonempty string identifies a shared document. */
export function explicitDocumentId(id: unknown): string | undefined {
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

const NESTED_WRAPPER_MESSAGE =
  '<AIMarkdownDocuments> must not be nested inside another <AIMarkdownDocuments>. Use a single top-level wrapper per coordinated scope.';

/** Scope registries to one Vue component tree. Only explicitly named chunks coordinate. */
export const AIMarkdownDocuments = defineComponent({
  name: 'AIMarkdownDocuments',
  props: {
    preserveOrphanReferences: { type: Boolean, default: true },
    smoothTurnTaking: { type: Boolean, default: true },
  },
  setup(props, { slots }) {
    // What a template's <slot /> compiles to. Vue then keeps the slots of the
    // renderers inside, where `h()` would replace them on every parent render.
    const render = () => renderSlot(slots, 'default');
    if (useDocumentScope()) {
      if (process.env.NODE_ENV !== 'production') throw new Error(NESTED_WRAPPER_MESSAGE);
      console.error(
        `[ai-markdown/vue] ${NESTED_WRAPPER_MESSAGE} Falling back to the outer wrapper; the inner wrapper is a no-op.`
      );
      return render;
    }
    const registries = createDocumentCache<RegistryController>(createRegistry);
    const coordinators = new Map<string, SmoothCoordinator>();
    const scopes = createDocumentCache<object>(() => ({}));
    provide(documentScope, {
      smoothTurnTaking: computed(() => props.smoothTurnTaking ?? true),
      preserveOrphanReferences: computed(() => props.preserveOrphanReferences ?? true),
      acquireSmooth(id) {
        let coordinator = coordinators.get(id);
        if (!coordinator) {
          const created = createSmoothCoordinator(() => {
            if (coordinators.get(id) === created) coordinators.delete(id);
          });
          coordinators.set(id, created);
          coordinator = created;
        }
        return coordinator;
      },
      acquireScope: scopes.get,
      acquire: registries.get,
    });
    onUnmounted(() => {
      registries.clear();
      coordinators.clear();
      scopes.clear();
    });
    return render;
  },
}) as DefineComponent<AIMarkdownDocumentsProps>;
export function useDocumentScope(): DocumentScope | undefined {
  return hasInjectionContext() ? inject(documentScope, undefined) : undefined;
}

/**
 * Read a registry within AIMarkdownDocuments. Missing and automatic ids return null.
 *
 * **Why**: an application may read document-wide definitions from outside a chunk.
 * **Recommended pattern**: pass documentId and documentIdExplicit from useAIMarkdownDocument,
 * or pass a known id directly. Watch the result and dispose subscriptions in the watch cleanup.
 * **Footguns**: the computed tracks registry identity. Use Registry.subscribe or subscribeLabel
 * to observe contributions within the current registry. SSR has no published contributions.
 */
export function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit: MaybeRefOrGetter<boolean | undefined> = true
): ComputedRef<Registry | null> {
  const scope = useDocumentScope();
  if (!scope) return computed(() => null);
  const disposed = shallowRef(false);
  onScopeDispose(() => {
    disposed.value = true;
  });
  return computed(() => {
    if (disposed.value || !(toValue(documentIdExplicit) ?? true)) return null;
    const id = explicitDocumentId(toValue(documentId));
    return id ? scope.acquire(id) : null;
  });
}
