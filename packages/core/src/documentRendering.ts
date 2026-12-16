import {
  defaultUrlTransform,
  footnoteSafeId,
  resolveCrossChunkReference,
  sanitizeSchema as defaultSanitizeSchema,
  type RefRecord,
  type Registry,
  type SanitizeSchema,
  type UrlTransform,
} from '@ai-markdown/engine';
import type { Element, ElementContent } from 'hast';
import { cloneHastForRender } from './cloneHastForRender';

export interface FootnoteMarkInput {
  /** Source identifier used for both the registry lookup and the footer fragment. */
  label: string;
  clobberPrefix: string;
  /** One-based local ordinals can arrive as strings after an HTML round trip. */
  localNumber?: number | string | undefined;
  localOccurrence?: number | string | undefined;
  /** Only expose the registry if this render can read committed document facts. */
  registry?: Pick<Registry, 'globalNumber' | 'globalOccurrenceForRef'> | null | undefined;
  sym?: symbol | null | undefined;
  /** A hidden, unregistered chunk can share the page with the active local target. */
  suppressLocalId?: boolean | undefined;
}

function ordinal(value: number | string | undefined): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : null;
}

/**
 * Build a fresh sup containing the anchor for one footnote reference.
 *
 * Why: the displayed number and return target must match the footer visible in this render.
 * Recommended pattern: supply the readable registry and current chunk symbol, then run
 * the ordinary final URL and element conversion on the returned mark.
 * Footguns: a phantom with no number is empty. A numbered reference that has not yet
 * contributed its occurrence must not claim another chunk's return target.
 */
export function buildFootnoteMark(input: FootnoteMarkInput): Element | null {
  const { registry, sym, label, clobberPrefix } = input;
  const globalNumber = registry?.globalNumber(label) ?? null;
  const number = globalNumber ?? ordinal(input.localNumber);
  if (number === null) return null;

  const local = ordinal(input.localOccurrence);
  let occurrence = local;
  let includeId = !input.suppressLocalId;
  if (globalNumber !== null) {
    occurrence = registry && sym && local !== null ? registry.globalOccurrenceForRef(sym, label, local) : null;
    // An occurrence that has not been contributed yet cannot claim a sibling's ID.
    includeId = occurrence !== null || local === null;
  }

  return footnoteMarkElement(
    footnoteSafeId(label),
    clobberPrefix,
    number,
    includeId ? (occurrence ?? 1) : null,
    globalNumber === null
  );
}

export function footnoteReferenceId(clobberPrefix: string, safeId: string, occurrence: number): string {
  return `${clobberPrefix}fnref-${safeId}${occurrence > 1 ? `-${occurrence}` : ''}`;
}

/** Build the same anchor for a flow mark or a numbered mark in a cloned footer body. */
export function footnoteMarkElement(
  safeId: string,
  clobberPrefix: string,
  number: number,
  occurrence: number | null,
  standalone: boolean
): Element {
  // Preserve standalone attribute order. Only the local footer has a label heading.
  const properties: Element['properties'] = {
    href: `#${clobberPrefix}fn-${safeId}`,
    id: occurrence !== null ? footnoteReferenceId(clobberPrefix, safeId, occurrence) : undefined,
    dataFootnoteRef: '',
  };
  if (standalone) properties.ariaDescribedBy = [`${clobberPrefix}footnote-label`];
  return {
    type: 'element',
    tagName: 'sup',
    properties: {},
    children: [{ type: 'element', tagName: 'a', properties, children: [{ type: 'text', value: String(number) }] }],
  };
}

export interface DocumentReferenceInput {
  tagName: 'a' | 'img';
  /** Display spelling for a literal fallback. Escapes may differ from the lookup key. */
  label: string;
  identifier?: string | undefined;
  referenceType?: RefRecord['referenceType'];
  alt?: string | undefined;
  /** The chunk's own destination, including a legal empty string. Omit for a phantom. */
  localUrl?: string | undefined;
  localTitle?: string | undefined;
  /** Verified placeholder with its source position, ancestry data and link children. */
  node?: Element | undefined;
  /** Lazy plain text for a full link fallback. Defaults to text from the placeholder. */
  linkText?: (() => string) | undefined;
}

export interface DocumentReferenceOptions {
  clobberPrefix: string;
  registry?: Pick<Registry, 'resolveLinkDef'> | null | undefined;
  sanitizeSchema?: SanitizeSchema | undefined;
  urlTransform?: UrlTransform | undefined;
}

export type DocumentReferenceResult =
  { kind: 'element'; element: Element } | { kind: 'text'; text: string } | { kind: 'children' } | { kind: 'empty' };

function textContent(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  return node.type === 'element' ? node.children.map(textContent).join('') : '';
}

function literalReference({ tagName, label, referenceType, alt = '', node, linkText }: DocumentReferenceInput): string {
  const image = tagName === 'img';
  if (referenceType === 'full') {
    if (image) return `![${alt}][${label}]`;
    const text = linkText?.() ?? node?.children.map(textContent).join('') ?? '';
    return `[${text}][${label}]`;
  }
  if (referenceType === 'collapsed') return image ? `![${alt}][]` : `[${label}][]`;
  return image ? `![${label}]` : `[${label}]`;
}

/**
 * Resolve a link or image to its final element, source text, unwrapped children or nothing.
 *
 * Why: a canonical definition can arrive or disappear after a chunk was parsed.
 * Recommended pattern: pass the registry visible to this render and the consuming
 * chunk's policy. Reuse already rendered link children for an anchor or a children result.
 * Footguns: the engine has already sanitized the element and transformed its URL.
 * Convert the element directly. Running the ordinary URL pass again repeats the callback.
 */
export function resolveDocumentReference(
  input: DocumentReferenceInput,
  options: DocumentReferenceOptions
): DocumentReferenceResult {
  const { tagName, label, identifier, localUrl, localTitle, alt, node } = input;
  const definition =
    options.registry?.resolveLinkDef(identifier ?? label) ??
    (typeof localUrl === 'string' ? { url: localUrl, title: localTitle } : null);
  if (!definition) return { kind: 'text', text: literalReference(input) };

  const urlTransform = options.urlTransform ?? defaultUrlTransform;
  // The engine exposes descendants to the URL callback, then detaches them.
  // Keep mutations by a custom callback off parser and registry-owned trees.
  const source = node && urlTransform !== defaultUrlTransform ? cloneHastForRender(node) : node;
  const { element, keepChildren } = resolveCrossChunkReference(
    { tagName, url: definition.url, title: definition.title, alt, node: source },
    options.sanitizeSchema ?? defaultSanitizeSchema,
    urlTransform,
    options.clobberPrefix
  );
  if (element) return { kind: 'element', element };
  return keepChildren ? { kind: 'children' } : { kind: 'empty' };
}
