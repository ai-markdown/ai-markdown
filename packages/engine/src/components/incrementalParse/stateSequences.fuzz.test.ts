/**
 * STATE SEQUENCES — the soak's `state` leg.
 *
 * The other randomized legs feed one growing document under one
 * configuration (the `latex` leg also replays an earlier snapshot). A real session does more: an answer is regenerated from the
 * middle, trailing blank lines are taken back when a formula opens, a prop
 * changes, another chunk's definition arrives or goes away. The engine keeps
 * state across all of that — the previous trees, the scan checkpoint, the
 * splice caches, the label scanner's frozen prefix, the closer's lineage,
 * the LaTeX preprocessor's frozen output — and each piece has a rule for
 * when it must be dropped. An append-only stream never needs those rules, so
 * a missing one is invisible to every append-only leg at any sample size.
 *
 * Two families, one per lineage the adapters keep:
 *
 *  - PARSE SESSIONS drive the label scanner, the phantom-suffix closer and
 *    `advanceIncrementalParse` together, the way `pipelineSession` and the
 *    adapters do, through a random mix of steps. After every step each of the
 *    three must equal its stateless counterpart.
 *  - LATEX REPLACEMENTS stream one document, replace it from a random kept
 *    prefix, and stream another through the same preprocessor.
 *
 * Every frame is compared; nothing is sampled. On a frame the engine parsed
 * in full the comparison looks redundant, but which frames those are is the
 * decision under test here.
 *
 * Scale with FUZZ_RUNS / FUZZ_SEED. Copy a shrunk counterexample into
 * `advanceIncrementalParse.test.ts`, `collectDefLabels.test.ts` or
 * `latex.incremental.test.ts` as a fixed regression.
 */

import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { failCoverage, soakParams, soakTimeout } from './soakTelemetry';
import isEqual from 'lodash-es/isEqual';

import { preprocessAIMDFrame } from '../../preprocessors';
import { createIncrementalLatexPreprocessor } from '../../preprocessors/latex';
import { sameFrame } from '../../preprocessors/mathPreviewProbe';
import { seamDocArb, soupDocArb } from '../../preprocessors/latexEntryFuzz';
import { collectDefLabels, createDefLabelScanner, type DefLabels } from '../collectDefLabels';
import { buildPhantomSuffix, createPhantomSuffixCloser, phantomSuffixCloser } from '../remarkInjectPhantomDefs';
import { advanceIncrementalParse, type AdvanceOptions, type IncrementalParseState } from './advanceIncrementalParse';
import { benignDocArb, hazardDocArb, scheduleSnapshots } from './fuzzGenerators';
import { soakBeat } from './soakHeartbeat';
import { diffLocation, runFullWith, testEnv } from './spliceArbiterHarness';
import {
  adapterGrammar,
  buildCrossChunkAdvanceOptions,
  CATALOG,
  MATH_OFF_CATALOG,
  type CatalogConfig,
} from './testPluginCatalog';

const RUNS = Number(testEnv('FUZZ_RUNS') ?? 60);
const SEED = Number(testEnv('FUZZ_SEED') ?? 20261223);
/** About 0.3 s per parse session on an idle machine, plus slack for a
 *  saturated one. */
const TIMEOUT_MS = soakTimeout(Math.max(300_000, RUNS * 2_000));
const FC_PARAMS = { numRuns: RUNS, seed: SEED } as const;

const emit = (line: string): void => {
  (process as unknown as { stdout?: { write(text: string): void } }).stdout?.write(line);
};

function minimum(group: 'sessions' | 'replacements', metric: string, count: number, floor: number) {
  if (count >= floor) return;
  failCoverage(
    group,
    SEED,
    `state ${group} coverage: ${metric}=${count}, minimum=${floor} (FUZZ_SEED=${SEED} FUZZ_RUNS=${RUNS})`
  );
}

// ── parse sessions ──────────────────────────────────────────────────────

const CONFIGS: CatalogConfig[] = [...CATALOG, ...MATH_OFF_CATALOG];

