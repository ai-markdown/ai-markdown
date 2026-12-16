import {
  computed,
  shallowRef,
  onBeforeUnmount,
  watch,
  defineComponent,
  h,
  ref,
  toValue,
  type DefineComponent,
  type HTMLAttributes,
  type MaybeRefOrGetter,
  type PropType,
} from 'vue';
import {
  createDiagramController,
  mermaidAppearanceKey,
  resolveDiagramInterval,
  type DiagramInput,
  type DiagramRequest,
  type DiagramState,
  type DiagramView,
} from '@ai-markdown/core/components';
import { applyDiagramPalette } from './diagramPalette';
import { useViewPhase } from '../activeMount';

const toRequest = (next: DiagramInput): DiagramRequest => ({
  code: next.code,
  dark: next.colorScheme === 'dark',
  streaming: next.streaming,
  active: next.active,
  interval: resolveDiagramInterval(next.intervalMs),
  theme: next.theme,
  look: next.look,
  anchor: next.anchor,
});

/**
 * Why: defer engine work until mount and isolate stale diagram attempts.
 * Recommended pattern: keep the loader stable and render `state.value.view` in DiagramViewport.
 * Footguns: replacing the loader, fallback or reset key starts a new session.
 */
export function useDiagram(source: MaybeRefOrGetter<DiagramInput>) {
  const input = computed(() => {
    const { load, fallback, resetKey, code, colorScheme, streaming, active, intervalMs, theme, look, anchor } =
      toValue(source);
    // Track nested reactive theme fields. Core compares this same key before starting an attempt.
    mermaidAppearanceKey(theme, look, colorScheme === 'dark');
    return { load, fallback, resetKey, code, colorScheme, streaming, active, intervalMs, theme, look, anchor };
  });
  const session = shallowRef<{
    load: DiagramInput['load'];
    fallback: DiagramInput['fallback'];
    resetKey: string;
    controller: ReturnType<typeof createDiagramController>;
  }>();
  const snapshot = shallowRef<DiagramState>({ view: { kind: 'source' }, loadFailed: false });
  const initial: DiagramState = { view: { kind: 'source' }, loadFailed: false };
  const matches = () =>
    session.value?.load === input.value.load &&
    session.value?.fallback === input.value.fallback &&
    session.value?.resetKey === input.value.resetKey;
  const state = computed(() => (matches() ? snapshot.value : initial));
  // Keep the rendered view and inputs. Only attempts and timers stop while cached.
  const phase = useViewPhase(() => session.value?.controller.dispose());
  watch(
    [input, phase],
    ([next, state]) => {
      if (state !== 'active') return;
      if (!matches()) {
        session.value?.controller.dispose();
        snapshot.value = initial;
        const controller = createDiagramController(
          next.load,
          (value) => {
            if (session.value?.controller === controller) snapshot.value = value;
          },
          next.fallback
        );
        session.value = { load: next.load, fallback: next.fallback, resetKey: next.resetKey, controller };
      }
      session.value!.controller.update(toRequest(next));
    },
    { flush: 'post' }
  );
  onBeforeUnmount(() => {
    session.value = undefined;
  });
  return {
    state,
    retry: () => {
      if (phase.value === 'active' && matches() && session.value) {
        const next = input.value;
        session.value.controller.update(toRequest(next));
        session.value.controller.retry();
      }
    },
  };
}

/** The host div accepts native attributes. The diagram binding owns its contents. */
export interface DiagramViewportProps extends Omit<HTMLAttributes, 'innerHTML'> {
  view: DiagramView;
}
export const DiagramViewport = defineComponent({
  name: 'DiagramViewport',
  props: { view: { type: Object as PropType<DiagramView>, required: true } },
  setup(props) {
    const target = ref<HTMLElement>();
    let cleanup: void | (() => void);
    const clear = () => {
      try {
        cleanup?.();
      } finally {
        cleanup = undefined;
        target.value?.replaceChildren();
      }
    };
    const phase = useViewPhase(clear);
    const install = () => {
      if (phase.value !== 'active') return;
      clear();
      const host = target.value,
        view = props.view;
      if (!host || view.kind !== 'diagram') return;
      try {
        host.innerHTML = view.svg;
        applyDiagramPalette(host, view);
        cleanup = view.bind?.(host);
      } catch (error) {
        host.replaceChildren();
        if (view.onBindError) view.onBindError(error);
        else throw error;
      }
    };
    watch([phase, () => props.view, target], install, { flush: 'post' });
    return () => h('div', { ref: target });
  },
}) as DefineComponent<DiagramViewportProps>;
export { createPeleLoader, createOndineLoader, preloadDiagramEngine } from '@ai-markdown/core/components';
export type {
  DiagramAnchor,
  DiagramInput,
  DiagramState,
  DiagramView,
  DiagramEngineLoader,
  MermaidLook,
  MermaidTheme,
  MermaidThemeName,
  MermaidThemeSide,
} from '@ai-markdown/core/components';
