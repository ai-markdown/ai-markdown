/* global process,console */
import { display } from './display.mjs';
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync } from 'node:fs';
import {
  newBatch,
  control,
  finalPhase,
  hasAllPlans,
  pausedRun,
  pending,
  pendingPlan,
  recoverDispatches,
  runExitCode,
  stopIssue,
} from './controller.mjs';
import { locations, Ledger, readJSON } from './ledger.mjs';
import { Pool, parseHost } from './pool.mjs';
import { repository, git, preferLocalNode } from './prepare.mjs';
import { verifyArchive } from './planning.mjs';
import { review, failure, repair, approvedSuites } from './review.mjs';
import { SUITES } from './soak-contract.mjs';
import { initializeSeeds, historicalSources } from './seeds.mjs';
import { listen, forward, detach } from './daemon.mjs';
import { createBackup, restoreBackup } from './backup.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const argv = process.argv.slice(2);
const paths = locations(root);
const json = argv.includes('--json');
const command = argv[0];
const commands = {
  plan: [],
  run: ['detach', 'host', 'workers', 'cache'],
  resume: ['batch', 'detach', 'host', 'workers', 'cache'],
  status: ['batch', 'watch'],
  pause: ['batch', 'now'],
  cancel: [],
  host: ['batch', 'now'],
  failure: [],
  repair: ['file'],
  verify: [],
  replay: ['failure', 'target', 'attempt'],
  backup: [],
  restore: [],
};
function requireArg(ok, usage = 'Invalid arguments for pnpm soak ' + command) {
  if (!ok) throw Object.assign(Error(usage), { exitCode: 2 });
}
function parse() {
  requireArg(Object.hasOwn(commands, command), 'Usage: pnpm soak ' + Object.keys(commands).join('|'));
  const options = Object.fromEntries(
    [...commands[command], 'json'].map((key) => [
      key,
      { type: ['json', 'detach', 'now', 'watch'].includes(key) ? 'boolean' : 'string', multiple: key === 'host' },
    ])
  );
  const {
    values: v,
    positionals: args,
    tokens,
  } = parseArgs({ args: argv.slice(1), options, tokens: true, allowPositionals: true });
  const singles = tokens.filter((t) => t.kind === 'option' && t.name !== 'host').map((t) => t.name);
  requireArg(
    new Set(singles).size === singles.length &&
      argv.every((a) => a.trim()) &&
      tokens.every((t) => t.value === undefined || t.value.trim())
  );
  const opts = { command, batchId: v.batch, now: v.now };
  if (['run', 'resume'].includes(command)) {
    if (v.workers) requireArg(/^[1-9]\d*$/.test(v.workers) && Number.isSafeInteger(Number(v.workers)));
    if (v.cache) requireArg(['clear', 'refresh'].includes(v.cache));
    opts.hosts = [{ alias: 'local', limit: Number(v.workers) || null }, ...(v.host ?? []).map(parseHost)];
    requireArg(new Set(opts.hosts.map((h) => h.alias)).size === opts.hosts.length);
  }
  if (['pause', 'status', 'resume', 'cancel'].includes(command)) {
    requireArg(args.length + Number(!!v.batch) === (command === 'status' && !args.length && !v.batch ? 0 : 1));
    opts.runId = args[0];
  } else if (command === 'host') {
    const [action, alias, n] = args;
    requireArg(
      v.batch &&
        ['add', 'remove', 'limit'].includes(action) &&
        args.length === (action === 'limit' ? 3 : 2) &&
        (!v.now || action === 'remove')
    );
    const host = parseHost(alias);
    requireArg(action === 'add' || !host.limit);
    Object.assign(opts, { action, ...host });
    if (action === 'limit') opts.limit = n === 'auto' ? null : parseHost(alias + ':' + n).limit;
  } else if (command === 'replay') {
    requireArg(v.failure ? args.length === 0 && !v.attempt : args.length === 2);
  } else if (['verify', 'backup', 'restore', 'failure'].includes(command)) requireArg(args.length === 1);
  else requireArg(!args.length && (command !== 'repair' || !!v.file));
  return { opts, args, v };
}
function activeIssue(batch) {
  const stop = stopIssue(batch);
  if (stop) return stop;
  const active = batch.issues.filter(
    (issue) => issue.kind !== 'unresolved' && !batch.runs.some((r) => r.runId === issue.runId && r.superseded)
  );
  return active.find((i) => i.kind === 'failed') ?? active[0] ?? batch.issues.find((i) => i.kind === 'unresolved');
}
// Keep the recorded phase visible. For selection and advice, check which
// plans still need attention without reinterpreting live or safety states.
function actionPhase(batch) {
  if (!['cancelled', 'paused', 'incomplete'].includes(batch.phase)) return batch.phase;
  const phase = finalPhase(batch);
  // A writer may have saved the last successful run but not the batch verdict.
  if (phase === 'passed') return 'incomplete';
  // A late receipt can settle the last superseded plan. Only a fresh
  // batch can then supply evidence for that suite.
  if (
    (phase === 'incomplete' || phase === 'paused') &&
    !activeIssue(batch) &&
    batch.runs.every((r) => r.superseded || r.status === 'passed') &&
    hasAllPlans(batch)
  )
    return 'cancelled';
  return phase;
}
function describe(batch, head, live = false, batches = [batch]) {
  const { batchId, phase, repository, runs, issues } = batch;
  const needs = activeIssue(batch);
  const controllerActive = live && ['running', 'preparing', 'draining', 'stopping', 'waiting'].includes(phase);
  const needsHosts = controllerActive
    ? []
    : [
        ...new Set(
          runs
            .flatMap((r) => r.attempts.filter(pending).map((a) => a.alias))
            .filter((alias) => alias && alias !== 'local' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(alias))
        ),
      ];
  const action = actionPhase(batch);
  const target = action === 'paused' && !needs ? pausedRun(batch)?.runId : undefined;
  // Status stays read-only and cheap. When a paused sibling may have been
  // replaced, direct the operator to the full eligibility check.
  const uncertain =
    !needs &&
    !needsHosts.length &&
    runs.some(
      (r) =>
        pendingPlan(r) &&
        r.paused &&
        (repository.commit !== head ||
          batches.find((b) => b.profile === batch.profile && b.suites.includes(r.suite)) !== batch)
    );
  const resume = uncertain
    ? 'pnpm soak plan'
    : 'pnpm soak resume ' + (target ?? '--batch ' + batchId) + needsHosts.map((alias) => ' --host ' + alias).join('');
  const runInfo = runs.map(({ attempts, ...run }) => ({
    ...run,
    awaitingLatexCoverage:
      batch.profile === 'release'
        ? Object.entries(
            attempts
              .filter((a) => a.status === 'passed' && a.identity.taskId.startsWith('latex-'))
              .reduce((shards, a) => {
                const shard = a.identity.taskId.split('-')[1];
                shards[shard] = (shards[shard] ?? 0) + 1;
                return shards;
              }, {})
          )
            .filter(([, completed]) => completed !== 4)
            .map(([shard, completed]) => ({ shard: Number(shard), completed, total: 4 }))
        : [],
    active: attempts.filter(pending).map((a) => ({
      attemptId: a.identity.attemptId,
      taskId: a.identity.taskId,
      status: a.status,
      host: a.alias,
      progress: a.progress,
      progressAt: a.progressAt,
      startedAt: a.startedAt,
      processStopped: a.processStopped,
      lastSeq: a.lastSeq,
      reason: a.reason,
      stalled: controllerActive && Date.now() - (a.progressAt ?? a.startedAt) > 120000,
    })),
  }));
  return {
    batchId,
    phase,
    profile: batch.profile,
    commit: repository.commit,
    currentHead: repository.commit === head,
    paused: batch.paused,
    stopped: batch.stopped,
    hosts: batch.hosts.map((h) =>
      !controllerActive && ['ready', 'preparing', 'draining'].includes(h.status)
        ? { ...h, status: 'offline', active: 0 }
        : h
    ),
    cleanup: batch.cleanup,
    elapsedMs: Math.max(0, (batch.updatedAt ?? batch.startedAt) - batch.startedAt),
    controllerActive,
    needsHosts,
    runs: runInfo,
    issues,
    verified: runs.reduce((n, r) => n + r.verified, 0),
    total: runs.reduce((n, r) => n + r.total, 0),
    remainingMinutes: controllerActive ? (batch.remainingMinutes ?? null) : null,
    updatedAt: batch.updatedAt,
    startedAt: batch.startedAt,
    next:
      needs && (needs.kind !== 'unresolved' || !needsHosts.length)
        ? 'pnpm soak failure ' + needs.failureId
        : phase === 'passed'
          ? 'pnpm check:release-soak'
          : action === 'cancelled'
            ? 'pnpm soak run'
            : controllerActive
              ? 'pnpm soak status --batch ' + batchId + ' --watch'
              : resume,
  };
}
function lookup(batches, opts) {
  const batch = batches.find((b) =>
    opts.batchId ? b.batchId === opts.batchId : b.runs.some((r) => r.runId === opts.runId)
  );
  requireArg(batch, 'Unknown batch or run');
  return batch;
}
function status(batches, opts, head, live) {
  const row = (b) => describe(b, head, b === live, batches);
  if (opts.runId || opts.batchId) return row(lookup(batches, opts));
  const order = [
    'failed',
    'unresolved',
    'blocked',
    'stopping',
    'draining',
    'running',
    'preparing',
    'waiting',
    'paused',
    'incomplete',
  ];
  const priority = (b) => order.indexOf(actionPhase(b));
  const open = batches.filter((b) => priority(b) >= 0).sort((a, b) => priority(a) - priority(b));
  const rows = (open.length ? open : batches.slice(0, 1)).map(row);
  return rows.length === 1 ? rows[0] : { batches: rows, next: rows.length ? undefined : 'pnpm soak run' };
}
// Only one controller can write. Its other batches cannot change while it
// owns the socket. A missed response falls back to committed state immediately.
async function observeStatus(opts, watch) {
  let reader,
    batches,
    version,
    head,
    lastHead = 0,
    stop = false;
  const interrupt = () => {
    stop = true;
  };
  if (watch) process.once('SIGINT', interrupt);
  try {
    do {
      const live = await forward(paths.socket, { command: 'status' }).catch(() => null);
      if (!reader?.db) reader = new Ledger(paths.stateDir);
      const onlyLive = live && (opts.batchId === live.batchId || live.runs.some((r) => r.runId === opts.runId));
      if (!onlyLive) {
        const current = reader.db?.prepare('PRAGMA data_version').get().data_version;
        if (!batches || version !== current) {
          batches = reader.batches();
          version = current;
        }
      }
      if (!head || Date.now() - lastHead >= 5000) {
        head = git(root, 'rev-parse', 'HEAD');
        lastHead = Date.now();
      }
      const view = onlyLive ? [live] : live ? [live, ...batches.filter((b) => b.batchId !== live.batchId)] : batches;
      const reply = result(status(view, opts, head, live));
      if (!watch) return reply;
      output(reply);
      if (!stop) await sleep(1000);
    } while (!stop);
    process.exitCode = 130;
  } finally {
    if (watch) process.off('SIGINT', interrupt);
    reader?.close();
  }
}
function result(data, code = 0) {
  return {
    schemaVersion: 3,
    command,
    eligible: 'unchecked',
    outcome: code === 0 ? 'ok' : code === 1 ? 'failed' : code === 4 ? 'incomplete' : 'error',
    ...data,
    exitCode: code,
  };
}
function output(reply) {
  if (process.connected) process.send(reply, () => {});
  else console.log(json ? JSON.stringify(reply) : display(reply));
  process.exitCode = reply.exitCode;
}
function accepted(batch) {
  return result({
    outcome: 'accepted',
    batchId: batch.batchId,
    phase: batch.phase,
    next: 'pnpm soak status --batch ' + batch.batchId + ' --watch',
  });
}

