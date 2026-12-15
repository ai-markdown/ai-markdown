import { afterEach, expect, test, vi } from 'vitest';
import { observeImageOrder } from './imageOrder';

afterEach(() => vi.unstubAllGlobals());

test('without a browser the optional order watch has a safe cleanup', () => {
  vi.stubGlobal('MutationObserver', undefined);
  const moved = vi.fn();
  observeImageOrder([], moved)();
  expect(moved).not.toHaveBeenCalled();
});

test('one delivery reports a move once and follows the new path without watching unrelated subtrees', () => {
  const observed = new Set<object>();
  let deliver!: (records: { removedNodes: object[] }[]) => void;
  vi.stubGlobal(
    'MutationObserver',
    class {
      constructor(callback: typeof deliver) {
        deliver = callback;
      }
      observe(node: object, options: unknown) {
        expect(options).toEqual({ childList: true });
        observed.add(node);
      }
      disconnect() {
        observed.clear();
      }
    }
  );
  const root = {};
  const section = { parentNode: root };
  const left = { parentNode: section },
    right = { parentNode: section };
  const a = { parentNode: left },
    b = { parentNode: right };
  const moved = vi.fn();
  const stop = observeImageOrder(
    [a, b].map((id) => ({ id, src: 'photo', alt: '', precedes: () => false })),
    moved
  );
  expect([...observed]).toEqual([left, section, root, right]);
  deliver([{ removedNodes: [] }, { removedNodes: [{}] }]);
  expect(moved).not.toHaveBeenCalled();

  const replacement = { parentNode: section };
  a.parentNode = replacement;
  deliver([{ removedNodes: [a] }, { removedNodes: [left, right] }]);
  expect(moved).toHaveBeenCalledTimes(1);
  expect(observed.has(replacement)).toBe(true);
  expect(observed.has(left)).toBe(false);
  deliver([{ removedNodes: [replacement] }]);
  expect(moved).toHaveBeenCalledTimes(2);
  stop();
  expect(observed.size).toBe(0);
});
