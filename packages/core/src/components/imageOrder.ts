import type { ImageGalleryItem } from './image';

// The browser implementation of ImagePreviewHost.observeOrder. Structural
// types keep the components entry usable by hosts without DOM libraries.
interface TreeNode {
  readonly parentNode?: TreeNode | null;
}
interface ObserverGlobals {
  MutationObserver?: new (callback: (records: { removedNodes: ArrayLike<object> }[]) => void) => {
    observe(node: TreeNode, options: { childList: true }): void;
    disconnect(): void;
  };
}

/**
 * Watch the paths from thumbnail nodes to their roots. Moving a thumbnail
 * or any of its ancestors removes one of those nodes from its parent. Other
 * changes (streaming text, preview controls, unrelated insertions) need no
 * order check. Rebuild the paths if a move changes the ancestry, even if
 * the relative order of the thumbnails stays the same.
 */
export function observeImageOrder(items: readonly ImageGalleryItem[], moved: () => void): () => void {
  const { MutationObserver } = globalThis as ObserverGlobals;
  if (!MutationObserver) return () => {};
  const paths = new Set<TreeNode>();
  const observer = new MutationObserver((records) => {
    for (const { removedNodes } of records) {
      for (let i = 0; i < removedNodes.length; i++) {
        if (!paths.has(removedNodes[i])) continue;
        watch();
        return moved();
      }
    }
  });
  function watch() {
    observer.disconnect();
    paths.clear();
    for (const item of items) {
      let node: TreeNode = item.id;
      while (node.parentNode && !paths.has(node)) {
        paths.add(node);
        node = node.parentNode;
        if (!paths.has(node)) observer.observe(node, { childList: true });
      }
    }
  }
  watch();
  return () => observer.disconnect();
}
