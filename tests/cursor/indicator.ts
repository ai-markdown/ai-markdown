import { expect } from 'vitest';

/** Check the static rendering in both adapters without loading any CSS. */
export function expectIndicator(shell: Element, state: 'streaming' | 'stalled') {
  const indicator = shell.querySelector<HTMLElement>('[data-aimd-streaming-indicator]')!;
  expect(indicator.tagName).toBe('SPAN');
  expect(indicator.dataset.aimdStreamingIndicator).toBe(state);
  expect(indicator.style).toMatchObject({ width: '13px', height: '9px', marginTop: '6px' });
  const dot = indicator.querySelector<HTMLElement>(':scope > .aimd-cursor-dot')!;
  expect(dot.style).toMatchObject({
    width: '9px',
    height: '9px',
    left: '2px',
    opacity: state === 'streaming' ? '1' : '0',
  });
  expect(dot.style.backgroundColor.toLowerCase()).toBe('currentcolor');
  const ring = indicator.querySelector<HTMLElement>(':scope > .aimd-cursor-ring')!;
  expect(ring.style).toMatchObject({
    width: '11px',
    height: '11px',
    left: '1px',
    top: '-1px',
    opacity: state === 'stalled' ? '1' : '0',
    transform: state === 'stalled' ? 'scale(1)' : 'scale(0.82)',
  });
  const track = ring.firstElementChild as HTMLElement;
  expect(track.style.opacity).toBe('0.25');
  expect(track.style.borderColor.toLowerCase()).toBe('currentcolor');
  const accent = ring.querySelector<HTMLElement>(':scope > .aimd-cursor-accent')!;
  expect(accent.style.borderTopColor.toLowerCase()).toBe('currentcolor');
  expect(accent.style).toMatchObject({ borderWidth: '1.5px', borderStyle: 'solid' });
}
