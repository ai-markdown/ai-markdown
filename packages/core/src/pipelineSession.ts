/** Per-consumer parse state and full/incremental fallback policy.
 * The host decides whether a next frame is expected (false for SSR), owns
 * this session, and resets it when render policy invalidates retained trees.
 * Parsing does not register chunks or publish document contributions.
 * Fallback order: incremental → full pipeline → plain-text frame, the last
 * step ONLY for the engine's raw-depth signal (see plainTextTrees); any
 * other full-pipeline throw, a consumer plugin's included, escapes `parse`.
 */
import {
  EngineRawHtmlDepthError,
  advanceIncrementalParse,
  buildPhantomSuffix,
  createPhantomSuffixCloser,
  parseStage,
  transformStage,
  type IncrementalParseState,
  type PipelineOptions,
  type AdvanceOptions,
} from '@ai-markdown/engine';

import type { Root as MdastRoot } from 'mdast';
import type { Root as HastRoot } from 'hast';

export interface PipelineTrees {
  mdast: MdastRoot;
  hast: HastRoot;
}
export interface PipelineSession {
  /** Drop retained incremental state. Does not dispose host subscriptions. */
  reset(): void;
  /** Read-only borrowed trees: clone before destructive rendering. */
  parse(options: PipelineFrameOptions): PipelineTrees;
}

type RemarkRehypeOptions = NonNullable<PipelineOptions['remarkRehypeOptions']>;
/**
 * How a streaming renderer parses each frame. The rendered output is the
 * same in every mode; only the work per frame differs.
 *
 * - `true` (the adapters' default): incremental. Each frame re-parses only
 *   what follows a verified frozen prefix, including the optimistic
 *   strategies that freeze first and check afterwards — a citation like
 *   `[1]` that has no definition yet does not stop the prefix, and a frame
 *   that changes a definition is parsed in full.
 * - `'conservative'`: incremental, with only the freeze rules that need no
 *   after-the-fact check — a reference stops the prefix until its
 *   definition has settled. Slower on documents that cite without
 *   defining; an escape hatch should an optimistic strategy misbehave.
 * - `false`: every frame is parsed in full.
 */
export type IncrementalParseMode = boolean | 'conservative';

export interface PipelineFrameOptions {
  content: string;
  targetPhantoms: { missingFootnotes: Set<string>; missingLinks: Set<string> };
  remarkPlugins: PipelineOptions['remarkPlugins'];
  rehypePlugins: PipelineOptions['rehypePlugins'];
  remarkRehypeOptions: PipelineOptions['remarkRehypeOptions'];
  handlers?: RemarkRehypeOptions['handlers'] | undefined;
  preserveForBodyHarvest: boolean;
  documentId: string;
  provenance: string;
  /** How frames are parsed — see {@link IncrementalParseMode}. `false` for
   *  a one-shot server render; no browser-global probe is needed. */
  incrementalParse: IncrementalParseMode;
  defListEnabled: boolean;
  /** Whether `remarkPlugins` parses GFM task-list items. Default `false`
   *  (the boundary scanner keeps every `[x]` as reference taint). The
   *  adapters pass `true` because they build the chain with
   *  `buildCoreRemarkPlugins`, which always includes remark-gfm. A box
   *  whose paragraph a `$$` opener closed is released only when
   *  `mathFlow` is `true` as well. */
  gfmTaskListItems?: boolean | undefined;
  /** Whether `remarkPlugins` parses `$$` flow math (remark-math). Passed
   *  through to the engine in all three states: `true` declares it (a
   *  `$$` region is verbatim math), `false` declares its absence (`$$`
   *  lines are paragraph text), and omitted leaves it unknown — the
   *  scanner then takes the union of both grammars, which is correct for
   *  either chain and freezes less around `$$`. The adapters pass the
   *  resolved math switch used for `buildCoreRemarkPlugins`. A
   *  caller with its own chain should declare the real value and may
   *  leave it out when unsure. */
  mathFlow?: boolean | undefined;
  measure?: AdvanceOptions['measure'] | undefined;
}
const unmeasured: NonNullable<AdvanceOptions['measure']> = (_stage, fn) => fn();

/** Line/column/offset of the end of `text`, in the parser's convention
 *  (1-based line and column, 0-based offset). Counts what micromark counts:
 *  `\n`, `\r\n` and a lone `\r` are one line ending each. */
function endPoint(text: string): { line: number; column: number; offset: number } {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10 /* \n */ || (code === 13 /* \r */ && text.charCodeAt(i + 1) !== 10)) {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: text.length - lineStart + 1, offset: text.length };
}

/**
 * Last-resort trees for a frame whose FULL parse threw the engine's
 * `EngineRawHtmlDepthError`: the whole source as one plain-text paragraph,
 * positions covering the entire content so the planner, cache keys and
 * custom components see well-formed nodes. The text is a hast text node — it
 * renders escaped, never as markup.
 *
 * Why this exists: the incremental path already falls back to the full
 * pipeline, but the full pipeline itself can throw — a few thousand nested
 * raw `<div>` tags exhaust the call stack of a recursive walker after the
 * raw-HTML step (the walk itself, or an adapter renderer further on) — and
 * nothing above the session caught it, so one hostile message took the
 * adapter subtree down. The engine's guarded raw step bounds element depth
 * and reports a deeper frame as a typed error; nothing else is degraded,
 * because a throwing consumer plugin or handler is a bug the host must see,
 * not a frame to render as text. The next frame is parsed normally again
 * (retained state is cleared).
 */
