import {
  camelize,
  defineComponent,
  Fragment,
  h,
  isVNode,
  onServerPrefetch,
  cloneVNode,
  type Component,
  type VNode,
  type VNodeChild,
  type PropType,
  type Slots,
} from 'vue';
import type { Element, Root, RootContent } from 'hast';
import { isGeneratingImage } from '@ai-markdown/core/components';
import { generatingImage } from './generatingImage';
import { find, html, svg } from 'property-information';
import { SKIP, visit } from 'unist-util-visit';
import { cloneHastForRender } from '@ai-markdown/core';
import {
  buildTransform,
  footnoteSafeId,
  isFootnoteSection,
  resolveCrossChunkReference,
  defaultUrlTransform,
  type Registry,
  type SanitizeSchema,
  type UrlTransform,
} from '@ai-markdown/engine';
import type { AIMarkdownProps, MarkdownComponents, MarkdownElementContext } from './types';
import { createPropStabilizer, sameEntries } from './stable';

interface RenderOptions {
  registry: Registry | null;
  sym: symbol | null;
  clobberPrefix: string;
  sanitizeSchema: SanitizeSchema;
  urlTransform: UrlTransform;
  customComponents: NonNullable<AIMarkdownProps['customComponents']>;
  slots: Slots;
  streaming: boolean;
  metadata: unknown;
}
const positive = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : null;
};

/** DOM insertion sinks and Vue reserved keys. Never produced by Markdown,
 * kept out even when an application deliberately broadens the sanitizer. */
const SINKS = new Set(['innerHTML', 'textContent', 'outerHTML', 'ref', 'key', 'is']);

/** Whether a hast property may reach `h()`. `h()` treats a `.`-prefixed key
 * as a forced DOM property and a `^`-prefixed key as a forced attribute, so
 * `.innerHTML` would bypass a test by exact name. hast never produces a key
 * with either prefix, so any such key is rejected outright; the sink test
 * then runs on the key with the prefix stripped, so the two rules stay
 * independent of each other. Listeners are matched case-insensitively. */
function allowedProperty(key: string, attribute: string): boolean {
  if (key.startsWith('.') || key.startsWith('^')) return false;
  for (const name of [key, attribute]) {
    const bare = name.replace(/^[.^]/, '');
    if (/^on/i.test(bare) || SINKS.has(bare)) return false;
  }
  return true;
}

/** Context props a mapped component receives on top of the element's own
 * attributes. They are passed only when the component declares them. */
const CONTEXT_KEYS = ['node', 'streaming', 'metadata'] as const;
type ContextKey = (typeof CONTEXT_KEYS)[number];

/** `null`: the component takes every attribute as a prop (a functional
 * component with no `props` option; Vue then falls only class, style and
 * listeners through to its root). Otherwise the set of declared prop names,
 * collected across `props`, `extends` and `mixins` the way Vue normalizes
 * them. An async wrapper reports its resolved component's declaration and
 * nothing before it resolves. */
const declaredCache = new WeakMap<object, ReadonlySet<string> | null>();
function collectDeclared(source: unknown, into: Set<string>, seen: Set<object>): void {
  if (!source || (typeof source !== 'object' && typeof source !== 'function') || seen.has(source)) return;
  seen.add(source);
  const options = source as {
    props?: unknown;
    extends?: unknown;
    mixins?: unknown;
    __asyncResolved?: unknown;
  };
  if (options.__asyncResolved) collectDeclared(options.__asyncResolved, into, seen);
  const props = options.props;
  if (Array.isArray(props)) {
    for (const name of props) if (typeof name === 'string') into.add(camelize(name));
  } else if (props && typeof props === 'object') {
    for (const name of Object.keys(props)) into.add(camelize(name));
  }
  collectDeclared(options.extends, into, seen);
  if (Array.isArray(options.mixins)) for (const mixin of options.mixins) collectDeclared(mixin, into, seen);
}
export function declaredProps(component: object): ReadonlySet<string> | null {
  let declared = declaredCache.get(component);
  if (declared !== undefined) return declared;
  const options = component as { props?: unknown; __asyncResolved?: unknown };
  const functional = typeof component === 'function' && options.props === undefined;
  if (functional) declared = null;
  else {
    const set = new Set<string>();
    collectDeclared(component, set, new Set());
    declared = set;
  }
  // An unresolved async wrapper is not cached: its declaration is known
  // only once it has loaded.
  if (!('__asyncResolved' in options) || options.__asyncResolved) declaredCache.set(component, declared);
  return declared;
}
function contextProps(
  component: object,
  context: MarkdownElementContext
): Partial<Pick<MarkdownElementContext, ContextKey>> {
  const declared = declaredProps(component);
  const out: Partial<Pick<MarkdownElementContext, ContextKey>> = {};
  for (const key of CONTEXT_KEYS) if (declared === null || declared.has(key)) out[key] = context[key] as never;
  return out;
}
interface AsyncOverride {
  __asyncLoader: () => Promise<Component>;
  __asyncResolved?: Component;
}
// Patching on loader resolution would trigger a lazy wrapper before its hydration strategy.
const resolvedOverrides = new WeakMap<Component, Component>();
const asyncContextRenderers = new WeakMap<Component, Component>();

