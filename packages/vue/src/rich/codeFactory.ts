import {
  normalizeRenderers,
  type DiagramEngineLoader,
  type DiagramLabels,
  type LabelsOption,
} from '@ai-markdown/core/components';
import { createMarkdownCodeBlock as createPlain, type MarkdownCodeBlockOptions as PlainOptions } from './code-plain';
import { createDiagramRenderer } from './diagramRenderer';
export interface MarkdownCodeBlockOptions extends PlainOptions {
  diagramLabels?: LabelsOption<DiagramLabels> | undefined;
}
export function createConfiguredCodeBlock(options: MarkdownCodeBlockOptions, defaultEngine?: DiagramEngineLoader) {
  return createPlain({
    ...options,
    renderers: {
      mermaid: options.mermaidEngine === false ? false : createDiagramRenderer(options, defaultEngine),
      ...normalizeRenderers(options.renderers ?? {}),
      // Disabling the engine shows the source, whatever renderer is registered for the fence.
      ...(options.mermaidEngine === false && { mermaid: false }),
    },
  });
}
/** Engine-independent entry: no implicit engine or fallback. */
export function createMarkdownCodeBlock(
  options: MarkdownCodeBlockOptions & { mermaidEngine: DiagramEngineLoader | false }
) {
  return createConfiguredCodeBlock(options);
}
export { createPeleLoader, createOndineLoader, preloadDiagramEngine } from '@ai-markdown/core/components';
export type { DiagramEngineLoader, CodeRendererInput } from '@ai-markdown/core/components';
