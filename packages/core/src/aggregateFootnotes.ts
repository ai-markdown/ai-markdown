/** Assemble document footnotes as HAST without framework nodes or DOM access. */
import { defaultAccessibilityLabels, type AIMarkdownAccessibilityLabels } from '@ai-markdown/engine';
import type { Element as HastElement, ElementContent as HastElementContent } from 'hast';
import { footnoteSafeId, lastMeaningfulIdx, type Registry } from '@ai-markdown/engine';
import { cloneHastForRender } from './cloneHastForRender';
import { footnoteMarkElement, footnoteReferenceId } from './documentRendering';

interface OrderedDef {
  /** Encoded fragment shared by the definition, its marks and its backrefs. */
  safeId: string;
  bodyHast: HastElementContent[];
  n: number;
  occurrences: number;
}

/**
 * Build a backref anchor for a specific occurrence of a footnote ref.
 * Matches mdast-util-to-hast's default `defaultFootnoteBackContent`:
 *  - Anchor content is always the text `↩`.
 *  - When occurrence > 1, a child `<sup>${N}</sup>` is appended so the
 *    digit renders as a superscript (visually `↩²`, `↩³`, …) instead of
 *    a flat string like `↩2`.
 *  - The 1st occurrence href is bare `#fnref-${id}`; the N-th (N > 1)
 *    href is `#fnref-${id}-${N}` to match `FootnoteSupNumber`'s
 *    suffix-disambiguated id on the inline sup side.
 */
function buildBackref(
  href: string,
  occurrence: number,
  globalNumber: number,
  labels?: AIMarkdownAccessibilityLabels
): HastElement {
  const children: HastElement['children'] = [{ type: 'text', value: '↩' }];
  if (occurrence > 1) {
    children.push({
      type: 'element',
      tagName: 'sup',
      properties: {},
      children: [{ type: 'text', value: String(occurrence) }],
    });
  }
  const ariaLabel = (labels?.footnoteBackref ?? defaultAccessibilityLabels.footnoteBackref)(globalNumber, occurrence);
  return {
    type: 'element',
    tagName: 'a',
    properties: {
      href,
      dataFootnoteBackref: '',
      className: ['data-footnote-backref'],
      ariaLabel,
    },
    children,
  };
}

/** Coordinated adapters contribute placeholders. Headless callers may
 * contribute the standalone pipeline's already-rendered <sup><a> pair. */
function nestedTarget(mark: HastElement, hrefPrefix: string): string | undefined {
  if (mark.tagName === 'footnote-sup') {
    const label = mark.properties.label;
    return typeof label === 'string' ? footnoteSafeId(label) : undefined;
  }
  if (mark.tagName !== 'sup' || mark.children.length !== 1) return;
  const link = mark.children[0];
  if (link?.type !== 'element' || link.tagName !== 'a' || link.properties.dataFootnoteRef === undefined) return;
  // A generated pair has one Markdown source span. An authored HTML link
  // has its own span inside the superscript, even with data-footnote-ref.
  if (
    link.position &&
    (link.position.start.offset !== mark.position?.start.offset ||
      link.position.end.offset !== mark.position?.end.offset)
  )
    return;
  const href = link.properties.href;
  // Match the exact encoded target. Decoding would conflate literal
  // percent escapes with labels escaped to reserve repeat suffixes.
  return typeof href === 'string' && href.startsWith(hrefPrefix) ? href.slice(hrefPrefix.length) : undefined;
}

