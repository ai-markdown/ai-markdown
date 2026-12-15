import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { createCodeHighlightSession, type CodeHighlightInput } from '@ai-markdown/core/components';

const useCommitEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** React owns commits and cleanup; the highlighting policy lives in core. */
export function useCodeHighlight(input: CodeHighlightInput) {
  const [changes, changed] = useState(0);
  const [session] = useState(() => createCodeHighlightSession(() => changed((n) => n + 1)));
  const { adapter, code, language, colorScheme, generation, active, streaming } = input;
  const current = useMemo(
    () => ({ adapter, code, language, colorScheme, generation, active, streaming }),
    [adapter, code, language, colorScheme, generation, active, streaming]
  );
  // Eviction can change readiness on a render with identical code and
  // options. Commit that transition too, keeping preparation out of render.
  const snapshot = session.read(current);
  useCommitEffect(() => {
    session.commit(current);
  }, [session, current, changes, snapshot.status]);
  useCommitEffect(() => () => session.dispose(), [session]);
  return { ...snapshot, retry: session.retry };
}
