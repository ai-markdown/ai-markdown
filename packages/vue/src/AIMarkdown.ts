import {
  computed,
  defineComponent,
  Fragment,
  h,
  mergeProps,
  shallowRef,
  toRaw,
  useId,
  isReactive,
  type VNodeChild,
  watch,
  type Component,
  type DefineComponent,
  type PropType,
} from 'vue';
import {
  hasLoneSurrogate,
  createIncrementalLatexPreprocessor,
  preprocessAIMDFrame,
  defaultEnginePlugins,
  defaultUrlTransform,
  sanitizeSchema,
  shortenDocumentId,
  type RegistryController,
} from '@ai-markdown/engine';
import { DefaultTypography } from './typography';
import { themeAttributes } from './themeAttributes';
import { provideDocumentInfo, provideMarkdownContext } from './context';
import { explicitDocumentId, useDocumentScope } from './documents';
import { useMathPreview } from './useMathPreview';
import { useMarkdownChunk } from './useMarkdownChunk';
import { deriveTailSignal, scopeLocalFootnotes } from '@ai-markdown/core';
import { MarkdownBlock } from './MarkdownBlock';
import { renderTree, snapshotComponents, type RenderOptions, type ResolvedComponents } from './render';
import { useLiveSlots } from './useLiveSlots';
import { useMarkdownBlocks } from './useMarkdownBlocks';
import { renderDeclaredComponent } from './componentProps';
import { freshVNodes } from './freshVNodes';
import { createPropStabilizer, deepEqual } from './stable';
import { sanitizeEnginePlugins } from './sanitizeEnginePlugins';
import type { AIMarkdownProps } from './types';

const emptyComponents = Object.freeze({});

export const markdownProps = {
  content: { type: [String, null] as PropType<string>, required: true },
  documentId: String,
  documentIndex: Number,
  streaming: Boolean,
  math: { type: Boolean, default: true },
  blockMemo: { type: Boolean, default: true },
  fontSize: [Number, String] as PropType<string | number>,
  variant: String,
  colorScheme: String,
  Typography: [Object, Function, Symbol] as PropType<NonNullable<AIMarkdownProps['Typography']>>,
  ExtraStyles: [Object, Function, Symbol] as PropType<NonNullable<AIMarkdownProps['ExtraStyles']>>,
  // Boolean before String: a bare `incremental-parse` attribute casts to true.
  incrementalParse: {
    type: [Boolean, String] as PropType<NonNullable<AIMarkdownProps['incrementalParse']>>,
    default: true,
    validator: (value: unknown) => typeof value === 'boolean' || value === 'conservative',
  },
  // `default: undefined` keeps an absent prop distinguishable from `false`;
  // Vue's Boolean casting would otherwise hand the wrapper's policy no
  // chance to apply. See the resolution in setup.
  preserveOrphanReferences: { type: Boolean, default: undefined },
  enginePlugins: { type: Array as PropType<AIMarkdownProps['enginePlugins']>, default: () => defaultEnginePlugins },
  contentPreprocessors: { type: Array as PropType<AIMarkdownProps['contentPreprocessors']>, default: () => [] },
  sanitizeSchema: {
    type: Object as PropType<AIMarkdownProps['sanitizeSchema']>,
    default: (): NonNullable<AIMarkdownProps['sanitizeSchema']> => sanitizeSchema,
  },
  accessibilityLabels: Object as PropType<AIMarkdownProps['accessibilityLabels']>,
  urlTransform: { type: Function as PropType<AIMarkdownProps['urlTransform']>, default: defaultUrlTransform },
  customComponents: { type: Object as PropType<AIMarkdownProps['customComponents']>, default: () => ({}) },
  metadata: Object as PropType<AIMarkdownProps['metadata']>,
  streamingCursor: [Object, Function] as PropType<NonNullable<AIMarkdownProps['streamingCursor']>>,
} as const;

