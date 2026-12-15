import { describe, expect, it, vi } from 'vitest';
import { GENERATING_IMAGE_STATUS } from '@ai-markdown/engine';
import { defaultImageLabels } from './labels';
import {
  getImageGallery,
  imageStatusIcon,
  imageStatusText,
  isGeneratingImage,
  type ImageGalleryItem,
  type ImageStatus,
} from './image';

describe('image status', () => {
  it('recognizes the generating status emitted by the engine', () => {
    expect(isGeneratingImage({ 'data-status': GENERATING_IMAGE_STATUS })).toBe(true);
    for (const value of [undefined, null, 'loading', 'ready', 'error', 'archived', true]) {
      expect(isGeneratingImage({ 'data-status': value })).toBe(false);
    }
  });

  const labels = { ...defaultImageLabels, generating: '生成中…', loading: '加载中…', loadFailed: '加载失败。' };
  it.each([
    [GENERATING_IMAGE_STATUS, 'placeholder', '生成中…'],
    ['loading', 'placeholder', '加载中…'],
    ['error', 'error', '加载失败。 Diagram'],
    ['ready', 'preview', ''],
  ] as const)('selects the icon and text for %s', (status: ImageStatus, icon, text) => {
    expect(imageStatusIcon(status)).toBe(icon);
    expect(imageStatusText(status, labels, 'Diagram')).toBe(text);
  });
  it('omits the separator when an error has no alt text', () => {
    expect(imageStatusText('error', labels)).toBe(labels.loadFailed);
  });
});

describe('image gallery lifecycle', () => {
  const item = (id: { order: number }, src = 'photo'): ImageGalleryItem => ({
    id,
    src,
    alt: 'photo',
    precedes: (other) => id.order < (other as typeof id).order,
  });
  it('isolates roots, orders asynchronous loads by document order and preserves duplicate URLs', () => {
    const scope = {},
      gallery = getImageGallery(scope);
    const first = { order: 1 },
      last = { order: 3 },
      middle = { order: 2 };
    gallery.set(item(last));
    gallery.set(item(first));
    gallery.set(item(middle));
    expect(gallery.items().map((entry) => entry.id)).toEqual([first, middle, last]);
    expect(getImageGallery(scope)).toBe(gallery);
    expect(getImageGallery({}).items()).toEqual([]);
    expect(gallery.size()).toBe(3);
    // A move can leave all registrations and URLs untouched.
    const cached = gallery.items();
    expect(gallery.items()).toBe(cached);
    first.order = 4;
    const moved = gallery.items();
    expect(moved.map((entry) => entry.id)).toEqual([middle, last, first]);
    expect(cached.map((entry) => entry.id)).toEqual([first, middle, last]);
    expect(gallery.items()).toBe(moved);
    gallery.set(item({ order: 0 }, 'leading'));
    expect(gallery.size()).toBe(4);
    expect(gallery.items().map((entry) => entry.src)).toEqual(['leading', 'photo', 'photo', 'photo']);
    expect(gallery.items().map((entry) => entry.id)).toEqual([
      expect.objectContaining({ order: 0 }),
      middle,
      last,
      first,
    ]);
  });
  it('notifies changes without re-emitting unchanged loads and removes departed images', () => {
    const gallery = getImageGallery({}),
      id = { order: 1 },
      listener = vi.fn();
    const unsubscribe = gallery.subscribe(listener);
    gallery.set(item(id));
    gallery.set(item(id));
    expect(listener).toHaveBeenCalledTimes(1);
    gallery.set(item(id, 'updated'));
    expect(gallery.items()[0].src).toBe('updated');
    gallery.remove(id);
    gallery.remove(id);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(gallery.items()).toEqual([]);
    unsubscribe();
    gallery.set(item(id));
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
