import { defineComponent, h, ref, type PropType } from 'vue';
import { useAIMarkdownBehaviors } from '../context';
import {
  defaultDiagramLabels,
  diagramErrorText,
  resolveLabels,
  resolveDiagramOptions,
  type CodeRendererInput,
  type DiagramEngineLoader,
} from '@ai-markdown/core/components';
import type { MarkdownCodeBlockOptions } from './codeFactory';
import { useDiagram, DiagramViewport } from './diagram';
export function createDiagramRenderer(options: MarkdownCodeBlockOptions, defaultEngine?: DiagramEngineLoader) {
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
      const behaviors = useAIMarkdownBehaviors();
      const root = ref<HTMLElement | null>(null);
      const anchor = () => root.value;
      const { state, retry } = useDiagram(() => ({
        ...props,
        ...resolveDiagramOptions(options, behaviors.codeBlock, defaultEngine),
        anchor,
      }));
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