export const AIMarkdown = defineComponent({
  name: 'AIMarkdown',
  inheritAttrs: false,
  props: markdownProps,
  setup(props, { slots, attrs }) {
    const theme = provideMarkdownContext(props);
    const scope = useDocumentScope();
    const id = useId();
    const explicitId = computed(() => explicitDocumentId(props.documentId));
    const documentId = computed(() => explicitId.value ?? id);
    if (process.env.NODE_ENV !== 'production') {
      let warnedFor: string | undefined;
      watch(
        explicitId,
        (value) => {
          if (value && warnedFor !== value && hasLoneSurrogate(value)) {
            warnedFor = value;
            console.warn(
              '[AIMarkdown] documentId contains an unpaired UTF-16 surrogate — usually a string ' +
                'truncated mid-emoji upstream. The id still works (ill-formed ids are hashed into ' +
                'the prefix, distinctness preserved), but fix the id at its source: the corruption ' +
                'likely affects more than this prop.'
            );
          }
        },
        { immediate: true }
      );
      // Vue recreates slot functions during rendering. Only props have an identity contract.
      for (const key of [
        'contentPreprocessors',
        'urlTransform',
        'Typography',
        'ExtraStyles',
        'streamingCursor',
      ] as const) {
        const stabilize = createPropStabilizer(key);
        watch(
          () => toRaw(props[key]),
          (value) => stabilize(value),
          { immediate: true }
        );
      }
    }
    const clobberPrefix = computed(() => `${encodeURIComponent(shortenDocumentId(documentId.value))}-user-content-`);
    // Coordinated renderers share the wrapper's token; a standalone one keeps its own.
    const ownScope = {};
    provideDocumentInfo({
      documentId,
      documentIdExplicit: computed(() => explicitId.value !== undefined),
      clobberPrefix,
      scope: computed(() => (scope && explicitId.value ? scope.acquireScope(explicitId.value) : ownScope)),
    });
    // Whether a next frame can follow this one. A server render is one
    // shot, so it takes the full pipeline and retains no incremental state;
    // a client mount seeds the retained prefix from its first frame. Decided
    // here rather than after mount: gating on a mounted flag parsed every
    // client mount twice (fully, then again incrementally once the flag
    // flipped), and hydration rebuilds from empty state either way.
    const client = typeof window !== 'undefined';
    // Prop boundary for the two parse inputs whose identity keys the engine's
    // retained state (the depsKey of the incremental parser and the
    // remark/rehype chain built from them). A parent passing an inline
    // `[...]` or `{...}` literal hands a new reference every render; the
    // stabilizers return the previous value when the new one is deep-equal,
    // so the chunk's computeds never see a change and no re-parse happens.
    // Below this boundary reference equality is trusted outright, as in the
    // React adapter's stability firewall.
    const stabilizePlugins = createPropStabilizer<typeof defaultEnginePlugins>('enginePlugins', deepEqual);
    const stabilizeSchema = createPropStabilizer<typeof sanitizeSchema>('sanitizeSchema', deepEqual);
    const plugins = computed(() => {
      const selected = props.enginePlugins ?? defaultEnginePlugins;
      // Snapshot reactive arrays so in-place edits reach the identity-keyed parser.
      return stabilizePlugins(sanitizeEnginePlugins(isReactive(selected) ? [...selected] : selected));
    });
    const stabilizeLabels = createPropStabilizer<AIMarkdownProps['accessibilityLabels']>(
      'accessibilityLabels',
      deepEqual
    );
    const labels = computed(() => {
      const selected = props.accessibilityLabels;
      return stabilizeLabels(isReactive(selected) ? { ...selected } : selected, selected);
    });
    const schema = computed(() => stabilizeSchema(props.sanitizeSchema ?? sanitizeSchema));
    const math = computed(() => props.math ?? true);
    const latex = computed(() =>
      math.value ? createIncrementalLatexPreprocessor({ enginePlugins: plugins.value }) : undefined
    );
    const sourceFrame = computed(() =>
      preprocessAIMDFrame(props.content ?? '', {
        math: math.value,
        streaming: props.streaming,
        extraPreprocessors: props.contentPreprocessors ?? undefined,
        latexPreprocessor: latex.value,
      })
    );
    const content = computed(() => sourceFrame.value.text);
    // The registry is a computed over the same `documentId` that drives
    // `clobberPrefix`, so both change in the same reactive step and no frame
    // pairs the old registry with the new prefix. A post-mount watcher did
    // that: one documentId switch parsed with the old registry and the new
    // prefix, again with the new registry, and a third time once the
    // registration watcher ran. Acquisition still starts after mount: a
    // server render and hydration's first render write nothing to the
    // registry, and a discarded setup cannot leave an empty document shell.
    // Cached renders retain their previous registry. Its last symbol may
    // have been released, so activation resolves the current registry again.
    const blockMemo = computed(() => props.blockMemo ?? true);
    const active = shallowRef(false);
    let retainedRegistry: RegistryController | null = null;
    const registry = computed(() => {
      if (!blockMemo.value) retainedRegistry = null;
      else if (active.value) retainedRegistry = scope && explicitId.value ? scope.acquire(explicitId.value) : null;
      return retainedRegistry;
    });
    const chunk = useMarkdownChunk(
      () => ({
        content: content.value,
        math: math.value,
        documentId: documentId.value,
        documentIndex: props.documentIndex,
        clobberPrefix: clobberPrefix.value,
        registry: registry.value,
        // Inside a documents wrapper its policy (default true) wins over the
        // chunk's own prop. The standalone default also preserves orphans.
        preserveOrphanReferences: scope?.preserveOrphanReferences.value ?? props.preserveOrphanReferences ?? true,
        // The validator warns on any other value (dev); the default stands in
        // for it, as in React — the engine would read it as the optimistic mode.
        incrementalParse:
          client && blockMemo.value
            ? typeof props.incrementalParse === 'boolean' || props.incrementalParse === 'conservative'
              ? props.incrementalParse
              : true
            : false,
        enginePlugins: plugins.value,
        sanitizeSchema: schema.value,
        accessibilityLabels: labels.value,
      }),
      active
    );
    const display = useMathPreview(chunk.prepared, sourceFrame, schema, active);
    // Both follow the parsed frame. SSR and the first client render
    // intentionally have no registry yet.
    const sym = computed(() => chunk.prepared.value.sym);
    const liveRegistry = computed(() => (sym.value ? chunk.prepared.value.registry : null));
    const local = computed(() =>
      scope && explicitId.value && blockMemo.value && !sym.value
        ? scopeLocalFootnotes(display.value, chunk.prepared.value.clobberPrefix, id, labels.value)
        : null
    );
    const blocks = useMarkdownBlocks(
      chunk,
      display,
      computed(() => local.value?.tree ?? null),
      liveRegistry,
      sym
    );
    const stabilizeComponents = createPropStabilizer<ResolvedComponents | null>('customComponents', deepEqual);
    const components = computed(() => {
      const source = props.customComponents ?? emptyComponents;
      return stabilizeComponents(snapshotComponents(source), source) ?? source;
    });
    const prefix = computed(() => chunk.prepared.value.clobberPrefix);
    // One object for every block. Each getter reads a single input, so a block
    // depends only on what converting it reads.
    const options: RenderOptions = {
      get registry() {
        return liveRegistry.value;
      },
      get sym() {
        return sym.value;
      },
      get clobberPrefix() {
        return prefix.value;
      },
      get sanitizeSchema() {
        return schema.value;
      },
      get accessibilityLabels() {
        return labels.value;
      },
      get urlTransform() {
        return props.urlTransform ?? defaultUrlTransform;
      },
      get customComponents() {
        return components.value;
      },
      slots: useLiveSlots(slots),
      get streaming() {
        return props.streaming ?? false;
      },
      get metadata() {
        return props.metadata;
      },
      spanStyles: new Map(),
    };
    let warnedTheme = false;
    return () => {
      const frame = chunk.prepared.value;
      const children: VNodeChild[] = blockMemo.value
        ? blocks.value.map(({ key, node }) =>
            typeof node === 'string' ? node : h(MarkdownBlock, { key, block: node, options })
          )
        : renderTree(display.value, options);
      const cursor = props.streaming && toRaw(props.streamingCursor);
      const tail =
        props.streaming && blockMemo.value ? deriveTailSignal(frame.trees.mdast, content.value.length) : null;
      if (tail)
        children.push(
          h('span', {
            'data-aimd-tail-kind': tail.kind,
            'data-aimd-tail-label': tail.kind === 'footnote-def' ? tail.identifier : undefined,
            'data-aimd-clobber-prefix':
              tail.kind === 'footnote-def' ? (local.value?.prefix ?? frame.clobberPrefix) : undefined,
            style: { display: 'none' },
          })
        );
      if (cursor) children.push(h(cursor));
      const Typography = toRaw(props.Typography) ?? DefaultTypography;
      const ExtraStyles = toRaw(props.ExtraStyles);
      // A Fragment is a symbol. It needs array children, not component slots,
      // and has neither a props declaration nor a root to inherit attributes.
      const body = () =>
        ExtraStyles && ExtraStyles !== Fragment
          ? [h(ExtraStyles as Component, null, { default: () => freshVNodes(children) })]
          : freshVNodes(children);
      if (Typography === Fragment) return h(Fragment, body());
      const shell = mergeProps({ style: themeAttributes(theme).style }, attrs);
      // A stale component-valued prop must never fall through to the root DOM element.
      for (const key of ['typography', 'extraStyles', 'extra-styles', 'extrastyles']) {
        if (!Object.hasOwn(shell, key)) continue;
        delete shell[key];
        if (process.env.NODE_ENV !== 'production' && !warnedTheme) {
          warnedTheme = true;
          console.warn(
            '[AIMarkdown] Use Typography and ExtraStyles. In a Vue template, pass defineTheme({ Typography, ExtraStyles }) with v-bind.'
          );
        }
      }
      return renderDeclaredComponent(Typography as Component, shell, { ...theme }, body);
    };
  },
}) as DefineComponent<AIMarkdownProps>;
