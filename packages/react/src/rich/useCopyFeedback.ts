import { useState } from 'react';

interface CopyRequest {
  owner: string | number;
  tsv: string | undefined;
  feedback: '' | 'copied' | 'copyFailed';
}

/** Code belongs to a generation (including appends). A table also needs the
 * same TSV in the same document. Compare changed projections only after a click. */
export function useCopyFeedback(owner: string | number, table?: () => string | undefined) {
  const [request, setRequest] = useState<CopyRequest>();
  // An abandoned render must leave the committed request intact.
  if (request && (owner !== request.owner || table?.() !== request.tsv)) setRequest(undefined);

  const copy = async (code?: string) => {
    const tsv = table?.();
    const text = tsv ?? code;
    if (text === undefined) return;
    const pending: CopyRequest = { owner, tsv, feedback: '' };
    setRequest(pending);
    let feedback: CopyRequest['feedback'];
    try {
      await navigator.clipboard.writeText(text);
      feedback = 'copied';
    } catch {
      feedback = 'copyFailed';
    }
    setRequest((current) => (current === pending ? { ...pending, feedback } : current));
  };
  return { copy, feedback: request?.feedback ?? '' };
}
