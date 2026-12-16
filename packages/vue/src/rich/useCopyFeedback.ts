import { computed, onBeforeUnmount, shallowRef, watchEffect, type ComputedRef } from 'vue';

interface CopyRequest {
  owner: string | number;
  tsv: string | undefined;
  feedback: '' | 'copied' | 'copyFailed';
}

/** Only read a table's computed TSV while there is a request to validate.
 * For code, the generation alone covers rewrites and preserves appends. */
export function useCopyFeedback(owner: ComputedRef<string | number>, table?: ComputedRef<string | undefined>) {
  const request = shallowRef<CopyRequest>();
  watchEffect(() => {
    const current = request.value;
    if (current && (owner.value !== current.owner || table?.value !== current.tsv)) {
      request.value = undefined;
    }
  });
  onBeforeUnmount(() => {
    request.value = undefined;
  });

  const copy = async (code?: string) => {
    const tsv = table?.value;
    const text = tsv ?? code;
    if (text === undefined) return;
    const pending: CopyRequest = { owner: owner.value, tsv, feedback: '' };
    request.value = pending;
    let feedback: CopyRequest['feedback'];
    try {
      await navigator.clipboard.writeText(text);
      feedback = 'copied';
    } catch {
      feedback = 'copyFailed';
    }
    if (request.value === pending) request.value = { ...pending, feedback };
  };
  return { copy, feedback: computed(() => request.value?.feedback ?? '') };
}