function plainTextTrees(content: string): PipelineTrees {
  const position = { start: { line: 1, column: 1, offset: 0 }, end: endPoint(content) };
  const text = { type: 'text' as const, value: content, position };
  return {
    mdast: { type: 'root', children: [{ type: 'paragraph', children: [text], position }], position },
    hast: {
      type: 'root',
      children: [{ type: 'element', tagName: 'p', properties: {}, children: [text], position }],
      position,
    },
  };
}

// A closer is a prediction. The parser decides whether the suffix actually
// landed in its own definition nodes. Check the appended tail only, never
// the text of a code block (the sentinel itself is valid user content).
function hasDefinitionTail(root: MdastRoot, start: number, count: number): boolean {
  const first = root.children.length - count;
  if (first < 0 || root.children[first].position?.start.offset !== start) return false;
  for (let i = first; i < root.children.length; i++) {
    const type = root.children[i].type;
    if (type !== 'definition' && type !== 'footnoteDefinition') return false;
  }
  return true;
}

/** @soak-entry chunk-session */
export function createPipelineSession(): PipelineSession {
  let state: IncrementalParseState | null = null;
  // Scans only what each frame appended (phantomSuffixCloser rescans the
  // whole chunk); one per session, like the chunk's frames.
  let suffixCloser: ReturnType<typeof createPhantomSuffixCloser> | undefined;
  let closerMath: boolean | undefined;
  return {
    reset(): void {
      state = null;
      suffixCloser = undefined;
    },
    parse({
      content,
      targetPhantoms,
      remarkPlugins,
      rehypePlugins,
      remarkRehypeOptions,
      handlers,
      preserveForBodyHarvest,
      documentId,
      provenance,
      incrementalParse,
      defListEnabled,
      gfmTaskListItems = false,
      // No default: omitted is its own (undeclared) state at the engine.
      mathFlow,
      measure: measureHere = unmeasured,
    }: PipelineFrameOptions) {
      // The suffix is APPENDED (the engine treats it as an always-tail
      // input; prepending would shift every source position). A frame that
      // ends inside an open fence / `$$` block would swallow it — sentinel
      // lines rendered as code, every cross-chunk ref falling back to
      // literal text for the block's whole streaming lifetime — so the
      // engine first emits an output-neutral closer for that block (see
      // phantomSuffixCloser; '' when nothing is open or the phase is
      // untrusted). Only chunks with a non-empty suffix pay the line scan.
      const phantomDefs = buildPhantomSuffix(targetPhantoms);
      let phantomSuffix = '';
      if (phantomDefs) {
        if (!suffixCloser || closerMath !== mathFlow) {
          closerMath = mathFlow;
          suffixCloser = createPhantomSuffixCloser(mathFlow);
        }
        phantomSuffix = suffixCloser(content ?? '') + phantomDefs;
      }
      const source = content ?? '';
      const baseHandlers = remarkRehypeOptions?.handlers ?? {};
      const mergedRemarkRehypeOptions = (
        handlers
          ? {
              ...remarkRehypeOptions,
              handlers: { ...baseHandlers, ...handlers },
              // Phantom label sets are empty in standalone mode (no PASS 0.5
              // injection happened); the footnoteDefinition handler still reads
              // them via `state.options.phantomFootnoteLabels.has(id)`, which
              // returns false for every id → orphan-protect path proceeds.
              phantomFootnoteLabels: targetPhantoms.missingFootnotes,
              phantomLinkLabels: targetPhantoms.missingLinks,
              preserveOrphan: preserveForBodyHarvest,
              documentId,
              // The SAME value `buildCoreRehypePlugins` received — the
              // verifier unwraps every placeholder stamped with anything else.
              provenance,
            }
          : {
              ...remarkRehypeOptions,
            }
      ) as RemarkRehypeOptions;

      // Coordinated (registry) mode is incremental-eligible since v2: the
      // engine takes the phantom suffix as a separate always-tail input (its
      // frame-to-frame churn re-parses only the tail — the reference taint
      // keeps every phantom-resolved ref out of the frozen prefix; with
      // optimistic references a suffix change is a full parse instead), and the
      // contribute effect's inputs are covered by splice equivalence (mdast)
      // plus the replay-regenerated footer (hast). When the flag is off, the
      // state is CLEARED — a later eligible frame must never splice against
      // trees parsed under different conditions.
      //
      // SSR takes this branch too: the engine's first-frame scan exists to
      // seed the NEXT frame's checkpoint, and a per-request server render
      // has no next frame — routing through the engine would pay a dead
      // O(document) line-lex per request. Hydration is unaffected (the
      // client's first frame rebuilds from null either way).
      // The ordinary full pipeline, with the plain-text last resort around
      // it for the engine's raw-depth signal only (see plainTextTrees).
      // Dev-only stage telemetry (`ai-markdown:stage:*` performance
      // measures; no-op in production) wraps only the stage calls — the
      // surrounding option assembly is trivial.
      const fullPipeline = (suffix: string): PipelineTrees => {
        try {
          const parsed = measureHere('parse', () =>
            parseStage({
              children: source + suffix,
              remarkPlugins,
              rehypePlugins,
              remarkRehypeOptions: mergedRemarkRehypeOptions,
            })
          );
          const hastRoot = measureHere('transform', () => transformStage(parsed));
          return { mdast: parsed.mdast, hast: hastRoot };
        } catch (error) {
          // Only the engine's own signal for raw HTML nested past its depth
          // bound is degraded. Everything else — a consumer's remark/rehype
          // plugin or handler throwing, a RangeError that is not that
          // signal — propagates exactly as it did before the fallback
          // existed.
          if (!(error instanceof EngineRawHtmlDepthError)) throw error;
          if (process.env.NODE_ENV !== 'production') {
            console.error(
              '[ai-markdown] raw HTML nested past the engine depth bound — rendering this frame as plain text:',
              error
            );
          }
          return plainTextTrees(content ?? '');
        }
      };

      const validated = (trees: PipelineTrees): PipelineTrees => {
        if (!phantomDefs) return trees;
        const count = targetPhantoms.missingLinks.size + targetPhantoms.missingFootnotes.size;
        // buildPhantomSuffix starts with two line feeds.
        const firstDef = source.length + phantomSuffix.length - phantomDefs.length + 2;
        if (hasDefinitionTail(trees.mdast, firstDef, count)) return trees;

        // A list may have ended before the apparent opener. Only close an
        // actual root fence that consumed the suffix, using its own marker.
        // Discard the invalid lineage before attempting any recovery.
        state = null;
        const last = trees.mdast.children.at(-1);
        const start = last?.position?.start.offset;
        if (last?.type === 'code' && start !== undefined && (last.position?.end.offset ?? 0) > firstDef) {
          const marker = /^(?:`{3,}|~{3,})/.exec(source.slice(start))?.[0];
          if (marker) {
            const closer = (source.endsWith('\n') ? '' : '\n') + marker;
            const repaired = fullPipeline(closer + phantomDefs);
            if (hasDefinitionTail(repaired.mdast, source.length + closer.length + 2, count)) return repaired;
          }
        }
        // Other open constructs (for example <pre>) can also swallow the
        // suffix. Leave the reference literal until the next usable frame.
        return fullPipeline('');
      };

      if (!incrementalParse) {
        state = null;
        return validated(fullPipeline(phantomSuffix));
      }

      let trees: PipelineTrees;
      try {
        const result = advanceIncrementalParse(state, content ?? '', {
          remarkPlugins,
          rehypePlugins,
          remarkRehypeOptions: mergedRemarkRehypeOptions,
          // Identity tuple over every parse input beyond the content itself.
          // Deliberately covers MORE than the G3 flush's 12 fields (handlers /
          // preserveForBodyHarvest / documentId can change without touching
          // any G3 field — e.g. a `preserveOrphanReferences` flip). The
          // phantom label sets are deliberately NOT here: their churn tracks
          // the suffix (always re-parsed with the tail), never the prefix.
          depsKey: [
            remarkPlugins,
            rehypePlugins,
            remarkRehypeOptions,
            handlers,
            preserveForBodyHarvest,
            documentId,
            // Explicit even though `rehypePlugins` already carries it: a
            // credential change must never reuse trees stamped under the
            // old one.
            provenance,
            // The boundary scanner's grammar profile. The scan checkpoint
            // already refuses to resume under a different profile, but the
            // retained TREES were still spliced against — a prefix frozen
            // under one profile must not survive into frames under the other.
            defListEnabled,
            gfmTaskListItems,
            mathFlow,
          ],
          defListEnabled,
          gfmTaskListItems,
          mathFlow,
          // Not in the deps key above: the engine adds its own marker for
          // the optimistic mode, so the two modes never share a lineage.
          optimisticReferences: incrementalParse !== 'conservative',
          phantomSuffix,
          measure: measureHere,
        });
        state = result.nextState;
        trees = { mdast: result.mdast, hast: result.hast };
      } catch (error) {
        // The engine mutates prev's scan checkpoint IN PLACE before the tail
        // parse/splice — a throw mid-frame (an engine bug, or a plugin
        // choking on the synthetic tail source) leaves the retained state's
        // checkpoint describing content the state's trees do not. Clearing
        // the ref restores the "state is CLEARED when unusable" discipline;
        // the frame then renders via the ordinary full pipeline so one bad
        // frame cannot take the surface down.
        state = null;
        if (process.env.NODE_ENV !== 'production') {
          console.error('[ai-markdown] incremental parse failed — full parse fallback for this frame:', error);
        }
        trees = fullPipeline(phantomSuffix);
      }
      return validated(trees);
    },
  };
}
