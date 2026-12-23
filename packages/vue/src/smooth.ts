import {
  computed,
  defineComponent,
  h,
  getCurrentInstance,
  onMounted,
  shallowRef,
  toRaw,
  toValue,
  watch,
  watchPostEffect,
  useId,
  type ComputedRef,
  type DefineComponent,
  type MaybeRefOrGetter,
  type PropType,
  type Ref,
} from 'vue';
import { createSmoothStreamController, type SmoothStreamOptions, type SmoothStreamPacing } from '@ai-markdown/engine';
import { evaluateGateWarn, type SmoothCoordinator } from '@ai-markdown/core';
import type { AIMarkdownMetadata, AIMarkdownProps } from './types';
import { onActiveMount } from './activeMount';
import { explicitDocumentId, useDocumentScope } from './documents';
import { AIMarkdown, markdownProps } from './AIMarkdown';
import { useLiveSlots } from './useLiveSlots';

export interface UseSmoothStreamOptions {
  content: string;
  streaming?: boolean | undefined;
  pacing?: SmoothStreamPacing | undefined;
  /** Fires once when a reveal backlog drains, including after a queued turn. */
  onDrained?: (() => void) | undefined;
  /** @internal test seam — injectable controller and document clock. */
  now?: SmoothStreamOptions['now'] | undefined;
  /** @internal test seam — injectable controller scheduler. */
  schedule?: SmoothStreamOptions['schedule'] | undefined;
}

export interface UseSmoothStreamResult {
  /** The visible prefix, starting with the full initial content. */
  content: ComputedRef<string>;
  /** True while the source streams or its visible prefix is catching up. */
  streaming: ComputedRef<boolean>;
  /** Reveal confirmed text immediately. Does nothing while waiting for a document turn. */
  flush: () => void;
}

/**
 * Why: pace future appends without replaying initial or server-rendered text.
 * Recommended pattern: destructure the refs from `useSmoothStream(() => ({ content: props.content, streaming: props.streaming }))`.
 * Footguns: copying a prop into a plain object during setup captures only the initial value.
 */
export function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult {
  const active = shallowRef(false);
  onActiveMount(
    () => {
      active.value = true;
    },
    () => {
      active.value = false;
    }
  );
  return useReveal(() => toValue(input), active);
}

type Admission = 'pending' | 'released' | 'ungated';
function useReveal(
  input: () => UseSmoothStreamOptions,
  active: Ref<boolean>,
  admission: () => Admission = () => 'ungated'
): UseSmoothStreamResult {
  const content = () => input().content ?? '';
  const initial = input();
  const visible = shallowRef(initial.content ?? '');
  // Clock and scheduler belong to the controller's lifetime, including a delayed queue grant.
  const liveOptions: SmoothStreamOptions = { pacing: initial.pacing, now: initial.now, schedule: initial.schedule };
  watch(
    () => input().pacing,
    (pacing) => {
      liveOptions.pacing = pacing;
    }
  );
  let previousContent = visible.value;
  let wasDrained = true;
  let controller: ReturnType<typeof createSmoothStreamController> | undefined;
  let wasStreaming = !!initial.streaming;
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
    streaming: computed(() => {
      // Before the post-flush snap a static edit can be longer than the
      // visible text. Only a live round or its drain can bridge that gap.
      if (admission() === 'pending' || input().streaming) return true;
      return visible.value.length < content().length && (wasStreaming || !wasDrained);
    }),
    flush: () => {
      if (active.value && admission() !== 'pending') controller?.flush();
    },
  };
}
export interface UseDocumentSmoothStreamOptions extends UseSmoothStreamOptions {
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
/**
 * Why: empty chunks wait for earlier reveals in the same document to drain.
 * Recommended pattern: pass the renderer's document ID and use `waiting` to reserve a turn.
 * Footguns: `flush` cannot skip a turn. Nonempty initial content stays visible during hydration.
 */
export function useDocumentSmoothStream(
  source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>
): UseSmoothStreamResult {
  const input = () => toValue(source);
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
    const clock = () => input().now ?? Date.now;
    watch([coordinator, smooth.content, clock], ([current, , now]) => current?.stampProgress(chunkId, now()), {
      immediate: true,
    });
    if (process.env.NODE_ENV !== 'production') {
      watch(
        [coordinator, pending, clock],
        ([current, gated, now], _old, cleanup) => {
          if (!current || !gated) return;
          const threshold = 10_000;
          const check = () => {
            const verdict = evaluateGateWarn(current, chunkId, now(), threshold);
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
export interface AIMarkdownSmoothStreamProps<
  TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata,
> extends AIMarkdownProps<TMetadata> {
  /** Future appends use balanced pacing by default. */
  smoothPacing?: SmoothStreamPacing | undefined;
  /** Defaults to true for chunks in the same explicit document. */
  smoothCoordination?: boolean | undefined;
  /** Reserve a turn until input arrives or the producer completes an empty result. */
  smoothWaiting?: boolean | undefined;
  /** Fires once per completed reveal, including after a queued turn. */
  onSmoothDrained?: (() => void) | undefined;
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
    // Vue wraps hand-written slots again on every render. Pass on the ones the
    // caller did not replace unchanged, or every finished block would redraw.
    const live = toRaw(useLiveSlots(slots));
    return () => {
      const { smoothCoordination: _coordination, smoothPacing: _pacing, smoothWaiting: _waiting, ...forwarded } = props;
      return h(
        AIMarkdown,
        { ...forwarded, content: smooth.content.value, streaming: smooth.streaming.value },
        { ...live }
      );
    };
  },
}) as DefineComponent<AIMarkdownSmoothStreamProps>;
