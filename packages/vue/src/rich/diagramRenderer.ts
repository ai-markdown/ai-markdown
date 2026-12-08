import { useAIMarkdownTheme } from '../context';
import { themeAttributes } from './themeAttributes';
import { computed, defineComponent, h } from 'vue';
import {
  defaultDiagramLabels,
  diagramErrorText,
  resolveLabels,
  type DiagramEngineLoader,
} from '@ai-markdown/core/components';
import type { MarkdownCodeBlockOptions } from './codeFactory';
import { useDiagram, DiagramViewport } from './diagram';
export function createDiagramRenderer(
  options: MarkdownCodeBlockOptions,
  defaultEngine?: DiagramEngineLoader,
  placement: 'standalone' | 'code-block' = 'standalone'
) {
  const load = options.mermaidEngine || defaultEngine;
  if (!load) throw new Error('An explicit diagram engine is required');
  return defineComponent({
    name: 'MermaidRenderer',
    inheritAttrs: false,
    props: {
      code: { type: String, required: true },
      streaming: Boolean,
      active: Boolean,
      resetKey: { type: String, required: true },
      language: String,
    },
    setup(props) {
      const theme = useAIMarkdownTheme();
      const { state, retry } = useDiagram(
        computed(() => ({
          ...props,
          colorScheme: theme.colorScheme === 'dark' ? 'dark' : 'light',
          intervalMs: options.mermaidIntervalMs,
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
            class: 'aimd-diagram',
            ...(placement === 'standalone' && themeAttributes(theme)),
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
