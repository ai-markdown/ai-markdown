import { useViewPhase } from '../activeMount';
import { computed, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { createCodeBlockSession, type CodeBlockInput, type CodeBlockSnapshot } from '@ai-markdown/core/components';

/**
 * Why: throttle growing code without delaying rewrites or the final frame.
 * Recommended pattern: pass a reactive input or getter and destructure the readonly
 * `text`, `language` and `generation` refs during setup.
 * Footguns: setup copies of primitive values stay fixed. Use the raw code for copying.
 */
export function useCodeBlock(source: MaybeRefOrGetter<CodeBlockInput>): {
  [K in keyof CodeBlockSnapshot]-?: ComputedRef<CodeBlockSnapshot[K]>;
} {
  // Snapshot the fields together so an in-place change triggers both read and post-render commit.
  const input = computed(() => {
    const { code, language, identity, streaming, autoDetect, formatJson, expandNestedJson, highlightIntervalMs } =
      toValue(source);
    return { code, language, identity, streaming, autoDetect, formatJson, expandNestedJson, highlightIntervalMs };
  });
  const changes = ref(0);
  const session = createCodeBlockSession(() => {
    changes.value++;
  });
  const phase = useViewPhase(session.dispose);
  const snapshot = computed(() => {
    void changes.value;
    return session.read(input.value);
  });
  watch(
    [input, phase],
    ([next, state]) => {
      if (state === 'active') session.commit(next);
    },
    { flush: 'post' }
  );
  return {
    text: computed(() => snapshot.value.text),
    language: computed(() => snapshot.value.language),
    generation: computed(() => snapshot.value.generation),
  };
}
