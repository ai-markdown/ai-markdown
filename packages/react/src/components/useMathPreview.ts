import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createMathPreviewSession,
  type PipelineFrameOptions,
  type PipelineTrees,
  type RenderItem,
} from '@ai-markdown/core';
import type { MathPreviewTail, SanitizeSchema } from '@ai-markdown/engine';
import type { Root } from 'hast';

// Protection is computed in render. Only actual preview work waits for
// mount and a frame. An uninterrupted append stream must not starve the
// callback by cancelling and rescheduling it on every token.
export function useMathPreview(
  options: PipelineFrameOptions,
  formal: PipelineTrees,
  tail: MathPreviewTail | undefined,
  schema: SanitizeSchema,
  prefix: string
) {
  const enabled = !!tail && options.mathFlow === true;
  const session = useMemo(() => (enabled ? createMathPreviewSession(schema, prefix) : null), [enabled, schema, prefix]);
  const [ready, setReady] = useState<{ session: typeof session; tail: MathPreviewTail }>();
  const latest = useRef<MathPreviewTail | undefined>(undefined);
  const cancel = useRef<(() => void) | undefined>(undefined);
  useEffect(
    () => () => {
      cancel.current?.();
      cancel.current = undefined;
      latest.current = undefined;
    },
    [session]
  );
  useEffect(() => {
    latest.current = tail;
    if (!session || !tail?.marker || cancel.current) return;
    const publish = () => {
      cancel.current = undefined;
      if (latest.current?.marker) setReady({ session, tail: latest.current });
    };
    if (typeof requestAnimationFrame === 'function') {
      const id = requestAnimationFrame(publish);
      cancel.current = () => cancelAnimationFrame(id);
    } else {
      const id = setTimeout(publish, 0);
      cancel.current = () => clearTimeout(id);
    }
  }, [session, tail]);
  if (ready && ready.session !== session) setReady(undefined);
  const released = ready?.session === session ? ready.tail : undefined;
  return useMemo(
    () => (session ? session.project(options, formal, tail, released) : formal.hast),
    [session, options, formal, tail, released]
  );
}

// Transient blocks are uncached, including an inserted block whose formal
// text is still truncated. Reuse the planner's actual records everywhere
// else, including a footer shifted by the temporary block.
export function displayPlan(plan: RenderItem[], formal: Root, display: Root): RenderItem[] {
  if (display === formal) return plan;
  return display.children.map((el, i): RenderItem => {
    const item = plan[i];
    if (item?.el === el) return item;
    const last = plan.at(-1);
    if (last?.kind === 'synthetic' && last.el === el) return last;
    const key = item && item.kind !== 'synthetic' ? item.key : 'math-preview-' + i;
    return { kind: 'inline', el, key };
  });
}
