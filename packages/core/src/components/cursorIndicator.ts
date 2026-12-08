/** Pixel geometry of the default indicator at the measured character height. */
export function cursorIndicatorGeometry(height: number) {
  const dotSize = Math.max(4, Math.round(height * 0.45));
  const sideGap = Math.max(2, Math.round(dotSize * 0.25));
  // The ring grows into the reserved gap, leaving a sliver on each edge.
  const edgeKeep = Math.max(1, Math.round(sideGap / 3));
  const ringGrow = sideGap - edgeKeep;
  const ringDiameter = dotSize + 2 * ringGrow;
  const ringBorderWidth = Math.max(1.5, Math.round(ringDiameter * 0.12));
  const ringRestScale = Math.round((dotSize / ringDiameter) * 100) / 100;
  const marginTop = Math.round((height - dotSize) / 2);
  return { dotSize, sideGap, edgeKeep, ringGrow, ringDiameter, ringBorderWidth, ringRestScale, marginTop };
}

/** Silence after the last content mutation before the cursor shows a stall. */
export const CURSOR_STALL_MS = 5000;

export function cursorIndicatorState(lastMutationAt: number, checkedAt: number | null): 'streaming' | 'stalled' {
  return checkedAt !== null && checkedAt >= lastMutationAt + CURSOR_STALL_MS ? 'stalled' : 'streaming';
}

/** Notify at the mutation's deadline. Both timestamps use the performance clock. */
export function scheduleCursorStall(lastMutationAt: number, onStall: (deadline: number) => void): () => void {
  const deadline = lastMutationAt + CURSOR_STALL_MS;
  const delay = () => Math.max(0, Math.ceil(deadline - performance.now()));
  let timer = setTimeout(check, delay());
  function check() {
    // A browser timer may fire fractionally early. Only report a full stall.
    const remaining = delay();
    if (remaining > 0) timer = setTimeout(check, remaining);
    else onStall(deadline);
  }
  return () => clearTimeout(timer);
}
