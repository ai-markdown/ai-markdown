import type { Element, ElementContent, Root } from 'hast';
import { SKIP, visitTree } from './visitTree';
import { isFootnoteSection } from './hastPredicates';

// HTML parsing closes the enclosing link as soon as it sees another <a>.
// Let generated marks cross that step like the coordinated footnote-sup
// placeholders. Restore before sanitize, so the actual link policy applies.
// A source offset shared by the sup and its link identifies a generated
// pair. Never reinterpret attributes on an authored span as a link.
export function protectFootnoteLinks(tree: Root) {
  const footer = tree.children.at(-1);
  if (footer?.type !== 'element' || !isFootnoteSection(footer)) return;
  const links = new Map<number, Element>();
  visitTree(tree, 'element', (node) => {
    if (node.tagName !== 'sup') return;
    const link = node.children[0];
    const offset = node.position?.start?.offset;
    if (
      offset !== undefined &&
      link?.type === 'element' &&
      link.tagName === 'a' &&
      link.position?.start?.offset === offset &&
      link.properties.dataFootnoteRef !== undefined
    ) {
      links.set(offset, link);
    }
  });
  if (!links.size) return;
  for (const link of links.values()) link.tagName = 'span';
  return {
    reset() {
      for (const link of links.values()) link.tagName = 'a';
    },
    restore(tree: Root) {
      visitTree(tree, 'element', (node) => {
        if (node.tagName !== 'span' || node.properties.dataFootnoteRef === undefined) return;
        // Before sanitization the raw HTML parser can supply just an end
        // point. Only a recorded start identifies a generated placeholder.
        const offset = node.position?.start?.offset;
        if (offset !== undefined && links.has(offset)) node.tagName = 'a';
      });
    },
  };
}

// A mark becomes an interactive link, including after document registration.
// Keep it in reading order and distribute the outer link over the text on
// either side. Push the link inside formatting that spans a mark instead of
// duplicating that formatting (and its potentially unique ID).
export function separateFootnoteLinks(tree: Root, marks: Set<Element>) {
  visitTree(tree, 'element', (link, index, parent) => {
    if (!parent || index === undefined || (link.tagName !== 'a' && link.tagName !== 'cross-chunk-link')) return;
    const paths = new Set<Element>();
    function findPaths(node: Element): boolean {
      if (marks.has(node)) return true;
      for (const child of node.children) {
        if (child.type === 'element' && findPaths(child)) paths.add(node);
      }
      return paths.has(node);
    }
    if (!findPaths(link)) return;
    let first = true;
    function distribute(children: ElementContent[]): ElementContent[] {
      const parts: ElementContent[] = [];
      let start = 0;
      const flush = (end: number) => {
        if (start === end) return;
        const part = { ...link, properties: { ...link.properties }, children: children.slice(start, end) };
        if (!first) {
          delete part.properties.id;
          delete part.properties.name;
          // The splice rebases each node's points in place. Further
          // fragments need independent points, including partial ranges
          // from raw HTML, or each fragment shifts the others again.
          if (part.position) {
            part.position = { ...part.position };
            if (part.position.start) part.position.start = { ...part.position.start };
            if (part.position.end) part.position.end = { ...part.position.end };
          }
        }
        first = false;
        parts.push(part);
      };
      for (const [i, child] of children.entries()) {
        if (child.type !== 'element' || !(paths.has(child) || marks.has(child))) continue;
        flush(i);
        parts.push(marks.has(child) ? child : { ...child, children: distribute(child.children) });
        start = i + 1;
      }
      flush(children.length);
      return parts;
    }
    const parts = distribute(link.children);
    // With only marks in the label there is no text to carry the outer
    // destination. Keep it accessible without repeating a footnote number.
    if (first) {
      const properties = { ...link.properties };
      properties.ariaLabel ??= properties.title || properties.href || properties.label;
      parts.unshift({ ...link, properties, children: [] });
    }
    parent.children.splice(index, 1, ...parts);
    return [SKIP, index + parts.length];
  });
}
