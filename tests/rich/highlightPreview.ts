import { expect, test, vi } from 'vitest';

interface Preview {
  container: HTMLElement;
  flush(action: () => void): Promise<void>;
}

/** Both adapters start in preview. Let the real toggle suspend and restart the same resource. */
export function highlightPreviewTests(mount: (prepare: () => Promise<void>, markdown: string) => Promise<Preview>) {
  test.each(['before success', 'after failure'])(
    'a suspended load resolving %s cannot publish after returning to source',
    async (timing) => {
      const old = Promise.withResolvers<void>();
      const current = Promise.withResolvers<void>();
      const prepare = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
      const { container, flush } = await mount(prepare, '```tsx\n<Widget />\n```');
      const toggle = () => flush(() => container.querySelector<HTMLButtonElement>('button[aria-pressed]')!.click());
      const checkSource = (status: 'loading' | 'ready' | 'error') => {
        const code = container.querySelector('code')!;
        expect(code.dataset.highlightStatus).toBe(status);
        expect(code.textContent?.trim()).toBe('<Widget />');
        expect(code.querySelector('span')?.textContent?.trim()).toBe(status === 'ready' ? '<Widget />' : undefined);
      };
      expect(prepare).not.toHaveBeenCalled();
      await toggle();
      expect(prepare).toHaveBeenCalledTimes(1);
      checkSource('loading');
      await toggle();
      expect(container.querySelector('code')).toBeNull();
      expect(container.querySelector('output')?.textContent).toBe('preview');
      await toggle();
      expect(prepare).toHaveBeenCalledTimes(2);
      expect(prepare.mock.calls[1]).toEqual(prepare.mock.calls[0]);
      checkSource('loading');

      if (timing === 'before success') {
        await flush(() => old.resolve());
        checkSource('loading');
        await flush(() => current.resolve());
        checkSource('ready');
      } else {
        await flush(() => current.reject(new Error('offline')));
        checkSource('error');
        await flush(() => old.resolve());
        checkSource('error');
      }
      expect(prepare).toHaveBeenCalledTimes(2);
    }
  );
}
