/* global AbortController */
import { rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { prepareLocal, toolchain } from './prepare.mjs';
import { capacity, sampleResources } from './resources.mjs';
import { prepareRemote, cleanupRemote, openHost, executeTask } from './transport.mjs';
import { configure, eta, flushHistory, limitHost } from './scheduler.mjs';
import { Controller, finalPhase, remaining, pending } from './controller.mjs';
import { makePlan, commitPlans, exportPlan } from './planning.mjs';
import { digest, requirements } from './evidence.mjs';
import { id } from './ledger.mjs';
import { buildDigest } from './build.mjs';
import { DOM_NODE_RANGE, NODE_RANGE, supportsNode } from './runtime.mjs';

export function parseHost(value) {
  const result = /^([a-zA-Z0-9][a-zA-Z0-9_.-]*)(?::([1-9]\d*))?$/.exec(value);
  if (!result || (result[2] && !Number.isSafeInteger(Number(result[2]))))
    throw Error('Expected an SSH alias with an optional positive limit');
  return { alias: result[1], limit: result[2] ? Number(result[2]) : null };
}

async function canary(root, batch, host, stateDir, signal) {
  const plan = makePlan(batch, 'engine', 'probe', requirements(root, host.buildDigest));
  const task = plan.tasks.find((t) => t.leg === 'dir');
  const identity = {
    runId: plan.runId,
    planDigest: digest(plan),
    taskId: task.taskId,
    attemptId: id('probe'),
    hostId: host.hostId,
    hostEpoch: host.hostEpoch,
  };
  const dir = join(stateDir, 'diagnostic', identity.attemptId);
  let verified;
  const result = await executeTask({
    root: host.root,
    plan,
    task,
    identity,
    dir,
    signal,
    host,
    onVerified: (record) => {
      verified = record;
    },
  });
  if (signal?.aborted && result.groupGone && ['interrupted', 'neverStarted'].includes(result.status)) {
    rmSync(dir, { recursive: true, force: true });
    return null;
  }
  if (result.status !== 'passed') throw Error('Host probe ' + result.status + ' ' + (result.error ?? dir));
  const { report, runtime, receipt } = verified;
  const signature = digest([runtime.coverage, report.files[0].tests.map((t) => [t.names, t.state])]);
  host.release?.(receipt);
  rmSync(dir, { recursive: true, force: true });
  return signature;
}

export class Pool {
  constructor({ ledger, batch, root, paths, runId, development = false, cacheMode, onChange, probeLoad = false }) {
    Object.assign(this, { ledger, batch, root, paths, development, cacheMode, onChange });
    // Admission canaries use probe plans even on release hosts.
    this.probeLoad = probeLoad && batch.profile === 'probe';
    this.hosts = new Map();
    this.opening = new Map();
    this.plans = new Map(batch.runs.map((r) => [r.runId, ledger.plan(r.runId)]));
    for (const plan of this.plans.values()) exportPlan(ledger, plan);
    this.controller = new Controller(ledger, batch, this.plans);
    this.controller.hosts = this.hosts;
    if (runId) this.controller.selected = new Set([runId]);
    this.unavailable = [];
    this.lastSnapshot = 0;
  }
  snapshot() {
    const hosts = [...this.hosts.values()];
    this.batch.hosts = [
      ...this.unavailable,
      ...Array.from(this.opening.keys(), (alias) => ({ alias, status: 'preparing' })),
      ...hosts
        .filter((h) => !this.opening.has(h.alias))
        .map((h) => ({
          alias: h.alias,
          hostId: h.hostId,
          hostEpoch: h.hostEpoch,
          node: h.node,
          pnpm: h.pnpm,
          suites: h.suites,
          status: h.removing ? 'draining' : h.reconciled ? 'closed' : h.ready && h.admitted ? 'ready' : 'offline',
          lastRoundTripAt: h.lastRoundTripAt,
          active: h.active.length,
          slots: h.slots,
          limit: h.limit,
          suggestion: h.suggestion,
          cacheHit: !!h.cacheHit,
          prepareMs: h.prepareMs,
          cacheWriteFailed: !!h.cacheWriteFailed,
          rate: h.rate,
          speed: h.speed,
          reason: h.reason,
          resources: h.resources,
        })),
    ];
    this.batch.remainingMinutes =
      this.batch.paused ||
      this.batch.stopped ||
      !this.plans.size ||
      this.batch.runs.some((r) =>
        r.attempts.some(
          (a) => pending(a) && (a.status !== 'running' || !this.controller.inflight.has(a.identity.attemptId))
        )
      )
        ? null
        : eta(remaining(this.batch, this.plans, this.controller.selected), hosts);
    this.lastSnapshot = Date.now();
    this.onChange?.(this.batch);
  }
  live() {
    if (!this.closing) this.snapshot();
    return { ...this.batch, updatedAt: Date.now() };
  }
  add({ alias, limit }) {
    if (this.hosts.has(alias) || this.opening.has(alias)) throw Error('Duplicate host ' + alias);
    if (this.development && alias !== 'local') throw Error('Development runs are local');
    const stop = new AbortController();
    this.unavailable = this.unavailable.filter((x) => x.alias !== alias);
    const done = this.prepare(alias, limit, stop.signal)
      .catch(async (error) => {
        this.unavailable.push({ alias, status: stop.signal.aborted ? 'removed' : 'rejected', reason: error.message });
        const host = this.hosts.get(alias);
        if (host) await this.close(host);
      })
      .finally(() => {
        this.opening.delete(alias);
      });
    this.opening.set(alias, { stop, done });
    this.snapshot();
  }
  async prepare(alias, limit, signal) {
    const preparingAt = Date.now();
    const { root, batch, paths } = this;
    const input = { ...paths, alias, root, batchId: batch.batchId, commit: batch.repository.commit, signal };
    const build = this.development
      ? {
          root,
          stateDir: paths.stateDir,
          ...(await toolchain(root, signal)),
          buildDigest: buildDigest(root),
          resources: sampleResources(),
        }
      : await (alias === 'local' ? prepareLocal : prepareRemote)(input);
    try {
      await this.admit(alias, limit, signal, build, preparingAt);
    } catch (error) {
      // Before registration no task can own this new checkout, even if a
      // previous epoch on the same machine still has unresolved receipts.
      if (!this.hosts.has(alias) && !this.development)
        await this.discard({ alias, root: build.root, batchId: batch.batchId });
      throw error;
    }
  }
  async admit(alias, limit, signal, build, preparingAt) {
    const { root, batch, paths, controller } = this;
    if (
      !this.development &&
      (build.commit !== batch.repository.commit || build.tree !== batch.repository.tree || build.dirty)
    )
      throw Error('Wrong source on ' + alias);
    signal.throwIfAborted();
    let host;
    host = await openHost({
      ...build,
      stateDir: alias === 'local' && paths.workerStateDir ? paths.workerStateDir : build.stateDir,
      isolated: !this.development,
      alias,
      batchId: batch.batchId,
      probeSlots: this.probeLoad ? Math.min(capacity(build.resources), limit ?? Infinity) : undefined,
      signal,
      onEvent: (event) => {
        if (!host) return;
        if (this.probeLoad && host.admitted && !event.ready)
          this.failProbe(Error(event.error || 'Lost probe host lease'));
        if (event.closed) {
          host.admitted = false;
          controller.abort((entry) => entry.host === host && entry.attempt.status === 'unresolved');
          host.reason = event.error || 'Host channel closed';
        }
      },
    });
    if ([...this.hosts.values()].some((other) => other.hostId === host.hostId)) {
      await host.close();
      throw Error('Host already active');
    }
    this.hosts.set(alias, host);
    configure(host, paths.cache, limit, this.cacheMode);
    await controller.reconcile(host);
    for (let i = 0; !host.ready && i < 30; ++i) await sleep(100, undefined, { signal });
    if (!host.ready) throw Error('Host has outstanding work or no lease');
    if (batch.paused || batch.stopped) return;
    if (this.plans.size && !controller.inflight.size && !remaining(batch, this.plans, controller.selected).length) {
      // Fetching the last outstanding receipt can finish a batch. No new
      // dispatch means no admission probe racing against the final stop.
      host.reconciled = true;
      host.reason = 'reconciled';
      return;
    }
    host.suites = batch.suites.filter((suite) => supportsNode(host.node, suite));
    if (!host.suites.length)
      throw Error('Found Node ' + host.node + ', expected ' + (supportsNode(host.node) ? DOM_NODE_RANGE : NODE_RANGE));
    if (batch.buildDigest && batch.buildDigest !== host.buildDigest) throw Error('Inconsistent build on ' + alias);
    if (!Number.isSafeInteger(host.slots) || host.slots < 1)
      throw Error('Insufficient resources to start a soak worker on ' + alias);
    let signature;
    if (!this.development) {
      signature = await canary(root, batch, host, paths.stateDir, signal);
      signal.throwIfAborted();
      if (batch.signature && batch.signature !== signature) throw Error('Behavior changed on ' + alias);
    }
    if (batch.stopped || batch.paused) return;
    if (!host.ready) throw Error('Lost host lease during admission');
    if (!this.plans.size) {
      const plans = commitPlans(this.ledger, batch.batchId, root, host.buildDigest);
      Object.assign(batch, this.ledger.batch(batch.batchId));
      for (const plan of plans) this.plans.set(plan.runId, plan);
    }
    if (batch.buildDigest !== host.buildDigest) throw Error('Build differs from pinned plan');
    if (signature) batch.signature = signature;
    if (!this.development) {
      const { hostId, hostEpoch, root } = host;
      (batch.checkouts ??= []).push({ hostId, hostEpoch, root, local: alias === 'local' });
    }
    host.prepareMs = Math.max(0, Date.now() - preparingAt);
    host.admitted = true;
    batch.phase = 'running';
    this.snapshot();
    controller.save(); // Commit the checkout and admission before dispatch.
  }
  async discard(host) {
    try {
      if (host.alias === 'local') {
        const prefix = this.batch.batchId + '-';
        const name = basename(host.root);
        if (
          dirname(host.root) !== join(this.paths.stateDir, 'work') ||
          !name.startsWith(prefix) ||
          !/^[a-zA-Z0-9]{6}$/.test(name.slice(prefix.length))
        )
          throw Error('Not an isolated local checkout');
        rmSync(host.root, { force: true, recursive: true });
      } else await cleanupRemote({ ...host, project: this.paths.project });
      return true;
    } catch (error) {
      (this.batch.cleanup ??= []).push({ alias: host.alias, error: error.message });
      return false;
    }
  }
  async close(host) {
    host.admitted = false;
    flushHistory(host);
    this.hosts.delete(host.alias);
    try {
      if (this.probeLoad) this.probeIntervals = await host.close().catch((error) => this.failProbe(error));
      else await host.close();
      for (const issue of host.cleanup ?? []) (this.batch.cleanup ??= []).push({ alias: host.alias, ...issue });
      if (this.development) return;
      const owned = (this.batch.checkouts ?? []).filter(
        (c) => c.hostId === host.hostId && c.local === (host.alias === 'local') && c.hostEpoch <= host.hostEpoch
      );
      // A reconciliation-only checkout was never authorized to start tasks.
      if (!owned.some((c) => c.root === host.root)) await this.discard(host);
      for (const checkout of owned) {
        const pendingHere = this.batch.runs.some((r) =>
          r.attempts.some(
            (a) => pending(a) && a.identity.hostId === checkout.hostId && a.identity.hostEpoch === checkout.hostEpoch
          )
        );
        if (pendingHere) continue;
        if (await this.discard({ ...host, root: checkout.root }))
          this.batch.checkouts = this.batch.checkouts.filter((c) => c !== checkout);
      }
    } catch (error) {
      (this.batch.cleanup ??= []).push({ alias: host.alias, error: error.message });
    }
  }
  failProbe(error) {
    this.controller.fatal ??= error;
    this.batch.stopped = true;
  }
  fillProbe(host) {
    const active = host.ready && host.admitted && !host.removing && host.active.length;
    const running = active && !this.batch.paused && !this.batch.stopped;
    host.setProbeLoad(running ? Math.max(0, host.slots - this.controller.occupied(host)) : 0);
  }
  request(opts, approved) {
    const { command, action, alias, limit, now } = opts;
    if (command === 'host') {
      if (action === 'add') return this.add({ alias, limit });
      const host = this.hosts.get(alias);
      if (action === 'remove' && this.opening.has(alias)) this.opening.get(alias).stop.abort();
      else if (!host) throw Error('Inactive host ' + alias);
      else if (action === 'limit') limitHost(host, limit);
      else if (action === 'remove') {
        host.removing = true;
        if (now) this.controller.abort((entry) => entry.host === host);
      } else throw Error('Unknown host command');
    } else this.controller.change(opts, approved);
    this.snapshot();
    if (command === 'host') this.controller.save();
  }
  async run(hosts) {
    const { batch, controller } = this;
    batch.hosts = [];
    try {
      for (const host of hosts) this.add(host);
      for (;;) {
        if (controller.fatal) throw controller.fatal;
        const available = [...this.hosts.values()];
        for (const host of available)
          if (host.removing && !host.active.length) {
            await this.close(host);
            this.unavailable.push({ alias: host.alias, status: 'removed' });
          }
        if (this.plans.size) controller.dispatch([...this.hosts.values()]);
        if (this.probeLoad) for (const host of this.hosts.values()) this.fillProbe(host);
        if (this.onChange && Date.now() - this.lastSnapshot >= 1000) this.snapshot();
        if (!controller.inflight.size) {
          if (
            (batch.stopped || batch.paused) &&
            (!this.opening.size || !batch.runs.some((r) => r.attempts.some(pending)))
          )
            break;
          if (
            this.plans.size &&
            !remaining(batch, this.plans, controller.selected).length &&
            (!this.opening.size || !batch.runs.some((r) => r.attempts.some(pending)))
          )
            break;
          if (!this.opening.size) {
            const ready = [...this.hosts.values()].filter((h) => h.admitted);
            const work = remaining(batch, this.plans, controller.selected);
            if (!ready.length) {
              if (!this.unavailable.some((h) => h.status === 'removed')) break;
              if (batch.phase !== 'waiting') {
                batch.phase = 'waiting';
                this.snapshot();
                controller.save();
              }
            } else if (work.length) {
              const compatible = ready.filter((h) => work.some(({ plan }) => h.suites.includes(plan.suite)));
              if (!compatible.length) {
                // A mixed batch may outlive its only DOM-capable host. Leave
                // the remaining tasks untouched for a compatible resume.
                for (const h of ready) h.reason = 'Remaining tasks require Node ' + DOM_NODE_RANGE;
                break;
              }
              // No channel remains to release a slot. Keep the original
              // attempts for reconciliation when the host is admitted again.
              if (compatible.every((h) => controller.occupied(h) >= h.slots)) break;
            }
          }
        }
        await sleep(100);
      }
    } finally {
      this.closing = true;
      if (this.probeLoad) for (const host of this.hosts.values()) host.setProbeLoad(0);
      for (const item of this.opening.values()) item.stop.abort();
      await Promise.allSettled([...this.opening.values()].map((o) => o.done));
      controller.abort();
      await Promise.allSettled([...controller.inflight.values()].map((e) => e.done));
      // Even if the ledger is full, finish fencing our own workers.
      try {
        this.snapshot();
      } finally {
        await Promise.all([...this.hosts.values()].map((h) => this.close(h)));
      }
      for (const h of batch.hosts) if (h.status === 'ready') h.status = 'closed';
      batch.remainingMinutes = null;
      batch.phase = finalPhase(batch);
      controller.save();
    }
    if (this.probeLoad && controller.fatal) throw controller.fatal;
    return batch;
  }
}
