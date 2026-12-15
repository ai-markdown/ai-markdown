import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue';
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
  const changes = ref(0),
    mounted = ref(false);
  const session = createCodeBlockSession(() => {
    changes.value++;
  });
  const snapshot = computed(() => {
    void changes.value;
    return session.read(input.value);
  });
  watch(
    [input, mounted],
    ([next, onClient]) => {
      if (onClient) session.commit(next);
    },
    { flush: 'post' }
  );
  onMounted(() => {
    mounted.value = true;
  });
  onBeforeUnmount(() => session.dispose());
  return {
    text: computed(() => snapshot.value.text),
    language: computed(() => snapshot.value.language),
    generation: computed(() => snapshot.value.generation),
  };
}
