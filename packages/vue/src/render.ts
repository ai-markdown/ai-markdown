import {
  camelize,
  defineComponent,
  Fragment,
  h,
  isVNode,
  onServerPrefetch,
  toRaw,
  cloneVNode,
  type Component,
  type VNode,
  type VNodeChild,
  type PropType,
  type Slots,
} from 'vue';
import type { Element, Root, RootContent } from 'hast';
import { defaultComponents, documentComponents } from './markdownComponents';
import { toJsxRuntime, type Props } from 'hast-util-to-jsx-runtime';
import { SKIP, visit } from 'unist-util-visit';
import { cloneHastForRender } from '@ai-markdown/core';
import {
  buildTransform,
  isFootnoteSection,
  defaultUrlTransform,
  type Registry,
  type SanitizeSchema,
  type UrlTransform,
} from '@ai-markdown/engine';
import type { AIMarkdownMetadata, ElementTarget, MarkdownElementContext } from './types';
import { createPropStabilizer, sameEntries } from './stable';

type ResolvedComponents = Readonly<Record<string, ElementTarget>>;
interface RenderOptions {
  registry: Registry | null;
  sym: symbol | null;
  clobberPrefix: string;
  sanitizeSchema: SanitizeSchema;
  urlTransform: UrlTransform;
  customComponents: Readonly<Record<string, ElementTarget | undefined>>;
  slots: Slots;
  streaming: boolean;
  metadata: AIMarkdownMetadata | undefined;
}
/** DOM insertion sinks and Vue reserved keys. Never produced by Markdown,
 * kept out even when an application deliberately broadens the sanitizer. */
const SINKS = new Set(['innerHTML', 'textContent', 'outerHTML', 'ref', 'key', 'is']);

