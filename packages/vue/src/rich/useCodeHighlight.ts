import { useViewPhase } from '../activeMount';
import { computed, onBeforeUpdate, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue';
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
  const changes = ref(0);
  const session = createCodeHighlightSession(() => {
    changes.value++;
  });
  const phase = useViewPhase(session.dispose);
  // A shared grammar cache need not be reactive. Recheck its live probe
  // when the host renders, even if the code and options stayed the same.
  const renderVersion = ref(0);
  onBeforeUpdate(() => {
    if (phase.value === 'active' && input.value.adapter?.isReady) renderVersion.value++;
  });
  const snapshot = computed<CodeHighlightSnapshot>(() => {
    // read() can call a synchronous adapter even without a commit.
    if (phase.value === 'inactive') return { language: input.value.language, status: 'plain' };
    void changes.value;
    void renderVersion.value;
    return session.read(input.value);
  });
  const status = computed(() => snapshot.value.status);
  watch(
    [input, phase, changes, status],
    ([next, state]) => {
      if (state === 'active') session.commit(next);
    },
    { flush: 'post' }
  );
  return {
    language: computed(() => snapshot.value.language),
    status,
    result: computed(() => snapshot.value.result),
    error: computed(() => snapshot.value.error),
    retry: session.retry,
  };
}
