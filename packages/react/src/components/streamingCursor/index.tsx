/**
 * Streaming cursor — positioner shell and default indicator.
 *
 * The shell (`AIMarkdownStreamingCursor`) is a self-contained component
 * mounted via the `streamingCursor` slot on `<AIMarkdown>`. It never moves
 * in the React tree; what moves is the visual position of the indicator:
 * the shell detects the last character of the rendered content, measures it
 * with the Range API, and translates an absolutely-positioned holder to sit
 * right after it. Pixels are moved, not DOM nodes — the shell never enters
 * any React-managed container, so there is no DOM-ownership friction and
 * select-all/copy never picks the cursor up.
 *
 * Engine coupling is zero by construction: the content string, the parse
 * pipeline (hast, splice contract), and the block-memo cache are untouched.
 * Worst cases are cosmetic (a one-frame offset, a conservative hide) and
 * self-heal on the next observer callback.
 *
 * Update channels (see https://ai-markdown.github.io/docs/guides/streaming-cursor/):
 * - Position (x, y) never enters React state. It changes on every token and
 *   must land in the same frame as the content change, so it is applied
 *   imperatively inside the observer callback — MutationObserver callbacks
 *   run as microtasks BEFORE paint, which is what makes the reposition
 *   flicker-free.
 * - `width`/`height` enter indicator props with an equality short-circuit.
 * - `lastMutationAt` updates once per mutation batch; the indicator is a
 *   leaf, so the per-token leaf re-render is negligible and lets the
 *   indicator reset its stall timer with a plain `useEffect`.
 *
 * @module components/streamingCursor
 */

import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { cursorIndicatorGeometry, cursorIndicatorState, scheduleCursorStall } from '@ai-markdown/core/components';
import { detectAnchorTextNode } from './detectAnchor';

/** Props the shell injects into the indicator (the actual visual layer). */
export interface AIMarkdownStreamingIndicatorProps {
  /**
   * Rendered height (px) of the last character at the anchor. Indicators
   * use it to match the current line's text size — taller on headings,
   * shorter on body text.
   */
  height: number;
  /**
   * Rendered width (px) of the last character at the anchor. Block-style
   * cursors (e.g. `▍`) can use it to align with the character cell.
   */
  width: number;
  /** Timestamp of the most recent content mutation (`performance.now()` basis). */
  lastMutationAt: number;
}

export type AIMarkdownStreamingIndicatorComponent = ComponentType<AIMarkdownStreamingIndicatorProps>;

export interface AIMarkdownStreamingCursorProps {
  /**
   * The indicator component the shell positions and feeds with
   * {@link AIMarkdownStreamingIndicatorProps}. Defaults to the built-in
   * blinking circle. Bind a custom one at module scope:
   *
   * ```tsx
   * const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;
   * <AIMarkdown streamingCursor={MyCursor} ... />
   * ```
   */
  indicator?: AIMarkdownStreamingIndicatorComponent | undefined;
}

/** Horizontal gap (px) between the last character and the indicator. */
const ANCHOR_GAP = 4;

const WRAPPER_STYLE: CSSProperties = {
  position: 'relative',
  display: 'block',
  width: '100%',
  height: 0,
  margin: 0,
  padding: 0,
};

/**
 * All positioning keys (`display`, `transform`, `left`, `right`) are
 * written imperatively in `measure()`/`hide()` and deliberately do NOT
 * appear in this style object — React's style diff only touches keys it
 * has seen in the prop, so it can never clobber the imperative values, no
 * matter how the object is created. Before the first measurement the
 * holder is empty (the indicator mounts only once an anchor state exists),
 * so nothing is visible without an explicit `display: none`.
 */
const HOLDER_STYLE: CSSProperties = {
  position: 'absolute',
  top: 0,
  pointerEvents: 'none',
};

interface AnchorMeasure {
  rect: DOMRect;
  rtl: boolean;
}

/**
 * Measure the last non-whitespace character of the anchor text node.
 * Selects the character (not a collapsed end-point) because collapsed
 * ranges return an empty `getClientRects()` list in some engines; the last
 * rect wins when the character straddles a soft wrap. Returns null when the
 * environment cannot measure (jsdom) or the rect is degenerate.
 */