// Vue exposes no public resolution signal on a defineAsyncComponent wrapper.
// Use its shared loader and keep the original wrapper for loading and error UI.
function asyncContextRenderer(component: Component & AsyncOverride) {
  const existing = asyncContextRenderers.get(component);
  if (existing) return existing;
  const renderer = defineComponent({
    props: { context: { type: Object as PropType<MarkdownElementContext>, required: true } },
    setup(props) {
      let pendingProps: Record<string, unknown> | undefined;
      const loaded = component.__asyncLoader().then(
        (inner) => {
          // Suspense and hydration can mount the inner component before our next render.
          // Fill the props forwarded by the pending wrapper before its loader continuation runs.
          if (pendingProps) Object.assign(pendingProps, contextProps(inner, props.context));
          pendingProps = undefined;
          resolvedOverrides.set(component, inner);
        },
        () => {} // The original wrapper handles the loader error.
      );
      // Register for warm loads too so Vue assigns the same useId prefix on hydration.
      onServerPrefetch(() => loaded);
      return () => {
        const context = props.context;
        const inner = resolvedOverrides.get(component) ?? component.__asyncResolved;
        const forwarded = { ...context.properties, ...(inner && contextProps(inner, context)) };
        if (!inner) pendingProps = forwarded;
        return h(component, forwarded, { default: () => context.children });
      };
    },
  });
  asyncContextRenderers.set(component, renderer);
  return renderer;
}

const text = (node: RootContent): string =>
  node.type === 'text' ? node.value : 'children' in node ? node.children.map(text).join('') : '';

/** Key of a top-level child, the same scheme React's block planner uses.
 * Positioned nodes key by source start offset, so an append leaves every
 * earlier block's key in place and a same-offset rewrite keeps its
 * instance; a prepend shifts every offset and remounts the shifted blocks
 * rather than moving a block's component state onto its new neighbour,
 * which is what Vue's positional pairing of unkeyed siblings did. The
 * footnote section carries no position and there is at most one per root
 * (the local one or the aggregate), so it takes a fixed key; any other
 * position-less child keys by index. */
function blockKey(node: RootContent, index: number): string {
  if (node.type === 'element' && isFootnoteSection(node)) return '__footnote_section__';
  const offset = node.position?.start.offset;
  if (offset === undefined) return `inline-i${index}`;
  return node.type === 'element' ? `block-${offset}` : `inline-${offset}`;
}

/** Attach a key to what `convert` produced for a top-level child. Text and
 * nothing cannot carry a key; a slot that returned several children is
 * wrapped in one keyed fragment. */
function keyedChild(child: VNodeChild, key: string): VNodeChild {
  if (child === null || child === undefined || typeof child !== 'object') return child;
  if (isVNode(child)) return cloneVNode(child, { key });
  return h(Fragment, { key }, child);
}

/** Clone before final URL conversion: render must not mutate parser or registry trees. */
export function renderTree(tree: Root, options: RenderOptions): VNodeChild[] {
  return convertTree(tree, options, true);
}

// Vue may clone a mounted VNode with a dynamic default slot. A stable child prop
// lets the patcher skip that subtree while its own reactive effects stay live.
const Block = defineComponent({
  name: 'MarkdownBlock',
  props: { child: { type: Object as PropType<VNode>, required: true } },
  setup: (props) => () => props.child,
});

function wrapBlock(child: VNodeChild): VNodeChild {
  return isVNode(child) && child.key !== null ? h(Block, { key: child.key, child }) : child;
}

