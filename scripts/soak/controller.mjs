/* global AbortController, performance */
import { isDeepStrictEqual as same } from 'node:util';
import timers from 'node:timers/promises';
import { attemptDirectory, id } from './ledger.mjs';
import { confirmedFailure, readSignals, verifyAttempt, verifyIncident, verifyReceipt } from './evidence.mjs';
import { archive } from './planning.mjs';
import { estimate, observe, select } from './scheduler.mjs';
import { executeTask, reconcileTask } from './transport.mjs';
import { checkLatexStreams } from './coverage.mjs';
import { supportsNode } from './runtime.mjs';
import { LEASE_MS, PROBE_MS } from './worker-heartbeat.mjs';

export const pending = (a) => a.groupGone === false || ['running', 'unresolved'].includes(a.status);
const retryable = (a) => ['oom', 'timeout'].includes(a.status);
export function newBatch(repository, base, suites, profile = 'release') {
  return {
    batchId: id('batch'),
    repository,
    base,
    suites,
    profile,
    phase: 'preparing',
    startedAt: Date.now(),
    paused: false,
    stopped: false,
    hosts: [],
    runs: [],
    issues: [],
  };
}
export function issueFor(batch, run, attempt, kind, message) {
  const { attemptId, taskId } = attempt.identity;
  let issue = batch.issues.find((i) => i.attemptId === attemptId && i.kind === kind);
  if (!issue) {
    issue = {
      failureId: id('failure'),
      commit: batch.repository.commit,
      runId: run.runId,
      suite: run.suite,
      taskId,
      attemptId,
      attempts: [attemptId],
      kind,
      message,
      at: Date.now(),
    };
    batch.issues.push(issue);
  }
  // A missing receipt fences its attempt. Every definitive issue stops the
  // batch, including an incident reported only in the sealed result.
  if (kind === 'unresolved') return issue;
  // Keep the first assertion for this stop, even if cancellation was already
  // in progress. A previous stop can have a repaired assertion in the same batch.
  if (!batch.stopped || (kind === 'failed' && stopIssue(batch)?.kind !== 'failed')) batch.stopIssueId = issue.failureId;
  batch.stopped = true;
  batch.phase = 'stopping';
  if (kind === 'failed') run.status = 'failed';
  else if (run.status !== 'failed') run.status = 'blocked';
  return issue;
}
export function stopIssue(batch) {
  return batch.issues.find((issue) => issue.failureId === batch.stopIssueId);
}

// A bound terminal event can stop execution before the seal is available.
// Only finish() can verify the original files or retire the process group.
function terminalIssue(batch, run, attempt, event = attempt) {
  if (batch.issues.some((i) => i.attemptId === attempt.identity.attemptId && i.kind !== 'unresolved')) return;
  if (event.status === 'invalid')
    return issueFor(batch, run, attempt, 'invalid', event.message ?? 'Worker reported an invalid result');
  if (event.status === 'failed')
    return issueFor(batch, run, attempt, 'invalid', 'Missing independent failure evidence');
  if (
    retryable(event) &&
    run.attempts.some(
      (a) => a !== attempt && a.identity.taskId === attempt.identity.taskId && a.groupGone && retryable(a)
    )
  )
    return issueFor(batch, run, attempt, event.status, 'Progress stall/OOM retry exhausted');
}