/** Labels another chunk may define. They collide with the generators' pool,
 *  so a document cites them, defines them itself, or never mentions them. */
const OTHER_FOOTNOTES = ['A', 'B'];
const OTHER_LINKS = ['SPEC', 'B', 'A'];

/** Stage A strips document-leading byte order marks before the engine sees
 *  the text; the families above it drive that input class on purpose. */
const withoutBom = (text: string): string => text.replace(/^\uFEFF+/, '');

const textArb = fc.oneof(
  { weight: 6, arbitrary: benignDocArb.map((fuzz) => fuzz.doc) },
  { weight: 3, arbitrary: hazardDocArb.map((fuzz) => fuzz.doc) },
  {
    weight: 2,
    arbitrary: fc.constantFrom(
      // Where the splice must notice a construct at the START of the tail:
      // a mid-document U+FEFF is text, and a parse beginning there drops it.
      'para\n\n\uFEFF# not a heading\n\n',
      'para\n\n\uFEFF[spec] and [a] stay text\n\n\uFEFF[a]: /no\n\n',
      // The label the splice itself plants between injected definitions.
      '[b]: /v\n\nuse [x][__aimd_injection_terminator__]\n\n',
      // Citations another chunk can answer, and the chunk answering itself.
      'see [spec] and [^a], then [b] and [^b]\n\nmore prose\n\n',
      '[SPEC]: /own\n\n[^a]: own body\n\nmore prose\n\n',
      // An open block the phantom suffix has to be closed out of.
      'intro\n\n```\nopen fence\n',
      'intro\n\n$$\nx = 1\n'
    ),
  }
);

const documentArb = fc
  .array(textArb, { minLength: 1, maxLength: 2 })
  .map((parts) => withoutBom(parts.join('\n\n')))
  .filter((text) => text.length > 0);

type Step =
  | { kind: 'append'; length: number }
  | { kind: 'rewrite'; keep: number; next: string; shown: number }
  | { kind: 'edit'; at: number; cut: number; insert: string }
  | { kind: 'reset' }
  | { kind: 'blanks' }
  | { kind: 'config'; index: number; declared: boolean }
  | { kind: 'labels'; footnotes: number; links: number };

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  {
    weight: 10,
    arbitrary: fc.record({ kind: fc.constant('append' as const), length: fc.integer({ min: 1, max: 60 }) }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('rewrite' as const),
      keep: fc.integer({ min: 0, max: 100 }),
      next: documentArb,
      // Often longer than what it replaces: a stale checkpoint is only
      // resumed when the new text reaches past it.
      shown: fc.integer({ min: 1, max: 400 }),
    }),
  },
  // The text above changes in place and the text below it stays.
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('edit' as const),
      at: fc.integer({ min: 0, max: 100 }),
      cut: fc.integer({ min: 0, max: 3 }),
      insert: fc.constantFrom('', 'x', '\n\n', '$$', '`', '\n```\n', '</div>'),
    }),
  },
  // The session drops its trees and keeps the scanner and the closer, as after
  // a failed parse.
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'reset' }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('blanks' as const) }) },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('config' as const),
      index: fc.nat(CONFIGS.length - 1),
      declared: fc.nat(3).map((roll) => roll > 0),
    }),
  },
  // The other chunks go away: no suffix, which taking blank lines back needs.
  { weight: 1, arbitrary: fc.constant<Step>({ kind: 'labels', footnotes: 0, links: 0 }) },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('labels' as const),
      footnotes: fc.nat(2 ** OTHER_FOOTNOTES.length - 1),
      links: fc.nat(2 ** OTHER_LINKS.length - 1),
    }),
  }
);

/** What the sessions reached. A step only proves something once the reused
 *  state has served a frame after it, so the counters pair each kind of
 *  change with the incremental frames that followed. */
interface Reached {
  frames: number;
  incremental: number;
  /** Incremental frames after a change of this kind since the last reset. */
  after: Record<'rewrite' | 'config' | 'math' | 'labels', number>;
  /** Incremental frames of a caller that leaves the `$$` grammar open. */
  undeclared: number;
  /** Trailing blank lines taken back and still spliced. */
  rewinds: number;
  /** Steps that took back a label another chunk had supplied. */
  withdrawn: number;
  /** Frames whose suffix needed a closer in front of it. */
  closed: number;
}

