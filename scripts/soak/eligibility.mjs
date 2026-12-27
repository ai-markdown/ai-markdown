/* global process */
import { execFileSync } from 'node:child_process';
import { parse } from 'yaml';

import { digest, verifyRequirements } from './evidence.mjs';
import { classify, inspect, suiteDependencies } from './impact.mjs';
import { LEGS, SUITES, TASK_FILES, legSuite } from './soak-contract.mjs';

const named = (value) => typeof value === 'string' && !!value.trim();
const sha = (value) => typeof value === 'string' && /^(?:[\da-f]{40}|[\da-f]{64})$/.test(value);

function requireSuites(names) {
  if (!Array.isArray(names) || !names.every((s) => SUITES.includes(s)) || new Set(names).size !== names.length)
    throw Error('Unknown or duplicate soak suite');
  return names;
}

// The checkout and the original tag can both move while a candidate smoke
// runs in an isolated clone. Pin both targets and the compared baselines.
export function releaseTarget(current, decision) {
  const { worktree, candidate, workflow, impact } = decision;
  if (worktree.dirty || worktree.commit !== current.commit || worktree.tree !== current.tree)
    throw Error('Release checkout changed during validation');
  if ((workflow?.head ?? candidate.commit) !== current.commit)
    throw Error('Check out the exact release or workflow commit before validation');
  return digest({ candidate, tag: decision.tag, impact, workflow });
}

// Cache immutable Git queries for the duration of one decision only. Re-read
// the ledger and the actual candidate when checking again before approval.
function repository(cwd) {
  const cache = new Map();
  const memo = (id, fn) => {
    if (!cache.has(id)) cache.set(id, fn());
    return cache.get(id);
  };
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: Infinity, stdio: ['ignore', 'pipe', 'pipe'] });
  function tree(commit) {
    if (!sha(commit)) throw Error('Expected a full commit ID');
    return memo('tree:' + commit, () => {
      if (git('rev-parse', '--verify', commit + '^{commit}').trim() !== commit)
        throw Error('Unresolved commit ' + commit);
      return git('rev-parse', '--verify', commit + '^{tree}').trim();
    });
  }
  function ancestor(a, b) {
    tree(a);
    if (a === b) return true;
    tree(b);
    return memo('ancestor:' + a + b, () => {
      try {
        git('merge-base', '--is-ancestor', a, b);
        return true;
      } catch (error) {
        if (error.status === 1) return false;
        throw error;
      }
    });
  }
  function shippedLock(commit, suite) {
    return memo('shipped:' + commit + suite, () => {
      if (!git('ls-tree', commit, '--', 'pnpm-lock.yaml')) return null;
      const lock = parse(git('show', commit + ':pnpm-lock.yaml'));
      for (const importer of Object.values(lock.importers)) delete importer.devDependencies;
      return suiteDependencies(JSON.stringify(lock), suite);
    });
  }
  function diff(a, b, implementation = false) {
    if (!ancestor(a, b)) throw Error('Tested commit is not an ancestor of the candidate');
    function implementationPath(file) {
      if (!runtimePath(file)) return false;
      // A generator upgrade is a reason to rerun a suite, not evidence
      // that the implementation which produced the failure has changed.
      if (file === 'pnpm-lock.yaml') {
        const left = shippedLock(a, implementation),
          right = shippedLock(b, implementation);
        return left !== null && right !== null && left !== right;
      }
      if (!file.endsWith('/package.json')) return true;
      const manifest = (commit) => {
        if (!git('ls-tree', commit, '--', file)) return undefined;
        const body = JSON.parse(git('show', commit + ':' + file));
        delete body.devDependencies;
        return JSON.stringify(body);
      };
      return classify(
        [file],
        () => manifest(a),
        () => manifest(b)
      ).required;
    }
    return memo('impact:' + implementation + a + b, () =>
      a === b
        ? { base: a, head: b, suites: [], reasons: [], smokeRequired: false, required: false }
        : inspect(a, b, cwd, implementation ? implementationPath : undefined)
    );
  }
  function paths(a, b) {
    return memo('paths:' + a + b, () =>
      git('diff', '--name-only', '--no-renames', '-z', a, b, '--').split('\0').filter(Boolean)
    );
  }
  function repairParent(failed, fix) {
    // For a merge, compare with the first parent that actually contains
    // the failing revision. A shallow boundary is not a verified repair.
    const [, ...parents] = git('rev-list', '--parents', '-n', '1', fix).trim().split(' ');
    return parents.find((parent) => ancestor(failed, parent));
  }
  function dependencies(commit, name) {
    return memo('deps:' + commit + ':' + name, () => {
      tree(commit);
      const seen = new Set([name]);
      for (const pkg of seen) {
        if (!/^[a-z][a-z0-9-]*$/.test(pkg)) throw Error('Unexpected release package ' + pkg);
        const body = JSON.parse(git('show', commit + ':packages/' + pkg + '/package.json'));
        for (const dep of Object.keys({ ...body.dependencies, ...body.peerDependencies, ...body.optionalDependencies }))
          if (dep.startsWith('@ai-markdown/')) seen.add(dep.slice('@ai-markdown/'.length));
      }
      return seen;
    });
  }
  return { tree, ancestor, diff, paths, dependencies, repairParent };
}