// A new writer owns no dispatch from the previous process. Until the exact
// attempt has been reconciled, keep its identity and do not return it to the queue.
export function recoverDispatches(batch, stateDir) {
  for (const run of batch.runs)
    for (const a of run.attempts) {
      if (!pending(a)) continue;
      if (a.status === 'running') a.status = 'unresolved';
      if (stateDir && !batch.issues.some((i) => i.attemptId === a.identity.attemptId && i.kind === 'failed')) {
        const { failure, problem, events } = readSignals(attemptDirectory(stateDir, a.identity), a.identity);
        if (failure) issueFor(batch, run, a, 'failed', failure.message);
        if (problem) issueFor(batch, run, a, 'invalid', problem.message);
        for (const event of events) if (event.kind === 'stopped') terminalIssue(batch, run, a, event);
      }
      issueFor(batch, run, a, 'unresolved', 'Awaiting the original host receipt');
    }
}
export const pendingPlan = (r) => r.status === 'pending' && !r.cancelled && !r.superseded;
export function pausedRun(batch) {
  if (batch.paused) return;
  const plans = batch.runs.filter(pendingPlan);
  return plans.every((r) => r.paused) ? plans[0] : undefined;
}
// Plans are committed together, one per suite, even for a selective resume.
export function hasAllPlans({ runs, suites }) {
  const planned = new Set(suites);
  return runs.length > 0 && runs.length === suites.length && runs.every((r) => planned.delete(r.suite));
}
// Only derive this after dispatch has stopped. Even retired plans can still
// owe a receipt, while a repaired stop can leave a historical failed run.
export function finalPhase(batch) {
  const { runs } = batch;
  if (batch.stopped) return (stopIssue(batch)?.kind ?? 'failed') === 'failed' ? 'failed' : 'blocked';
  if (runs.some((r) => r.attempts.some(pending))) return 'unresolved';
  if (runs.some((r) => r.status === 'blocked' && !r.superseded)) return 'blocked';

  const complete = hasAllPlans(batch);
  if (complete && runs.every((r) => r.status === 'passed' && !r.cancelled && !r.superseded)) return 'passed';
  if (complete && runs.some((r) => r.cancelled) && !runs.some(pendingPlan)) return 'cancelled';
  if (batch.paused || pausedRun(batch)) return 'paused';
  return 'incomplete';
}
export function runExitCode(batch, runId, interrupted) {
  if (interrupted) return 130;
  if (batch.phase === 'failed') return 1;
  if (batch.phase === 'blocked' || (!batch.runs.length && batch.hosts.some((h) => h.status === 'rejected'))) return 3;
  if (batch.phase === 'passed' || batch.runs.some((r) => r.runId === runId && r.status === 'passed')) return 0;
  return 4;
}
export function controllable(batch, run) {
  return !batch.paused && !batch.stopped && !run.paused && pendingPlan(run);
}
export function control(batch, { command, runId, now }, approved) {
  const run = runId && batch.runs.find((r) => r.runId === runId);
  if (runId && !run) throw Error('Unknown run ' + runId);
  const target = run || batch;
  if (command === 'pause') {
    if (batch.phase === 'passed' || run?.status === 'passed' || run?.cancelled)
      throw Object.assign(Error('Cannot pause a completed or cancelled plan'), { exitCode: 2 });
    target.paused = true;
    if (!run && !batch.stopped && batch.phase !== 'stopping') batch.phase = now ? 'stopping' : 'draining';
  } else if (command === 'cancel') {
    if (!run || run.status === 'passed') throw Error('Expected an incomplete run');
    run.cancelled = true;
  } else if (command === 'resume') {
    if (run?.cancelled || run?.superseded || run?.status === 'failed' || run?.status === 'blocked')
      throw Error('Plan cannot be resumed');
    if (batch.paused && run) throw Error('Resume the batch before this run');
    if (batch.stopped) {
      if (!approved?.length || (run && !approved.includes(run.suite)))
        throw Error('Failure stop requires an applicable repair');
      for (const item of batch.runs) if (!approved.includes(item.suite)) item.superseded = true;
      batch.stopped = false;
      delete batch.stopIssueId;
    }
    target.paused = false;
  } else throw Error('Unknown control');
}
export function remaining(batch, plans, selected) {
  const work = [];
  for (const run of batch.runs) {
    if (!controllable(batch, run) || (selected && !selected.has(run.runId))) continue;
    const plan = plans.get(run.runId);
    const unavailable = new Set(
      run.attempts.filter((a) => pending(a) || a.status === 'passed').map((a) => a.identity.taskId)
    );
    const retryHosts = new Map(run.attempts.filter(retryable).map((a) => [a.identity.taskId, a.identity.hostId]));
    for (const task of plan.tasks)
      if (!unavailable.has(task.taskId)) work.push({ plan, task, avoidHostId: retryHosts.get(task.taskId) });
  }
  return work;
}

