import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

interface View {
  container: HTMLElement;
  render(content: string, documentId?: string): Promise<void>;
  flush(action: () => void): Promise<void>;
}

/** Replay the same writes against each adapter. Only UI ownership is observable here,
 * not which write the operating system ultimately keeps. */
export function copyFeedbackTests(kind: 'code' | 'table' | 'mantine' | 'mermaid', mount: () => Promise<View>) {
  const table = kind === 'table';
  const mermaid = kind === 'mermaid';
  const timed = mermaid || kind === 'mantine';
  const copy = table ? 'Copy table' : mermaid ? 'Copy Mermaid code' : 'Copy code';
  const copied = table ? 'Table copied' : mermaid ? 'Mermaid code copied' : 'Copied';
  const source = (value: string) => (mermaid ? 'graph TD; A-->' + value : value);
  const markdown = (value: string) =>
    table
      ? '| name | id |\n|---|---|\n| a | ' + value + ' |'
      : '```' + (mermaid ? 'mermaid' : 'ts') + '\n' + source(value) + '\n```';
  const snapshot = (value: string) => (table ? 'name\tid\r\na\t' + value : source(value) + '\n');

  describe(kind + ' copy feedback', () => {
    let view: View;
    let clipboard: PropertyDescriptor | undefined;
    const writeText = vi.fn<(text: string) => Promise<void>>();
    beforeEach(async () => {
      clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      writeText.mockReset();
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      view = await mount();
      await view.render(markdown('B'));
    });
    afterEach(() => {
      if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
      else delete (navigator as { clipboard?: Clipboard }).clipboard;
      vi.useRealTimers();
    });

    const button = () =>
      view.container.querySelector<HTMLButtonElement>(
        timed ? `button[aria-label="${copy}"], button[aria-label="${copied}"]` : '.aimd-toolbar button'
      )!;
    const check = (result?: boolean) => {
      if (timed) expect(button().getAttribute('aria-label')).toBe(result ? copied : copy);
      else {
        expect(button().textContent).toBe(copy);
        expect(view.container.querySelector('[role=status]')?.textContent).toBe(
          result === undefined ? '' : result ? copied : 'Copy failed'
        );
      }
    };
    const click = async (value = 'B') => {
      const pending = Promise.withResolvers<void>();
      writeText.mockReturnValueOnce(pending.promise);
      const count = writeText.mock.calls.length;
      await view.flush(() => button().click());
      expect(writeText).toHaveBeenCalledTimes(count + 1);
      expect(writeText).toHaveBeenLastCalledWith(snapshot(value));
      return (ok: boolean) => view.flush(() => (ok ? pending.resolve() : pending.reject(new Error('denied'))));
    };

    test('keeps feedback across an append or equivalent table, then clears it on replacement', async () => {
      const finish = await click();
      await view.render(markdown(table ? '**B**' : 'BC'));
      await finish(true);
      check(true);
      await view.render(markdown(table ? '_B_' : 'BCD'));
      check(true);
      await view.render(markdown('X'));
      check();
      const replacement = await click('X');
      await replacement(true);
      check(true);
    });

    test.each([true, false])('discards an old result after replacement (success %s)', async (ok) => {
      const finish = await click();
      await view.render(markdown('X'));
      await finish(ok);
      check();
      const replacement = await click('X');
      await replacement(true);
      check(true);
    });

    test.each([
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ])('only the latest click counts in either order (first %s, latest %s)', async (old, latest) => {
      const first = await click();
      const second = await click();
      await first(old);
      check();
      await second(latest);
      check(latest);
      const third = await click();
      const fourth = await click();
      await fourth(latest);
      check(latest);
      await third(old);
      check(latest);
    });

    test('changing documents or remounting identical content discards outstanding writes', async () => {
      const finish = await click();
      await view.render(markdown('B'), 'other');
      // Returning to the original id must not revive its previous request.
      await view.render(markdown('B'));
      await finish(true);
      check();
      const again = await click();
      await view.render('');
      expect(button()).toBeNull();
      await view.render(markdown('B'));
      await again(true);
      check();
    });

    if (timed)
      test('only the current success starts a one-second confirmation', async () => {
        vi.useFakeTimers();
        const first = await click();
        await first(true);
        await view.flush(() => {
          vi.advanceTimersByTime(500);
        });
        const second = await click();
        await second(true);
        await view.flush(() => {
          vi.advanceTimersByTime(999);
        });
        check(true);
        await view.flush(() => {
          vi.advanceTimersByTime(1);
        });
        check();
      });
  });
}
