/**
 * Placeholder React components that custom hast tags
 * (`<cross-chunk-link>` / `<cross-chunk-image>` / `<footnote-sup>`)
 * map to via react-markdown's `components` prop.
 *
 * Each subscribes to its document's Registry via useSyncExternalStore.
 * On selector miss (registry not present, label not resolved, or a
 * hydration render — see isHydratingServerHtml):
 *   - FootnoteSupNumber renders the chunk-local mark, or null for a phantom
 *   - CrossChunkLink falls back to the chunk's own def, else literal source text by referenceType
 *   - CrossChunkImage falls back to the chunk's own def, else literal source text by referenceType
 *
 * @module components/crossChunkPlaceholders
 */
import {
  type ReactNode,
  Fragment,
  cloneElement,
  isValidElement,
  useCallback,
  useContext,
  useSyncExternalStore,
} from 'react';
import { useAIMarkdownDocument } from '../context';
import { useDocumentRegistry } from './AIMarkdownDocuments';
import { ChunkSymbolContext } from './chunkSymbolContext';
import { CrossChunkUrlContext } from './crossChunkUrlContext';
import {
  buildFootnoteMark,
  resolveDocumentReference,
  type DocumentReferenceInput,
  type FootnoteMarkInput,
} from '@ai-markdown/core';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import { jsx, jsxs } from 'react/jsx-runtime';
import { defaultUrlTransform, renderHastSubtree } from './markdown';

/** Server snapshot of the per-label stores below. Every client `getSnapshot`
 *  returns a JSON string, never the empty string, so a placeholder that
 *  receives this value is rendering on the server or hydrating server HTML
 *  (React hands out the server snapshot for the whole hydration render).
 *  Hoisted to module level so the getter's identity is stable across
 *  renders. */
const SERVER_LABEL_SNAPSHOT = '';
const getServerLabelSnapshot = () => SERVER_LABEL_SNAPSHOT;

/**
 * Whether this render is hydrating server HTML, given that a
 * useSyncExternalStore call handed back its server snapshot. React uses the
 * server snapshot in exactly two places: the server render, and the
 * hydration render on the client. In a browser environment it therefore
 * means hydration.
 *
 * The distinction matters for the registry. On the server, effects never
 * run, so the registry a render reads is empty and the output is the
 * chunk's standalone output. On the client, each chunk sits in its own
 * Suspense boundary when the consumer wraps it in one, and a boundary can
 * hydrate after its siblings have committed and their effects have
 * registered labels and contributed definitions. A hydration render that
 * read the live registry would then emit phantom placeholders and resolve
 * `[^a]` / `[link][x]` where the server emitted literal text, and React
 * would throw the boundary away with a recoverable hydration error. So a
 * hydrating render treats the registry as absent, matching the server
 * byte for byte; once hydration completes React sees that the live
 * snapshot differs from the server one and re-renders, at which point the
 * registry wins as it always did. `MarkdownContent` applies the same rule
 * to its registry-version store, and the placeholders below to their
 * per-label stores, so the phantom targets and the resolved marks agree.
 */
export function isHydratingServerHtml(observedServerSnapshot: boolean): boolean {
  return observedServerSnapshot && typeof window !== 'undefined';
}

/** The registry a placeholder may read in this render: null while hydrating. */
function readableRegistry<R>(registry: R | null, snapshot: string): R | null {
  return isHydratingServerHtml(snapshot === SERVER_LABEL_SNAPSHOT) ? null : registry;
}

interface FootnoteSupProps extends Pick<FootnoteMarkInput, 'label' | 'localOccurrence' | 'localNumber'> {
  documentId?: string | undefined;
}

