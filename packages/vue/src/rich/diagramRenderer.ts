import { computed, defineComponent, h, ref, type PropType } from 'vue';
import {
  defaultDiagramLabels,
  diagramErrorText,
  resolveLabels,
  type CodeRendererInput,
  type DiagramEngineLoader,
} from '@ai-markdown/core/components';
import type { MarkdownCodeBlockOptions } from './codeFactory';
import { useDiagram, DiagramViewport } from './diagram';
export function createDiagramRenderer(options: MarkdownCodeBlockOptions, defaultEngine?: DiagramEngineLoader) {
  const load = options.mermaidEngine || defaultEngine;
  if (!load) throw new Error('An explicit diagram engine is required');
  return defineComponent({
    name: 'MermaidRenderer',
    props: {
      code: { type: String, required: true },
      streaming: Boolean,
      active: Boolean,
      resetKey: { type: String, required: true },
      language: String,
      colorScheme: { type: String as PropType<CodeRendererInput['colorScheme']>, required: true },
    },
    setup(props) {
      const root = ref<HTMLElement | null>(null);
      const anchor = () => root.value;
      const { state, retry } = useDiagram(
        computed(() => ({
          ...props,
          intervalMs: options.mermaidIntervalMs,
          theme: options.mermaidTheme,
          look: options.mermaidLook,
          anchor,
          load,
          fallback: (options.mermaidFallback ?? true) && load !== defaultEngine ? defaultEngine : undefined,
        }))
      );
      return () => {
        const { view, loadFailed } = state.value;
        const waiting = view.kind === 'source' && !loadFailed;
        const labels = resolveLabels(defaultDiagramLabels, options.diagramLabels);
        return h(
          'div',
          {
            ref: root,
            class: 'aimd-diagram',
            'aria-busy': waiting,
          },
          [
            h(DiagramViewport, { view, class: 'aimd-diagram-viewport' }),
            waiting && h('p', { role: 'status' }, props.streaming ? labels.waiting : labels.rendering),
            (view.kind === 'error' || loadFailed) &&
              h('div', { role: 'alert' }, [
                h('p', view.kind === 'error' ? diagramErrorText(view, labels) : labels.loadFailed),
                h('button', { type: 'button', onClick: retry }, labels.retry),
              ]),
          ]
        );
      };
    },
  });
}
