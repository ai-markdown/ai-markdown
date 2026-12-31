import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const census = JSON.parse(readFileSync(new URL('./profiles/census.json', import.meta.url), 'utf8'));
const censusProfiles = census.profiles.map((profile) => JSON.parse(profile));
const floors = JSON.parse(readFileSync(new URL('./profiles/latex.json', import.meta.url), 'utf8'));
export class CoverageFailure extends Error {
  name = 'CoverageFailure';
}

// Missing or malformed evidence needs investigation. A measured floor failure
// is a sticky failure, even if another attempt later happens to pass.
function requireEvidence(ok, where) {
  if (!ok) throw new Error('invalid soak coverage: ' + where);
}
function check(ok, where) {
  if (!ok) throw new CoverageFailure('soak coverage failed: ' + where);
}
function count(n) {
  return Number.isSafeInteger(n) && n >= 0;
}
function counts(m, fields) {
  for (const k of fields.split(' ')) requireEvidence(count(m?.[k]), 'missing or invalid ' + k);
}
function digest(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
function onlyCounts(value) {
  if (typeof value !== 'object' || !value) return count(value);
  return Object.values(value).every(onlyCounts);
}

// Independent of execution and task placement. Keep the original group
// budgets here, especially the half-/quarter-sized companion properties.
function groups(leg, env) {
  const n = Number(env.FUZZ_RUNS),
    s = Number(env.FUZZ_SEED);
  switch (leg) {
    case 'fuzz':
      return [
        ['benign', s, n],
        ['hazard', s, n],
        ['cross-chunk', s, Math.max(20, Math.floor(n / 4))],
      ];
    case 'dir':
      return [['futures', s, n]];
    case 'scanner':
      return [
        ['hazard', s, n],
        ['benign', s, Math.max(20, Math.floor(n / 2))],
      ];
    case 'oracle':
      return [
        ['benign', Number(env.ORACLE_SEED), Number(env.ORACLE_RUNS)],
        ['hazard', Number(env.ORACLE_SEED) + 1, Number(env.ORACLE_RUNS)],
      ];
    case 'latex':
      return [
        ['soup', s, n],
        ['seam', s, n],
        ['short', Number(env.SOAK_SHORT_SEED), Number(env.SOAK_SHORT_RUNS)],
      ];
    case 'math-preview':
      return [
        ['positive', s, n],
        ['negative', s ^ 0x3344, n],
      ];
    case 'state':
      return [
        ['sessions', s, n],
        ['replacements', s, n],
      ];
    case 'core':
    case 'react':
    case 'vue':
      return [['sessions', s, n]];
    default:
      throw new Error('unexpected soak leg: ' + leg);
  }
}

export function expectedGroupCount(leg, env) {
  return leg === 'census' ? 4 : groups(leg, env).length;
}

export function checkGroups(plan, task, env, rows) {
  requireEvidence(Array.isArray(rows), task.taskId);
  const leg = task.leg;
  if (leg === 'census') return checkCensus(plan, task, rows);
  const expected = groups(leg, env);
  requireEvidence(rows.length === expected.length, task.taskId + ' group count');
  const parts = leg === 'latex' && plan.profile === 'release' ? 4 : 1;
  for (const [group, seed, budget] of expected) {
    const where = task.taskId + ' ' + group;
    const row = rows.find((x) => x?.group === group);
    const start = Math.floor((task.segment * budget) / parts);
    const n = Math.floor(((task.segment + 1) * budget) / parts) - start;
    requireEvidence(
      row?.seed === seed &&
        row.start === start &&
        row.fastCheck === '4.11.1' &&
        row.randomType === 'xorshift128plus' &&
        row.unbiased === false &&
        digest(row.digest),
      where + ' input'
    );
    requireEvidence(
      count(row.numSkips) && typeof row.failed === 'boolean' && typeof row.interrupted === 'boolean',
      where + ' outcome'
    );
    check(!row.failed && row.numSkips === 0, where + ' failed or skipped');
    requireEvidence(!row.interrupted && row.numRuns === n && row.driven === n, where + ' incomplete interval');
    const m = row.metrics;
    requireEvidence(m && typeof m === 'object' && onlyCounts(m), where + ' metrics');
    switch (leg) {
      case 'latex':
        validateLatexSegment(m, n, where);
        break;
      case 'oracle':
        validateOracle(m, n, where);
        break;
      case 'dir':
        counts(m, 'futures boundaries compared targetedPrefixes targetedComparisons');
        requireEvidence(m.targetedPrefixes <= m.boundaries, where + ' targeted prefixes');
        check(m.targetedComparisons === m.targetedPrefixes, where + ' targeted comparisons');
        check(m.futures === 30 && m.boundaries <= n && m.compared <= m.boundaries && m.compared > n / 8, where);
        break;
      case 'scanner':
        counts(m, 'scans');
        requireEvidence(
          [m.skipped, m.resumed].every((cells) => Array.isArray(cells) && cells.length === 4 && cells.every(count)),
          where
        );
        check(
          m.scans % 4 === 0 &&
            m.scans > 0 &&
            m.skipped.every((k, i) => k / (m.scans / 4) > 0.3 && k + m.resumed[i] <= m.scans / 4) &&
            (group !== 'hazard' || m.resumed.every((k) => k >= Math.max(1, Math.floor(n / 10)))),
          where
        );
        break;
      case 'fuzz':
        validateFuzz(m, n, group, where);
        break;
      case 'math-preview':
        validateMath(m, n, group, where);
        break;
      case 'state':
        if (group === 'sessions') {
          counts(m, 'frames incremental undeclared rewinds withdrawn closed');
          counts(m.after, 'rewrite config math labels');
          requireEvidence(
            m.frames >= n &&
              m.incremental <= m.frames &&
              Math.max(m.undeclared, m.rewinds, ...Object.values(m.after)) <= m.incremental &&
              Math.max(m.withdrawn, m.closed) <= m.frames,
            where + ' frame counts'
          );
          check(
            m.incremental / m.frames > 0.1 &&
              Object.values(m.after).every((x) => x >= Math.max(1, n / 10)) &&
              Math.min(m.undeclared, m.rewinds, m.withdrawn, m.closed) >= Math.max(1, n / 20),
            where
          );
        } else {
          counts(m, 'frames replacedAfterFreeze frozeAgain');
          check(
            m.frames >= n &&
              m.replacedAfterFreeze <= n &&
              m.frozeAgain <= m.replacedAfterFreeze &&
              m.frozeAgain >= Math.max(1, n / 10),
            where
          );
        }
        break;
      default:
        validateSessions(m, n, leg, where);
    }
  }
}

// probeTailsFor always includes thirteen nonempty tails and up to three
// prefix-specific collisions. P3 excludes the empty tail. The oracle adds
// one more empty control and may recurse once on the zero-distance prefix.
function validateProbes(tails, rounds, where) {
  requireEvidence(count(rounds) && tails >= 13 * rounds && tails <= 16 * rounds, where + ' probe count');
}

function validateOracle(m, n, where) {
  counts(
    m,
    'probesRun spliceableProbes incrementalProbes definitionChangingProbes definitionChangingSplices eligibleIncrementalProbes spliceFloorBase snapshotNodesCompared snapshotPositions documentsProbed fullyBlindDocs defects snapshotFirings infoFindings'
  );
  requireEvidence(m.spliceFloorBase === m.spliceableProbes - m.definitionChangingProbes, where + ' splice denominator');
  // A splice that repaired a definition is real work, but its probe was
  // excluded from the denominator. Exclude it from the numerator as well.
  requireEvidence(
    m.definitionChangingSplices <= m.definitionChangingProbes &&
      m.eligibleIncrementalProbes === m.incrementalProbes - m.definitionChangingSplices &&
      m.eligibleIncrementalProbes <= m.spliceFloorBase,
    where + ' splice numerator'
  );
  const rounds = (m.probesRun - m.spliceableProbes) / 2;
  validateProbes(m.spliceableProbes, rounds, where);
  requireEvidence(
    rounds >= m.documentsProbed &&
      rounds <= 2 * m.documentsProbed &&
      m.incrementalProbes <= m.spliceableProbes &&
      m.snapshotPositions <= m.spliceableProbes &&
      m.snapshotPositions <= m.snapshotNodesCompared &&
      m.snapshotPositions >= m.documentsProbed - m.fullyBlindDocs,
    where + ' counters'
  );
  check(
    m.defects === 0 &&
      m.snapshotFirings === 0 &&
      m.spliceableProbes > 0 &&
      m.spliceableProbes <= m.probesRun &&
      m.spliceFloorBase > 0 &&
      m.eligibleIncrementalProbes / m.spliceFloorBase > 0.5 &&
      m.snapshotNodesCompared / m.spliceableProbes > 1 &&
      m.snapshotPositions / m.spliceableProbes > 0.5 &&
      m.fullyBlindDocs <= m.documentsProbed &&
      m.documentsProbed <= n,
    where
  );
  // Keep the existing anti-vacuity guard for tiny developer samples only.
  if (n >= 5000 || m.documentsProbed >= 1000)
    check(m.fullyBlindDocs / m.documentsProbed < 0.12, where + ' blind documents');
}

export const hazardMarkers =
  'inlineMath inlineMathOpen inlineMark inlineStrike inlineEmoji inlineAutolink inlineTypography outdentedCloser indentedCloseTag containerCodeCloseTag proseBracketTaint codeSpanMasking crossLineSelfClosing selfContainedCdataPi multiLineDecl multiLineCdata documentStructure multiLineDefTitle indentedCodeScanned underCountEdge unclosedRawOpener overlappingTerminator invalidLinkDef rawTextBlock type1Boundary proseTruncatedTag proseTruncatedClose crossLineTagGarbage danglingQuote bogusComment quotedGtOnTagLine nonType6QuotedGt closeWithAttrsInParagraph rawTextElement inlineRawTextSpan loneCr reviewShapes treeQuirks unicodeBlank failedInlineLink crossLineRef foreignContent insertionMode scriptEscape scopeBarrier headRoutedCapture rawPhaseSplit preBogusOpener sealReleasePiercer rawTextRunOn containerHeldRemnant leadingBom tabIndent tagNamePrefix taskBox taskNested taskSetextReclaim taskTableReclaim taskLazyMarker taskLateDef taskEmptyMarker';
function validateFuzz(m, n, group, where) {
  if (group === 'cross-chunk') {
    counts(m, 'frames changes incremental');
    requireEvidence(m.frames >= n && m.changes <= n, where + ' schedule');
    for (const mode of ['baseline', 'defaults']) {
      const actual = m[mode];
      counts(actual, 'frames changes incremental');
      requireEvidence(actual.incremental <= actual.frames, where + ' ' + mode + ' splices');
      check(actual.frames === m.frames && actual.changes === m.changes, where + ' ' + mode + ' schedule');
    }
    requireEvidence(m.incremental === m.baseline.incremental + m.defaults.incremental, where + ' splice total');
    return check(m.incremental > 0, where);
  }
  counts(m, 'frames incrementalFrames repairedFrames taskReleased');
  counts(m.mathOff, 'frames incrementalFrames');
  requireEvidence(m.repairedFrames <= m.incrementalFrames && m.taskReleased <= n, where + ' repair or release count');
  const floor = Math.max(1, Math.floor(n / 200));
  check(
    m.frames > 0 &&
      m.incrementalFrames <= m.frames &&
      m.mathOff.incrementalFrames <= m.mathOff.frames &&
      m.incrementalFrames / m.frames > (group === 'benign' ? 0.2 : 0) &&
      m.mathOff.incrementalFrames > 0 &&
      m.repairedFrames >= Math.floor(n / 2500) &&
      m.taskReleased >= floor,
    where
  );
  if (group === 'hazard') {
    counts(m.markerHits, hazardMarkers);
    check(
      Object.values(m.markerHits).every((x) => x >= floor && x <= n),
      where + ' markers'
    );
  }
}

function validateMath(m, n, group, where) {
  function distribution(values, k) {
    requireEvidence(values && typeof values === 'object', where + ' counts');
    const bins = Object.values(values);
    check(
      bins.reduce((a, b) => a + b, 0) === n && bins.length === k && Math.min(...bins) >= Math.floor(n / 40),
      where + ' distribution'
    );
  }
  counts(m, 'distinct');
  check(m.distinct >= Math.min(1000, Math.floor(n / 2)) && m.distinct <= n, where + ' distinct');
  if (group === 'positive') {
    distribution(m.counts, 7);
    distribution(m.families, 11);
    counts(
      m,
      'advances retained closed seams pairings contexts chains previews rewinds replacements frozen nested numeric'
    );
    check(
      [m.advances, m.retained, m.closed, m.seams, m.pairings, m.contexts, m.chains].every((v) => v === n) &&
        m.previews >= n / 4 &&
        Math.min(m.rewinds, m.replacements, m.frozen, m.nested, m.numeric) >= n / 40,
      where
    );
  } else {
    distribution(m.counts, 16);
    counts(m, 'renders prefixes following openers');
    check(m.renders > 0 && m.renders === m.prefixes && m.following >= n / 40 && m.openers === m.following, where);
  }
}

function validateSessions(m, n, leg, where) {
  counts(m, 'states blocks wasted previews');
  check(m.states >= n && m.blocks > 0, where);
  const text = 'append rewrite edit swap cite undo insert remove reorder';
  if (leg !== 'core') {
    counts(m, 'kept borrowed footers');
    check(m.kept <= m.blocks && m.kept / m.blocks > 0.5 && m.wasted / m.blocks < 0.1, where);
    if (n >= 60) {
      check(
        text.split(' ').every((k) => (m.after?.[k] ?? 0) >= Math.floor(n * 0.01)) &&
          m.footers >= Math.floor(n * 0.1) &&
          m.previews >= Math.floor(n * 0.1) &&
          (n < 300 || m.borrowed >= Math.floor(n * 0.05)),
        where
      );
    }
    return;
  }
  counts(m, 'reused tails refused');
  counts(m.alone, 'blocks wasted');
  counts(m.formulas, 'inline display fence');
  check(
    m.reused <= m.blocks &&
      m.reused / m.blocks > 0.5 &&
      m.wasted / m.blocks < 0.015 &&
      m.tails <= 2 + m.states * 0.0005 &&
      m.refused <= 3 + n * 0.003 &&
      (n < 2000 || m.alone.wasted / m.alone.blocks < 0.01),
    where
  );
  const rates = {
    carried: 0.5,
    rewinds: 0.3,
    phantoms: 1,
    withdrawn: 0.1,
    swallowed: 0.004,
    previews: 0.15,
    corrected: 0.004,
    woken: 2,
    emptied: 0.3,
  };
  counts(m, Object.keys(rates).join(' '));
  check(
    Object.entries(rates).every(([key, rate]) => m[key] >= Math.floor(n * rate)) &&
      Object.values(m.formulas).every((k) => k >= Math.floor(n * 0.008)) &&
      (text + ' streaming settings look hide move')
        .split(' ')
        .every((k) => (m.reusedAfter?.[k] ?? 0) >= Math.floor(n * 0.02)),
    where
  );
}

const forcedKeys = ['threshold-0/backoff-off', 'threshold-0/backoff-on'];
function validateLatexSegment(m, n, where) {
  counts(m, 'samples frames rewinds frozeWithoutDefinitionList');
  counts(m.seamSamples, 'mathFlow disqualified');
  const freeze = m.frozeSamples;
  counts(freeze, ['defaults', ...forcedKeys].join(' '));
  requireEvidence(Object.keys(freeze).length === 1 + forcedKeys.length, where + ' freeze catalog');
  const frozen = Object.values(freeze).reduce((a, b) => a + b, 0);
  requireEvidence(
    m.samples === n &&
      m.frames >= n &&
      m.rewinds <= m.frames &&
      frozen <= n &&
      m.frozeWithoutDefinitionList <= n &&
      m.seamSamples.mathFlow <= frozen &&
      m.seamSamples.disqualified <= frozen,
    where + ' counters'
  );
}

// Also used as soon as the final segment of any one shard arrives.
export function checkLatexStreams(plan, records) {
  const parts = plan.profile === 'release' ? 4 : 1;
  const byShard = new Map();
  for (const { task, runtime } of records) {
    if (task.leg !== 'latex') continue;
    const segments = byShard.get(task.shard) ?? new Map();
    requireEvidence(
      count(task.shard) &&
        task.shard < plan.shards &&
        !segments.has(task.segment) &&
        count(task.segment) &&
        task.segment < parts,
      'duplicate or invalid latex segment'
    );
    segments.set(task.segment, runtime.coverage);
    byShard.set(task.shard, segments);
  }
  requireEvidence(byShard.size > 0, 'missing latex streams');
  for (const [shard, segments] of byShard) {
    requireEvidence(segments.size === parts, 'incomplete latex shard ' + shard);
    for (const group of ['soup', 'seam', 'short']) {
      const n = group === 'short' ? plan.parameters.fuzz4Short : plan.parameters.fuzz4;
      const where = 'latex ' + shard + ' ' + group;
      const rows = [];
      const seen = new Set();
      for (const [index, groups] of segments) {
        const row = groups.find((entry) => entry.group === group);
        const start = Math.floor((index * n) / parts);
        const length = Math.floor(((index + 1) * n) / parts) - start;
        requireEvidence(
          row?.start === start && row.numRuns === length && row.driven === length && digest(row.digest),
          where + ' interval'
        );
        // Different positions in the same seeded stream must not replay
        // a whole interval. Individual documents may of course repeat.
        requireEvidence(!seen.has(row.digest), where + ' repeated interval');
        seen.add(row.digest);
        rows.push(row.metrics);
      }
      const sum = (f) => rows.reduce((s, m) => s + f(m), 0);
      requireEvidence(rows.every(Boolean) && sum((m) => m.samples) === n, where + ' sample count');
      const frozen = (k) => sum((m) => m.frozeSamples[k] ?? 0);
      const defaults = frozen('defaults');
      const forced = Math.min(...forcedKeys.map(frozen));
      const pluginOff = sum((m) => m.frozeWithoutDefinitionList);
      const flow = sum((m) => m.seamSamples.mathFlow);
      const disqualified = sum((m) => m.seamSamples.disqualified);
      const rewinds = sum((m) => m.rewinds);
      if (group === 'short') {
        const rule = floors.short.findLast((r) => n >= r.budget);
        requireEvidence(rule && floors.version === 1, where + ' uncalibrated budget');
        const min = (k) => Math.floor((rule[k] * n) / rule.budget);
        check(
          defaults >= min('defaults') &&
            forced >= min('forced') &&
            pluginOff >= min('pluginOff') &&
            flow >= min('mathFlow') &&
            disqualified >= min('disqualified') &&
            rewinds >= min('rewinds'),
          where
        );
      } else {
        const every = Math.max(1, Math.floor(n / 50));
        check(Math.min(defaults, forced, pluginOff) >= every, where + ' freeze');
        check(
          group === 'soup' ? rewinds > 0 : flow >= Math.max(1, Math.floor(n / 100)) && disqualified >= every,
          where
        );
      }
    }
  }
}

// Enumerate the pinned grammar independently of the Vitest odometer. A
// common docs count alone cannot prove that each owner actually drove the
// documents assigned to it. Cache all owners together, including digests.
const expectedCensus = new Map();
function censusParts(band, depth, shards) {
  const key = [band, depth, shards].join('/');
  if (expectedCensus.has(key)) return expectedCensus.get(key);
  const parts = Array.from({ length: shards }, () => ({
    hash: createHash('sha256'),
    ownedDocs: 0,
    schedules: 0,
    frames: 0,
    p2Lineages: 0,
    p2Frames: 0,
    p3DocConfigs: 0,
  }));
  let docs = 0;
  function enumerate(doc, k) {
    if (k) {
      for (const t of census.tokens[band]) enumerate(doc + t, k - 1);
      return;
    }
    const row = parts[(Math.imul(++docs, 0x9e3779b1) >>> 16) % shards];
    row.hash.update(JSON.stringify([docs, doc]) + '\n');
    row.ownedDocs++;
    const cuts = doc.length - 1,
      thirds = Number(doc.length >= 3);
    const schedules = cuts + thirds,
      frames = 2 * cuts + 3 * thirds;
    row.schedules += census.catalog.length * schedules;
    row.frames += census.catalog.length * frames;
    row.p2Lineages += census.profiles.length * schedules;
    row.p2Frames += census.profiles.length * frames;
    row.p3DocConfigs += census.catalog.length;
  }
  for (let k = 1; k <= depth; k++) enumerate('', k);
  const result = parts.map(({ hash, ...counters }) => ({
    digest: hash.digest('hex'),
    counters: { docs, ...counters },
  }));
  expectedCensus.set(key, result);
  return result;
}
// Keep the order of profiles and every option value. The insertion order of
// keys in the scanner's serialized object has no effect on a scan.
function sameCensusProfiles(profiles) {
  if (!Array.isArray(profiles) || profiles.length !== censusProfiles.length) return false;
  try {
    return isDeepStrictEqual(
      profiles.map((s) => typeof s === 'string' && JSON.parse(s)),
      censusProfiles
    );
  } catch {
    return false;
  }
}

function checkCensus(plan, task, rows) {
  const shards = plan.profile === 'probe' ? plan.parameters.censusShards : plan.shards;
  requireEvidence(
    isDeepStrictEqual(
      rows.map((r) => r?.group),
      ['fragment', 'name', 'bfs-baseline', 'bfs-defList']
    ),
    task.taskId + ' census groups'
  );
  for (const { group, metrics: m, digest } of rows) {
    const where = task.taskId + ' ' + group;
    if (group.startsWith('bfs-')) {
      counts(m, 'visited expanded states clamped undeclared seenValueCount pairs reached alphabet keep maxFrontier');
      const alphabet = census.tokens.fragment.length + census.tokens.name.length;
      requireEvidence(
        m.alphabet === alphabet &&
          m.keep === 3 &&
          m.maxFrontier === 120000 &&
          Array.isArray(m.widths) &&
          m.widths.length === 3 &&
          m.widths[0] === 1 &&
          m.widths.every((width) => count(width) && width > 0 && width <= m.maxFrontier) &&
          m.widths[1] <= alphabet &&
          m.visited === alphabet * (1 + m.widths[1]) &&
          m.expanded === m.widths[1] + m.widths[2] &&
          m.expanded <= m.visited &&
          m.expanded <= m.states * m.keep,
        where + ' traversal'
      );
      check(
        m.visited > 100 &&
          m.states > 20 &&
          m.expanded >= m.states &&
          m.undeclared === 0 &&
          m.reached === 2 &&
          m.clamped === 0 &&
          m.seenValueCount > 0 &&
          m.pairs > 0,
        where
      );
      continue;
    }
    const depth = group === 'fragment' ? plan.parameters.censusK : plan.parameters.censusNameK;
    const expected = censusParts(group, depth, shards)[task.shard];
    requireEvidence(
      digest === expected.digest && isDeepStrictEqual(m?.catalog, census.catalog) && sameCensusProfiles(m?.profiles),
      where + ' domain'
    );
    for (const [field, value] of Object.entries(expected.counters))
      requireEvidence(m[field] === value, where + ' ' + field + ' expected ' + value + ', got ' + m[field]);
    counts(
      m,
      'incrementalFrames boundaries probes positions documentsProbed fullyBlindDocs nodesCompared fired firedEngaged defects'
    );
    validateProbes(m.probes, m.documentsProbed, where);
    requireEvidence(
      m.incrementalFrames <= m.frames &&
        m.boundaries === m.documentsProbed &&
        m.positions <= m.probes &&
        m.positions <= m.nodesCompared &&
        m.positions >= m.documentsProbed - m.fullyBlindDocs &&
        m.fired <= m.probes &&
        m.fullyBlindDocs <= m.documentsProbed &&
        m.documentsProbed <= m.p3DocConfigs &&
        m.firedEngaged <= m.fired,
      where + ' counters'
    );
    check(
      m.incrementalFrames / m.frames > (group === 'fragment' ? 0.005 : 0.0005) &&
        m.defects === 0 &&
        m.probes > 0 &&
        m.nodesCompared / m.probes > 0.03 &&
        m.documentsProbed / ((m.docs / shards) * census.catalog.length) > 0.01 &&
        (m.documentsProbed - m.fullyBlindDocs) / m.documentsProbed > 0.02,
      where
    );
  }
}
