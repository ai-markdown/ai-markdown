import type { AIMarkdownAccessibilityLabels } from '@ai-markdown/engine';
import {
  defineComponent,
  Fragment,
  h,
  isVNode,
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
import { hasPendingProps, renderDeclaredComponent } from './componentProps';

type ResolvedComponents = Readonly<Record<string, ElementTarget>>;
interface RenderOptions {
  registry: Registry | null;
  sym: symbol | null;
  clobberPrefix: string;
  accessibilityLabels?: AIMarkdownAccessibilityLabels | undefined;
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

// HTML reconstruction can produce multiple siblings at one source
// offset. Assign occurrence numbers after assembling the entire list:
// cached conversions see just one block, and a reused VNode may occupy
// a different occurrence on the next frame. Never mutate cached keys.
function distinctBlockKeys(children: VNodeChild[]): VNodeChild[] {
  const seen = new Map<string, number>();
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!isVNode(child) || typeof child.key !== 'string') continue;
    const key = child.key;
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count) children[i] = cloneVNode(child, { key: `${key}~${count}` });
  }
  return children;
}

/** Clone before final URL conversion: render must not mutate parser or registry trees. */
export function renderTree(tree: Root, options: RenderOptions): VNodeChild[] {
  return distinctBlockKeys(convertTree(tree, options, true));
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
    if (hasPendingProps(component)) return null;
    snapshot[key] = component;
  }
  return snapshot;
}

// A formula repeats the same short span styles across many blocks and
// frames. Reuse the JSX runtime's own normalization within one renderer.
interface BlockRenderCache {
  spanStyles: Map<string, object>;
}

export function createTreeRenderer() {
  const blockCache: BlockRenderCache = { spanStyles: new Map() };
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
      options.accessibilityLabels,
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
              child: wrapBlock(convertTree({ type: 'root', children: [node] }, options, true, index, blockCache)[0]),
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
    return blockMemo ? distinctBlockKeys(children) : children;
  };
}

// passNode only applies to component mappings. Register the encountered tags
// during the URL pass so even slot-only tags receive their original element.
// The JSX factory dispatches directly without mounting a wrapper component.
const mappedElement = () => null;

function convertTree(
  tree: Root,
  options: RenderOptions,
  blockMemo: boolean,
  startIndex = 0,
  blockCache?: BlockRenderCache
): VNodeChild[] {
  const styles = blockCache?.spanStyles;
  let originalStyles: Map<Element, string> | undefined;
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
  // The render pass only needs the immediate parent. Walking its children
  // directly avoids building an ancestor stack for every math span.
  function prepare(parent: Root | Element): void {
    for (let index = 0; index < parent.children.length;) {
      const node = parent.children[index];
      if (node.type === 'element') {
        // Raw HTML can swallow the local footer. The aggregate is rendered separately.
        if (options.registry && options.sym && parent.type === 'element' && isFootnoteSection(node)) {
          parent.children.splice(index, 1);
          continue;
        }
        components[node.tagName] = mappedElement;
        if (parent === root) blockKeys?.set(node, blockKey(node, startIndex + index));
        if (node.tagName === 'foreignObject' && node.children.length) {
          (foreignChildren ??= new Map()).set(node, node.children);
        }
        filterProperties(node.properties);
        if (styles && node.tagName === 'span' && typeof node.properties.style === 'string') {
          const raw = node.properties.style;
          const cached = styles.get(raw);
          if (cached) {
            (originalStyles ??= new Map()).set(node, raw);
            Object.assign(node.properties, { style: { ...cached } });
          }
        }
      }
      // The engine returns the next index when it removes a raw child.
      const next = transform(node, index, parent);
      if (typeof next === 'number') {
        index = next;
        continue;
      }
      if (node.type === 'element') prepare(node);
      index++;
    }
  }
  prepare(root);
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
      if (styles && node.tagName === 'span') {
        const raw = originalStyles?.get(node);
        // Component props expose the original HAST, including style strings.
        if (raw !== undefined) node.properties.style = raw;
        else if (
          typeof node.properties.style === 'string' &&
          node.properties.style.length <= 256 &&
          properties.style &&
          typeof properties.style === 'object'
        ) {
          if (styles.size >= 128) styles.delete(styles.keys().next().value!);
          styles.set(node.properties.style, { ...properties.style });
        }
      }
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
    // A cached conversion already has a stable, unwrapped component
    // snapshot and no slots. Avoid reactive lookups for native elements.
    const context: MarkdownElementContext = {
      node,
      properties,
      children,
      streaming: options.streaming,
      metadata: options.metadata,
    };
    const slot = blockCache ? undefined : options.slots[node.tagName];
    if (slot) return keyedChild(slot(context), key);
    const target = options.customComponents[node.tagName];
    const component = blockCache ? target : toRaw(target);
    if (component === Fragment) return h(Fragment, { key }, children);
    // Context props go only to components that declare them. An undeclared
    // prop is an attribute to Vue and falls through to the component's root
    // element: SSR would emit `streaming="true"` and `[object Object]` for
    // `node` and `metadata`.
    if (component && (typeof component === 'object' || typeof component === 'function')) {
      return renderDeclaredComponent(
        component as Component,
        properties,
        { node, streaming: context.streaming, metadata: context.metadata },
        () => children,
        key
      );
    }
    if (!component && Object.hasOwn(defaultComponents, node.tagName)) {
      return keyedChild(defaultComponents[node.tagName](context), key);
    }
    properties.key = key;
    return h(typeof component === 'string' && component ? component : node.tagName, properties, children);
  }

  return render(root);
}