/** Cut `text` at most `length` units in, never inside a surrogate pair. */
function take(text: string, length: number): string {
  const last = text.charCodeAt(length - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? length + 1 : length);
}

const sameLabels = (a: DefLabels, b: DefLabels): boolean =>
  isEqual([...a.footnoteLabels].sort(), [...b.footnoteLabels].sort()) &&
  isEqual([...a.linkLabels].sort(), [...b.linkLabels].sort());

function driveSession(first: string, startConfig: number, steps: readonly Step[], reached: Reached): void {
  let config = CONFIGS[startConfig];
  let content = '';
  let pending = first;
  let footnotes = 0;
  let links = 0;
  let state: IncrementalParseState | null = null;
  // Whether the caller says if `$$` is math; it may leave that open.
  let declared = true;
  // One closer per math setting and one scanner per grammar, replaced when
  // the setting changes — the lifetimes pipelineSession and the adapters use.
  let closer = createPhantomSuffixCloser(config.math !== false);
  let scanner = createScanner(config);
  const changed = new Set<keyof Reached['after']>();
  let suppliedFootnotes = new Set<string>();
  let suppliedLinks = new Set<string>();

  const frame = (why: string): boolean => {
    const grammar = { math: config.math !== false, definitionList: config.defList };
    const own = collectDefLabels(content, grammar);
    const fail = (what: string, detail = ''): never =>
      expect.fail(`${what} after ${why} [${config.label}] content=${JSON.stringify(content)} ${detail}`);

    if (!sameLabels(scanner.scan(content), own)) fail('label scanner differs from a full parse');

    const missingFootnotes = new Set(
      OTHER_FOOTNOTES.filter((label, bit) => (footnotes >> bit) & 1 && !own.footnoteLabels.has(label))
    );
    const missingLinks = new Set(OTHER_LINKS.filter((label, bit) => (links >> bit) & 1 && !own.linkLabels.has(label)));
    const definitions = buildPhantomSuffix({ missingFootnotes, missingLinks });
    let phantomSuffix = '';
    if (definitions) {
      const streamed = closer(content);
      const fresh = phantomSuffixCloser(content, declared ? grammar.math : undefined);
      if (streamed !== fresh) fail('phantom closer differs', `${JSON.stringify(streamed)} != ${JSON.stringify(fresh)}`);
      if (streamed) reached.closed += 1;
      phantomSuffix = streamed + definitions;
    }
    // A withdrawal and a new definition can arrive on the same frame.
    if (!suppliedFootnotes.isSubsetOf(missingFootnotes) || !suppliedLinks.isSubsetOf(missingLinks))
      reached.withdrawn += 1;
    suppliedFootnotes = missingFootnotes;
    suppliedLinks = missingLinks;

    const options: AdvanceOptions = {
      ...buildCrossChunkAdvanceOptions(missingFootnotes, missingLinks, config),
      ...adapterGrammar(config),
      ...(declared ? {} : { mathFlow: undefined }),
      phantomSuffix,
    };
    // An unchanged frame returns the previous one: no splice to count.
    const repeated = state !== null && state.content === content && state.phantomSuffix === phantomSuffix;
    const result = advanceIncrementalParse(state, content, options);
    const { boundary, nextState, usedIncremental } = result;
    const spliced = usedIncremental && !repeated;
    const where = `incremental=${usedIncremental} boundary=${boundary} suffix=${JSON.stringify(phantomSuffix)}`;
    // A full parse can prepare a positive stable boundary for the next frame.
    // An identical frame can reuse a tree with a zero boundary.
    if (!usedIncremental && boundary !== 0) fail('full parse reported a splice boundary', where);
    const sharedBoundary = Math.min(state?.stableBoundary ?? 0, nextState.stableBoundary);
    if (spliced && !(Number.isSafeInteger(boundary) && boundary > 0 && boundary <= sharedBoundary))
      fail('splice outside the shared stable prefix', `${where} sharedBoundary=${sharedBoundary}`);
    if (nextState.content !== content || nextState.phantomSuffix !== phantomSuffix)
      fail('retained text or suffix differs from frame inputs', where);
    if (nextState.mathFlow !== options.mathFlow)
      fail('retained mathFlow differs', `${where} actual=${nextState.mathFlow} expected=${options.mathFlow}`);
    if (nextState.gfmTaskListItems !== options.gfmTaskListItems) fail('retained gfmTaskListItems differs', where);
    state = nextState;
    const expected = runFullWith(content + phantomSuffix, options);
    if (!isEqual(result.mdast, expected.mdast))
      fail('mdast differs', `${where} ${diffLocation(result.mdast, expected.mdast as never)}`);
    if (!isEqual(result.hast, expected.hast))
      fail('hast differs', `${where} ${diffLocation(result.hast, expected.hast as never)}`);

    reached.frames += 1;
    if (spliced) {
      reached.incremental += 1;
      if (!declared) reached.undeclared += 1;
      for (const kind of changed) reached.after[kind] += 1;
    }
    return spliced;
  };

  const append = (length: number): void => {
    const next = take(pending, length);
    content += next;
    pending = pending.slice(next.length);
  };

  append(20);
  frame('the first frame');
  for (const step of steps) {
    switch (step.kind) {
      case 'append':
        if (!pending) continue;
        append(step.length);
        break;
      case 'rewrite': {
        // A regenerated answer: some prefix survives, the rest is replaced.
        const before = content;
        const kept = take(content, Math.floor((content.length * step.keep) / 100));
        content = withoutBom(kept + take(step.next, step.shown));
        pending = step.next.slice(content.length - kept.length);
        if (!content.startsWith(before)) changed.add('rewrite');
        break;
      }
      case 'edit': {
        const before = content;
        const kept = take(content, Math.floor((content.length * step.at) / 100));
        content = withoutBom(kept + step.insert + content.slice(kept.length + step.cut));
        if (!content.startsWith(before)) changed.add('rewrite');
        break;
      }
      case 'reset':
        // A parse reset leaves the scanner, closer and supplied labels intact.
        state = null;
        changed.clear();
        break;
      case 'blanks': {
        // A paragraph break the preprocessor takes back a frame later, as it
        // does when a formula opens after it.
        const before = content;
        content += '\n\n';
        frame('blank lines');
        content = before;
        if (frame('taking the blank lines back')) reached.rewinds += 1;
        continue;
      }
      case 'config': {
        const next = CONFIGS[step.index];
        if ((next.math !== false) !== (config.math !== false) || step.declared !== declared) {
          closer = step.declared ? createPhantomSuffixCloser(next.math !== false) : createPhantomSuffixCloser();
          changed.add('math');
        }
        declared = step.declared;
        if (next.math !== config.math || next.defList !== config.defList) scanner = createScanner(next);
        if (next !== config) changed.add('config');
        config = next;
        break;
      }
      case 'labels':
        if (step.footnotes !== footnotes || step.links !== links) changed.add('labels');
        footnotes = step.footnotes;
        links = step.links;
        break;
    }
    frame(step.kind);
  }
}

