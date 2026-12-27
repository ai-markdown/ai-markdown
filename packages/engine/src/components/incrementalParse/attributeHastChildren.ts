/**
 * Source-offset attribution for top-level hast children.
 *
 * hast positions alone cannot delimit a frozen prefix: rehype-katex
 * replaces a math block with a position-less span (and other plugins can
 * do the same), and mdast-util-to-hast's root `wrap()` interleaves
 * position-less `'\n'` text separators. Each top-level hast child is
 * therefore attributed a source offset:
 *
 * - its own `position.start.offset` when present;
 * - for a position-less EMPTY element, the previous child's attribution
 *   when it is trailing output of the block before it: it sits right after
 *   another element (no wrap separator between them), or its next
 *   positioned sibling starts at or before the next block with output
 *   (definitions have none), which is that block's own output. parse5
 *   synthesizes one for a stray `</p>` in a paragraph's raw html (`b</p>`
 *   → `<p>b</p><p></p>`), or a `<br>` for a stray `</br>`. Attributed
 *   forward, it would fall into the tail, whose re-parse never recreates
 *   it, and the splice would drop it and every positioned node after it.
 *   Empty only: an
 *   element with children may be a container parse5 left open around tail
 *   bytes, which no offset here can show;
 * - otherwise the start of the first top-level MDAST child at or after the
 *   running cursor (top-level mdast children always carry positions — this
 *   mirrors blockMemo's source-offset lookup);
 * - the synthetic footnote section is attributed `Infinity` — it is never
 *   freeze-eligible (production handles it via `FootnoteSectionEntry` /
 *   `aggregateFootnotesIfLast`, not positional identity).
 *
 * The returned array is non-decreasing except for `Infinity` entries, so
 * "children attributed before offset b" is always a prefix of the child
 * list.
 *
 * Extracted from the prefixFreeze experiment's falsification harness
 * (which now imports this module) — the production splice and the
 * experiment must cut prefixes identically or the experiment stops being
 * evidence.
 */

import type { Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Root as MdastRoot } from 'mdast';

import { isFootnoteSection } from '../hastPredicates';
import { isWrapInvisible } from './prefixAlignment';

/** A Markdown line break, which ends on the next line if it has a position. */
const isBreak = (node: HastContent): boolean =>
  node.type === 'element' &&
  node.tagName === 'br' &&
  (!node.position || node.position.end.line > node.position.start.line);

/** Walk state captured by `attributeHastChildrenResumable` so the next
 *  splice frame can continue the walk instead of restarting it at index 0
 *  (the per-frame O(document) cost the splice cache exists to remove). */
export interface AttributionResume {
  /** Attribution values for hast children `[0, hastIdx)`, as computed by
   *  the walk that produced this state. */
  attrs: number[];
  /** First hast index the resumed walk attributes. */
  hastIdx: number;
  /** Running cursor / mdast index as they stood at `hastIdx`. */
  cursor: number;
  mdastIdx: number;
}

export function attributeHastChildren(mdast: MdastRoot, hast: HastRoot, stopAt = Infinity): number[] {
  return attributeHastChildrenResumable(mdast, hast, stopAt, null).attrs;
}

/**
 * Same attribution, resumable. With `resume`, children `[0, resume.hastIdx)`
 * take their values from `resume.attrs` and the walk continues from
 * `resume.hastIdx` with the recorded cursor state; the caller guarantees
 * that those children and the mdast prefix they map onto are the same node
 * objects the recorded walk saw (the splice cache's identity anchors).
 *
 * The returned `cursor` / `mdastIdx` are the state after the LAST child
 * attributed below `stopAt` — the state a walk resuming at any index whose
 * preceding run back to that child is position-less (the trailing wrap
 * separators of a cut) would be in, because position-less children never
 * move the cursor, and `mdastIdx` only ever advances lazily to the first
 * mdast child at or past the cursor, so any value at or below that point
 * attributes identically.
 *
 * `stopAt` truncates the walk once attribution reaches the boundary — the
 * splice consumer only reads the prefix, and top-level attribution is
 * non-decreasing (E5).
 */