// Lookups through prototypes, descriptors or unresolved async wrappers can change
// independently of the enumerable component references.
function snapshotComponents(source: RenderOptions['customComponents']): MarkdownComponents | null {
  const prototype = Object.getPrototypeOf(source);
  if (prototype !== null && prototype !== Object.prototype) return null;
  const snapshot: Record<string, Component> = Object.create(null);
  for (const key of Reflect.ownKeys(source)) {
    if (typeof key === 'string' && key.startsWith('__v_')) continue;
    const descriptor = Object.getOwnPropertyDescriptor(source, key)!;
    if (typeof key !== 'string' || !descriptor.enumerable || !('value' in descriptor)) return null;
    const component = source[key]; // Read through the proxy to subscribe to in-place edits.
    if (!component || (typeof component !== 'object' && typeof component !== 'function')) continue;
    // Resolution lets the owning renderer start caching this override's blocks.
    if ('__asyncResolved' in component && !resolvedOverrides.has(component) && !component.__asyncResolved) return null;
    snapshot[key] = component;
  }
  return snapshot;
}

export function createTreeRenderer() {
  const stabilize = createPropStabilizer<MarkdownComponents | null>('customComponents', sameEntries);
  let cache = new Map<RootContent, { index: number; child: VNodeChild }>();
  let previous: readonly unknown[] = [];

  function renderBlocks(tree: Root, options: RenderOptions): VNodeChild[] {
    // Registry objects are mutable. Identity alone cannot validate resolved
    // destinations, numbering or occurrence counts after another chunk commits.
    const context = [
      options.registry,
      options.registry?.version,
      options.sym,
      options.clobberPrefix,
      options.sanitizeSchema,
      options.streaming,
      options.metadata,
      options.customComponents,
    ];
    if (context.length !== previous.length || context.some((value, i) => !Object.is(value, previous[i]))) {
      cache.clear();
    }
    previous = context;
    const next = new Map<RootContent, { index: number; child: VNodeChild }>();
    const children = tree.children.map((node, index) => {
      const hit = cache.get(node);
      const entry =
        hit?.index === index
          ? hit
          : {
              index,
              child: wrapBlock(
                keyedChild(convertTree({ type: 'root', children: [node] }, options, false)[0], blockKey(node, index))
              ),
            };
      next.set(node, entry);
      return entry.child;
    });
    cache = next;
    return children;
  }

  return (tree: Root, inputs: RenderOptions, blockMemo = true, footer?: Element | null): VNodeChild[] => {
    const source = inputs.customComponents;
    const components = stabilize(snapshotComponents(source), source);
    const options = { ...inputs, customComponents: components ?? source };
    let children;
    if (
      !blockMemo ||
      !components ||
      options.urlTransform !== defaultUrlTransform ||
      Object.keys(options.slots).length ||
      // Removing a raw root child changes the index keys of its siblings.
      tree.children.some((node) => node.type === 'raw')
    ) {
      cache.clear();
      previous = [];
      children = renderTree(tree, options);
      if (blockMemo) children = children.map(wrapBlock);
    } else {
      children = renderBlocks(tree, options);
    }
    if (footer) children.push(...renderTree({ type: 'root', children: [footer] }, options).map(wrapBlock));
    return children;
  };
}

/** `keyed` only for a frame root: the children of the wrapper `div` are
 * the siblings Vue pairs across frames. Placeholder subtrees materialized
 * inside a block (footnote marks) must stay unkeyed, otherwise two marks
 * in one paragraph would share a key. */
