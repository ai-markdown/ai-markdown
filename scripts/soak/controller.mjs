/* global AbortController */
import { isDeepStrictEqual as same } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { attemptDirectory, id } from './ledger.mjs';
import { confirmedFailure, verifyAttempt, verifyReceipt } from './evidence.mjs';
import { archive } from './planning.mjs';
import { estimate, observe, select } from './scheduler.mjs';
import { executeTask, reconcileTask } from './transport.mjs';
import { checkLatexStreams } from './coverage.mjs';
import { supportsNode } from './runtime.mjs';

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
  if (kind === 'failed') {
    batch.stopped = true;
    batch.phase = 'stopping';
    run.status = 'failed';
  } else if (kind !== 'unresolved' && run.status !== 'failed') run.status = 'blocked';
  return issue;
}
// A failure may reach disk just before the worker loses its reporting pipe.
// Only evidence bound to this dispatch can stop the batch. This read never
// certifies a successful result or authorizes a retry.
function localFailure(dir, identity, verifiedJournal = false) {
  for (const name of ['failure.json', 'reporter-failure.json', 'counterexample.json']) {
    const file = join(dir, name);
    if (!existsSync(file)) continue;
    try {
      const item = JSON.parse(readFileSync(file, 'utf8'));
      if (same(item?.identity, identity)) return item;
    } catch {
      /* The original attempt remains subject to full verification. */
    }
  }
  if (verifiedJournal) return;
  const journal = join(dir, 'events.jsonl');
  if (existsSync(journal)) {
    for (const line of readFileSync(journal, 'utf8').split('\n').slice(0, -1)) {
      try {
        const item = JSON.parse(line);
        if (item?.kind === 'failed' && same(item.identity, identity)) return item;
      } catch {
        /* A truncated journal cannot erase an independently recorded failure. */
      }
    }
  }
}

