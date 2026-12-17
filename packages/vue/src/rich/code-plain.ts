import { useAIMarkdownBehaviors, useAIMarkdownDocument, useAIMarkdownState, useAIMarkdownTheme } from '../context';
import { useViewPhase } from '../activeMount';
import { themeAttributes } from '../themeAttributes';
import {
  computed,
  defineComponent,
  h,
  onErrorCaptured,
  ref,
  watch,
  type Component,
  type DefineComponent,
  type HTMLAttributes,
  type PropType,
  type VNodeChild,
} from 'vue';
import type { Element } from 'hast';
import type { RichComponent } from './types';
import {
  extractCode,
  normalizeRenderers,
  defaultCodeBlockLabels,
  resolveLabels,
  type CodeBlockInput,
  type CodeRendererInput,
  type CodeBlockOptions,
} from '@ai-markdown/core/components';
import { resolveCodeHighlightLanguage, resolveCodeBlockPolicy } from '@ai-markdown/core/components';
import { useCopyFeedback } from './useCopyFeedback';
import { useCodeBlock } from './useCodeBlock';
import { useCodeHighlight } from './useCodeHighlight';
export { useCodeBlock } from './useCodeBlock';
export { useCodeHighlight } from './useCodeHighlight';
export type {
  CodeRendererInput,
  CodeBlockOptions,
  CodeBlockInput,
  CodeBlockSnapshot,
  CodeBlockLabels,
  LabelsOption,
} from '@ai-markdown/core/components';
/** Native pre attributes and the source node. Complex pre elements keep the default slot. */
export type MarkdownCodeBlockProps = HTMLAttributes & { node?: Element | undefined };
// A Vue runtime declaration of colorScheme: String accepts both supported schemes.
type CodeRenderer = RichComponent<CodeRendererInput, Omit<CodeRendererInput, 'colorScheme'> & { colorScheme: string }>;
export interface MarkdownCodeBlockOptions extends CodeBlockOptions {
  renderers?: Readonly<Record<string, CodeRenderer | false | undefined>> | undefined;
  highlight?: ((code: string, language: string) => VNodeChild) | undefined;
}
const RendererBoundary = defineComponent({
  props: { code: { type: String, required: true }, streaming: Boolean },
  setup(props, { slots }) {
    const failed = ref(false);
    // A failed branch no longer reads the default slot. Subscribe to
    // its inputs here so the next append or completion can retry it.
    watch([() => props.code, () => props.streaming], () => {
      failed.value = false;
    });
    onErrorCaptured(() => {
      failed.value = true;
      return false;
    });
    return () => (failed.value ? slots.fallback?.() : slots.default?.());
  },
});
/**
 * Why: customize code presentation while inheriting the enclosing codeBlock group.
 * Recommended pattern: create once and register the component as `customComponents.pre`.
 * Footguns: only explicit fence languages select renderers. Disabling the Mermaid engine
 * also disables a custom renderer for that language.
 */