function proof(plan, candidate, repo) {
  try {
    if (plan.profile !== 'release' || plan.runKind !== 'fresh') throw Error('A fresh release plan is required');
    verifyRequirements(plan);
    const { commit, tree } = plan.repository;
    if (repo.tree(commit) !== tree) throw Error('Tested tree differs from Git');
    const result = repo.diff(commit, candidate);
    if (result.suites.includes(plan.suite)) throw Error('Changes affect ' + plan.suite + ' after the tested commit');
    return {
      eligible: true,
      smokeRequired: result.smokeRequired,
      reason: commit === candidate ? 'tested candidate' : 'unchanged suite since ' + commit,
    };
  } catch (error) {
    return { eligible: false, smokeRequired: false, reason: error.message };
  }
}

// Callers supply successful plans only after verifyPlan has independently
// checked every dispatch against the authoritative journal.
export function assessProof(plan, candidate, cwd = process.cwd()) {
  return proof(plan, candidate, repository(cwd));
}

// These source files are consumed by the test graph, but none is shipped
// by the package. A change still triggers verification through inspect().
const verificationOnly = new Set([
  'packages/engine/src/preprocessors/mathPreviewProbe.ts',
  ...['checkpointAbstraction', 'codePointSnapshots', 'conformanceOracles', 'constructAxisAdapters', 'pinnedCorpus'].map(
    (file) => 'packages/engine/src/components/incrementalParse/' + file + '.ts'
  ),
]);