function convertTree(tree: Root, options: RenderOptions, keyed: boolean): VNodeChild[] {
  const root = cloneHastForRender(tree);
  if (options.registry && options.sym) {
    // Raw HTML can swallow the local footer. The separately rendered aggregate is a root child.
    visit(root, 'element', (node, index, parent) => {
      if (parent?.type === 'element' && index !== undefined && isFootnoteSection(node)) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
    });
  }
  visit(
    root,
    buildTransform({
      urlTransform: options.urlTransform,
      allowedElements: undefined,
      disallowedElements: undefined,
      allowElement: undefined,
      skipHtml: true,
      unwrapDisallowed: undefined,
    })
  );
  function element(node: Element, children: VNodeChild[], inSvg: boolean): VNodeChild {
    const properties: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node.properties)) {
      const info = find(inSvg ? svg : html, key);
      const name = key === 'className' ? 'class' : info.attribute;
      if (!allowedProperty(key, name)) continue;
      properties[name] = Array.isArray(value) ? value.join(info.commaSeparated ? ', ' : ' ') : value;
    }
    const context: MarkdownElementContext = {
      node,
      properties,
      children,
      streaming: options.streaming,
      metadata: options.metadata,
    };
    const slot = options.slots[node.tagName];
    if (slot) return slot(context);
    const component = options.customComponents[node.tagName];
    // Context props go only to components that declare them. An undeclared
    // prop is an attribute to Vue and falls through to the component's root
    // element: SSR would emit `streaming="true"` and `[object Object]` for
    // `node` and `metadata`.
    if (component && (typeof component === 'object' || typeof component === 'function')) {
      if ('__asyncLoader' in component && typeof component.__asyncLoader === 'function')
        return h(asyncContextRenderer(component as Component & AsyncOverride), { context });
      return h(component, { ...properties, ...contextProps(component, context) }, { default: () => children });
    }
    // An image whose URL never finished: the generating chip while the
    // message streams, and once it has ended a plain `img` without a source,
    // which the browser presents like any image it could not load.
    if (node.tagName === 'img' && isGeneratingImage(properties)) {
      if (options.streaming) return generatingImage(String(properties.alt ?? ''));
      const { 'data-status': _generating, ...image } = properties;
      return h('img', image);
    }
    return h(node.tagName, node.tagName === 'pre' ? { tabindex: 0, ...properties } : properties, children);
  }
  function convert(node: RootContent, inSvg = false): VNodeChild {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return null;
    const p = node.properties;
    const children = node.children.map((child) =>
      convert(child, (inSvg || node.tagName === 'svg') && node.tagName !== 'foreignObject')
    );
    if (node.tagName === 'footnote-sup') {
      const label = String(p.label ?? '');
      const number = options.registry?.globalNumber(label) ?? positive(p.localNumber);
      if (number === null) return null;
      const local = positive(p.localOccurrence);
      const globalNumber = options.registry?.globalNumber(label) ?? null;
      const occurrence =
        globalNumber !== null && options.sym && local !== null
          ? options.registry!.globalOccurrenceForRef(options.sym, label, local)
          : globalNumber === null
            ? local
            : null;
      const suffix = occurrence !== null && occurrence > 1 ? `-${occurrence}` : '';
      const prefix = options.clobberPrefix;
      const safe = footnoteSafeId(label);
      // Materialized placeholders must use the same URL policy and element
      // overrides as ordinary HAST, including after mounted coordination.
      return convertTree(
        {
          type: 'root',
          children: [
            {
              type: 'element',
              tagName: 'sup',
              properties: {},
              children: [
                {
                  type: 'element',
                  tagName: 'a',
                  properties: {
                    href: `#${prefix}fn-${safe}`,
                    id: occurrence !== null || local === null ? `${prefix}fnref-${safe}${suffix}` : undefined,
                    dataFootnoteRef: '',
                    ariaDescribedBy: globalNumber === null ? [`${prefix}footnote-label`] : undefined,
                  },
                  children: [{ type: 'text', value: String(number) }],
                },
              ],
            },
          ],
        },
        options,
        false
      );
    }
    if (node.tagName === 'cross-chunk-link' || node.tagName === 'cross-chunk-image') {
      const image = node.tagName === 'cross-chunk-image';
      const label = String(p.label ?? '');
      const def =
        options.registry?.resolveLinkDef(String(p.identifier ?? label)) ??
        (typeof p.localUrl === 'string'
          ? { url: p.localUrl, title: typeof p.localTitle === 'string' ? p.localTitle : undefined }
          : null);
      if (!def) {
        const content = image ? String(p.alt ?? '') : node.children.map(text).join('');
        const literal =
          p.referenceType === 'full'
            ? `[${content}][${label}]`
            : p.referenceType === 'collapsed'
              ? `[${image ? content : label}][]`
              : `[${label}]`;
        return (image ? '!' : '') + literal;
      }
      const result = resolveCrossChunkReference(
        { tagName: image ? 'img' : 'a', url: def.url, title: def.title, alt: String(p.alt ?? ''), node },
        options.sanitizeSchema,
        options.urlTransform,
        options.clobberPrefix
      );
      return result.element
        ? element(result.element, image ? [] : children, inSvg)
        : result.keepChildren
          ? children
          : null;
    }
    return element(node, children, inSvg || node.tagName === 'svg');
  }
  return root.children.map((node, index) => {
    const child = convert(node);
    return keyed ? keyedChild(child, blockKey(node, index)) : child;
  });
}