async function start(ledger, opts, v) {
  const all = ledger.batches();
  let batch;
  if (command === 'resume') {
    batch = lookup(all, opts);
    const original = repository(root, batch.repository.commit);
    requireArg(original.tree === batch.repository.tree, 'Missing original candidate');
    if (batch.phase === 'passed') return result(describe(batch, git(root, 'rev-parse', 'HEAD')));
    recoverDispatches(batch, ledger.stateDir);
  }
  const decision = review(root, ledger, { dispatch: all });
  const { current } = decision;
  const belongs = (b, suite) => (b.profile === 'smoke' ? current.smoke : current.release.get(suite)) === b;
  let authorizeResume = () => true;
  if (command === 'run') {
    const head = repository(root);
    requireArg(!head.dirty, 'Commit the candidate before starting a batch');
    requireArg(decision.candidate.commit === head.commit, 'Candidate changed while planning');
    const match = all.find((b) => {
      if (b.repository.commit !== head.commit || b.stopped) return false;
      const owner = (suite) => belongs(b, suite);
      return b.runs.length ? b.runs.some((r) => pendingPlan(r) && owner(r.suite)) : b.suites.some(owner);
    });
    if (match) return result(describe(match, head.commit, false, all), 4);
    if (decision.blocked.some((b) => !b.missing)) return result({ blocked: decision.blocked }, 4);
    if (!decision.missing.length && !decision.needsSmoke)
      return result({ selected: decision.selected, eligible: 'yes' });
    git(root, 'update-ref', 'refs/soak/candidates/' + head.commit, head.commit);
    initializeSeeds(ledger, historicalSources(root));
    batch = newBatch(
      head,
      decision.evidenceBase,
      decision.missing.length ? decision.missing : SUITES,
      decision.missing.length ? 'release' : 'smoke'
    );
    ledger.create(batch);
  } else {
    const owner = (suite) => belongs(batch, suite);
    // Only this batch's outstanding receipts can be cleared by its controller.
    const blocked = decision.blocked.some(
      ({ failureId, missing }) =>
        !missing && !batch.issues.some((i) => i.kind === 'unresolved' && i.failureId === failureId)
    );
    const applies = (runId) =>
      batch.runs.length
        ? batch.runs.every((r) => !pendingPlan(r) || (runId && r.runId !== runId) || owner(r.suite))
        : batch.suites.every(owner);
    const retired = blocked || (!batch.stopped && !applies(opts.runId));
    // Always allow a fenced, read-only reconciliation. A failure stop cannot
    // turn into execution permission while waiting for a repair.
    const reconcileOnly =
      batch.runs.some((r) => r.attempts.some(pending)) && (retired || batch.stopped || !batch.runs.some(pendingPlan));
    if (retired) {
      requireArg(reconcileOnly, 'Plan is no longer current for this release');
      batch.paused = true;
    }
    authorizeResume = ({ runId }) => {
      if (reconcileOnly || blocked || !applies(runId)) return false;
      // A whole-batch pause cannot be lifted as a unit if a sibling has
      // been replaced. Keep every other pending plan paused individually.
      if (
        runId &&
        batch.paused &&
        !batch.stopped &&
        !applies() &&
        batch.runs.some((r) => r.runId === runId && pendingPlan(r))
      ) {
        for (const run of batch.runs) if (pendingPlan(run)) run.paused = true;
        batch.paused = false;
      }
      return true;
    };
    if (!reconcileOnly) {
      if (!batch.stopped) authorizeResume(opts);
      control(batch, opts, approvedSuites(root, ledger, batch)?.filter(owner));
      requireArg(applies(opts.runId), 'Plan is no longer current for this release');
    }
    batch.phase = 'preparing';
    ledger.save(batch);
  }
  const pool = new Pool({ ledger, batch, root, paths, runId: opts.runId, cacheMode: v.cache });
  const close = await listen(paths.socket, (request) => {
    if (request.command === 'status') return pool.live();
    if (request.command === 'run' || (request.command === 'resume' && !request.runId && !request.batchId))
      return result(describe(pool.live(), git(root, 'rev-parse', 'HEAD'), true), 4);
    requireArg(['host', 'pause', 'cancel', 'resume'].includes(request.command));
    lookup([batch], request);
    requireArg(request.command !== 'resume' || authorizeResume(request), 'Plan is no longer current for this release');
    pool.request(request, request.command === 'resume' ? approvedSuites(root, ledger, batch) : undefined);
    return accepted(batch);
  });
  let interrupted = false;
  const stop = () => {
    interrupted = true;
    pool.request({ command: 'pause', now: true });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    // A lost acknowledgement must not bring down the durable controller.
    if (process.connected) process.send(accepted(batch), () => {});
    else if (!json) console.error('Running ' + batch.batchId + ' (pnpm soak status --watch)');
    await pool.run(opts.hosts);
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    await close();
  }
  return result(
    describe(batch, git(root, 'rev-parse', 'HEAD'), false, all),
    runExitCode(batch, opts.runId, interrupted)
  );
}