export class Controller {
  constructor(ledger, batch, plans, transport = { executeTask, reconcileTask }) {
    Object.assign(this, { ledger, batch, plans, transport });
    this.inflight = new Map();
    this.started = new Set();
    for (const run of batch.runs)
      for (const a of run.attempts) {
        const task = plans.get(run.runId).tasks.find((t) => t.taskId === a.identity.taskId);
        if (task) this.started.add(task.leg);
      }
  }
  save() {
    this.ledger.save(this.batch);
  }
  occupied(host) {
    // A task channel can close while its process group is still running.
    // The worker fences earlier epochs on admission, not its own epoch.
    let used = host.active.length;
    for (const run of this.batch.runs)
      for (const a of run.attempts)
        if (
          a.identity.hostId === host.hostId &&
          a.identity.hostEpoch === host.hostEpoch &&
          pending(a) &&
          a.groupGone !== true &&
          !host.active.some((entry) => entry.attempt?.identity.attemptId === a.identity.attemptId)
        )
          ++used;
    return used;
  }
  abort(where = () => true) {
    for (const entry of this.inflight.values()) if (where(entry)) entry.stop.abort();
  }
  stopExecution() {
    // Leave read-only reconciliation and the reporting worker's receipt
    // channel open. Explicit cancellation, host loss and fatal errors still win.
    if (this.batch.stopped) this.abort((entry) => !entry.collectingReceipt);
  }
  change(options, approved) {
    control(this.batch, options, approved);
    if (options.command === 'resume') {
      if (options.runId) this.selected?.add(options.runId);
      else this.selected = undefined;
    }
    this.save();
    if (options.now || options.command === 'cancel')
      this.abort((e) => !options.runId || e.plan.runId === options.runId);
  }
  event(entry, event) {
    const { attempt, run } = entry;
    if (!same(attempt.identity, event.identity)) {
      issueFor(this.batch, run, attempt, 'invalid', 'Dispatch identity differs');
      this.abort();
      this.save();
      throw Error('Dispatch identity differs');
    }
    if (event.kind === 'progress') {
      attempt.progress = event.line;
      attempt.progressAt = Date.now();
      return;
    }
    try {
      this.ledger.transaction(() => {
        const fresh = event.seq === undefined || this.ledger.record(event);
        // A replay can repeat a journaled stop whose download never arrived.
        if (event.kind === 'stopped' && terminalIssue(this.batch, run, attempt, event)) entry.collectingReceipt = true;
        else if (!fresh) return;
        if (event.kind === 'failed') issueFor(this.batch, run, attempt, 'failed', event.message);
        if (event.kind === 'invalid') issueFor(this.batch, run, attempt, 'invalid', event.message);
        if (event.seq !== undefined) attempt.lastSeq = this.ledger.contiguous(attempt.identity.attemptId);
        if (event.kind === 'stopped') attempt.processStopped = true;
        this.save();
      });
    } catch (error) {
      this.fatal = error;
      this.abort();
      // A conflicting sequence is an evidence error. It cannot erase a
      // confirmed failure that arrived in the conflicting event.
      if (event.kind === 'failed') issueFor(this.batch, run, attempt, 'failed', event.message);
      issueFor(this.batch, run, attempt, 'invalid', error.message);
      this.save();
      throw error;
    }
    this.stopExecution();
  }
  start(host, plan, task, prior) {
    const run = this.batch.runs.find((r) => r.runId === plan.runId);
    if (
      !prior &&
      (!controllable(this.batch, run) ||
        (this.selected && !this.selected.has(run.runId)) ||
        !supportsNode(host.node, plan.suite) ||
        !host.ready ||
        host.removing ||
        !host.admitted ||
        this.occupied(host) >= host.slots ||
        run.attempts.some((a) => a.identity.taskId === task.taskId && (pending(a) || a.status === 'passed')))
    )
      throw Error('Task is not dispatchable');
    const attempt = prior ?? {
      identity: {
        runId: plan.runId,
        planDigest: run.planDigest,
        taskId: task.taskId,
        attemptId: id('attempt'),
        hostId: host.hostId,
        hostEpoch: host.hostEpoch,
      },
      alias: host.alias,
      status: 'running',
      timing: estimate(host, plan, task),
      startedAt: Date.now(),
    };
    const { identity } = attempt;
    const retry = run.attempts.some(
      (a) => a.identity.taskId === task.taskId && a.identity.attemptId !== identity.attemptId
    );
    if (!prior) {
      run.attempts.push(attempt);
      this.save(); // Durable authorization precedes every transport request.
      this.started.add(task.leg);
    }
    const entry = {
      plan,
      task,
      host,
      run,
      attempt,
      retry,
      collectingReceipt: !!prior,
      reconcilingAt: prior ? Date.now() : undefined,
      slots: host.slots,
      startedAt: attempt.startedAt,
      expectedMs: attempt.timing.expectedMs,
      stop: new AbortController(),
    };
    this.inflight.set(identity.attemptId, entry);
    host.active.push(entry);
    const dir = attemptDirectory(this.ledger.stateDir, identity);
    entry.done = Promise.resolve()
      .then(() => this.runAttempt(entry, dir, prior))
      .catch((error) => {
        this.fatal = error;
        this.abort();
      })
      .finally(() => {
        this.inflight.delete(identity.attemptId);
        host.active.splice(host.active.indexOf(entry), 1);
      });
    return entry.done;
  }
  async runAttempt(entry, dir, prior) {
    const { host, plan, task, attempt, stop } = entry;
    const identity = Object.freeze({ ...attempt.identity });
    const send = async (execute, automatic = false) => {
      entry.verified = undefined;
      try {
        return await execute({
          host,
          root: host.root,
          plan,
          task,
          identity,
          dir,
          automatic,
          signal: stop.signal,
          onTransfer: (ms) => {
            attempt.transferMs = (attempt.transferMs ?? 0) + ms;
          },
          onEvent: (event) => {
            if (automatic && event.kind === 'failed') entry.collectingReceipt = true;
            this.event(entry, event);
          },
          // Produced only by the controller-side verifier, never by a worker.
          onVerified: (record) => {
            entry.verified = record;
          },
        });
      } catch (error) {
        return { status: 'unresolved', error: error.message };
      }
    };
    const initial = await send(prior ? this.transport.reconcileTask : this.transport.executeTask);
    const lostAt = performance.now();
    this.finish(entry, initial, dir);
    if (prior || initial.lookup !== 'lost' || host.alias === 'local') return;

    // Keep the same entry and stop signal throughout a drain. A lookup
    // cannot launch work and never grants permission to retry by elapsed time.
    const current = () =>
      !stop.signal.aborted &&
      !this.fatal &&
      (entry.collectingReceipt || (!this.batch.stopped && attempt.status === 'unresolved')) &&
      !attempt.groupGone &&
      this.inflight.get(identity.attemptId) === entry &&
      same(attempt.identity, identity) &&
      this.hosts?.get(attempt.alias) === host &&
      host.alias === attempt.alias &&
      host.hostId === identity.hostId &&
      host.hostEpoch === identity.hostEpoch &&
      host.ready &&
      host.admitted;
    const last = LEASE_MS + PROBE_MS;
    for (const offset of [0, PROBE_MS, last]) {
      if (!current()) return;
      const delay = lostAt + offset - performance.now();
      if (offset === PROBE_MS && delay <= 0) continue;
      if (delay > 0) {
        try {
          await timers.setTimeout(Math.ceil(delay), undefined, { signal: stop.signal });
        } catch (error) {
          if (stop.signal.aborted) return;
          throw error;
        }
        if (!current()) return;
        if (offset === PROBE_MS && performance.now() >= lostAt + last) continue;
      }
      entry.reconcilingAt = Date.now();
      const reply = await send(this.transport.reconcileTask, true);
      // A late receipt still belongs to the authorized attempt. Never send
      // a cleanup acknowledgment through a replaced or cancelled channel.
      this.finish(entry, reply, dir, current());
      if (reply.lookup !== 'open' && reply.lookup !== 'lost') return;
    }
  }
  finish(entry, result, dir, release = true) {
    const { attempt, run, task, host, plan } = entry;
    const { identity } = attempt;
    const has = (kind) => this.batch.issues.some((i) => i.attemptId === identity.attemptId && i.kind === kind);
    let status = result.status;
    let reason = result.error;
    let groupGone = false;
    try {
      const signals = readSignals(dir, identity, !entry.verified?.events);
      if (signals.failure && !has('failed')) this.event(entry, { identity, kind: 'failed', ...signals.failure });
      if (signals.problem) throw signals.problem;
      if (status === 'failed' && !has('failed')) throw Error('Missing independent failure evidence');
      if (status === 'passed' || ['timeout', 'oom', 'interrupted', 'neverStarted'].includes(status)) {
        if (has('failed')) throw Error('Result contradicts a confirmed failure');
        if (status === 'passed') entry.verified ??= verifyAttempt(plan, task, identity, dir);
        const receipt = entry.verified?.receipt ?? verifyReceipt(plan, task, identity, dir, status);
        if (!same(receipt, result)) throw Error('Result differs from verified receipt');
      } else if (!['invalid', 'unresolved', 'failed'].includes(status)) throw Error('Unexpected result');
      else if (result.groupGone === true && !confirmedFailure(entry.verified?.failure)) {
        if (!same(verifyIncident(identity, dir, status), result)) throw Error('Result differs from verified incident');
      }
      const events = entry.verified?.events ?? signals.events;
      for (const event of events) this.event(entry, event);
      if (result.groupGone === true) {
        this.ledger.verifyJournal(attempt, events);
        groupGone = true;
      }
    } catch (error) {
      reason = error.message;
      issueFor(this.batch, run, attempt, confirmedFailure(error) ? 'failed' : 'invalid', reason);
    }
    if (has('failed')) status = 'failed';
    else if (has('invalid')) status = 'invalid';
    Object.assign(attempt, { status, endedAt: Date.now(), reason, groupGone });
    if (entry.reconcilingAt != null)
      attempt.reconcileMs = (attempt.reconcileMs ?? 0) + Math.max(0, attempt.endedAt - entry.reconcilingAt);
    if (status !== 'unresolved' && attempt.groupGone)
      this.batch.issues = this.batch.issues.filter(
        (i) => i.kind !== 'unresolved' || i.attemptId !== identity.attemptId
      );
    if (status !== 'unresolved' && !attempt.groupGone)
      issueFor(this.batch, run, attempt, 'unresolved', 'Missing process group receipt');
    if (status === 'passed') {
      run.verified = new Set(run.attempts.filter((a) => a.status === 'passed').map((a) => a.identity.taskId)).size;
      try {
        if (task.leg === 'latex' && plan.profile === 'release') {
          const group = plan.tasks.filter((t) => t.leg === 'latex' && t.shard === task.shard);
          const parts = group.map((t) =>
            run.attempts.find((a) => a.identity.taskId === t.taskId && a.status === 'passed')
          );
          if (parts.every(Boolean)) {
            const records = parts.map((a, i) =>
              a === attempt
                ? entry.verified
                : verifyAttempt(plan, group[i], a.identity, attemptDirectory(this.ledger.stateDir, a.identity))
            );
            checkLatexStreams(plan, records);
          }
        }
        if (run.verified === run.total && pendingPlan(run) && !run.attempts.some(pending)) {
          run.evidenceDigest = archive(this.ledger.stateDir, plan, run);
          run.status = 'passed';
        }
        observe(host, entry, attempt.endedAt - attempt.startedAt);
      } catch (error) {
        issueFor(this.batch, run, attempt, confirmedFailure(error) ? 'failed' : 'invalid', error.message);
      }
    } else if (retryable(attempt)) {
      terminalIssue(this.batch, run, attempt);
    } else if (['failed', 'unresolved', 'invalid'].includes(status)) {
      issueFor(this.batch, run, attempt, status, reason);
    } else if (!entry.stop.signal.aborted && !entry.retry && host.ready) {
      host.reason = 'unexpected interruption';
    } else if (!entry.stop.signal.aborted && entry.retry) host.admitted = false;
    this.save();
    this.stopExecution();
    if (release && status === 'passed' && attempt.groupGone && !this.batch.stopped && run.status !== 'blocked')
      host.release?.(entry.verified.receipt);
  }
  dispatch(hosts) {
    while (!this.fatal && !this.batch.stopped && !this.batch.paused) {
      const next = select(remaining(this.batch, this.plans, this.selected), hosts, this.started, (h) =>
        this.occupied(h)
      );
      if (!next) break;
      this.start(next.host, next.plan, next.task);
    }
  }
  async reconcile(host) {
    for (const run of this.batch.runs)
      for (const a of run.attempts) {
        if (!pending(a) || a.identity.hostId !== host.hostId || this.inflight.has(a.identity.attemptId)) continue;
        const plan = this.plans.get(run.runId);
        await this.start(
          host,
          plan,
          plan.tasks.find((t) => t.taskId === a.identity.taskId),
          a
        );
      }
  }
}
