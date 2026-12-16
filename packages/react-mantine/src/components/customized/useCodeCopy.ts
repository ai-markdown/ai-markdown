import { useEffect, useState } from 'react';
import { useProps, type CopyButtonProps } from '@mantine/core';

/** Keep CopyButton's theme timeout. Mantine's built-in code source control
 * instead uses useClipboard's two-second default. */
export function useCodeCopy(value: string, generation: number | undefined, duration?: number) {
  const { timeout = 1000 } = useProps<Pick<CopyButtonProps, 'timeout'>>('CopyButton', {}, {});
  const [request, setRequest] = useState<{ generation: number; duration?: number }>();
  if (request && request.generation !== generation) setRequest(undefined);

  // Only a success that reached the screen can own a timer. A new click,
  // replacement or unmount cancels it, even if its write is still pending.
  useEffect(() => {
    if (request?.duration === undefined) return;
    const timer = window.setTimeout(() => {
      setRequest((current) => (current === request ? undefined : current));
    }, request.duration);
    return () => window.clearTimeout(timer);
  }, [request]);

  const copy = async () => {
    if (generation === undefined) return;
    const pending = { generation };
    setRequest(pending);
    try {
      await navigator.clipboard.writeText(value);
      setRequest((current) => (current === pending ? { generation, duration: duration ?? timeout } : current));
    } catch {
      setRequest((current) => (current === pending ? undefined : current));
    }
  };
  return { copy, copied: request?.duration !== undefined };
}
