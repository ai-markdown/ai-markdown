import {
  computed,
  defineComponent,
  h,
  getCurrentInstance,
  onMounted,
  shallowRef,
  watch,
  watchPostEffect,
  useId,
  type DefineComponent,
  type PropType,
  type Ref,
} from 'vue';
import { createSmoothStreamController, type SmoothStreamOptions, type SmoothStreamPacing } from '@ai-markdown/engine';
import { evaluateGateWarn, type SmoothCoordinator } from '@ai-markdown/core';
import type { AIMarkdownProps } from './types';
import { onActiveMount } from './activeMount';
import { explicitDocumentId, useDocumentScope } from './documents';
import { AIMarkdown, markdownProps } from './AIMarkdown';

export interface SmoothStreamInput {
  content: string;
  streaming?: boolean | undefined;
  pacing?: SmoothStreamPacing | undefined;
  /** Fires once when a reveal backlog drains, including after a queued turn. */
  onDrained?: (() => void) | undefined;
}
/** Call during setup. The initial/SSR value is complete; future appends animate. */
export function useSmoothStream(input: () => SmoothStreamInput) {
  const active = shallowRef(false);
  onActiveMount(
    () => {
      active.value = true;
    },
    () => {
      active.value = false;
    }
  );
  return useReveal(input, active);
}

type Admission = 'pending' | 'released' | 'ungated';
function useReveal(input: () => SmoothStreamInput, active: Ref<boolean>, admission: () => Admission = () => 'ungated') {
  const content = () => input().content ?? '';
  const visible = shallowRef(content());
  const liveOptions: SmoothStreamOptions = { pacing: input().pacing };
  watch(
    () => input().pacing,
    (pacing) => {
      liveOptions.pacing = pacing;
    }
  );
  let previousContent = visible.value;
  let wasDrained = true;
  let controller: ReturnType<typeof createSmoothStreamController> | undefined;
  let wasStreaming = !!input().streaming;
  watch(
    [active, admission],
    ([active, state], [, previous], cleanup) => {
      // A queue grant animates even a finished backlog. Withdrawing coordination
      // restores the plain stream's snap/update behavior.
      if (previous === 'pending') wasStreaming = state === 'released';
      if (!active || state === 'pending') return;
      if (!controller) {
        controller = createSmoothStreamController(liveOptions);
        // A queue grant animates the backlog from the empty frame. Otherwise the
        // first active frame starts at the current input, as React's first
        // commit does: text that arrived before mount (behind a Suspense
        // fallback) is shown, not replayed.
        if (previous !== 'pending') visible.value = previousContent = content();
        controller.snap(visible.value);
      }
      const current = controller;
      current.subscribe(() => {
        visible.value = current.getVisible();
        const drained = current.isDrained();
        if (drained && !wasDrained) input().onDrained?.();
        wasDrained = drained;
      });
      const stop = watch(
        [content, () => input().streaming],
        ([content, streaming], priorInputs) => {
          // A replacement aborts the old backlog. Its synchronous snap cannot complete that round.
          if (!content.startsWith(previousContent)) wasDrained = true;
          const resume =
            !priorInputs.length && content === previousContent && !!streaming === wasStreaming && !current.isDrained();
          previousContent = content;
          if (streaming || wasStreaming || resume) {
            current.update(content);
            if (!streaming) current.finish();
          } else {
            // A static edit, including one made while cached, discards the drain before snap notifies.
            wasDrained = true;
            current.snap(content);
          }
          wasStreaming = !!streaming;
          // An append is silent, and the final reveal can be the round's only notification.
          if (!current.isDrained()) wasDrained = false;
        },
        { immediate: true, flush: 'post' }
      );
      cleanup(() => {
        stop();
        // dispose cancels the frame; subscribing again revives the retained prefix.
        current.dispose();
      });
    },
    { flush: 'sync' }
  );
  return {
    content: computed(() => visible.value),
    streaming: computed(() => admission() === 'pending' || !!input().streaming || visible.value !== content()),
    flush: (): void | undefined => {
      if (active.value && admission() !== 'pending') return controller?.flush();
    },
  };
}
export interface DocumentSmoothStreamInput extends SmoothStreamInput {
  documentId?: string | undefined;
  /** Reserve this turn before input starts, including until an empty result completes. */
  waiting?: boolean | undefined;
}
interface SmoothRegistration {
  anchor: Node | null;
  register: () => void;
  checkRelease: () => void;
}
const registrations = new WeakMap<object, Set<SmoothRegistration>>();

// KeepAlive activates descendants in reverse hook order. Grant turns only
// after both fresh and returning chunks have registered in page order.
function queueRegistration(scope: object, entry: SmoothRegistration) {
  let batch = registrations.get(scope);
  if (!batch) {
    const entries = new Set<SmoothRegistration>();
    registrations.set(scope, entries);
    batch = entries;
    queueMicrotask(() => {
      registrations.delete(scope);
      const ordered = [...entries].sort((a, b) => {
        if (!a.anchor?.isConnected) return b.anchor?.isConnected ? 1 : 0;
        if (!b.anchor?.isConnected) return -1;
        const position = a.anchor.compareDocumentPosition(b.anchor);
        if (position & Node.DOCUMENT_POSITION_DISCONNECTED) return 0;
        return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : position & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0;
      });
      entries.clear();
      for (const chunk of ordered) chunk.register();
      for (const chunk of ordered) chunk.checkRelease();
    });
  }
  batch.add(entry);
  return () => batch.delete(entry);
}
/** Empty-at-mount chunks wait for preceding registered smooth chunks to drain.
 * Existing nonempty content is never hidden during hydration or a remount.
 */
