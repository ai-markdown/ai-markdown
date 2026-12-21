import { computed, onScopeDispose, shallowRef, watch, type Ref } from 'vue';
import { createMathPreviewSession, type PipelineFrameOptions, type PipelineTrees } from '@ai-markdown/core';
import type { MathPreviewTail, SanitizeSchema } from '@ai-markdown/engine';

// Keep the timer separate from the formal parse dependencies. A truncated
// formula can grow over many frames with identical formal content.
export function useMathPreview(
  prepared: Readonly<Ref<{ frameOptions: PipelineFrameOptions; trees: PipelineTrees; clobberPrefix: string }>>,
  source: Readonly<Ref<{ tail?: MathPreviewTail | undefined }>>,
  schema: Readonly<Ref<SanitizeSchema>>,
  active: Readonly<Ref<boolean>>
) {
  const tail = computed(() => source.value.tail);
  const enabled = computed(() => !!tail.value);
  const prefix = computed(() => prepared.value.clobberPrefix);
  const session = computed(() => (enabled.value ? createMathPreviewSession(schema.value, prefix.value) : null));
  const ready = shallowRef<MathPreviewTail>();
  let cancel: (() => void) | undefined;
  function clear() {
    cancel?.();
    cancel = undefined;
    ready.value = undefined;
  }
  onScopeDispose(clear);
  watch([session, active], clear);
  watch(
    [session, active, tail],
    () => {
      if (!session.value || !active.value || !tail.value?.marker || cancel) return;
      const publish = () => {
        cancel = undefined;
        if (active.value) ready.value = tail.value;
      };
      if (typeof requestAnimationFrame === 'function') {
        const id = requestAnimationFrame(publish);
        cancel = () => cancelAnimationFrame(id);
      } else {
        const id = setTimeout(publish, 0);
        cancel = () => clearTimeout(id);
      }
    },
    { flush: 'post' }
  );
  return computed(() => {
    const frame = prepared.value;
    return session.value?.project(frame.frameOptions, frame.trees, tail.value, ready.value) ?? frame.trees.hast;
  });
}
