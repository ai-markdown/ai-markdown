import {
  computed,
  onBeforeUnmount,
  onBeforeUpdate,
  onMounted,
  ref,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue';
import {
  createCodeHighlightSession,
  type CodeHighlightInput,
  type CodeHighlightSnapshot,
} from '@ai-markdown/core/components';

/**
 * Why: keep asynchronous preparation and backend cleanup scoped to one block.
 * Recommended pattern: keep the adapter stable, destructure the readonly refs
 * and call `retry()` after a failure. Read `result.value` for tokens or HTML.
 * Footguns: highlighted HTML must come from a trusted adapter that escapes source text.
 */
export function useCodeHighlight(
  source: MaybeRefOrGetter<CodeHighlightInput>
): { [K in keyof CodeHighlightSnapshot]-?: ComputedRef<CodeHighlightSnapshot[K]> } & { retry: () => void } {
  const input = computed(() => {
    const { adapter, code, language, colorScheme, generation, active, streaming } = toValue(source);
    return { adapter, code, language, colorScheme, generation, active, streaming };
  });
  const changes = ref(0),
    mounted = ref(false);
  const session = createCodeHighlightSession(() => {
    changes.value++;
  });
  // A shared grammar cache need not be reactive. Recheck its live probe
  // when the host renders, even if the code and options stayed the same.
  const renderVersion = ref(0);
  onBeforeUpdate(() => {
    if (input.value.adapter?.isReady) renderVersion.value++;
  });
  const snapshot = computed(() => {
    void changes.value;
    void renderVersion.value;
    return session.read(input.value);
  });
  const status = computed(() => snapshot.value.status);
  watch(
    [input, mounted, changes, status],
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
    language: computed(() => snapshot.value.language),
    status,
    result: computed(() => snapshot.value.result),
    error: computed(() => snapshot.value.error),
    retry: session.retry,
  };
}
