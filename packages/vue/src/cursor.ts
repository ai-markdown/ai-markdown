import {
  type Component,
  type CSSProperties,
  type DefineComponent,
  type PropType,
  defineComponent,
  h,
  ref,
  toRaw,
  watchEffect,
} from 'vue';
import { footnoteSafeId } from '@ai-markdown/engine';
import {
  cursorPlacement,
  cursorIndicatorGeometry,
  cursorIndicatorState,
  cursorMayEnter,
  scheduleCursorStall,
} from '@ai-markdown/core/components';
import { onActiveMount } from './activeMount';

export interface AIMarkdownStreamingIndicatorProps {
  /** Measured character dimensions in local pixels. */
  height: number;
  width: number;
  /** Performance timestamp when the indicator appeared or content last changed. */
  lastMutationAt: number;
}

export type AIMarkdownStreamingIndicatorComponent = Component<AIMarkdownStreamingIndicatorProps>;

export interface AIMarkdownStreamingCursorProps {
  /** Visual component positioned by the shell. Defaults to the dot and ring. */
  indicator?: AIMarkdownStreamingIndicatorComponent | undefined;
}

const DefaultStreamingIndicator = defineComponent({
  props: {
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    lastMutationAt: { type: Number, required: true },
  },
  setup(props) {
    const checkedAt = ref<number | null>(null);
    watchEffect((onCleanup) => {
      const cancel = scheduleCursorStall(props.lastMutationAt, (deadline) => {
        checkedAt.value = deadline;
      });
      onCleanup(cancel);
    });
    return () => {
      const state = cursorIndicatorState(props.lastMutationAt, checkedAt.value);
      const stalled = state === 'stalled';
      const { dotSize, sideGap, edgeKeep, ringGrow, ringDiameter, ringBorderWidth, ringRestScale, marginTop } =
        cursorIndicatorGeometry(props.height);
      const ringLayer: CSSProperties = {
        position: 'absolute',
        inset: 0,
        boxSizing: 'border-box',
        borderRadius: '50%',
        borderStyle: 'solid',
        borderWidth: `${ringBorderWidth}px`,
      };
      return h(
        'span',
        {
          'data-aimd-streaming-indicator': state,
          style: {
            display: 'block',
            position: 'relative',
            width: `${dotSize + 2 * sideGap}px`,
            height: `${dotSize}px`,
            marginTop: `${marginTop}px`,
            userSelect: 'none',
          },
        },
        [
          h('span', {
            class: 'aimd-cursor-dot',
            style: {
              position: 'absolute',
              top: 0,
              left: `${sideGap}px`,
              width: `${dotSize}px`,
              height: `${dotSize}px`,
              borderRadius: '50%',
              backgroundColor: 'currentColor',
              opacity: stalled ? 0 : 1,
            },
          }),
          h(
            'span',
            {
              class: 'aimd-cursor-ring',
              style: {
                position: 'absolute',
                top: `${-ringGrow}px`,
                left: `${edgeKeep}px`,
                width: `${ringDiameter}px`,
                height: `${ringDiameter}px`,
                opacity: stalled ? 1 : 0,
                transform: `scale(${stalled ? 1 : ringRestScale})`,
              },
            },
            [
              h('span', { style: { ...ringLayer, borderColor: 'currentColor', opacity: 0.25 } }),
              h('span', {
                class: 'aimd-cursor-accent',
                style: { ...ringLayer, borderColor: 'transparent', borderTopColor: 'currentColor' },
              }),
            ]
          ),
        ]
      );
    };
  },
});

// Constant objects: Vue skips a style it has already applied, so the offsets
// measure() writes on the holder are never overwritten by a re-render.
const shellStyle: CSSProperties = {
  position: 'relative',
  display: 'block',
  height: 0,
  width: '100%',
  margin: 0,
  padding: 0,
};
const holderStyle: CSSProperties = { position: 'absolute', top: 0, pointerEvents: 'none' };

/** Whether a child can hold the tail: visible text, or an element that is not cursor or footnote furniture. */
function isTail(child: ChildNode, marker: Element): boolean {
  if (child === marker || child.nodeType === Node.COMMENT_NODE) return false;
  if (child.nodeType === Node.TEXT_NODE) return !!child.textContent?.trim();
  return child instanceof Element && !child.matches('[data-footnotes], [data-footnote-backref], [data-aimd-tail-kind]');
}

