import { expect, test } from 'vitest';

function incrementalHighlighter(events: string[]) {
  return {
    languageFormat: (language: string) => language,
    highlight() {
      throw new Error('unexpected stateless highlight');
    },
    createSession() {
      events.push('start');
      return {
        highlight({ code }: { code: string }) {
          events.push(code.trim());
          return { tokens: [{ text: code }] };
        },
        dispose: () => events.push('stop'),
      };
    },
  };
}

interface View {
  container: HTMLElement;
  render(visible: boolean, code: string): Promise<void>;
}

/** Disable the display throttle so each hidden append would reach a live backend. */
export function highlightLifecycleTests(
  mount: (options: { highlightIntervalMs: number; highlighter: ReturnType<typeof incrementalHighlighter> }) => View
) {
  test('hiding a block stops incremental work and revealing it processes only the latest source', async () => {
    const events: string[] = [];
    const { container, render } = mount({ highlightIntervalMs: 0, highlighter: incrementalHighlighter(events) });
    await render(true, 'one');
    expect(events).toEqual(['start', 'one']);
    await render(false, 'one');
    expect(events).toEqual(['start', 'one', 'stop']);
    await render(false, 'one more');
    await render(false, 'one more two');
    expect(events).toEqual(['start', 'one', 'stop']);
    await render(true, 'one more two');
    expect(events).toEqual(['start', 'one', 'stop', 'start', 'one more two']);
    expect(container.querySelector('code span')?.textContent?.trim()).toBe('one more two');
  });
}
