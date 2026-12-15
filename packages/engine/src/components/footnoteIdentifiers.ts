import type { State } from 'mdast-util-to-hast';
import { normalizeUri } from 'micromark-util-sanitize-uri';

/**
 * Reserve the URI escapes that can also be produced by encoding source
 * characters, and the "-N" suffix mdast-util-to-hast adds on a repeat.
 * Keep existing anchors for escaped ASCII letters/digits (e.g. a%41):
 * normalizeUri never escapes those literal characters. Escape '%' BEFORE
 * introducing the hyphen escape so literal a%2d2 stays distinct from a-2.
 *
 * This must depend only on the label: a later chunk can introduce a
 * collision after the first chunk's links have already been rendered.
 */
function renderIdentifier(identifier: string): string {
  return identifier
    .replace(/%([\da-f]{2})/gi, (escape, hex: string) =>
      /[a-z0-9]/i.test(String.fromCharCode(Number.parseInt(hex, 16))) ? escape : '%25' + hex
    )
    .replace(/-(?=(?:[2-9]|[1-9]\d+)$)/, '%2D');
}

/** Match the upstream footer's case folding and URI normalization. */
export function footnoteSafeId(identifier: string): string {
  return normalizeUri(renderIdentifier(identifier).toLowerCase());
}

type FootnoteState = Pick<State, 'footnoteById'>;
const prepared = new WeakSet<FootnoteState>();

/**
 * The upstream footer looks up a definition by its order key, then reads
 * definition.identifier for BOTH the output fragment and the backref count.
 * Re-key its private lookup once, lazily on the first affected label. Build
 * a new map because an alias may itself be another source key. Never change
 * the mdast identifiers used by the registry, phantoms and incremental replay.
 */
export function footnoteRenderKey(state: FootnoteState, id: string): string {
  const key = renderIdentifier(id);
  if (key !== id && !prepared.has(state)) {
    const byId: State['footnoteById'] = new Map();
    for (const [original, definition] of state.footnoteById) {
      const alias = renderIdentifier(original);
      byId.set(alias, original === alias ? definition : { ...definition, identifier: alias });
    }
    state.footnoteById = byId;
    prepared.add(state);
  }
  return key;
}