export function useDocumentSmoothStream(input: () => DocumentSmoothStreamInput) {
  const scope = useDocumentScope();
  const instance = getCurrentInstance();
  const chunkId = useId();
  const coordinator = shallowRef<SmoothCoordinator | null>(null);
  const coordinatedId = computed(() =>
    scope?.smoothTurnTaking.value ? explicitDocumentId(input().documentId) : undefined
  );
  // SSR and the first client frame share the gate decision. Admission survives KeepAlive.
  const admission = shallowRef<Admission>(coordinatedId.value && !input().content ? 'pending' : 'ungated');
  const pending = computed(() => admission.value === 'pending');
  let stop: (() => void) | undefined;
  const active = shallowRef(false);
  onActiveMount(
    () => {
      if (stop) return;
      stop = watch(
        coordinatedId,
        (id, _old, cleanup) => {
          if (!scope || !id) {
            if (pending.value) admission.value = 'ungated';
            return;
          }
          let unsubscribe: (() => void) | undefined;
          const checkRelease = () => {
            if (pending.value && coordinator.value?.isReleased(chunkId)) admission.value = 'released';
          };
          const register = () => {
            const current = scope.acquireSmooth(id);
            current.register(chunkId);
            coordinator.value = current;
            unsubscribe = current.subscribe(checkRelease);
          };
          const cancel = queueRegistration(scope.acquireScope(id), {
            anchor: instance?.vnode.el as Node | null,
            register,
            checkRelease,
          });
          cleanup(() => {
            cancel();
            if (unsubscribe) {
              unsubscribe();
              coordinator.value?.release(chunkId);
            }
            coordinator.value = null;
          });
        },
        { immediate: true, flush: 'post' }
      );
      active.value = true;
    },
    () => {
      if (!stop) return;
      active.value = false;
      stop();
      stop = undefined;
    }
  );
  const smooth = useReveal(input, active, () => admission.value);
  onMounted(() => {
    watchPostEffect(() => {
      if (!pending.value && !input().waiting && !smooth.streaming.value) coordinator.value?.markDone(chunkId);
    });
    if (process.env.NODE_ENV !== 'production') {
      watch([coordinator, smooth.content], ([current]) => current?.stampProgress(chunkId, Date.now()), {
        immediate: true,
      });
      watch(
        [coordinator, pending],
        ([current, gated], _old, cleanup) => {
          if (!current || !gated) return;
          const threshold = 10_000;
          const check = () => {
            const verdict = evaluateGateWarn(current, chunkId, Date.now(), threshold);
            if (verdict === 'rearm') timer = setTimeout(check, threshold);
            if (verdict === 'warn')
              console.warn(
                '[ai-markdown/vue] A smooth-stream chunk has been gated for a while behind a predecessor ' +
                  'that shows no reveal progress. A predecessor chunk may have a stuck `streaming` flag ' +
                  '(it must flip to false when its stream ends), which blocks every later chunk in this document.'
              );
          };
          let timer = setTimeout(check, threshold);
          cleanup(() => clearTimeout(timer));
        },
        { immediate: true }
      );
    }
  });
  return {
    content: computed(() => (pending.value ? '' : smooth.content.value)),
    streaming: computed(() => !pending.value && smooth.streaming.value),
    flush: smooth.flush,
  };
}
export const AIMarkdownSmoothStream = defineComponent({
  name: 'AIMarkdownSmoothStream',
  props: {
    ...markdownProps,
    smoothCoordination: { type: Boolean, default: true },
    smoothWaiting: Boolean,
    smoothPacing: { type: String as PropType<SmoothStreamPacing>, default: 'balanced' },
  },
  emits: ['smoothDrained'],
  setup(props, { slots, emit }) {
    const smooth = useDocumentSmoothStream(() => ({
      content: props.content,
      streaming: props.streaming,
      pacing: props.smoothPacing,
      documentId: (props.smoothCoordination ?? true) ? props.documentId : undefined,
      waiting: props.smoothWaiting,
      onDrained: () => emit('smoothDrained'),
    }));
    return () => {
      const { smoothCoordination: _coordination, smoothPacing: _pacing, smoothWaiting: _waiting, ...forwarded } = props;
      return h(AIMarkdown, { ...forwarded, content: smooth.content.value, streaming: smooth.streaming.value }, slots);
    };
  },
}) as DefineComponent<
  AIMarkdownProps & {
    smoothPacing?: SmoothStreamPacing | undefined;
    smoothCoordination?: boolean | null | undefined;
    smoothWaiting?: boolean | undefined;
    onSmoothDrained?: (() => void) | undefined;
  }
>;
