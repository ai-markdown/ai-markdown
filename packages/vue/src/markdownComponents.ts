import type { AIMarkdownAccessibilityLabels } from '@ai-markdown/engine';
import { h, type VNodeChild } from 'vue';
import type { Element } from 'hast';
import type { Registry } from '@ai-markdown/engine';
import { buildFootnoteMark, resolveDocumentReference, type DocumentReferenceOptions } from '@ai-markdown/core';
import { isGeneratingImage } from '@ai-markdown/core/components';
import { generatingImage } from './generatingImage';
import type { MarkdownElementContext } from './types';

// Built-ins run only after slot and component selection. In particular the
// extra tabindex must not enter the HAST consumed by rich code blocks.
export const defaultComponents: Readonly<Record<string, (context: MarkdownElementContext) => VNodeChild>> = {
  pre: ({ properties, children }) => h('pre', { tabindex: 0, ...properties }, children),
  img: (context) => {
    const { properties } = context;
    if (!isGeneratingImage(properties)) return h('img', properties);
    // Only an unfinished image depends on the streaming state.
    if (context.streaming) return generatingImage(String(properties.alt ?? ''));
    const { 'data-status': _generating, ...image } = properties;
    return h('img', image);
  },
};

interface DocumentRender extends DocumentReferenceOptions {
  accessibilityLabels?: AIMarkdownAccessibilityLabels | undefined;
  sym: symbol | null;
  registry: Registry | null;
  renderMark: (node: Element) => VNodeChild;
  renderResolved: (node: Element, children: VNodeChild[]) => VNodeChild;
}

function footnote(node: Element, _children: VNodeChild[], render: DocumentRender) {
  const { label, localNumber, localOccurrence } = node.properties;
  const mark = buildFootnoteMark({
    accessibilityLabels: render.accessibilityLabels,
    label: String(label ?? ''),
    localNumber: Number(localNumber),
    localOccurrence: Number(localOccurrence),
    clobberPrefix: render.clobberPrefix,
    registry: render.registry,
    sym: render.sym,
  });
  return mark ? render.renderMark(mark) : null;
}

function reference(node: Element, children: VNodeChild[], render: DocumentRender) {
  const { label, identifier, referenceType, alt, localUrl, localTitle } = node.properties;
  const image = node.tagName === 'cross-chunk-image';
  const result = resolveDocumentReference(
    {
      node,
      tagName: image ? 'img' : 'a',
      label: String(label ?? ''),
      identifier: typeof identifier === 'string' ? identifier : undefined,
      referenceType: referenceType === 'full' || referenceType === 'collapsed' ? referenceType : 'shortcut',
      alt: String(alt ?? ''),
      localUrl: typeof localUrl === 'string' ? localUrl : undefined,
      localTitle: typeof localTitle === 'string' ? localTitle : undefined,
    },
    render
  );
  switch (result.kind) {
    case 'element':
      return render.renderResolved(result.element, image ? [] : children);
    case 'text':
      return result.text;
    case 'children':
      return children;
    case 'empty':
      return null;
  }
}

// These implementation tags are consumed before public component lookup.
// The materialized sup, a and img elements take the normal override path.
export const documentComponents: Readonly<
  Record<string, (node: Element, children: VNodeChild[], render: DocumentRender) => VNodeChild>
> = {
  'footnote-sup': footnote,
  'cross-chunk-link': reference,
  'cross-chunk-image': reference,
};