/** Vue owns layout observation; engine/core never read browser globals. */
export const AIMarkdownStreamingCursor = defineComponent({
  name: 'AIMarkdownStreamingCursor',
  props: {
    indicator: [Object, Function] as PropType<AIMarkdownStreamingIndicatorComponent>,
  },
  setup(props) {
    const shell = ref<HTMLElement>();
    const holder = ref<HTMLElement>();
    const height = ref(0);
    const width = ref(0);
    const lastMutationAt = ref(0);
    let mutation: MutationObserver | undefined;
    let resize: ResizeObserver | undefined;
    let frame: number | undefined;
    let root: HTMLElement | null = null;
    let attachment = 0;
    const schedule = () => {
      const win = root?.ownerDocument.defaultView;
      if (!win || frame !== undefined) return;
      if (!win.requestAnimationFrame) return measure();
      frame = win.requestAnimationFrame(() => {
        frame = undefined;
        measure();
      });
    };
    // The indicator is mounted only while there is a place to show it, so a
    // hidden cursor runs no stall timer.
    const hide = () => {
      height.value = 0;
    };
    function measure() {
      const marker = shell.value;
      const positioned = holder.value;
      if (!marker || !positioned || !root) return;
      const signal = root.querySelector<HTMLElement>(':scope > [data-aimd-tail-kind]');
      if (signal?.dataset.aimdTailKind === 'invisible-def') return hide();
      let target: Element = root;
      if (signal?.dataset.aimdTailKind === 'footnote-def') {
        const id = `${signal.dataset.aimdClobberPrefix}fn-${footnoteSafeId(signal.dataset.aimdTailLabel ?? '')}`;
        const li = Array.from(root.querySelectorAll(':scope > [data-footnotes] > ol > li')).find(
          (node) => node.id === id
        );
        if (!li) return hide();
        target = li;
      }
      // Follow only the actual trailing branch. A code/math/image tail hides
      // the cursor rather than pointing at an earlier paragraph.
      let node: Node | undefined = target;
      while (node?.nodeType === Node.ELEMENT_NODE) {
        const element = node as Element;
        // The content root is where the walk starts, not an element it
        // decides to enter: only the elements below the root are asked.
        if (element !== root && !cursorMayEnter(element)) return hide();
        let last: ChildNode | null = element.lastChild;
        while (last && !isTail(last, marker)) last = last.previousSibling;
        node = last ?? undefined;
      }
      if (!node || node.nodeType !== Node.TEXT_NODE) return hide();
      const doc = node.ownerDocument;
      const win = doc?.defaultView;
      const data = (node as Text).data;
      const end = data.trimEnd().length;
      if (!doc || !win || !end) return hide();
      // Range offsets count UTF-16 units. Keep a trailing surrogate pair together.
      const start = end - ((data.codePointAt(end - 2) ?? 0) > 0xffff ? 2 : 1);
      let rects: DOMRectList;
      try {
        const range = doc.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        rects = range.getClientRects();
      } catch {
        // Environments without layout can still render the text.
        return hide();
      }
      const rect = rects?.[rects.length - 1];
      if (!rect) return hide();
      const rtl = !!node.parentElement && win.getComputedStyle(node.parentElement).direction === 'rtl';
      const placement = cursorPlacement(rect, marker.getBoundingClientRect(), {
        offsetWidth: marker.offsetWidth,
        clientWidth: marker.clientWidth,
        rtl,
      });
      if (!placement) return hide();
      const { x, y } = placement;
      positioned.style.left = rtl ? 'auto' : '0px';
      positioned.style.right = rtl ? '0px' : 'auto';
      positioned.style.transform = `translate(${x}px, ${y}px)`;
      if (!height.value) lastMutationAt.value = performance.now();
      width.value = placement.width;
      height.value = placement.height;
    }
    function attach() {
      if (root) return schedule();
      root = shell.value?.parentElement ?? null;
      if (!root) return;
      const token = ++attachment;
      mutation = new MutationObserver((records) => {
        if (!root || records.every((record) => shell.value?.contains(record.target))) return;
        lastMutationAt.value = performance.now();
        measure();
      });
      mutation.observe(root, { childList: true, characterData: true, subtree: true });
      if (typeof ResizeObserver !== 'undefined') {
        resize = new ResizeObserver(schedule);
        resize.observe(root);
      }
      root.ownerDocument.fonts?.ready.then(() => {
        if (attachment === token) measure();
      });
      root.ownerDocument.defaultView?.addEventListener('resize', schedule);
      root.addEventListener('scroll', schedule, true);
      schedule();
    }
    function detach() {
      if (!root) return;
      attachment++;
      mutation?.disconnect();
      resize?.disconnect();
      mutation = resize = undefined;
      if (frame !== undefined) root.ownerDocument.defaultView?.cancelAnimationFrame?.(frame);
      frame = undefined;
      root.ownerDocument.defaultView?.removeEventListener('resize', schedule);
      root.removeEventListener('scroll', schedule, true);
      root = null;
      hide();
    }
    onActiveMount(attach, detach);
    return () =>
      h(
        'span',
        {
          ref: shell,
          'data-aimd-streaming-cursor': '',
          'aria-hidden': 'true',
          style: shellStyle,
        },
        [
          h(
            'span',
            { ref: holder, style: holderStyle },
            height.value
              ? [
                  h(toRaw(props.indicator) ?? DefaultStreamingIndicator, {
                    height: height.value,
                    width: width.value,
                    lastMutationAt: lastMutationAt.value,
                  }),
                ]
              : []
          ),
        ]
      );
  },
}) as DefineComponent<AIMarkdownStreamingCursorProps>;
