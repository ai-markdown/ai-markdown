import { expect, it, vi } from 'vitest';
import { CURSOR_STALL_MS, cursorIndicatorGeometry, cursorIndicatorState, scheduleCursorStall } from './cursorIndicator';

it('stalls at the deadline and ignores a verdict from before the latest mutation', () => {
  const mutation = 100.5;
  const deadline = mutation + CURSOR_STALL_MS;
  expect(CURSOR_STALL_MS).toBe(5000);
  expect(cursorIndicatorState(mutation, null)).toBe('streaming');
  expect(cursorIndicatorState(mutation, deadline - 0.1)).toBe('streaming');
  expect(cursorIndicatorState(mutation, deadline)).toBe('stalled');
  expect(cursorIndicatorState(mutation + 1, deadline)).toBe('streaming');
});

it('rechecks early timers and cancels pending notifications', () => {
  vi.useFakeTimers();
  try {
    const now = vi.spyOn(performance, 'now').mockReturnValue(10);
    const notify = vi.fn();
    scheduleCursorStall(10, notify);
    now.mockReturnValue(5009.9);
    vi.advanceTimersByTime(5000);
    expect(notify).not.toHaveBeenCalled();
    now.mockReturnValue(5011);
    vi.advanceTimersByTime(1);
    expect(notify).toHaveBeenCalledWith(5010);
    const cancel = scheduleCursorStall(5011, notify);
    cancel();
    vi.runAllTimers();
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});

it.each([
  [2, 4, 2, 1, 1, 6, 1.5, 0.67, -1],
  [20, 9, 2, 1, 1, 11, 1.5, 0.82, 6],
  [50, 23, 6, 2, 4, 31, 4, 0.74, 14],
])(
  'computes the dot and ring geometry for a %i px character',
  (height, dotSize, sideGap, edgeKeep, ringGrow, ringDiameter, ringBorderWidth, ringRestScale, marginTop) => {
    expect(cursorIndicatorGeometry(height)).toEqual({
      dotSize,
      sideGap,
      edgeKeep,
      ringGrow,
      ringDiameter,
      ringBorderWidth,
      ringRestScale,
      marginTop,
    });
  }
);