export function createMarkdownCodeBlock(
  options: MarkdownCodeBlockOptions = {}
): DefineComponent<MarkdownCodeBlockProps> {
  const renderers = normalizeRenderers(options.renderers ?? {});
  return defineComponent({
    name: 'MarkdownCodeBlock',
    inheritAttrs: false,
    props: { node: Object as PropType<Element> },
    setup(props, { attrs, slots }) {
      const theme = useAIMarkdownTheme();
      const state = useAIMarkdownState();
      const behaviors = useAIMarkdownBehaviors();
      const group = computed<CodeBlockOptions | undefined>(() => behaviors.codeBlock);
      const config = computed(() => resolveCodeBlockPolicy(options, group.value));
      const highlighter = computed(() => options.highlighter ?? group.value?.highlighter);
      const markdownDocument = useAIMarkdownDocument();
      const parsed = computed(() => extractCode(props.node));
      const code = computed(() => parsed.value?.code ?? '');
      const language = computed(() => parsed.value?.language ?? '');
      // An engine opt-out also disables a custom renderer for the explicit mermaid fence.
      const renderer = computed(() =>
        language.value === 'mermaid' && (options.mermaidEngine ?? group.value?.mermaidEngine) === false
          ? false
          : renderers[language.value]
      );
      const phase = useViewPhase();
      const mounted = computed(() => phase.value !== 'initial'),
        inactive = computed(() => phase.value === 'inactive'),
        source = ref(false),
        expanded = ref(config.value.defaultExpanded);
      const input = computed<CodeBlockInput>(() => ({
        code: code.value,
        language: language.value,
        // Another document at the same position is another block, even when its text continues this one.
        identity: `${markdownDocument.documentId.value}:${props.node?.position?.start.offset ?? ''}:${language.value}`,
        streaming: state.streaming,
        autoDetect: config.value.autoDetectUnknownLanguage,
        formatJson: config.value.formatJson,
        expandNestedJson: config.value.expandNestedJson,
        highlightIntervalMs: config.value.highlightIntervalMs,
      }));
      const { text: formatted, language: detected, generation } = useCodeBlock(input);
      const { feedback, copy } = useCopyFeedback(generation);
      watch(
        generation,
        () => {
          source.value = false;
        },
        { flush: 'sync' }
      );
      const engineScheme = computed<'light' | 'dark'>(() => (theme.colorScheme === 'dark' ? 'dark' : 'light'));
      const previewing = computed(() => !!renderer.value && mounted.value && !source.value);
      const highlightState = useCodeHighlight(() => ({
        adapter: highlighter.value,
        streaming: state.streaming,
        code: formatted.value,
        language: detected.value,
        colorScheme: engineScheme.value,
        generation: generation.value,
        active: !previewing.value,
      }));
      const highlighted = computed(() => {
        if (inactive.value || previewing.value) return formatted.value;
        if (highlighter.value) {
          const result = highlightState.result.value;
          if (!result) return formatted.value;
          if ('html' in result) return h('span', { innerHTML: result.html });
          return result.tokens.map((token) =>
            h(
              'span',
              {
                style: {
                  color: token.color,
                  backgroundColor: token.backgroundColor,
                  fontStyle: (token.fontStyle ?? 0) & 1 ? 'italic' : undefined,
                  fontWeight: (token.fontStyle ?? 0) & 2 ? 'bold' : undefined,
                  textDecoration: (token.fontStyle ?? 0) & 4 ? 'underline' : undefined,
                },
              },
              token.text
            )
          );
        }
        try {
          return (
            options.highlight?.(
              formatted.value,
              resolveCodeHighlightLanguage(detected.value, options.languageFormat ?? group.value?.languageFormat)
            ) ?? formatted.value
          );
        } catch {
          return formatted.value;
        }
      });
      return () => {
        const labels = resolveLabels(defaultCodeBlockLabels, options.labels ?? group.value?.labels);
        if (!parsed.value) return h('pre', attrs, slots.default?.());
        const Renderer = renderer.value;
        const original = () =>
          h('pre', attrs, [
            h(
              'code',
              {
                'data-highlight-status': highlighter.value
                  ? highlightState.status.value
                  : options.highlight
                    ? 'callback'
                    : 'plain',
                'data-highlight-language': highlighter.value ? highlightState.language.value : undefined,
                class: language.value ? `language-${language.value}` : undefined,
              },
              highlighted.value
            ),
          ]);
        const resetKey = `${input.value.identity}:${generation.value}`;
        return h('section', { class: 'aimd-code', 'data-language': language.value, ...themeAttributes(theme) }, [
          h('div', { class: 'aimd-toolbar', role: 'group', 'aria-label': labels.actions }, [
            h('span', detected.value || labels.plainText),
            h('button', { type: 'button', onClick: () => copy(code.value) }, labels.copy),
            Renderer &&
              h(
                'button',
                {
                  type: 'button',
                  'aria-pressed': source.value,
                  onClick: () => {
                    source.value = !source.value;
                  },
                },
                source.value ? labels.showPreview : labels.showSource
              ),
            h(
              'button',
              {
                type: 'button',
                'aria-expanded': expanded.value,
                onClick: () => {
                  expanded.value = !expanded.value;
                },
              },
              expanded.value ? labels.collapse : labels.expand
            ),
            h('span', { role: 'status' }, feedback.value && labels[feedback.value]),
          ]),
          h(
            'div',
            {
              class: 'aimd-code-content',
              'data-collapsed': !expanded.value,
              style: !expanded.value
                ? { maxHeight: 'calc(var(--aimd-font-size-root, 1em) * 20)', overflow: 'auto' }
                : undefined,
            },
            [
              (!mounted.value || source.value || !Renderer) && original(),
              mounted.value &&
                Renderer &&
                h('div', { hidden: source.value }, [
                  h(
                    RendererBoundary,
                    { key: resetKey, code: code.value, streaming: state.streaming },
                    {
                      default: () =>
                        h(Renderer as Component<CodeRendererInput>, {
                          code: code.value,
                          language: language.value,
                          streaming: state.streaming,
                          colorScheme: engineScheme.value,
                          active: phase.value === 'active' && !source.value && expanded.value,
                          resetKey,
                        } satisfies CodeRendererInput),
                      fallback: () => [h('p', { role: 'alert' }, labels.previewFailed), original()],
                    }
                  ),
                ]),
            ]
          ),
        ]);
      };
    },
  }) as DefineComponent<MarkdownCodeBlockProps>;
}
export const MarkdownCodeBlock = createMarkdownCodeBlock();

export {
  CodeLanguageFormat,
  resolveCodeHighlightLanguage,
  createPierreHighlightAdapter,
} from '@ai-markdown/core/components';
export type {
  CodeHighlightAdapter,
  CodeHighlightResult,
  CodeHighlightRequest,
  CodeHighlightToken,
  CodeLanguageResolver,
} from '@ai-markdown/core/components';
