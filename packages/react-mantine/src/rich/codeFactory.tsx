'use client';
import type { OptionalInput } from '@ai-markdown/engine';
import { useEffect } from 'react';
import * as codeHighlight from '@mantine/code-highlight';
import { useAIMarkdownTheme } from '@ai-markdown/react';
import { extractCode, normalizeRenderers } from '@ai-markdown/core/components';
import {
  createMarkdownCodeBlock as createNeutral,
  type MarkdownCodeBlockOptions,
  type MarkdownCodeBlockProps,
} from '@ai-markdown/react/components/code/plain';
import type { MantineCodeBlockOptions } from '../defs';
import MantineAIMPreCode from '../components/customized/PreCode';
export type { MarkdownCodeBlockProps, CodeRendererInput } from '@ai-markdown/react/components/code/plain';
// Mantine added on-demand language loading in 9.5.2. Resolve the optional
// hook once so older ESM entry points load and hook order stays stable.
const noop = () => {};
const useLoadLanguage: typeof codeHighlight.useLoadLanguage =
  Reflect.get(codeHighlight, 'useLoadLanguage') ?? (() => noop);

/** Keeps the consumer provider's loading and reactive state in the source preview too. */
function ProviderSource({ code, language }: { code: string; language: string }) {
  const highlight = codeHighlight.useHighlight();
  const loadLanguage = useLoadLanguage();
  const { colorScheme } = useAIMarkdownTheme();
  useEffect(() => {
    loadLanguage(language);
  }, [loadLanguage, language]);
  const result = highlight({ code, language, colorScheme: colorScheme === 'dark' ? 'dark' : 'light' });
  return result.isHighlighted ? (
    <span {...result.codeElementProps} dangerouslySetInnerHTML={{ __html: result.highlightedCode }} />
  ) : (
    <span>{code}</span>
  );
}

/** `labels` covers the Mantine block and the neutral shell around a custom
 * language renderer; `mermaidLabels` covers the Mantine diagram block. */
export interface MantineMarkdownCodeBlockOptions
  extends
    Omit<MarkdownCodeBlockOptions, 'highlight' | 'highlighter' | 'languageFormat' | 'labels'>,
    OptionalInput<MantineCodeBlockOptions> {}
/** Retains the consumer's Mantine highlighter provider and diagram controls.
 * Explicit language extensions use the same source/copy contract as React. */
export function createConfiguredCodeBlock(
  options: MantineMarkdownCodeBlockOptions,
  defaultEngine?: import('@ai-markdown/core/components').DiagramEngineLoader
) {
  const renderers = normalizeRenderers(options.renderers ?? {});
  const Extension = createNeutral({
    ...options,
    renderers,
    highlight: (code, language) => <ProviderSource code={code} language={language} />,
  });
  return function MarkdownCodeBlock({ node, children, ...props }: MarkdownCodeBlockProps) {
    const parsed = extractCode(node);
    if (!parsed || !node?.children[0]?.position) return <pre {...props}>{children}</pre>;
    if (renderers[parsed.language])
      return (
        <Extension node={node} {...props}>
          {children}
        </Extension>
      );
    return (
      <MantineAIMPreCode
        key={`pre-code-${node?.position?.start.offset ?? 0}`}
        codeText={parsed.code}
        existLanguage={parsed.language}
        options={options}
        defaultEngine={defaultEngine}
        disableSpecial={renderers[parsed.language] === false}
      />
    );
  };
}
export function createMarkdownCodeBlock(
  options: MantineMarkdownCodeBlockOptions & {
    mermaidEngine: import('@ai-markdown/core/components').DiagramEngineLoader | false;
  }
) {
  return createConfiguredCodeBlock(options);
}
export { createPeleLoader, createOndineLoader, preloadDiagramEngine } from '@ai-markdown/core/components';