// A new writer owns no dispatch from the previous process. Until the exact
// attempt has been reconciled, keep its identity and do not return it to the queue.
export function recoverDispatches(batch, stateDir) {
  for (const run of batch.runs)
    for (const a of run.attempts) {
      if (!pending(a)) continue;
      if (a.status === 'running') a.status = 'unresolved';
      if (stateDir && !batch.issues.some((i) => i.attemptId === a.identity.attemptId && i.kind === 'failed')) {
        const failure = localFailure(attemptDirectory(stateDir, a.identity), a.identity);
        if (failure) issueFor(batch, run, a, 'failed', failure.message);
      }
      issueFor(batch, run, a, 'unresolved', 'Awaiting the original host receipt');
    }
}
export function controllable(batch, run) {
  return !batch.paused && !batch.stopped && !run.paused && !run.cancelled && run.status === 'pending';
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
    }
    target.paused = false;
  } else throw Error('Unknown control');
}
export function remaining(batch, plans, selected) {
  const work = [];
  for (const run of batch.runs) {
    if (!controllable(batch, run) || run.superseded || (selected && !selected.has(run.runId))) continue;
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
  abort(where = () => true) {
    for (const entry of this.inflight.values()) if (where(entry)) entry.stop.abort();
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
    if (!same(attempt.identity, event.identity)) throw Error('Dispatch identity differs');
    if (event.kind === 'progress') {
      attempt.progress = event.line;
      attempt.progressAt = Date.now();
      return;
    }
    try {
      this.ledger.transaction(() => {
        if (event.seq !== undefined && !this.ledger.record(event)) return;
        if (event.kind === 'failed') issueFor(this.batch, run, attempt, 'failed', event.message);
        if (event.seq !== undefined) attempt.lastSeq = this.ledger.contiguous(attempt.identity.attemptId);
        if (event.kind === 'stopped') attempt.processStopped = true;
        this.save();
      });
    } catch (error) {
      this.fatal = error;
      this.abort();
      // A conflicting sequence is an evidence error. It cannot erase a
      // confirmed failure that arrived in the conflicting event.
      if (event.kind === 'failed') {
        issueFor(this.batch, run, attempt, 'failed', event.message);
        this.save();
      }
      throw error;
    }
    if (this.batch.stopped) this.abort();
  }
  start(host, plan, task, prior) {
    const run = this.batch.runs.find((r) => r.runId === plan.runId);
    if (
      !prior &&
      (!controllable(this.batch, run) ||
        (this.selected && !this.selected.has(run.runId)) ||
        run.superseded ||
        !supportsNode(host.node, plan.suite) ||
        !host.ready ||
        host.removing ||
        !host.admitted ||
        host.active.length >= host.slots ||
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
    const retry = run.attempts.some((a) => a.identity.taskId === task.taskId);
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
      reconcilingAt: prior ? Date.now() : undefined,
      slots: host.slots,
      startedAt: attempt.startedAt,
      expectedMs: attempt.timing.expectedMs,
      stop: new AbortController(),
    };
    this.inflight.set(identity.attemptId, entry);
    host.active.push(entry);
    const dir = attemptDirectory(this.ledger.stateDir, identity);
    const execute = prior ? this.transport.reconcileTask : this.transport.executeTask;
    entry.done = Promise.resolve()
      .then(() =>
        execute({
          host,
          root: host.root,
          plan,
          task,
          identity,
          dir,
          signal: entry.stop.signal,
          onTransfer: (ms) => {
            attempt.transferMs = (attempt.transferMs ?? 0) + ms;
          },
          onEvent: (event) => this.event(entry, event),
          // Produced only by the controller-side verifier, never by a worker.
          onVerified: (record) => {
            entry.verified = record;
          },
        })
      )
      .catch((error) => ({ status: 'unresolved', error: error.message }))
      .then((receipt) => this.finish(entry, receipt, dir))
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
  finish(entry, result, dir) {
    const { attempt, run, task, host, plan } = entry;
    const { identity } = attempt;
    const knownFailure = this.batch.issues.some((i) => i.attemptId === identity.attemptId && i.kind === 'failed');
    let status = knownFailure ? 'failed' : result.status;
    let reason = result.error;
    try {
      if (!knownFailure) {
        const failure = localFailure(dir, identity, !!entry.verified);
        if (failure) {
          issueFor(this.batch, run, attempt, 'failed', failure.message);
          status = 'failed';
        }
      }
      if (status === 'passed') entry.verified ??= verifyAttempt(plan, task, identity, dir);
      else if (['timeout', 'oom', 'interrupted', 'neverStarted'].includes(status))
        verifyReceipt(plan, task, identity, dir, status);
      else if (!['invalid', 'unresolved', 'failed'].includes(status)) throw Error('Unexpected result');
      if (existsSync(join(dir, 'events.jsonl'))) {
        const events =
          entry.verified?.events ??
          readFileSync(join(dir, 'events.jsonl'), 'utf8')
            .trimEnd()
            .split('\n')
            .map((line) => JSON.parse(line));
        for (const event of events) this.event(entry, event);
        if (events.some((e) => e.kind === 'failed')) status = 'failed';
        if (attempt.lastSeq !== events.length) throw Error('Mismatched journal');
      }
    } catch (error) {
      if (status !== 'failed') status = confirmedFailure(error) ? 'failed' : 'invalid';
      reason = error.message;
    }
    if (this.batch.issues.some((i) => i.attemptId === identity.attemptId && i.kind === 'failed')) status = 'failed';
    Object.assign(attempt, { status, endedAt: Date.now(), reason, groupGone: result.groupGone === true });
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
        if (run.verified === run.total && !run.cancelled && run.status === 'pending' && !run.attempts.some(pending)) {
          run.evidenceDigest = archive(this.ledger.stateDir, plan, run);
          run.status = 'passed';
        }
        observe(host, entry, attempt.endedAt - attempt.startedAt);
      } catch (error) {
        issueFor(this.batch, run, attempt, confirmedFailure(error) ? 'failed' : 'invalid', error.message);
      }
    } else if (retryable(attempt)) {
      if (run.attempts.filter((a) => a.identity.taskId === task.taskId && retryable(a)).length >= 2)
        issueFor(this.batch, run, attempt, status, 'Progress stall/OOM retry exhausted');
    } else if (['failed', 'unresolved', 'invalid'].includes(status)) {
      issueFor(this.batch, run, attempt, status, reason);
    } else if (!entry.stop.signal.aborted && !entry.retry && host.ready) {
      host.reason = 'unexpected interruption';
    } else if (!entry.stop.signal.aborted && entry.retry) host.admitted = false;
    this.save();
    if (this.batch.stopped) this.abort();
    if (status === 'passed' && attempt.groupGone && !this.batch.stopped && run.status !== 'blocked')
      host.release?.(entry.verified.receipt);
  }
  dispatch(hosts) {
    while (!this.fatal && !this.batch.stopped && !this.batch.paused) {
      const next = select(remaining(this.batch, this.plans, this.selected), hosts, this.started);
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