const createScanner = (config: CatalogConfig) =>
  createDefLabelScanner({ math: config.math !== false, definitionList: config.defList });

// ── latex replacements ──────────────────────────────────────────────────

const replacementArb = fc.record({
  first: fc.oneof(soupDocArb, seamDocArb),
  second: fc.oneof(soupDocArb, seamDocArb),
  /** How much of the first document streams before it is replaced. */
  stopAt: fc.integer({ min: 0, max: 100 }),
  /** How much of what had streamed the replacement keeps. */
  keep: fc.integer({ min: 0, max: 100 }),
  /** Production scheduling, or an attempt to freeze on every call. */
  eager: fc.boolean(),
});

describe(`state sequences (runs=${RUNS} seed=${SEED})`, () => {
  test('parse sessions: every step equals a fresh parse', { timeout: TIMEOUT_MS }, () => {
    const reached: Reached = {
      frames: 0,
      incremental: 0,
      after: { rewrite: 0, config: 0, math: 0, labels: 0 },
      undeclared: 0,
      rewinds: 0,
      withdrawn: 0,
      closed: 0,
    };
    const beat = soakBeat('sessions', RUNS);
    fc.assert(
      fc.property(
        documentArb,
        fc.nat(CONFIGS.length - 1),
        fc.array(stepArb, { minLength: 8, maxLength: 26 }),
        (first, startConfig, steps) => {
          beat.tick();
          driveSession(first, startConfig, steps, reached);
        }
      ),
      soakParams('sessions', FC_PARAMS, () => reached)
    );
    beat.finish();
    emit(`[state] sessions=${RUNS} ${JSON.stringify(reached)}\n`);
    // Strictly more than 10% of all frames must splice.
    minimum('sessions', 'incremental', reached.incremental, Math.floor(reached.frames / 10) + 1);
    for (const [kind, frames] of Object.entries(reached.after))
      minimum('sessions', 'after.' + kind, frames, Math.max(1, RUNS / 10));
    for (const key of ['undeclared', 'rewinds', 'withdrawn', 'closed'] as const)
      minimum('sessions', key, reached[key], Math.max(1, RUNS / 20));
  });

  test('latex replacements: every frame equals the stateless result', { timeout: TIMEOUT_MS }, () => {
    let frames = 0;
    let replacedAfterFreeze = 0;
    let frozeAgain = 0;
    const beat = soakBeat('latex-replacements', RUNS);
    fc.assert(
      fc.property(replacementArb, ({ first, second, stopAt, keep, eager }) => {
        beat.tick();
        let freezes = 0;
        const latexPreprocessor = createIncrementalLatexPreprocessor({
          ...(eager ? { freezeThreshold: 0, backoff: false } : {}),
          onAttempt: ({ frozenBytes }) => {
            if (frozenBytes > 0) freezes += 1;
          },
        });
        const check = (snapshot: string, note: string): void => {
          const streamed = preprocessAIMDFrame(snapshot, { streaming: true, latexPreprocessor });
          const fresh = preprocessAIMDFrame(snapshot, { streaming: true });
          frames += 1;
          if (!sameFrame(streamed, fresh))
            expect.fail(
              `latex state differs ${note}: snapshot=${JSON.stringify(snapshot)}\n` +
                `  stateless: ${JSON.stringify(fresh)}\n  streamed:  ${JSON.stringify(streamed)}`
            );
        };
        const before = scheduleSnapshots(first.doc, first.sizes);
        const played = before.slice(0, Math.max(1, Math.floor((before.length * stopAt) / 100)));
        for (const snapshot of played) check(snapshot, 'while streaming');
        const frozeBefore = freezes > 0;
        const last = played[played.length - 1];
        const kept = take(last, Math.floor((last.length * keep) / 100));
        freezes = 0;
        for (const snapshot of scheduleSnapshots(second.doc, second.sizes))
          check(kept + snapshot, 'after a replacement');
        // Keeping everything that streamed and continuing it is an append.
        if (frozeBefore && !(kept + second.doc).startsWith(last)) {
          replacedAfterFreeze += 1;
          if (freezes > 0) frozeAgain += 1;
        }
      }),
      soakParams('replacements', FC_PARAMS, () => ({ frames, replacedAfterFreeze, frozeAgain }))
    );
    beat.finish();
    emit(
      `[state] latex=${RUNS} frames=${frames} replacedAfterFreeze=${replacedAfterFreeze} frozeAgain=${frozeAgain}\n`
    );
    // A replacement tests nothing unless something was frozen to drop, and
    // half of what can go wrong needs the second document to freeze too.
    minimum('replacements', 'replacedAfterFreeze', replacedAfterFreeze, Math.max(1, RUNS / 10));
    minimum('replacements', 'frozeAgain', frozeAgain, Math.max(1, RUNS / 10));
  });
});
