/** Convert viewport rectangles into local offsets and character dimensions.
 * Anchor an RTL indicator to the right edge and an LTR indicator to the left.
 * Uniform ancestor scaling is supported. Rotation and skew are not. */
export function cursorPlacement(
  character: { left: number; right: number; top: number; width: number; height: number },
  wrapper: { left: number; right: number; top: number; width: number },
  layout: { offsetWidth: number; clientWidth: number; rtl: boolean }
) {
  const { offsetWidth, clientWidth, rtl } = layout;
  // Bounding rectangles include transforms. CSS translations and sizes are local.
  const scale = offsetWidth > 0 && wrapper.width > 0 ? wrapper.width / offsetWidth : 1;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const height = Math.round(character.height / scale);
  if (!Number.isFinite(height) || height <= 0) return null;
  const gap = 4;
  let x = (rtl ? character.left - gap - wrapper.right : character.right + gap - wrapper.left) / scale;
  if (clientWidth > 0) {
    const limit = clientWidth - 1;
    x = rtl ? Math.max(-limit, Math.min(0, x)) : Math.min(limit, Math.max(0, x));
  }
  return { x, y: (character.top - wrapper.top) / scale, width: Math.round(character.width / scale), height };
}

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