// Vue treats '.' and '^' as forced property/attribute writes. Check both
// source names and the names normalized by the JSX runtime.
function filterProperties(properties: Record<string, unknown>): void {
  for (const key of Object.keys(properties)) {
    if (/^(?:[.^]|on)/i.test(key) || SINKS.has(key)) delete properties[key];
  }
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

/** Attach a key to the output of a slot or built-in renderer. Text and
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
function snapshotComponents(source: RenderOptions['customComponents']): ResolvedComponents | null {
  const prototype = Object.getPrototypeOf(source);
  if (prototype !== null && prototype !== Object.prototype) return null;
  const snapshot: Record<string, ElementTarget> = Object.create(null);
  for (const key of Reflect.ownKeys(source)) {
    if (typeof key === 'string' && key.startsWith('__v_')) continue;
    const descriptor = Object.getOwnPropertyDescriptor(source, key)!;
    if (typeof key !== 'string' || !descriptor.enumerable || !('value' in descriptor)) return null;
    // Track edits on the map, but key caches and VNodes by the component itself.
    const component = toRaw(source[key]);
    if (typeof component === 'string' || component === Fragment) {
      snapshot[key] = component;
      continue;
    }
    if (!component || (typeof component !== 'object' && typeof component !== 'function')) continue;
    // Resolution lets the owning renderer start caching this override's blocks.
    if ('__asyncResolved' in component && !resolvedOverrides.has(component) && !component.__asyncResolved) return null;
    snapshot[key] = component;
  }
  return snapshot;
}

export function createTreeRenderer() {
  const stabilize = createPropStabilizer<ResolvedComponents | null>('customComponents', sameEntries);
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
              child: wrapBlock(convertTree({ type: 'root', children: [node] }, options, true, index)[0]),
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
      children = convertTree(tree, options, blockMemo);
      if (blockMemo) children = children.map(wrapBlock);
    } else {
      children = renderBlocks(tree, options);
    }
    if (footer) children.push(...renderTree({ type: 'root', children: [footer] }, options).map(wrapBlock));
    return children;
  };
}

// passNode only applies to component mappings. Register the encountered tags
// during the URL pass so even slot-only tags receive their original element.
// The JSX factory dispatches directly without mounting a wrapper component.
const mappedElement = () => null;

function convertTree(tree: Root, options: RenderOptions, blockMemo: boolean, startIndex = 0): VNodeChild[] {
  const root = cloneHastForRender(tree);
  const components: Record<string, typeof mappedElement> = Object.create(null);
  const blockKeys = blockMemo ? new Map<Element, string>() : undefined;
  let foreignChildren: Map<Element, Element['children']> | undefined;
  const transform = buildTransform({
    urlTransform: options.urlTransform,
    allowedElements: undefined,
    disallowedElements: undefined,
    allowElement: undefined,
    skipHtml: true,
    unwrapDisallowed: undefined,
  });
  visit(root, (node, index, parent) => {
    if (node.type === 'element') {
      // Raw HTML can swallow the local footer. The aggregate is rendered separately.
      if (
        options.registry &&
        options.sym &&
        parent?.type === 'element' &&
        index !== undefined &&
        isFootnoteSection(node)
      ) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      components[node.tagName] = mappedElement;
      if (parent === root && index !== undefined) blockKeys?.set(node, blockKey(node, startIndex + index));
      if (node.tagName === 'foreignObject' && node.children.length) {
        (foreignChildren ??= new Map()).set(node, node.children);
      }
      filterProperties(node.properties);
    }
    return transform(node, index, parent);
  });
  // The JSX runtime enters SVG at <svg> but doesn't switch back at
  // <foreignObject>. Start its children in HTML after the single URL pass.
  if (foreignChildren) for (const node of foreignChildren.keys()) node.children = [];

  const documentRender = {
    ...options,
    renderMark: (node: Element) => convertTree({ type: 'root', children: [node] }, options, false)[0],
    renderResolved: (node: Element, children: VNodeChild[]) => {
      // The engine already transformed the URL. Reuse the rendered link label.
      components[node.tagName] = mappedElement;
      return render({ type: 'root', children: [node] }, children)[0];
    },
  };

  function render(tree: Root, label?: VNodeChild[]): VNodeChild[] {
    function create(type: unknown, props: Props, generatedKey?: string): VNodeChild {
      const { node: source, children: content, ...properties } = props;
      const children = content === undefined ? [] : Array.isArray(content) ? content : [content];
      if (type === Fragment) return children;
      const node = source as Element;
      // Every element is a named child of a Root or Element with passKeys enabled.
      const key = blockKeys?.get(node) ?? generatedKey!;
      const html = foreignChildren?.get(node);
      if (html) node.children = html;
      const body = html ? render({ type: 'root', children: html }) : (label ?? children);
      if (Object.hasOwn(documentComponents, node.tagName)) {
        return keyedChild(documentComponents[node.tagName](node, body, documentRender), key);
      }
      filterProperties(properties);
      return element(node, properties, body, key);
    }
    return toJsxRuntime(tree, {
      Fragment,
      jsx: create,
      jsxs: create,
      components,
      elementAttributeNameCase: 'html',
      ignoreInvalidStyle: true,
      passNode: true,
      passKeys: true,
    });
  }

  function element(
    node: Element,
    properties: Record<string, unknown>,
    children: VNodeChild[],
    key: string
  ): VNodeChild {
    const context: MarkdownElementContext = {
      node,
      properties,
      children,
      streaming: options.streaming,
      metadata: options.metadata,
    };
    const slot = options.slots[node.tagName];
    if (slot) return keyedChild(slot(context), key);
    // Accessors and unresolved async components can bypass the snapshot.
    const component = toRaw(options.customComponents[node.tagName]);
    if (component === Fragment) return h(Fragment, { key }, children);
    // Context props go only to components that declare them. An undeclared
    // prop is an attribute to Vue and falls through to the component's root
    // element: SSR would emit `streaming="true"` and `[object Object]` for
    // `node` and `metadata`.
    if (component && (typeof component === 'object' || typeof component === 'function')) {
      if ('__asyncLoader' in component && typeof component.__asyncLoader === 'function')
        return h(asyncContextRenderer(component as Component & AsyncOverride), { context, key });
      return h(
        component as Component,
        { ...properties, ...contextProps(component, context), key },
        { default: () => children }
      );
    }
    if (!component && Object.hasOwn(defaultComponents, node.tagName)) {
      return keyedChild(defaultComponents[node.tagName](context), key);
    }
    return h(typeof component === 'string' && component ? component : node.tagName, { ...properties, key }, children);
  }

  return render(root);
}
