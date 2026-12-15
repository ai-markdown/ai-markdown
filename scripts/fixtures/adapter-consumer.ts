// Compiled against each adapter with only the package name changed.
import { preprocessLaTeX } from '@ai-markdown/engine';
import {
  defineTheme,
  definePipeline,
  defineBehaviors,
  useAIMarkdown,
  useAIMarkdownBehaviors,
  useAIMarkdownMetadata,
  useAIMarkdownState,
  useDocumentRegistry,
  useDocumentSmoothStream,
  useSmoothStream,
  useStableValue,
  useStableRecord,
  AIMarkdownStabilityPolicy,
  type AIMarkdownCustomComponents,
  type AIMarkdownMetadata,
  type AIMarkdownProps,
} from '@ai-markdown/react';
import { defaultEnginePlugins } from '@ai-markdown/react/plugins';
import { MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import {
  createMarkdownCodeBlock,
  useCodeBlock,
  useCodeHighlight,
  type CodeBlockInput,
} from '@ai-markdown/react/components/code/plain';
import { useDiagram, type DiagramInput } from '@ai-markdown/react/components/diagram';

declare module '@ai-markdown/react' {
  interface AIMarkdownMetadata {
    tenant?: string;
  }
}

const configured = {
  ...defineTheme({ fontSize: 16, colorScheme: 'dark' }),
  ...defineBehaviors({ blockMemo: true }),
  ...definePipeline({ enginePlugins: defaultEnginePlugins, customComponents: { h1: 'h2' }, urlTransform: null }),
  content: preprocessLaTeX('# Hello'),
  metadata: { id: 1 },
} satisfies AIMarkdownProps<{ id: number }>;
const components: AIMarkdownCustomComponents = {
  h1: 'h2',
  pre: createMarkdownCodeBlock(),
  img: MarkdownImage,
  table: MarkdownTable,
  a: undefined,
};
const full: AIMarkdownProps = {
  ...configured,
  Typography: undefined,
  ExtraStyles: undefined,
  customComponents: components,
};
const tenant: AIMarkdownMetadata = { tenant: 'docs' };
// @ts-expect-error Module augmentation narrows tenant.
const badTenant: AIMarkdownMetadata = { tenant: 1 };
// @ts-expect-error Metadata is a record.
const scalar: AIMarkdownProps = { content: '', metadata: 1 };
// @ts-expect-error Unknown keys are outside the intrinsic element map.
definePipeline({ customComponents: { 'cross-chunk-link': 'a' } });
// @ts-expect-error Configuration keys are case-sensitive.
defineTheme({ typography: undefined });
// @ts-expect-error Preprocessors use a mutable array.
definePipeline({ contentPreprocessors: [] as readonly never[] });
// @ts-expect-error Metadata has the caller-provided generic type.
const wrong: AIMarkdownProps<{ id: number }> = { content: '', metadata: { id: 'incorrect' } };
// @ts-expect-error Do not accept arbitrary target strings.
definePipeline({ customComponents: { h1: 'unknown-tag' } });
// @ts-expect-error Configuration factories check excess keys.
defineTheme({ fontSize: 14, streaming: true });
// @ts-expect-error A behavior group cannot set the parser's plugin selection.
defineBehaviors({ blockMemo: false, enginePlugins: defaultEnginePlugins });

export function useAdapter(block: CodeBlockInput, diagram: DiagramInput) {
  const { content, streaming, flush } = useSmoothStream({ content: full.content, streaming: false });
  const document = useDocumentSmoothStream({ content: full.content, documentId: 'a', waiting: false });
  const { text, language, generation } = useCodeBlock(block);
  const {
    status,
    result,
    error,
    retry: retryHighlight,
  } = useCodeHighlight({
    code: block.code,
    language: block.language,
    generation: 0,
    streaming: block.streaming,
    colorScheme: 'light',
    active: true,
  });
  const { state, retry } = useDiagram(diagram);
  const metadata = useAIMarkdownMetadata<{ id: number }>();
  const aggregate = useAIMarkdown<{ id: number }>();
  const { documentId, documentIdExplicit, clobberPrefix } = aggregate.document;
  const registry = useDocumentRegistry(documentId, documentIdExplicit);
  const direct = useDocumentRegistry('thread', true);
  const active: boolean = useAIMarkdownState().streaming;
  const memo: boolean = useAIMarkdownBehaviors().blockMemo;
  const reader: object | undefined = aggregate.state.reader;
  const settings: object | undefined = aggregate.behaviors.codeBlock;
  // @ts-expect-error A document identifier is a string.
  useDocumentRegistry(1);
  // @ts-expect-error An explicit ID flag is a boolean.
  useDocumentRegistry('thread', 'true');
  const stable = useStableValue(() => 42);
  const record = useStableRecord({ tenant }, { tenant: AIMarkdownStabilityPolicy.DEEP_EQUAL });
  return {
    content,
    streaming,
    flush,
    document,
    text,
    language,
    generation,
    status,
    result,
    error,
    retryHighlight,
    state,
    retry,
    metadata,
    stable,
    record,
    registry,
    direct,
    clobberPrefix,
    active,
    memo,
    reader,
    settings,
  };
}
void [wrong, badTenant, scalar];