async function main() {
  let parsed;
  try {
    parsed = parse();
  } catch (error) {
    error.exitCode = 2;
    throw error;
  }
  const { opts, args, v } = parsed;
  if (['run', 'resume', 'replay'].includes(command)) preferLocalNode(root);
  if (v.detach) {
    mkdirSync(paths.stateDir, { recursive: true, mode: 0o700 });
    return detach(paths.stateDir, argv);
  }
  if (command === 'restore') return result(restoreBackup(resolve(args[0]), paths.stateDir));
  if (command === 'verify') {
    const plan = verifyArchive(paths.stateDir, args[0]);
    return result({
      scope: 'archive only',
      runId: plan.runId,
      commit: plan.repository.commit,
      verified: plan.tasks.length,
      total: plan.tasks.length,
    });
  }
  if (command === 'status') return observeStatus(opts, v.watch);
  const readOnly = ['plan', 'failure'].includes(command);
  let ledger;
  try {
    ledger = new Ledger(paths.stateDir, !readOnly);
  } catch (error) {
    if (error.errcode === 5 && ['run', 'resume', 'pause', 'cancel', 'host'].includes(command))
      return { ...(await forward(paths.socket, opts)), command };
    throw error;
  }
  try {
    if (command === 'plan') {
      const decision = review(root, ledger);
      return result({
        ...decision,
        eligible: decision.eligible ? 'yes' : 'no',
        uncommitted: git(root, 'status', '--porcelain', '-z').split('\0').filter(Boolean),
      });
    }
    if (command === 'failure') return result(failure(ledger, args[0]));
    if (command === 'repair') return result({ repairs: repair(root, ledger, readJSON(v.file)) });
    if (command === 'backup') return result(createBackup(ledger, resolve(args[0])));
    if (command === 'replay') {
      const { replay } = await import('./replay.mjs');
      const record = await replay({ root, paths, ledger, args, ...v });
      return result(record, record.status === 'passed' || record.reproduced ? 0 : 1);
    }
    if (['run', 'resume'].includes(command)) return await start(ledger, opts, v);
    if (command === 'host') throw Error('No active controller. Resume the batch first.');
    const batch = lookup(ledger.batches(), opts);
    recoverDispatches(batch, ledger.stateDir);
    control(batch, opts);
    batch.phase = finalPhase(batch);
    ledger.save(batch);
    return accepted(batch);
  } finally {
    ledger.close();
  }
}
try {
  const reply = await main();
  if (reply) output(reply);
} catch (error) {
  output(result({ error: error.message }, error.exitCode ?? 3));
}