function measureAnchor(anchor: Text): AnchorMeasure | null {
  const data = anchor.data;
  const trimmedLength = data.replace(/\s+$/, '').length;
  if (trimmedLength === 0) return null;
  const doc = anchor.ownerDocument;
  const win = doc?.defaultView;
  if (!doc || !win) return null;
  // Range offsets are UTF-16 code units. An emoji tail (astral plane) would
  // otherwise select only the low surrogate and measure a degenerate
  // half-glyph rect — step back to the full code point. Multi-code-point
  // grapheme clusters (ZWJ sequences, combining marks) still anchor to
  // their last code point; acceptable, the rect stays on the glyph.
  let start = trimmedLength - 1;
  const lastUnit = data.charCodeAt(trimmedLength - 1);
  if (lastUnit >= 0xdc00 && lastUnit <= 0xdfff && trimmedLength >= 2) {
    const prevUnit = data.charCodeAt(trimmedLength - 2);
    if (prevUnit >= 0xd800 && prevUnit <= 0xdbff) start = trimmedLength - 2;
  }
  let rects: DOMRectList;
  try {
    const range = doc.createRange();
    range.setStart(anchor, start);
    range.setEnd(anchor, trimmedLength);
    rects = range.getClientRects();
  } catch {
    // Range measurement unavailable (e.g. jsdom) — hide rather than guess.
    return null;
  }
  if (!rects || rects.length === 0) return null;
  const rect = rects[rects.length - 1];
  if (rect.width === 0 && rect.height === 0) return null;
  const parent = anchor.parentElement;
  const rtl = parent ? win.getComputedStyle(parent).direction === 'rtl' : false;
  return { rect, rtl };
}

function DefaultStreamingIndicator({ height, lastMutationAt }: AIMarkdownStreamingIndicatorProps) {
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  useEffect(() => scheduleCursorStall(lastMutationAt, setCheckedAt), [lastMutationAt]);
  const state = cursorIndicatorState(lastMutationAt, checkedAt);
  const stalled = state === 'stalled';
  const { dotSize, sideGap, edgeKeep, ringGrow, ringDiameter, ringBorderWidth, ringRestScale, marginTop } =
    cursorIndicatorGeometry(height);
  const ringLayer: CSSProperties = {
    position: 'absolute',
    inset: 0,
    boxSizing: 'border-box',
    borderRadius: '50%',
    borderStyle: 'solid',
    borderWidth: ringBorderWidth,
  };
  return (
    <span
      className="aimd-cursor-indicator"
      data-aimd-streaming-indicator={state}
      style={{
        display: 'block',
        position: 'relative',
        width: dotSize + 2 * sideGap,
        height: dotSize,
        marginTop,
        userSelect: 'none',
      }}
    >
      <span
        className="aimd-cursor-dot"
        style={{
          position: 'absolute',
          top: 0,
          left: sideGap,
          width: dotSize,
          height: dotSize,
          borderRadius: '50%',
          backgroundColor: 'currentColor',
          opacity: stalled ? 0 : 1,
        }}
      />
      <span
        className="aimd-cursor-ring"
        style={{
          position: 'absolute',
          top: -ringGrow,
          left: edgeKeep,
          width: ringDiameter,
          height: ringDiameter,
          opacity: stalled ? 1 : 0,
          transform: `scale(${stalled ? 1 : ringRestScale})`,
        }}
      >
        <span style={{ ...ringLayer, borderColor: 'currentColor', opacity: 0.25 }} />
        <span
          className="aimd-cursor-accent"
          style={{ ...ringLayer, borderColor: 'transparent', borderTopColor: 'currentColor' }}
        />
      </span>
    </span>
  );
}

/**
 * Positioner shell. Renders a zero-height wrapper (the coordinate base and
 * the handle to the content root via `parentElement`), detects the anchor,
 * and keeps the indicator positioned through three pre-paint signal
 * sources: a MutationObserver on the content root (tokens, tail-block
 * morphs), a ResizeObserver (reflow from container width changes), and
 * `document.fonts.ready` (one re-measure after font swap). Detection
 * failure hides the indicator; the next mutation re-detects.
 *
 * SSR renders the (invisible) wrapper only — detection needs a real DOM, so
 * the indicator appears after the first client-side measurement.
 */