function runtimePath(path) {
  if (verificationOnly.has(path)) return false;
  if (/^packages\/[^/]+\/src\//.test(path))
    return (
      /\.[cm]?[jt]sx?$/.test(path) &&
      !/(?:\.(?:test|spec|evidence|bench|fuzz)\.|\.d\.[cm]?ts$|(?:Fuzz|Harness|Generators|testPluginCatalog|soakTelemetry|soakHeartbeat)\.ts$)/.test(
        path
      )
    );
  return /^(?:patches\/|pnpm-lock\.yaml$|packages\/[^/]+\/(?:package\.json|tsdown\.config\.ts)$)/.test(path);
}

// Only a recorded assertion in the affected test can be reclassified.
// Changes to the implementation, budgets or other legs need a separate review.
function testCorrection(issue, commit, replay, repo, base = issue.commit) {
  if (
    issue.kind !== 'failed' ||
    !named(issue.attemptId) ||
    !sha(commit) ||
    !named(replay?.baseline) ||
    replay.failureId !== issue.failureId ||
    replay.commit !== commit ||
    replay.scope !== 'recorded input with leading context' ||
    replay.status !== 'passed' ||
    replay.attempts?.length !== 1 ||
    replay.attempts[0] !== issue.attemptId ||
    !replay.records?.length ||
    !replay.records.every((r) => r.taskId === issue.taskId && r.status === 'passed' && r.assertion?.passed === true)
  )
    throw Error('Test false positives require a verified replay of the failing input and its baseline');
  const leg = issue.taskId?.match(/^(.+)-\d+-\d+$/)?.[1];
  if (!LEGS.includes(leg) || legSuite(leg) !== issue.suite) throw Error('Unknown failing test entry');
  const entry = TASK_FILES[leg];
  const parent = repo.repairParent(base, commit);
  const touchesEntry = (diff) => diff.reasons.some((reason) => reason.startsWith(entry + ': '));
  for (const from of new Set([base, parent])) {
    if (!from || !touchesEntry(repo.diff(from, commit))) throw Error('The repair must change the failing test entry');
    for (const file of repo.paths(from, commit)) {
      if (file === entry) continue;
      if (
        !file.startsWith('packages/' + issue.suite + '/src/') ||
        !/\.test\.tsx?$/.test(file) ||
        Object.values(TASK_FILES).includes(file)
      )
        throw Error('Test false positive repair includes unrelated changes: ' + file);
    }
  }
  return entry;
}

function scope(issue, repair, repo) {
  if (
    !named(issue.failureId) ||
    issue.failureId !== repair.failureId ||
    !named(repair.rootCause) ||
    !named(repair.acceptance)
  )
    throw Error('A repair must identify the failure, root cause and acceptance evidence');
  if (!SUITES.includes(issue.suite)) throw Error('Unknown failing suite');
  if (repair.replay != null && repair.replay.verified !== true) throw Error('Selected replay has not been verified');
  const suites = requireSuites(repair.suites);
  const roots = requireSuites(repair.rootSuites ?? []);
  if (!['failed', 'unresolved', 'invalid', 'oom', 'timeout'].includes(issue.kind)) throw Error('Unknown release issue');
  const correction = repair.classification === 'test-false-positive';
  if (repair.recheck != null && (!correction || repair.recheck.verified !== true))
    throw Error('Only verified test corrections can be rechecked by replay');
  const validatedAt = repair.recheck?.commit ?? repair.commit;
  const impact = repo.diff(issue.commit, validatedAt);
  const mandatory = new Set([issue.suite, ...impact.suites, ...roots]);
  for (const name of mandatory) if (!suites.includes(name)) throw Error('Repair scope omits ' + name);
  for (const name of suites) if (!named(repair.reasons?.[name])) throw Error('Missing repair rationale for ' + name);
  if (correction) {
    const entry = testCorrection(issue, repair.commit, repair.replay, repo);
    if (repair.recheck) {
      // Keep the original test-only fix and its replay intact. A later
      // correction of the same test must pass the same recorded input.
      // Include all intervening changes in the fresh evidence requirement.
      const parent = repo.repairParent(repair.commit, validatedAt);
      if (
        !parent ||
        !named(repair.replay.triggerDigest) ||
        repair.recheck.triggerDigest !== repair.replay.triggerDigest ||
        !impact.reasons.some((reason) => reason.startsWith(entry + ': ')) ||
        !repo.diff(repair.commit, validatedAt).reasons.some((reason) => reason.startsWith(entry + ': '))
      )
        throw Error('Recheck must retain the correction and replay the original input');
      testCorrection(issue, validatedAt, repair.recheck, repo, parent);
    }
    return { suites, impact, paths: [entry] };
  }
  if (repair.classification !== undefined) throw Error('Unknown repair classification');
  // A test change in the failing suite paired with a runtime change in an
  // unrelated package must not satisfy the implementation requirement.
  const implementation = repo.diff(issue.commit, repair.commit, issue.suite);
  const paths = repo
    .paths(issue.commit, repair.commit)
    .filter((path) => runtimePath(path) && implementation.reasons.some((r) => r.startsWith(path + ': ')));
  if (issue.kind === 'failed') {
    // Keep the entire fix range in scope for a series of related commits.
    // The named fix must itself change the implementation: a later docs or
    // test-only commit cannot inherit an earlier edit as its own repair.
    const parent = repo.repairParent(issue.commit, repair.commit);
    const last = parent && repo.diff(parent, repair.commit, issue.suite);
    if (
      !implementation.suites.includes(issue.suite) ||
      !last?.suites.includes(issue.suite) ||
      !paths.some((path) => last.reasons.some((reason) => reason.startsWith(path + ': ')))
    )
      throw Error('No relevant implementation change for ' + issue.suite);
  }
  if (issue.kind !== 'failed' && (!Array.isArray(repair.priorRunIds) || !repair.priorRunIds.includes(issue.runId)))
    throw Error('Incident resolution requires a snapshot of prior plans');
  if (issue.kind === 'unresolved') {
    const disposition = repair.disposition;
    const exact = (list) =>
      Array.isArray(list) &&
      list.length === issue.attempts.length &&
      new Set(list).size === list.length &&
      list.every((id) => named(id) && issue.attempts.includes(id));
    if (
      !issue.attempts?.length ||
      !named(disposition?.decommissioned) ||
      !named(disposition?.missing) ||
      disposition?.acceptedRisk !== true ||
      !exact(disposition.attempts) ||
      repair.replay?.verified !== true ||
      !exact(repair.replay.attempts)
    )
      throw Error(
        'Unresolved attempts require decommissioning, risk acceptance and a verified replay of each original input'
      );
  }
  return { suites, impact, paths };
}

export function repairScope(issue, repair, cwd = process.cwd()) {
  return scope(issue, repair, repository(cwd));
}

// The release target is independent of which suites need to run. An engine
// failure remains relevant on a train which only requires new React tests.
function relevant(issue, targets, candidate, repo) {
  if (!targets || targets.includes(issue.suite)) return true;
  if (!targets.length || !SUITES.includes(issue.suite)) throw Error('Unknown release scope');
  const affected = repo.dependencies(issue.commit, issue.suite);
  for (const target of targets) {
    for (const dep of repo.dependencies(candidate, target)) if (affected.has(dep)) return true;
  }
  return false;
}

export function assessEligibility({ candidate, required, plans, issues, repairs, targets, cwd = process.cwd() }) {
  const repo = repository(cwd);
  repo.tree(candidate);
  const needs = new Set(requireSuites(required));
  const blocked = [],
    ignored = [],
    resolved = [],
    pending = [];
  const selected = {},
    reasons = {};
  let smokeRequired = false;
  for (const issue of issues) {
    const { failureId } = issue;
    try {
      if (!relevant(issue, targets, candidate, repo)) {
        ignored.push(failureId);
        continue;
      }
      const repair = repairs.findLast((r) => r.failureId === failureId);
      if (!repair) throw Error('No repair recorded');
      const { suites, paths, impact } = scope(issue, repair, repo);
      const validatedAt = impact.head;
      if (!repo.ancestor(validatedAt, candidate)) throw Error('Repair is not in the candidate history');
      // A later executable edit to a repaired input, including a revert,
      // requires re-assessment. A comment or version bump does not.
      if (paths.length) {
        const later = repo.diff(validatedAt, candidate);
        if (paths.some((path) => later.reasons.some((reason) => reason.startsWith(path + ': '))))
          throw Error('Repaired inputs changed again; recheck the repair');
      }
      for (const name of suites) needs.add(name);
      pending.push({ failureId, suites, validatedAt, excluded: new Set([issue.runId, ...(repair.priorRunIds ?? [])]) });
    } catch (error) {
      blocked.push({ failureId, reason: error.message });
    }
  }
  const missing = [];
  for (const suite of needs) {
    const fixes = pending.filter((f) => f.suites.includes(suite));
    const candidates = plans
      .filter((p) => p.suite === suite)
      .sort((a, b) => Number(b.repository.commit === candidate) - Number(a.repository.commit === candidate));
    for (const plan of candidates) {
      const result = proof(plan, candidate, repo);
      if (
        !result.eligible ||
        fixes.some((f) => f.excluded.has(plan.runId) || !repo.ancestor(f.validatedAt, plan.repository.commit))
      )
        continue;
      selected[suite] = plan.runId;
      reasons[suite] = result.reason;
      smokeRequired ||= result.smokeRequired;
      break;
    }
    if (!selected[suite]) missing.push(suite);
  }
  for (const { failureId, suites } of pending) {
    const absent = suites.filter((s) => missing.includes(s));
    if (absent.length)
      blocked.push({ failureId, reason: 'Missing post-repair evidence: ' + absent.join(', '), missing: absent });
    else resolved.push(failureId);
  }
  return {
    selected,
    reasons,
    required: [...needs],
    missing,
    blocked,
    ignored,
    resolved,
    smokeRequired,
    eligible: !blocked.length && !missing.length,
  };
}
