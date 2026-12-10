/**
 * Where mermaid measures a diagram. Without a container, `mermaid.render`
 * appends an unstyled `<div><svg width="100%">` to the end of `document.body`:
 * it is in normal flow, 150px tall, and can push the page past the viewport
 * (a scrollbar appears and the layout shifts sideways for a few frames; with
 * mermaid 12's default ELK layout, which yields mid-render, it is painted).
 *
 * A stage is a dedicated zero-height layer passed as `render`'s container. It
 * sits in the host's anchor, so the measurement sees the width and fonts the
 * diagram is shown with, and it never adds scrollable overflow. Mermaid clears
 * the container it is given, so the anchor itself is never passed.
 *
 * Structural types keep core free of DOM libs.
 */

/** The element a diagram is shown in. A real `Element` satisfies it. */
export interface DiagramAnchor {
  readonly isConnected: boolean;
  readonly clientWidth: number;
  getClientRects(): { readonly length: number };
  getRootNode(): unknown;
  appendChild(node: never): unknown;
}

interface StageElement {
  readonly isConnected: boolean;
  style: { cssText: string };
  setAttribute(name: string, value: string): void;
  getClientRects(): { readonly length: number };
  remove(): void;
}
interface StageGlobals {
  document?:
    | {
        createElement(tagName: 'div'): StageElement;
        body: { appendChild(node: StageElement): unknown } | null;
        documentElement: { clientWidth: number };
      }
    | undefined;
  getComputedStyle?: ((element: never) => { paddingLeft: string; paddingRight: string }) | undefined;
}

const LAYER =
  'height:0;overflow:hidden;margin:0;padding:0;border:0;box-sizing:border-box;' +
  'visibility:hidden;pointer-events:none;contain:strict;';

/** The anchor's content width, or 0 when it cannot be measured in. */
function contentWidth(anchor: DiagramAnchor, globals: StageGlobals): number {
  const style = globals.getComputedStyle?.(anchor as never);
  const padding = style ? (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) : 0;
  return anchor.clientWidth - padding;
}

export interface DiagramStage {
  /** Pass to `render` as its container. */
  readonly element: object;
  /** Removes the layer. True when a layer in the anchor left the page or was hidden while mermaid measured in it. */
  close(): boolean;
}

/**
 * Opens a stage in `anchor`, or at the top of the global document's body when
 * the anchor cannot be measured in: missing, detached, `display:none`, zero
 * width, or in another root (a shadow root or another document). Mermaid looks
 * its nodes up with the global `document`, so a stage anywhere else would not
 * be found. Undefined without a DOM.
 */
export function openDiagramStage(anchor: DiagramAnchor | null | undefined): DiagramStage | undefined {
  const globals = globalThis as StageGlobals;
  const doc = globals.document;
  if (!doc) return undefined;
  const element = doc.createElement('div');
  element.setAttribute('aria-hidden', 'true');
  const width =
    anchor && anchor.isConnected && anchor.getClientRects().length > 0 && anchor.getRootNode() === doc
      ? contentWidth(anchor, globals)
      : 0;
  const inAnchor = Boolean(anchor && width > 0);
  if (anchor && inAnchor) {
    // Static position: the layer stays at the start of the anchor's content box.
    element.style.cssText = `position:absolute;width:${width}px;${LAYER}`;
    anchor.appendChild(element as never);
  } else {
    if (!doc.body) return undefined;
    element.style.cssText = `position:fixed;top:0;inset-inline-start:0;width:${doc.documentElement.clientWidth}px;${LAYER}`;
    doc.body.appendChild(element);
  }
  // A laid-out layer has one client rect even at zero height. Environments without
  // layout (jsdom) report none from the start, so only a change counts as hidden.
  // A layer in the body is already the fallback: it never counts as lost.
  const laidOut = inAnchor && element.getClientRects().length > 0;
  return {
    element,
    close() {
      const lost = inAnchor && (!element.isConnected || (laidOut && element.getClientRects().length === 0));
      element.remove();
      return lost;
    },
  };
}
