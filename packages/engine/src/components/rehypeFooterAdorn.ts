/**
 * Rehype plugin that normalizes the auto-generated footnote footer so its
 * shape matches the cross-chunk aggregate footer (rendered by
 * `AggregateFootnotesIfLast`).
 *
 * mdast-util-to-hast's default `state.footer()` emits:
 *
 *   <section data-footnotes class="footnotes">
 *     <h2 id="...footnote-label" class="sr-only">Footnotes</h2>
 *     <ol>...</ol>
 *   </section>
 *
 * The aggregate footer used in coordinated mode (and which the user prefers
 * visually) emits:
 *
 *   <section data-footnotes class="footnotes">
 *     <hr />
 *     <ol>...</ol>
 *   </section>
 *
 * Running this plugin on the parsed hast lets standalone single-doc
 * rendering produce the same structure as the aggregate, so a 1-chunk doc and
 * an N-chunk coordinated doc with identical content look the same.
 *
 * Names generated reference links directly because their default description
 * points to the removed heading. The footer pass only touches the synthesized `<section data-footnotes>` (the shared
 * `isFootnoteSection` predicate: tag, attribute, and NO source position — a
 * raw section the author wrote carries one and is left untouched) and is
 * idempotent.
 *
 * @module components/rehypeFooterAdorn
 */
import { defaultAccessibilityLabels, type AIMarkdownAccessibilityLabels } from './accessibilityLabels';
import { visitTree } from './visitTree';
import type { Element as HastElement, Root as HastRoot, ElementContent } from 'hast';
import { separateFootnoteLinks } from './footnoteLinks';
import { isFootnoteSection } from './hastPredicates';

const FOOTNOTE_LABEL_ID_RE = /(?:^|-)footnote-label$/;

function isFootnoteLabelH2(node: ElementContent): boolean {
  if (node.type !== 'element') return false;
  const el = node as HastElement;
  if (el.tagName !== 'h2' || el.position) return false;
  const id = el.properties?.id;
  return typeof id === 'string' && FOOTNOTE_LABEL_ID_RE.test(id);
}

function isHr(node: ElementContent): boolean {
  if (node.type !== 'element') return false;
  return (node as HastElement).tagName === 'hr';
}

export default function rehypeFooterAdorn(labels?: AIMarkdownAccessibilityLabels) {
  return (tree: HastRoot) => {
    const marks = new Set<HastElement>();
    visitTree(tree, 'element', (el, _, parent) => {
      if (el.tagName === 'footnote-sup') marks.add(el);
      // mdast-util-to-hast gives the generated <sup> and <a> the same
      // source position. Authored HTML has distinct tag offsets.
      if (
        el.tagName === 'a' &&
        el.properties.dataFootnoteRef !== undefined &&
        parent?.type === 'element' &&
        parent.tagName === 'sup' &&
        el.position?.start.offset !== undefined &&
        el.position.start.offset === parent.position?.start.offset
      ) {
        marks.add(parent);
        const ids = el.properties.ariaDescribedBy;
        const number = el.children[0];
        if (
          number?.type === 'text' &&
          Array.isArray(ids) &&
          ids.length === 1 &&
          FOOTNOTE_LABEL_ID_RE.test(String(ids[0]))
        ) {
          delete el.properties.ariaDescribedBy;
          el.properties.ariaLabel ??= (labels?.footnote ?? defaultAccessibilityLabels.footnote)(Number(number.value));
        }
        return;
      }
      if (!isFootnoteSection(el)) return;
      // Strip the auto-generated <h2 id="...footnote-label"> — the visible
      // "Footnotes" header reads awkwardly, especially in streaming AI chat
      // contexts. To keep screen-reader announcement working, set
      // `aria-label="Footnotes"` on the section landmark so assistive tech
      // still names the region.
      const filtered = el.children.filter((child) => {
        if (isFootnoteLabelH2(child)) return false;
        // An unclosed formatting element can be reconstructed around the
        // generated heading. Keep authored headings and unrelated content.
        if (child.type === 'element' && child.tagName === 'a') {
          const kept = child.children.filter((c) => !isFootnoteLabelH2(c));
          if (kept.length !== child.children.length) {
            if (!kept.some((c) => c.type !== 'text' || c.value.trim())) return false;
            child.children = kept;
          }
        }
        return true;
      }) as ElementContent[];
      // Prepend <hr> as the first child, unless one is already present.
      if (!filtered.some(isHr)) {
        const hr: HastElement = {
          type: 'element',
          tagName: 'hr',
          properties: {},
          children: [],
        };
        filtered.unshift(hr);
      }
      el.children = filtered;
      if (!el.properties) el.properties = {};
      if (!('ariaLabel' in el.properties)) {
        el.properties.ariaLabel = labels?.footnotes ?? defaultAccessibilityLabels.footnotes;
      }
    });
    if (marks.size) separateFootnoteLinks(tree, marks);
  };
}
