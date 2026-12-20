import { act, type ComponentType, type ReactNode } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { mathPreviewContract, type Input } from './dom-contract';

export function reactPreviewContract(
  Markdown: ComponentType<Input>,
  Documents: ComponentType<{ preserveOrphanReferences?: boolean | undefined; children?: ReactNode }>
) {
  beforeAll(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));
  afterAll(() => vi.unstubAllGlobals());
  mathPreviewContract((host) => {
    let root: Root | undefined;
    const errors: unknown[] = [];
    return {
      async render(input, hydrate, sibling, options) {
        const view = () =>
          options?.documents ? (
            <Documents preserveOrphanReferences={input.preserveOrphanReferences}>
              <div data-chunk="1">
                <Markdown {...input} />
              </div>
              <div data-chunk="2">
                <Markdown {...input} />
              </div>
            </Documents>
          ) : (
            <>
              <Markdown {...input} />
              {sibling && (
                <aside>
                  <Markdown {...input} math={false} />
                </aside>
              )}
            </>
          );
        if (hydrate) {
          host.innerHTML = renderToString(view());
          options?.server?.(host);
          expect(host.querySelector('.katex, .katex-error')).toBeNull();
          const first = host.firstChild;
          await act(async () => {
            root = hydrateRoot(host, view(), { onRecoverableError: (err) => errors.push(err) });
          });
          expect(host.firstChild === first).toBe(true);
          expect(errors).toEqual([]);
        } else {
          await act(async () => {
            root ??= createRoot(host);
            root.render(view());
          });
        }
      },
      async tick() {
        await act(async () => {
          vi.advanceTimersToNextFrame();
        });
      },
      async unmount() {
        await act(async () => root?.unmount());
      },
    };
  });
}
