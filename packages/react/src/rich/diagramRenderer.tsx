'use client';
import { useRef } from 'react';
import { useAIMarkdownBehaviors } from '@ai-markdown/react';
import {
  defaultDiagramLabels,
  diagramErrorText,
  resolveLabels,
  type CodeBlockOptions,
  type CodeRendererInput,
  type DiagramEngineLoader,
} from '@ai-markdown/core/components';
import type { MarkdownCodeBlockOptions } from './codeFactory';
import { useDiagram, DiagramViewport } from './diagram';
export function createDiagramRenderer(options: MarkdownCodeBlockOptions, defaultEngine?: DiagramEngineLoader) {
  return function DiagramRenderer(props: CodeRendererInput) {
    const group = useAIMarkdownBehaviors().codeBlock as CodeBlockOptions | undefined;
    const engine = options.mermaidEngine ?? group?.mermaidEngine ?? defaultEngine;
    if (!engine) throw new Error('An explicit diagram engine is required');
    const root = useRef<HTMLDivElement>(null);
    const { state, retry } = useDiagram({
      ...props,
      intervalMs: options.mermaidIntervalMs ?? group?.mermaidIntervalMs,
      theme: options.mermaidTheme ?? group?.mermaidTheme,
      look: options.mermaidLook ?? group?.mermaidLook,
      anchor: () => root.current,
      load: engine,
      fallback:
        (options.mermaidFallback ?? group?.mermaidFallback ?? true) && engine !== defaultEngine
          ? defaultEngine
          : undefined,
    });
    const { view, loadFailed } = state;
    const labels = resolveLabels(defaultDiagramLabels, options.diagramLabels);
    const waiting = view.kind === 'source' && !loadFailed;
    return (
      <div ref={root} className="aimd-diagram" aria-busy={waiting}>
        <DiagramViewport className="aimd-diagram-viewport" view={view} />
        {waiting && <p role="status">{props.streaming ? labels.waiting : labels.rendering}</p>}
        {(view.kind === 'error' || loadFailed) && (
          <div role="alert">
            <p>{view.kind === 'error' ? diagramErrorText(view, labels) : labels.loadFailed}</p>
            <button type="button" onClick={retry}>
              {labels.retry}
            </button>
          </div>
        )}
      </div>
    );
  };
}