export function buildAggregateTree(
  registry: Registry,
  clobberPrefix: string,
  preserveOrphanReferences = false,
  labels?: AIMarkdownAccessibilityLabels
): HastElement | null {
  // Global numbers already encode flow order followed by reachable
  // nested references. Only a canonical body produces visible marks.
  const definitions = new Map<string, OrderedDef>();
  const ordered: OrderedDef[] = [];
  const orphans: OrderedDef[] = [];
  for (const sym of registry.chunkOrder) {
    const data = registry.chunkData.get(sym);
    if (!data) continue;
    for (const [label, def] of data.defs) {
      if (registry.canonicalFootnoteFor(label) !== sym) continue;
      const n = registry.globalNumber(label);
      if (n === null && !preserveOrphanReferences) continue;
      const entry = {
        safeId: footnoteSafeId(def.sourceIdentifier ?? label),
        bodyHast: (def.bodyHast ?? []).map(cloneHastForRender),
        n: n ?? 0,
        occurrences: registry.getRefsForLabel(label),
      };
      definitions.set(entry.safeId, entry);
      if (n === null) orphans.push(entry);
      else ordered.push(entry);
    }
  }
  ordered.sort((a, b) => a.n - b.n);
  for (const orphan of orphans) {
    // One preserved body may reference another. Its implicit list
    // position is the displayed number if a nested mark needs it.
    orphan.n = (ordered.at(-1)?.n ?? 0) + 1;
    ordered.push(orphan);
  }

  if (ordered.length === 0) return null;

  // The registry owns flow ordinals. Nested marks follow those ordinals
  // in *rendered* body order. Resolve the cloned marks first, so a
  // later body can add a backref to an earlier one (including cycles).
  const hrefPrefix = `#${clobberPrefix}fn-`;
  function numberNested(children: HastElementContent[]) {
    for (const [i, child] of children.entries()) {
      if (child.type !== 'element') continue;
      const id = nestedTarget(child, hrefPrefix);
      const target = id === undefined ? undefined : definitions.get(id);
      if (!target) {
        numberNested(child.children);
        continue;
      }
      target.occurrences++;
      children[i] = footnoteMarkElement(target.safeId, clobberPrefix, target.n, target.occurrences, labels);
    }
  }
  for (const def of ordered) numberNested(def.bodyHast);

  const liElements: HastElement[] = ordered.map(({ safeId, bodyHast: liChildren, n, occurrences }) => {
    if (occurrences > 0) {
      // Emit one backref anchor per global occurrence of this label. The
      // first href uses the bare `fnref-${id}` (matches FootnoteSupNumber's
      // unsuffixed first ref); the Nth (N > 1) uses `fnref-${id}-${N}`
      // (matches FootnoteSupNumber's `-N` suffix on subsequent refs).
      //
      // A single space text node precedes each anchor so adjacent backrefs
      // don't run together visually (and so the first backref doesn't butt
      // up against the def body's trailing text). This mirrors what
      // mdast-util-to-hast's default footer naturally produces: the trailing
      // newline in the def's source becomes a text " " between body and
      // backref, plus an explicit space separator between consecutive
      // backrefs (see mdast-util-to-hast `lib/footer.js`).
      // Match mdast-util-to-hast's append rule: if the TAIL of the def
      // body (skipping wrap-emitted `\n`) is `<p>`, push backrefs into
      // it; otherwise push them at the end of the `<li>` directly. The
      // previous logic searched for the last `<p>` anywhere in the body,
      // which mis-placed the backref BEFORE a trailing `<pre>` /
      // `<blockquote>` / etc. for multi-block defs.
      const tailIdx = lastMeaningfulIdx(liChildren);
      const tail = tailIdx !== -1 ? liChildren[tailIdx] : null;
      const dest =
        tail && tail.type === 'element' && (tail as HastElement).tagName === 'p' ? (tail as HastElement) : null;
      const appended: HastElementContent[] = [];
      for (let i = 1; i <= occurrences; i++) {
        appended.push({ type: 'text', value: ' ' });
        appended.push(buildBackref('#' + footnoteReferenceId(clobberPrefix, safeId, i), i, n, labels));
      }
      if (dest) {
        dest.children = [...dest.children, ...appended];
      } else if (tailIdx !== -1) {
        // Splice after the meaningful tail so any subsequent trailing
        // whitespace (`\n` from state.wrap) survives at the end of the
        // <li>, matching mdast-util-to-hast's post-wrap shape:
        //   [..., <tail-block>, ...backrefs, "\n"]
        liChildren.splice(tailIdx + 1, 0, ...appended);
      } else {
        liChildren.push(...appended);
      }
    }
    return {
      type: 'element',
      tagName: 'li',
      properties: {
        id: `${clobberPrefix}fn-${safeId}`,
        // Stringified: @types/hast (≥3.0.5) types li's `value` as string;
        // React serializes value={3} and value="3" to identical markup.
        ...(occurrences > 0 ? { value: String(n) } : {}),
      },
      children: liChildren,
    };
  });

  return {
    type: 'element',
    tagName: 'section',
    properties: {
      className: ['footnotes'],
      dataFootnotes: true,
      // a11y: name the section landmark so screen readers still announce it
      // even though the visible "Footnotes" h2 is omitted in coordinated mode.
      ariaLabel: labels?.footnotes ?? defaultAccessibilityLabels.footnotes,
    },
    children: [
      // Conventional separator above the footnote list. The default
      // mdast-util-to-hast footer doesn't emit one (GitHub renders the
      // separation via CSS `border-top` on `.footnotes`); we render a literal
      // `<hr>` so the visual break is preserved without sanitize-friendly CSS.
      {
        type: 'element',
        tagName: 'hr',
        properties: {},
        children: [],
      },
      {
        type: 'element',
        tagName: 'ol',
        properties: {},
        children: liElements,
      },
    ],
  };
}