export const AIMarkdownStreamingCursor = ({
  indicator: Indicator = DefaultStreamingIndicator,
}: AIMarkdownStreamingCursorProps) => {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const holderRef = useRef<HTMLSpanElement>(null);
  const [anchorState, setAnchorState] = useState<AIMarkdownStreamingIndicatorProps | null>(null);
  const anchorStateRef = useRef<AIMarkdownStreamingIndicatorProps | null>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const root = wrapper?.parentElement;
    if (!wrapper || !root) return;

    const hide = () => {
      const holder = holderRef.current;
      if (holder) holder.style.display = 'none';
      if (anchorStateRef.current !== null) {
        anchorStateRef.current = null;
        setAnchorState(null);
      }
    };

    const measure = (isMutation: boolean) => {
      const holder = holderRef.current;
      if (!holder) return;
      const anchor = detectAnchorTextNode(root, wrapper);
      const measured = anchor && measureAnchor(anchor);
      if (!measured) {
        hide();
        return;
      }
      const wrapperRect = wrapper.getBoundingClientRect();
      // Ancestor `transform: scale` correction: client rects are measured in
      // post-transform pixels, but `translate()` applies in the wrapper's
      // LOCAL units — under a scaled ancestor (entrance animations, zoom
      // wrappers) the raw delta would be scaled twice. `offsetWidth` is the
      // local layout width, so the ratio recovers the effective scale.
      // Rotation/skew ancestors remain unsupported (see proposal, 已知边界).
      const localWidth = wrapper.offsetWidth;
      const scale = localWidth > 0 && wrapperRect.width > 0 ? wrapperRect.width / localWidth : 1;
      if (!Number.isFinite(scale) || scale <= 0) {
        hide();
        return;
      }
      const { rect, rtl } = measured;
      const maxX = wrapper.clientWidth;
      let x: number;
      if (rtl) {
        // Right-anchor: the holder's RIGHT edge lands at (char left − gap),
        // so the indicator grows leftward, away from the text. With
        // `left: auto; right: 0` the untranslated right edge sits at the
        // wrapper's right edge; the translate is the (negative) distance
        // from there, in local units.
        x = (rect.left - ANCHOR_GAP - wrapperRect.right) / scale;
        if (maxX > 0) x = Math.min(0, Math.max(x, -(maxX - 1)));
        holder.style.left = 'auto';
        holder.style.right = '0px';
      } else {
        x = (rect.right + ANCHOR_GAP - wrapperRect.left) / scale;
        if (maxX > 0) x = Math.max(0, Math.min(x, maxX - 1));
        holder.style.left = '0px';
        holder.style.right = 'auto';
      }
      const y = (rect.top - wrapperRect.top) / scale;
      holder.style.display = 'block';
      holder.style.transform = `translate(${x}px, ${y}px)`;
      // The indicator is drawn inside the scaled subtree, so it takes local sizes.
      const width = Math.round(rect.width / scale);
      const height = Math.round(rect.height / scale);
      const prev = anchorStateRef.current;
      const lastMutationAt = isMutation || !prev ? performance.now() : prev.lastMutationAt;
      if (!prev || prev.width !== width || prev.height !== height || prev.lastMutationAt !== lastMutationAt) {
        const next = { width, height, lastMutationAt };
        anchorStateRef.current = next;
        setAnchorState(next);
      }
    };

    measure(true);

    const mutationObserver = new MutationObserver((records) => {
      // The shell's own subtree mutates when the indicator mounts/unmounts;
      // those records must not reset the stall clock or re-trigger work.
      if (records.every((record) => wrapper.contains(record.target))) return;
      measure(true);
    });
    // Two documented semantics of this observer:
    // - The stall clock counts ANY non-wrapper mutation under the content
    //   root as activity (a mermaid repaint, a coordinated footer
    //   re-render) — "the message is alive", not strictly "new tokens
    //   arrived".
    // - Attribute-only changes are a known blind spot: a class swap that
    //   re-wraps text without childList/characterData records moves the
    //   anchor with no callback; the cursor self-heals on the next
    //   mutation. `attributes: true` was deliberately not enabled — it
    //   would fire on every imperative style write of sibling instances.
    mutationObserver.observe(root, { childList: true, characterData: true, subtree: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => measure(false));
      resizeObserver.observe(root);
    }

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure(false);
    });

    return () => {
      cancelled = true;
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
    };
  }, []);

  return (
    <span ref={wrapperRef} data-aimd-streaming-cursor="" aria-hidden="true" style={WRAPPER_STYLE}>
      <span ref={holderRef} style={HOLDER_STYLE}>
        {anchorState ? <Indicator {...anchorState} /> : null}
      </span>
    </span>
  );
};
