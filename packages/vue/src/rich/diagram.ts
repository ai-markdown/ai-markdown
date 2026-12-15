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
import { onActiveMount } from '../activeMount';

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
  const mounted = ref(false);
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
  watch(
    [input, mounted],
    ([next, ready]) => {
      if (!ready) return;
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
  // A KeepAlive-cached view stops without dropping its session: the diagram on
  // screen and its inputs survive, so coming back does not render again.
  const stop = () => {
    mounted.value = false;
    session.value?.controller.dispose();
  };
  onActiveMount(() => {
    mounted.value = true;
  }, stop);
  // `onActiveMount` stops in `onUnmounted`, after this hook: dispose first, then drop the session.
  onBeforeUnmount(() => {
    stop();
    session.value = undefined;
  });
  return {
    state,
    retry: () => {
      if (mounted.value && matches() && session.value) {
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
    const install = () => {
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
    watch(() => [props.view, target.value], install, { flush: 'post' });
    onBeforeUnmount(clear);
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
