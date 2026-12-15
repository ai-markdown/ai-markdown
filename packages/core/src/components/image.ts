import type { ImageIconName } from './imageIcons';
import type { ImageLabels } from './labels';

export { imageIconPaths, imageActionNames, type ImageIconName, type ImageActionIconName } from './imageIcons';

/** Shared image semantics; no DOM or framework dependency. */
export type ImageLoadStatus = 'loading' | 'ready' | 'error';
// The components entry stays independent of the engine; the contract test checks this value.
const generatingStatus = 'generating';
export type ImageStatus = 'generating' | ImageLoadStatus;

export function isGeneratingImage(
  attrs: Readonly<Record<string, unknown>> | { readonly 'data-status'?: unknown }
): boolean {
  return attrs['data-status'] === generatingStatus;
}

export function imageStatusIcon(status: ImageStatus): ImageIconName {
  if (status === 'ready') return 'preview';
  return status === 'error' ? 'error' : 'placeholder';
}

/** A ready thumbnail has no feedback text. */
export function imageStatusText(status: ImageStatus, labels: ImageLabels, alt = ''): string {
  switch (status) {
    case generatingStatus:
      return labels.generating;
    case 'loading':
      return labels.loading;
    case 'error':
      return alt ? labels.loadFailed + ' ' + alt : labels.loadFailed;
    case 'ready':
      return '';
  }
}

export interface ImageGalleryItem {
  id: object;
  src: string;
  alt: string;
  /** DOM adapters provide document ordering without leaking DOM types. */
  precedes: (other: object) => boolean;
}
export interface ImageGallery {
  /** Document-ordered entries. Stable while membership, content and order are unchanged. */
  items: () => readonly ImageGalleryItem[];
  /** Number of registered entries; O(1), so listeners can test it without sorting. */
  size: () => number;
  subscribe: (listener: () => void) => () => void;
  set: (item: ImageGalleryItem) => void;
  remove: (id: object) => void;
}
const galleries = new WeakMap<object, ImageGallery>();
/** Scope is an adapter-owned object, never a global document id. */
export function getImageGallery(scope: object): ImageGallery {
  const existing = galleries.get(scope);
  if (existing) return existing;
  const entries = new Map<object, ImageGalleryItem>();
  const listeners = new Set<() => void>();
  // Membership and content invalidate on write. The host can move existing
  // entries without writing, so check adjacent pairs when order is requested.
  let sorted: readonly ImageGalleryItem[] | undefined;
  const notify = () => {
    sorted = undefined;
    listeners.forEach((listener) => listener());
  };
  const gallery: ImageGallery = {
    items() {
      if (!sorted || sorted.some((item, i, list) => i > 0 && item.precedes(list[i - 1].id))) {
        sorted = [...entries.values()].sort((a, b) => (a.precedes(b.id) ? -1 : b.precedes(a.id) ? 1 : 0));
      }
      return sorted;
    },
    size: () => entries.size,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(item) {
      const old = entries.get(item.id);
      if (old?.src === item.src && old?.alt === item.alt) return;
      entries.set(item.id, item);
      notify();
    },
    remove(id) {
      if (entries.delete(id)) notify();
    },
  };
  galleries.set(scope, gallery);
  return gallery;
}