export function attributeHastChildrenResumable(
  mdast: MdastRoot,
  hast: HastRoot,
  stopAt: number,
  resume: AttributionResume | null
): { attrs: number[]; cursor: number; mdastIdx: number } {
  const mdastChildren = mdast.children;
  let cursor = resume ? resume.cursor : 0;
  // Index into `mdast.children` (position-less children are skipped in
  // place — same values as the compact start-offset array this walk used
  // to precompute, without rebuilding it every frame).
  let mdastIdx = resume ? resume.mdastIdx : 0;
  const out: number[] = resume ? resume.attrs.slice(0, resume.hastIdx) : [];
  let settledCursor = cursor;
  let settledMdastIdx = mdastIdx;
  // Look-ahead pointer: index of the first positioned child at or after the
  // one being attributed (only advanced, so the walk stays linear).
  let positionedIdx = resume ? resume.hastIdx : 0;
  for (let i = resume ? resume.hastIdx : 0; i < hast.children.length; i++) {
    const attr = attributeOne(i);
    out.push(attr);
    if (attr >= stopAt) break;
    settledCursor = cursor;
    settledMdastIdx = mdastIdx;
  }
  return { attrs: out, cursor: settledCursor, mdastIdx: settledMdastIdx };

  function attributeOne(i: number): number {
    const child = hast.children[i];
    const next = hast.children[i + 1];
    const start = child.position?.start?.offset;
    const end = child.position?.end?.offset;
    if (start !== undefined && start !== null) {
      cursor = Math.max(cursor, end ?? start);
      return start;
    }
    if (child.type === 'element' && isFootnoteSection(child)) return Infinity;
    // The footer's PRECEDING '\n' is footer plumbing appended after wrap()
    // (footer.js pushes `'\n', <section>`), not a wrap gap slot — pin it to
    // the section's Infinity so the prefix cut never absorbs it.
    if (child.type === 'text' && next?.type === 'element' && isFootnoteSection(next)) return Infinity;
    let forward: number | undefined;
    while (mdastIdx < mdastChildren.length) {
      const off = mdastChildren[mdastIdx].position?.start?.offset;
      if (off !== undefined && off >= cursor) {
        forward = off;
        break;
      }
      mdastIdx += 1;
    }
    if (forward === undefined) return cursor;
    // Right after an element, with no wrap separator between them: the
    // same block's output (wrap() separates every two blocks' outputs).
    // Covers a next block whose own output is position-less too (KaTeX
    // display math after `b</p>`), which the look-ahead cannot decide, and
    // a formula that a stray `</p>` leaves at the root.
    if (child.type === 'element' && i > 0 && hast.children[i - 1].type === 'element') return out[i - 1];
    // A line break puts a line feed without a position behind its `<br>`.
    // It separates no blocks, so what follows it is the same block's too.
    if (i > 0 && child.type === 'text' && !child.position && isBreak(hast.children[i - 1])) return out[i - 1];
    if (i > 1 && child.type === 'element' && hast.children[i - 1].type === 'text' && isBreak(hast.children[i - 2]))
      return out[i - 1];
    if (child.type === 'element' && child.children.length === 0 && i > 0) {
      if (positionedIdx <= i) positionedIdx = i + 1;
      while (positionedIdx < hast.children.length && hast.children[positionedIdx].position?.start?.offset == null)
        positionedIdx += 1;
      const nextStart = hast.children[positionedIdx]?.position?.start?.offset;
      // Compared with the first block below that HAS output: a definition
      // in between renders nothing, so it owns no element either — and with
      // no such block left, the element can only be the previous one's.
      let visible = mdastIdx;
      while (visible < mdastChildren.length && isWrapInvisible(mdastChildren[visible])) visible += 1;
      const visibleStart = mdastChildren[visible]?.position?.start?.offset;
      if (
        visible === mdastChildren.length ||
        (nextStart != null && visibleStart !== undefined && nextStart <= visibleStart)
      )
        return out[i - 1];
    }
    return forward;
  }
}
