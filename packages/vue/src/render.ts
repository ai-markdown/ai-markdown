import type { AIMarkdownAccessibilityLabels } from '@ai-markdown/engine';
import { Fragment, h, isVNode, toRaw, cloneVNode, type Component, type VNodeChild, type Slots } from 'vue';
import type { Element, Root, RootContent } from 'hast';
import { defaultComponents, documentComponents } from './markdownComponents';
import { toJsxRuntime, type Props } from 'hast-util-to-jsx-runtime';
import { cloneHastForRender } from '@ai-markdown/core';
import { MarkdownReference } from './MarkdownReference';
import { buildTransform, type Registry, type SanitizeSchema, type UrlTransform } from '@ai-markdown/engine';
import type { AIMarkdownMetadata, ElementTarget, MarkdownElementContext } from './types';
import { renderDeclaredComponent } from './componentProps';
import { freshVNodes, remountable } from './freshVNodes';

export type ResolvedComponents = Readonly<Record<string, ElementTarget>>;
export interface RenderOptions {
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
  /** A formula repeats the same short span styles across many blocks and
   * frames. Reuse the JSX runtime's own normalization within one renderer. */
  spanStyles?: Map<string, object> | undefined;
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

// KaTeX can emit negative heights and rule widths. CSS ignores those
// assignments on a reused span, so omit them to clear the old size.
// Keep the HAST and any cached style object intact.
function omitNegativeSizes(props: Props) {
  const style = props.style as Record<string, string>;
  let next: Record<string, string> | undefined;
  for (const key of ['height', 'borderRightWidth', 'borderTopWidth']) {
    const value = style[key];
    if (typeof value === 'string' && /^-\d+(?:\.\d+)?em$/.test(value) && parseFloat(value) < 0) {
      next ??= { ...style };
      delete next[key];
    }
  }
  if (!next) return;
  if (Object.keys(next).length) props.style = next;
  else delete props.style;
}

/** Attach a key to the output of a slot or built-in renderer. Text and
 * nothing cannot carry a key; a slot that returned several children is
 * wrapped in one keyed fragment. */
function keyedChild(child: VNodeChild, key: string): VNodeChild {
  if (child === null || child === undefined || typeof child !== 'object') return child;
  if (isVNode(child)) return cloneVNode(child, { key });
  // A template can return one cached array from every call of a static slot.
  return h(Fragment, { key }, freshVNodes(child));
}

/** Convert one planned block. Its key belongs to the planner and sits on the
 * component around it. */
export function renderBlock(node: RootContent, options: RenderOptions): VNodeChild {
  return renderTree({ type: 'root', children: [node] }, options)[0];
}

/** The components a map names now, so an equal map in a new object changes
 * nothing. Lookups through prototypes or descriptors can answer differently
 * later: `null` leaves those maps to be read directly. */
export function snapshotComponents(source: RenderOptions['customComponents']): ResolvedComponents | null {
  const prototype = Object.getPrototypeOf(source);
  if (prototype !== null && prototype !== Object.prototype) return null;
  const snapshot: Record<string, ElementTarget> = Object.create(null);
  for (const key of Reflect.ownKeys(source)) {
    if (typeof key === 'string' && key.startsWith('__v_')) continue;
    const descriptor = Object.getOwnPropertyDescriptor(source, key)!;
    if (typeof key !== 'string' || !descriptor.enumerable || !('value' in descriptor)) return null;
    // Track edits on the map, but key VNodes by the component itself.
    const component = toRaw(source[key]);
    if (typeof component === 'string' || component === Fragment) {
      snapshot[key] = component;
      continue;
    }
    if (!component || (typeof component !== 'object' && typeof component !== 'function')) continue;
    snapshot[key] = component;
  }
  return snapshot;
}

// passNode only applies to component mappings. Register the encountered tags
// during the URL pass so even slot-only tags receive their original element.
// The JSX factory dispatches directly without mounting a wrapper component.
const mappedElement = () => null;

/** Convert a whole tree. Siblings key by tag and occurrence at every level.
 * Clone before final URL conversion: render must not mutate parser or registry trees. */
export function renderTree(tree: Root, options: RenderOptions): VNodeChild[] {
  const styles = options.spanStyles;
  let originalStyles: Map<Element, string> | undefined;
  const root = cloneHastForRender(tree);
  const customComponents = options.customComponents;
  const components: Record<string, typeof mappedElement> = Object.create(null);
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
        components[node.tagName] = mappedElement;
        if (node.tagName === 'foreignObject' && node.children.length) {
          (foreignChildren ??= new Map()).set(node, node.children);
        }
        filterProperties(node.properties);
      }
      // The engine returns the next index when it removes a raw child.
      const next = transform(node, index, parent);
      if (typeof next === 'number') {
        index = next;
        continue;
      }
      if (node.type === 'element') {
        // After the URL pass: its callback receives the source element.
        if (styles && node.tagName === 'span' && typeof node.properties.style === 'string') {
          const raw = node.properties.style;
          const cached = styles.get(raw);
          if (cached) {
            (originalStyles ??= new Map()).set(node, raw);
            Object.assign(node.properties, { style: { ...cached } });
          }
        }
        prepare(node);
      }
      index++;
    }
  }
  prepare(root);
  // The JSX runtime enters SVG at <svg> but doesn't switch back at
  // <foreignObject>. Start its children in HTML after the single URL pass.
  if (foreignChildren) for (const node of foreignChildren.keys()) node.children = [];

  // Reading an option tracks it for the block, so read only what a reference uses.
  const documentRender = {
    get registry() {
      return options.registry;
    },
    get sym() {
      return options.sym;
    },
    get clobberPrefix() {
      return options.clobberPrefix;
    },
    get accessibilityLabels() {
      return options.accessibilityLabels;
    },
    get sanitizeSchema() {
      return options.sanitizeSchema;
    },
    get urlTransform() {
      return options.urlTransform;
    },
    renderMark: (node: Element) => renderTree({ type: 'root', children: [node] }, options)[0],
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
      if (node.tagName === 'span' && !node.position && properties.style) omitNegativeSizes(properties);
      // Every element is a named child of a Root or Element with passKeys enabled.
      const key = generatedKey!;
      const html = foreignChildren?.get(node);
      if (html) node.children = html;
      const body = html ? render({ type: 'root', children: html }) : (label ?? children);
      if (Object.hasOwn(documentComponents, node.tagName)) {
        const draw = () => documentComponents[node.tagName](node, freshVNodes(body), documentRender);
        if (!options.registry) return keyedChild(draw(), key);
        const footnote = node.tagName === 'footnote-sup';
        const { label, identifier, localOccurrence } = node.properties;
        const target = String((!footnote && identifier) || (label ?? ''));
        return h(MarkdownReference, {
          key,
          registry: options.registry,
          kind: footnote ? 'footnote' : 'link',
          label: target,
          facts: () => {
            if (footnote) {
              const { registry, sym } = options;
              const occurrence = sym && registry?.globalOccurrenceForRef(sym, target, Number(localOccurrence));
              return JSON.stringify([registry?.globalNumber(target), occurrence]);
            }
            const definition = options.registry?.resolveLinkDef(target);
            return JSON.stringify(definition && [definition.url, definition.title]);
          },
          draw,
        });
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
      get streaming() {
        return options.streaming;
      },
      get metadata() {
        return options.metadata;
      },
    };
    const slot = options.slots[node.tagName];
    if (slot) {
      remountable(children);
      return keyedChild(slot(context), key);
    }
    const component = toRaw(customComponents[node.tagName]);
    if (component === Fragment) return h(Fragment, { key }, children);
    // Context props go only to components that declare them. An undeclared
    // prop is an attribute to Vue and falls through to the component's root
    // element: SSR would emit `streaming="true"` and `[object Object]` for
    // `node` and `metadata`.
    if (component && (typeof component === 'object' || typeof component === 'function')) {
      return renderDeclaredComponent(
        component as Component,
        properties,
        {
          node,
          get streaming() {
            return options.streaming;
          },
          get metadata() {
            return options.metadata;
          },
        },
        () => freshVNodes(children),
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