export function FootnoteSupNumber({ label, localOccurrence, localNumber }: FootnoteSupProps): ReactNode {
  const policy = useContext(CrossChunkUrlContext);
  // The external store selector needs a numeric occurrence even after an HTML round trip.
  const occurrence = Math.trunc(Number(localOccurrence));
  const { documentId, documentIdExplicit, clobberPrefix } = useAIMarkdownDocument();
  // Thread `documentIdExplicit` exactly like `MarkdownContent` does: a chunk
  // with an auto-generated id must NOT open a registry even if a raw/crafted
  // placeholder tag for it survives into hast inside <AIMarkdownDocuments>.
  // Without this, such a tag would create an orphan registry shell that has
  // no paired registerChunk, so eviction never fires — a leak on the path
  // this whole change exists to keep standalone.
  const registry = useDocumentRegistry(documentId, documentIdExplicit);
  const chunkSym = useContext(ChunkSymbolContext);
  // Route notifications by label, then select only facts used by this mark.
  const subscribe = useCallback(
    (cb: () => void) => (registry ? registry.subscribeLabel('footnote', label, cb) : () => {}),
    [registry, label]
  );
  const getSnapshot = useCallback(
    () =>
      JSON.stringify([
        registry?.globalNumber(label) ?? null,
        registry && chunkSym && Number.isFinite(occurrence) && occurrence > 0
          ? registry.globalOccurrenceForRef(chunkSym, label, occurrence)
          : null,
      ]),
    [registry, label, chunkSym, occurrence]
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerLabelSnapshot);
  const mark = buildFootnoteMark({
    accessibilityLabels: policy?.accessibilityLabels,
    label,
    localOccurrence,
    localNumber,
    clobberPrefix,
    registry: readableRegistry(registry, snapshot),
    sym: chunkSym,
    suppressLocalId: registry !== null && !chunkSym && snapshot !== SERVER_LABEL_SNAPSHOT,
  });
  // The new anchor still needs the ordinary URL pass and both sup/a overrides.
  if (!mark) return null;
  return renderHastSubtree(
    mark,
    { urlTransform: policy?.urlTransform ?? defaultUrlTransform, components: policy?.components },
    { ownsTree: true }
  );
}

type ReferenceProps = Pick<
  DocumentReferenceInput,
  'label' | 'identifier' | 'referenceType' | 'localUrl' | 'localTitle' | 'node'
>;

/** Links and images share the definition channel. Only a change to this
 * identifier's URL or title should wake the component. */
function useRenderedReference(input: DocumentReferenceInput, children?: ReactNode): ReactNode {
  const { documentId, documentIdExplicit, clobberPrefix } = useAIMarkdownDocument();
  const registry = useDocumentRegistry(documentId, documentIdExplicit);
  const policy = useContext(CrossChunkUrlContext);
  const key = input.identifier ?? input.label;
  const subscribe = useCallback(
    (cb: () => void) => (registry ? registry.subscribeLabel('link', key, cb) : () => {}),
    [registry, key]
  );
  const getSnapshot = useCallback(() => {
    const def = registry?.resolveLinkDef(key);
    return JSON.stringify(def ? [def.url, def.title ?? null] : null);
  }, [registry, key]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerLabelSnapshot);
  const result = resolveDocumentReference(input, {
    registry: readableRegistry(registry, snapshot),
    clobberPrefix,
    sanitizeSchema: policy?.sanitizeSchema,
    urlTransform: policy?.urlTransform,
  });
  if (result.kind === 'text') return result.text;
  if (result.kind === 'children') return children;
  if (result.kind === 'empty') return null;

  // Mirror renderHastSubtree's JSX options without applying the URL policy again.
  const rendered = toJsxRuntime(result.element, {
    Fragment,
    components: policy?.components,
    ignoreInvalidStyle: true,
    jsx,
    jsxs,
    passKeys: true,
    passNode: true,
  });
  // Reuse the mounted link children even when a custom component owns the anchor.
  return input.tagName === 'a' && isValidElement(rendered) ? cloneElement(rendered, undefined, children) : rendered;
}

/** A literal fallback needs plain text even for a rich label like [**bold**][x]. */
function reactNodeToText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number' || typeof node === 'bigint') return String(node);
  if (Array.isArray(node)) return node.map(reactNodeToText).join('');
  if (isValidElement(node)) {
    return reactNodeToText((node.props as { children?: ReactNode }).children);
  }
  return '';
}

export function CrossChunkLink({ children, ...reference }: ReferenceProps & { children?: ReactNode }): ReactNode {
  return useRenderedReference({ ...reference, tagName: 'a', linkText: () => reactNodeToText(children) }, children);
}

export function CrossChunkImage(reference: ReferenceProps & { alt?: string | undefined }): ReactNode {
  return useRenderedReference({ ...reference, tagName: 'img' });
}

/**
 * Components map suitable for spreading into react-markdown's `components` prop.
 * Keys are lowercase tag names matching the custom hast tags emitted by
 * Phase 6 handlers.
 */
export const crossChunkComponents = {
  'footnote-sup': FootnoteSupNumber,
  'cross-chunk-link': CrossChunkLink,
  'cross-chunk-image': CrossChunkImage,
};
