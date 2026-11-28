/* global process, console */
/**
 * Evidence for optimistic reference freezing (`optimisticReferences`).
 * Prints tables; asserts nothing except in `--mutations`.
 *
 *   pnpm build   # the timing run uses the built core and engine packages
 *   node scripts/review/optimistic-reference-evidence.mjs             # timings
 *   node scripts/review/optimistic-reference-evidence.mjs --mutations # mutation check
 *
 * Timings. `pipelineSession.parse` per frame, `incrementalParse:
 * 'conservative'` (the L4 rule) against `true` (the optimistic mode),
 * median total of three runs after one warm-up run:
 *
 * - AI-answer corpus at 5 / 20 / 80 KB that cites `[1]` in its first
 *   sentence and never defines any citation, appended one block per frame.
 *   Under L4 that citation holds the boundary at 0 for the whole stream.
 * - Residual cost: a 20 KB answer followed by a reference list written one
 *   character per frame. Every character of a definition changes the
 *   effective definitions, so the optimistic mode parses those frames in
 *   full. Reported as the count of full-parse frames in each mode.
 * - Coordinated mode: a 20 KB chunk that cites a label defined in another
 *   chunk (a phantom definition), then streams a code block one character
 *   per frame. While the fence is open the phantom suffix starts with a
 *   closer whose leading newline comes and goes as each line ends; also
 *   reported is how many frames changed the suffix but not its definition
 *   lines — frames G5 splices because it compares the definition lines
 *   only, not the closer.
 *
 * Full-parse frame counts come from `advanceIncrementalParse` run over the
 * same frames with the same options (the session does not report them).
 *
 * Mutations. Removes each optimistic-mode check from the engine source in
 * turn and requires its test file to fail with an output mismatch
 * (`optimisticReferences.test.ts`) or a failed assertion (the prefix-table
 * guard, which the engine cannot reach with mismatched counts and
 * `referenceSignature.test.ts` drives directly); the source is restored
 * after each run. A mutation that leaves the suite green means the suite no
 * longer covers that check.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { blockFrames, buildBlocks, referenceList } from './ai-answer-corpus.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

if (process.argv.includes('--mutations')) runMutations();
else await runTimings();

// ── timings ────────────────────────────────────────────────────────────────

async function runTimings() {
  const engine = await import(pathToFileURL(resolve(root, 'packages/engine/dist/index.js')).href);
  const core = await import(pathToFileURL(resolve(root, 'packages/core/dist/index.js')).href);
  const base = {
    content: '',
    targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
    remarkPlugins: engine.buildCoreRemarkPlugins([]),
    rehypePlugins: engine.buildCoreRehypePlugins(engine.sanitizeSchema, 'evidence-'),
    remarkRehypeOptions: engine.buildCoreRemarkRehypeOptions(false),
    preserveForBodyHarvest: false,
    documentId: 'evidence',
    provenance: 'evidence',
    incrementalParse: true,
    defListEnabled: false,
    gfmTaskListItems: true,
    mathFlow: true,
  };
  const modes = { l4: false, optimistic: true };

  let phantoms = base.targetPhantoms;
  const timeRun = (frames, optimisticReferences) => {
    const session = core.createPipelineSession();
    const times = [];
    for (const content of frames) {
      const t = performance.now();
      session.parse({
        ...base,
        targetPhantoms: phantoms,
        incrementalParse: optimisticReferences ? true : 'conservative',
        content,
      });
      times.push(performance.now() - t);
    }
    return times;
  };
  const suffixOf = (content) => {
    const defs = engine.buildPhantomSuffix(phantoms);
    return defs === '' ? '' : engine.phantomSuffixCloser(content) + defs;
  };
  const fullFrames = (frames, optimisticReferences) => {
    const options = {
      remarkPlugins: base.remarkPlugins,
      rehypePlugins: base.rehypePlugins,
      remarkRehypeOptions: base.remarkRehypeOptions,
      depsKey: ['evidence'],
      defListEnabled: false,
      gfmTaskListItems: true,
      mathFlow: true,
      optimisticReferences,
    };
    let state = null;
    let full = 0;
    for (const content of frames) {
      const result = engine.advanceIncrementalParse(state, content, { ...options, phantomSuffix: suffixOf(content) });
      if (!result.usedIncremental) full += 1;
      state = result.nextState;
    }
    return full;
  };
  const measure = (frames, optimisticReferences) => {
    timeRun(frames, optimisticReferences);
    const runs = [0, 1, 2].map(() => timeRun(frames, optimisticReferences));
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    runs.sort((a, b) => sum(a) - sum(b));
    const median = runs[1];
    const sorted = [...median].sort((a, b) => a - b);
    return {
      total: sum(median),
      p50: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
      last: median[median.length - 1],
      full: fullFrames(frames, optimisticReferences),
    };
  };
  const row = (label, frames, mode, r) =>
    console.log(
      [
        label,
        frames.length,
        mode,
        r.total.toFixed(1),
        r.p50.toFixed(2),
        r.p95.toFixed(2),
        r.last.toFixed(2),
        r.full,
      ].join('\t')
    );

  console.log(`node ${process.version}`);
  console.log('corpus\tframes\tmode\ttotal ms\tp50 ms\tp95 ms\tlast ms\tfull-parse frames');
  for (const kb of [5, 20, 80]) {
    const frames = blockFrames(buildBlocks(kb * 1024));
    for (const [mode, flag] of Object.entries(modes)) row(`${kb} KB, per block`, frames, mode, measure(frames, flag));
  }

  // Residual cost: the reference list streams one character per frame.
  const body = buildBlocks(20 * 1024).join('\n\n') + '\n\n## References\n\n';
  const list = referenceList();
  const frames = [];
  for (let i = 1; i <= list.length; i++) frames.push(body + list.slice(0, i));
  for (const [mode, flag] of Object.entries(modes))
    row('20 KB + reference list, per char', frames, mode, measure(frames, flag));

  // Coordinated mode: [SPEC] is defined in another chunk.
  phantoms = { missingFootnotes: new Set(), missingLinks: new Set(['SPEC']) };
  const chunk = `See the spec [SPEC]. ${buildBlocks(20 * 1024).join('\n\n')}\n\n`;
  const code =
    '```ts\n' + Array.from({ length: 30 }, (_, i) => `const value${i} = compute(${i}, [${i}]);`).join('\n') + '\n```\n';
  const coordinated = [];
  for (let i = 1; i <= code.length; i++) coordinated.push(chunk + code.slice(0, i));
  let closerOnly = 0;
  for (let i = 1; i < coordinated.length; i++) {
    const [a, b] = [suffixOf(coordinated[i - 1]), suffixOf(coordinated[i])];
    // The definition lines start at the first `[` (the engine's
    // `phantomDefinitionsOf`, not exported).
    const definitions = (suffix) => (suffix.includes('[') ? suffix.slice(suffix.indexOf('[')) : '');
    if (a !== b && definitions(a) === definitions(b)) closerOnly += 1;
  }
  for (const [mode, flag] of Object.entries(modes))
    row('20 KB chunk + code block, per char, phantom [SPEC]', coordinated, mode, measure(coordinated, flag));
  console.log(`frames whose suffix changed only in its closer: ${closerOnly} of ${coordinated.length}`);
}

// ── mutations ──────────────────────────────────────────────────────────────

function runMutations() {
  const dir = 'packages/engine/src/components/incrementalParse';
  const advance = resolve(root, dir, 'advanceIncrementalParse.ts');
  const signatureModule = resolve(root, dir, 'referenceSignature.ts');
  const scenarios = `src/components/incrementalParse/optimisticReferences.test.ts`;
  const signatureCheck = '  if (!sameDefinitions(signature.table, prevSignature!.table)) return fullPath();\n';
  const suffixCheck = 'phantomDefinitionsOf(prev!.phantomSuffix) !== phantomDefinitionsOf(phantomSuffix) || ';
  const planReset = '    injectionPlan = null;\n';
  const mutations = [
    { name: 'no signature comparison', edits: [[signatureCheck, '  void sameDefinitions;\n']] },
    { name: 'full parse keeps the old injection plan', edits: [[planReset, '']] },
    {
      name: 'coordinated mode without signature and phantom-text checks',
      edits: [
        [signatureCheck, '  void sameDefinitions;\n'],
        [suffixCheck, ''],
      ],
      filter: 'coordinated',
    },
    {
      // Not an output bug — a lost optimization: the closer-only frames
      // become full parses again, which the closer test's engagement floor
      // must catch.
      name: 'G5 compares the closer too',
      edits: [[suffixCheck, 'prev!.phantomSuffix !== phantomSuffix || ']],
      filter: 'closer-only',
      assertionOnly: true,
    },
    {
      name: 'prefix table reused without the carried-over count check',
      file: signatureModule,
      edits: [['    previous.prefix.count === resumedCount &&\n', '']],
      test: `src/components/incrementalParse/referenceSignature.test.ts`,
      assertionOnly: true,
    },
  ];
  let failed = false;
  for (const mutation of mutations) {
    const file = mutation.file ?? advance;
    const original = readFileSync(file, 'utf8');
    try {
      let mutated = original;
      for (const [from, to] of mutation.edits) {
        if (!mutated.includes(from)) throw new Error(`mutation "${mutation.name}": anchor not found: ${from.trim()}`);
        mutated = mutated.replace(from, to);
      }
      writeFileSync(file, mutated);
      const args = [
        'run',
        '--config',
        'vitest.config.ts',
        '--reporter=dot',
        mutation.test ?? scenarios,
        ...(mutation.filter ? ['-t', mutation.filter] : []),
      ];
      let output = '';
      let suitePassed = true;
      try {
        output = execFileSync(resolve(root, 'node_modules/.bin/vitest'), args, {
          cwd: resolve(root, 'packages/engine'),
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error) {
        suitePassed = false;
        output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
      }
      const mismatches = (output.match(/(hast|mdast) mismatch/g) ?? []).length;
      const summary = output.match(/Tests\s+[^\n]*/)?.[0] ?? '(no summary)';
      console.log(
        `${suitePassed ? 'SURVIVED' : 'killed  '}  ${mutation.name}: ${summary.trim()}; mismatch reports: ${mismatches}`
      );
      if (suitePassed || (mismatches === 0 && !mutation.assertionOnly)) failed = true;
    } finally {
      writeFileSync(file, original);
    }
  }
  if (failed) {
    console.error('A mutation survived, or was killed without an output mismatch.');
    process.exitCode = 1;
  }
}
