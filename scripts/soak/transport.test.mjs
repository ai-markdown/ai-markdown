/* global process, AbortController, AbortSignal */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  symlinkSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { digest, requirements, verifyReceipt } from './evidence.mjs';
import { LEGS, legSuite, expandTasks, profileParameters } from './soak-contract.mjs';
import { openHost, executeTask, reconcileTask, runCommand } from './transport.mjs';
import { heartbeat, LEASE_MS, PROBE_MS } from './worker-heartbeat.mjs';
import { bundle, workerCommand, prepareRemote, cleanupRemote } from './worker-remote.mjs';
import { perform, taskEnv, releaseOriginals, indexFile } from './worker-attempt.mjs';
import { claimHost, dispatch } from './worker-state.mjs';
import { Pool } from './pool.mjs';
import { Controller, newBatch, recoverDispatches, stopIssue } from './controller.mjs';
import { Ledger, attemptDirectory } from './ledger.mjs';
import { commitPlans } from './planning.mjs';
import { progressReader, supervise } from './supervisor.mjs';

const repository = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
function scratch(t) {
  const directory = mkdtempSync(join(tmpdir(), 'soak-transport-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
function fixture(t) {
  const root = scratch(t);
  const file = join(root, 'node_modules/vitest/vitest.mjs');
  mkdirSync(dirname(file), { recursive: true });
  mkdirSync(join(root, 'packages/engine'), { recursive: true });
  writeFileSync(
    file,
    `import {writeFileSync,renameSync} from 'node:fs';
    const {identity,dir}=JSON.parse(process.env.SOAK_TASK);
    const key=identity.attemptId;
    if(key.startsWith('failure')){
      const path=dir+'/failure.json';
      writeFileSync(path+'.tmp',JSON.stringify({identity,kind:'property',message:'initial failure'}),{flush:true});
      renameSync(path+'.tmp',path);
    }
    if(key==='unknown')process.kill(process.pid,'SIGKILL');
    if(key==='invalid')process.exit(1);
    console.log('[hb] phase=live done=1/2');
    setInterval(()=>{},1000);`
  );
  const buildDigest = '0'.repeat(64);
  const batchId = 'batch';
  const local = { stateDir: join(root, 'state'), root, batchId, buildDigest, pnpm: '11.20.0' };
  const plan = {
    schemaVersion: 3,
    batchId,
    suite: 'engine',
    runId: 'run',
    profile: 'probe',
    runKind: 'replay',
    repository: { commit: 'diagnostic', tree: 'probe', dirty: true },
    shards: 1,
    seedBase: 9210500,
    shortSeedBase: 9212500,
    legs: LEGS.filter((leg) => legSuite(leg) === 'engine'),
    parameters: profileParameters('probe'),
    requirements: requirements(repository, buildDigest),
  };
  plan.tasks = expandTasks(plan);
  const task = plan.tasks[0];
  const options = (host, attemptId) => ({
    root,
    plan,
    task,
    identity: {
      runId: plan.runId,
      planDigest: digest(plan),
      taskId: task.taskId,
      attemptId,
      hostId: host.hostId,
      hostEpoch: host.hostEpoch,
    },
    host,
    dir: join(root, 'attempts', attemptId),
    stallMs: 5000,
  });
  return { local, options };
}
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

test('remote cleanup requires a completed dispatch, matching success and no late evidence', (t) => {
  const { local, options } = fixture(t);
  const host = claimHost(local.stateDir, local.batchId);
  try {
    host.refresh(Date.now() + 60000, true);
    const { identity, plan } = options(host, 'acknowledged');
    const dir = join(local.stateDir, 'worker-attempts', digest(identity.attemptId));
    mkdirSync(dir, { recursive: true });
    const request = { stateDir: local.stateDir, dir, identity, plan, action: 'start' };
    const ticket = dispatch(request);
    const files = ['task.log', 'runtime.json', 'events.jsonl', 'vitest.json'].map((name) => {
      writeFileSync(join(dir, name), 'original');
      return indexFile(dir, name);
    });
    const save = (status) => {
      const receipt = { identity, status, groupGone: true, files };
      writeFileSync(join(dir, 'attempt.json'), JSON.stringify(receipt));
      return { identity, seal: digest(receipt) };
    };
    const collect = (ack) => releaseOriginals(local.stateDir, host, ack);
    const ack = save('passed');
    assert.throws(() => collect(ack), /Unconfirmed remote attempt/);
    ticket.finish();
    ticket.close();
    assert.throws(() => collect(save('failed')), /Unconfirmed remote receipt/);
    save('passed');
    assert.throws(() => collect({ ...ack, seal: 'wrong' }), /Unconfirmed remote receipt/);
    writeFileSync(join(dir, 'failure.json'), 'late');
    assert.throws(() => collect(ack), /Unexpected remote evidence/);
    assert.equal(readdirSync(dir).length, 6);
    rmSync(join(dir, 'failure.json'));
    collect(ack);
    assert.ok(!existsSync(dir));
    const duplicate = dispatch(request);
    assert.equal(duplicate.mode, 'existing');
    duplicate.close();
  } finally {
    host.close();
  }
});

test('bidirectional probes: duplicate, one-way traffic and late echoes cannot revive an expired lease', () => {
  const sent = [],
    renewed = [];
  let time = 0,
    expiries = 0;
  const h = heartbeat({
    send: (m) => sent.push(m),
    renew: (v) => renewed.push(v),
    expire: () => expiries++,
    now: () => time,
  });
  try {
    h.probe();
    h.receive({ pong: 1 });
    h.receive({ pong: 1 });
    h.receive({ ping: 5 });
    assert.deepEqual(sent, [{ ping: 1 }, { pong: 5 }]);
    h.probe();
    time = PROBE_MS;
    h.probe();
    assert.deepEqual(renewed, [true, false]);
    h.receive({ pong: 2 });
    h.receive({ pong: 3 });
    assert.deepEqual(renewed, [true, false, true]);
    time += LEASE_MS;
    h.receive({ pong: 3 });
    h.probe();
    assert.equal(expiries, 1);
    assert.deepEqual(renewed, [true, false, true]);
  } finally {
    h.close();
  }
});

test('a silent task expires at the last round trip plus its lease, between scheduled probes', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'] });
  let expired = 0;
  const beat = heartbeat({ send: () => {}, now: Date.now, expire: () => expired++ });
  try {
    beat.probe();
    t.mock.timers.tick(900);
    beat.receive({ pong: 1 });
    t.mock.timers.tick(LEASE_MS - 1);
    assert.equal(expired, 0);
    t.mock.timers.tick(1);
    assert.equal(expired, 1);
  } finally {
    beat.close();
  }
});

test('supervisor gates launch, reaps a stubborn grandchild and preserves the outer timeout', async (t) => {
  const root = scratch(t);
  const defaults = { root, command: process.execPath, log: join(root, 'build.log'), timeoutMs: 5000 };
  const result = await runCommand({ ...defaults, args: ['-e', 'process.exit(0)'] });
  assert.equal(result.status, 'passed');
  const cancel = new AbortController();
  const skipped = await runCommand({
    ...defaults,
    args: ['-e', 'require("fs").writeFileSync("ran","")'],
    signal: cancel.signal,
    onStart: () => cancel.abort(),
  });
  assert.equal(skipped.status, 'interrupted');
  assert.ok(!existsSync(join(root, 'ran')));
  const child = 'process.on("SIGTERM",()=>{});require("fs").writeFileSync("ready","yes");setInterval(()=>{},1000)';
  const launch =
    'require("node:child_process").spawn(process.execPath,["-e",' + JSON.stringify(child) + '],{stdio:"ignore"})';
  const timed = await runCommand({ ...defaults, args: ['-e', launch], timeoutMs: 1200, graceMs: 100 });
  assert.equal(timed.status, 'timeout');
  assert.ok(timed.groupGone && existsSync(join(root, 'ready')));
});

test('a revoked lease during the durable startup writes keeps the command behind its launch gate', async (t) => {
  const { local, options } = fixture(t);
  const host = await openHost(local);
  t.after(() => host.close());
  const task = options(host, 'failure-stale');
  const stop = new AbortController();
  const db = new DatabaseSync(join(local.stateDir, 'worker.sqlite'));
  try {
    const result = await perform(
      { ...local, ...task, action: 'start' },
      {
        signal: stop.signal,
        abort: () => stop.abort(),
        permission: async () => {},
        send: ({ event }) => {
          if (event.kind === 'started') db.exec('UPDATE lease SET ready=0,expires=0');
        },
      }
    );
    assert.equal(result.status, 'interrupted');
    assert.ok(result.groupGone);
    assert.ok(!existsSync(join(task.dir, 'failure.json')));
    verifyReceipt(task.plan, task.task, task.identity, task.dir, 'interrupted');
  } finally {
    db.close();
  }
});

test('the launcher reaps its group after a supervisor crash', async (t) => {
  const root = scratch(t);
  const file = join(root, 'group');
  const url = new URL('./supervisor.mjs', import.meta.url).href;
  const code =
    `import {supervise} from '` +
    url +
    `';
    import {writeFileSync} from 'node:fs';
    await supervise({root:process.cwd(),command:process.execPath,
      args:['-e','require("node:fs").writeFileSync("ready","true");setInterval(()=>{},1000)'],
      log:'task.log',timeoutMs:10000,onStart:({pid})=>writeFileSync('group',String(pid))});`;
  const supervisor = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: root });
  const done = once(supervisor, 'exit');
  t.after(() => supervisor.kill('SIGKILL'));
  for (let i = 0; i < 200 && !existsSync(join(root, 'ready')); ++i) await sleep(20);
  assert.ok(existsSync(join(root, 'ready')));
  const pid = Number(readFileSync(file, 'utf8'));
  supervisor.kill('SIGKILL');
  await done;
  for (let i = 0; i < 200; ++i) {
    try {
      process.kill(-pid, 0);
    } catch (error) {
      if (error.code === 'ESRCH') return;
      if (error.code !== 'EPERM') throw error;
    }
    await sleep(20);
  }
  assert.fail('orphan process group survived the supervisor');
});

test('only abandoned probes can retire without a controller receipt, after both processes disappear', async (t) => {
  const stateDir = scratch(t),
    batchId = 'batch';
  const group = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { detached: true });
  const exited = once(group, 'exit');
  t.after(() => group.kill('SIGKILL'));
  const claim = () => claimHost(stateDir, batchId);
  const refresh = (host) => host.refresh(Date.now() + LEASE_MS, true);
  const url = new URL('./worker-state.mjs', import.meta.url).href;
  function abandon(host, profile, pid) {
    const request = {
      stateDir,
      dir: join(stateDir, profile),
      action: 'start',
      plan: { batchId, profile },
      identity: { hostId: host.hostId, hostEpoch: host.hostEpoch, attemptId: profile + '-' + host.hostEpoch },
    };
    execFileSync(process.execPath, [
      '--input-type=module',
      '-e',
      `import {dispatch} from '` +
        url +
        `';
      const ticket=dispatch(` +
        JSON.stringify(request) +
        `);
      if(` +
        pid +
        `)ticket.launching(` +
        pid +
        `);
      ticket.close();`,
    ]);
  }
  let host = claim();
  try {
    assert.ok(refresh(host));
    abandon(host, 'probe', group.pid);
    host.close();
    host = claim();
    assert.equal(refresh(host), false);
    group.kill('SIGKILL');
    await exited;
    assert.ok(refresh(host));
    abandon(host, 'probe', 0);
    host.close();
    host = claim();
    assert.ok(refresh(host));
    abandon(host, 'release', 0);
    host.close();
    host = claim();
    assert.equal(refresh(host), false);
  } finally {
    host.close();
  }
});

test('isolated local workers run only the prepared checkout', async (t) => {
  const { local, options } = fixture(t);
  const isolated = { ...local, isolated: true };
  await assert.rejects(openHost(isolated), /worker\.mjs/);
  symlinkSync(join(repository, 'scripts'), join(local.root, 'scripts'));
  const host = await openHost(isolated);
  t.after(() => host.close());
  const result = await executeTask({ ...options(host, 'invalid'), root: join(local.root, 'absent') });
  assert.equal(result.status, 'invalid');
  assert.equal(result.exitCode, 1);
});

test('a comparison probe fills only spare slots while real tasks are running', () => {
  const batch = newBatch({}, null, [], 'probe');
  const pool = new Pool({ batch, probeLoad: true });
  let load;
  const host = {
    hostId: 'local',
    hostEpoch: 1,
    ready: true,
    admitted: true,
    setProbeLoad: (count) => (load = count),
  };
  function check(slots, running, expected) {
    host.slots = slots;
    host.active = Array.from({ length: running }, () => ({}));
    pool.fillProbe(host);
    assert.equal(load, expected);
  }
  check(14, LEGS.length, 3);
  check(4, 4, 0);
  check(4, 1, 3);
  check(4, 0, 0);
  check(1, 1, 0);
  // A canary runs during admission, before the host can take comparison work.
  host.admitted = false;
  check(4, 1, 0);
  host.admitted = true;

  // A lost task channel can still occupy a slot until its receipt arrives.
  const identity = { hostId: host.hostId, hostEpoch: host.hostEpoch, attemptId: 'lost' };
  batch.runs.push({ attempts: [{ identity, status: 'unresolved', groupGone: false }] });
  check(4, 1, 2);
  check(1, 2, 0);
  check(4, 1, 2);
  batch.paused = true;
  check(4, 1, 0);
});

test('only an opted-in comparison fills slots after dispatch and resets them before closing', async () => {
  async function run(profile, probeLoad, fail = false) {
    const batch = newBatch({}, null, [], profile);
    const pool = new Pool({ batch, probeLoad, development: true, ledger: { save() {} } });
    const calls = [];
    const host = {
      alias: 'local',
      ready: true,
      admitted: true,
      slots: 4,
      active: [],
      setProbeLoad: (count) => calls.push(count),
      async close() {
        calls.push('close');
        if (fail) throw Error('Probe load failed');
        return [{ startedAt: 10, endedAt: 20 }];
      },
    };
    pool.hosts.set(host.alias, host);
    // Simulate a single dispatch turn without starting any supervised tasks.
    pool.plans.set('run', { profile });
    pool.controller.dispatch = () => host.active.push({ plan: pool.plans.get('run') });
    await pool.run([]);
    assert.equal(batch.cleanup, undefined);
    assert.deepEqual(
      pool.probeIntervals,
      profile === 'probe' && probeLoad ? [{ startedAt: 10, endedAt: 20 }] : undefined
    );
    return calls;
  }
  assert.deepEqual(await run('probe', true), [3, 0, 'close']);
  await assert.rejects(run('probe', true, true), /Probe load failed/);
  assert.deepEqual(await run('probe', false), ['close']);
  for (const profile of ['release', 'smoke', 'baseline']) assert.deepEqual(await run(profile, true), ['close']);
});

test('a probe host bounds its load and closes even with live worker threads', async (t) => {
  const { local } = fixture(t);
  const source = join(repository, 'scripts/soak');
  const dir = join(local.root, 'scripts/soak');
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(source, 'worker.mjs'), join(dir, 'worker.mjs'));
  for (const file of ['worker-state.mjs', 'worker-heartbeat.mjs', 'worker-attempt.mjs'])
    symlinkSync(join(source, file), join(dir, file));
  // A live thread still loading its inputs must stop without recording occupancy.
  writeFileSync(
    join(dir, 'probe-load.mjs'),
    `import { parentPort } from 'node:worker_threads';
    import { appendFileSync } from 'node:fs';
    parentPort.on('message', () => {});
    appendFileSync('started', 'x');`
  );
  const host = await openHost({ ...local, isolated: true, probeSlots: 2 });
  try {
    for (const invalid of [-1, 0.5, 2]) assert.throws(() => host.setProbeLoad(invalid), /Invalid probe load/);
    host.setProbeLoad(1);
    host.setProbeLoad(1);
    await t.waitFor(() => assert.equal(readFileSync(join(local.root, 'started'), 'utf8'), 'x'), { timeout: 5000 });
  } finally {
    assert.deepEqual(await host.close(), []);
  }
  assert.equal(host.ready, false);
  const next = await openHost(local);
  try {
    assert.equal(next.hostId, host.hostId);
    assert.ok(next.hostEpoch > host.hostEpoch);
    assert.equal(next.setProbeLoad, undefined);
  } finally {
    await next.close();
  }
});

test('original host serializes acceptance, stale starts and permanent negative receipts', async (t) => {
  const { local, options } = fixture(t);
  const host = await openHost(local);
  t.after(() => host.close());
  await assert.rejects(openHost(local), /already occupied/);
  const old = options(host, 'missing');
  const receipt = await reconcileTask(old);
  assert.equal(receipt.status, 'neverStarted', receipt.error);
  assert.equal((await executeTask(old)).status, 'neverStarted');
  verifyReceipt(old.plan, old.task, old.identity, old.dir, 'neverStarted');
  await host.close();
  const next = await openHost(local);
  t.after(() => next.close());
  assert.equal(host.hostId, next.hostId);
  assert.ok(host.hostEpoch < next.hostEpoch);
  const delayed = { ...options(host, 'late'), host: next };
  assert.equal((await executeTask(delayed)).status, 'unresolved');
  assert.equal((await reconcileTask(delayed)).status, 'neverStarted');
  const replaced = { ...delayed, identity: { ...delayed.identity, hostId: 'reinstalled' } };
  assert.equal((await reconcileTask(replaced)).status, 'unresolved');
});

test('failure before shrink survives immediate cancellation, dropped receipt and replay', async (t) => {
  const { local, options } = fixture(t);
  const host = await openHost(local);
  t.after(() => host.close());
  const task = options(host, 'failure');
  const ac = new AbortController(),
    events = [];
  const result = await executeTask({
    ...task,
    signal: ac.signal,
    onEvent: (event) => {
      events.push(event);
      if (event.kind === 'failed') ac.abort();
    },
  });
  assert.equal(result.status, 'failed', result.error);
  assert.ok(result.groupGone);
  const journal = events.filter((e) => e.seq);
  assert.deepEqual(
    journal.map((e) => e.kind),
    ['accepted', 'started', 'failed', 'stopping', 'stopped']
  );
  assert.equal(read(join(task.dir, 'failure.json')).message, 'initial failure');
  const recovered = [];
  assert.equal((await reconcileTask({ ...task, onEvent: (e) => recovered.push(e) })).status, 'failed');
  assert.deepEqual(journal, recovered);
  assert.equal((await executeTask(task)).status, 'failed');
});

test('only advancing phase counters count as progress, including split and noisy writes', (t) => {
  const log = join(scratch(t), 'task.log');
  const readProgress = progressReader(log);
  const write = (line) => {
    appendFileSync(log, line);
    return readProgress();
  };
  assert.equal(
    write('[hb] phase=fragment done=1222980/1222980 final\n'),
    '[hb] phase=fragment done=1222980/1222980 final'
  );
  assert.equal(write('[hb] phase=name done=29'), undefined);
  assert.equal(write('5408/305319\n' + 'noise\n'.repeat(12000)), '[hb] phase=name done=295408/305319');
  assert.equal(write('[hb] phase=name done=298208/305319\n'), '[hb] phase=name done=298208/305319');
  assert.equal(write('[hb] phase=name done=298208/305319 elapsed=2450s\n[hb] phase=name done=42\n'), undefined);
  assert.equal(write('[hb] phase=fragment done=1222980/1222980\n[hb] phase=name done=400000/305319\n'), undefined);
  assert.equal(write('[hb] phase=live\n[hb] phase=unknown done=0\n'), undefined);
  assert.equal(write('[hb] phase=bfs-baseline done=16\n'), '[hb] phase=bfs-baseline done=16');
  assert.equal(readProgress(), undefined);
});

test('a progressing task can outlive its inactivity window while a repeated counter eventually stops', async (t) => {
  const root = scratch(t);
  const run = (log, body) =>
    supervise({
      root,
      log: join(root, log),
      command: process.execPath,
      stallMs: 1300,
      args: ['-e', body],
    });
  const moving = await run(
    'moving.log',
    `let i=0; const id=setInterval(()=>{
    console.log('[hb] phase=live done='+ ++i);
    if(i===10)clearInterval(id)
  },200)`
  );
  assert.equal(moving.status, 'passed', moving.error);
  const stuck = await run(
    'stuck.log',
    `setInterval(()=>console.log('[hb] phase=live done=1 at='+Date.now()),100);
    setTimeout(()=>process.exit(1),4000)`
  );
  assert.equal(stuck.status, 'timeout', stuck.error);
  assert.ok(stuck.groupGone);
});

test('known interruptions are replayable, arbitrary exits do not use the timeout allowance', async (t) => {
  const { local, options } = fixture(t);
  const host = await openHost(local);
  t.after(() => host.close());
  const timed = options(host, 'timeout');
  const r = await executeTask({ ...timed, stallMs: 300 });
  assert.equal(r.status, 'timeout', r.error);
  verifyReceipt(timed.plan, timed.task, timed.identity, timed.dir, 'timeout');
  assert.equal((await reconcileTask(timed)).status, 'timeout');
  const unknown = await executeTask(options(host, 'unknown'));
  assert.equal(unknown.status, 'unresolved');
  assert.equal((await executeTask(options(host, 'invalid'))).status, 'invalid');
  const stopped = options(host, 'stop');
  const ac = new AbortController();
  const interrupted = await executeTask({
    ...stopped,
    signal: ac.signal,
    onEvent: (event) => {
      if (event.kind === 'progress') ac.abort();
    },
  });
  assert.equal(interrupted.status, 'interrupted', interrupted.error);
  verifyReceipt(stopped.plan, stopped.task, stopped.identity, stopped.dir, 'interrupted');
  writeFileSync(join(stopped.dir, 'task.log'), 'corrupted');
  assert.equal((await reconcileTask(stopped)).status, 'invalid');
});

test('host channel closure stops live task even while its own channel is healthy', async (t) => {
  const { local, options } = fixture(t);
  const host = await openHost(local);
  t.after(() => host.close());
  const result = await executeTask({
    ...options(host, 'disconnect'),
    onEvent: (e) => {
      if (e.kind === 'started') void host.close();
    },
  });
  assert.equal(result.status, 'interrupted', result.error);
  assert.equal(result.groupGone, true);
});

test('environment and remote working directory are isolated', () => {
  const env = taskEnv({ FUZZ_RUNS: '1' }, {});
  assert.equal(env.NODE_ENV, 'test');
  assert.equal(env.TZ, 'UTC');
  assert.equal(env.FUZZ_RUNS, '1');
  assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.SOAK_STATE_HOME, undefined);
  assert.equal(
    workerCommand("/tmp/a' b"),
    "cd '/tmp/a'\\\\'' b' && exec node scripts/soak/worker.mjs".replace('\\\\', '\\')
  );
});

function loopback(root) {
  const bin = join(root, 'bin');
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'node'));
  const git = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  symlinkSync(git, join(bin, 'git'));
  writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexit 99\n', { mode: 0o700 });
  // Restrict PATH to this fixture so a missing stub can never reach SSH.
  const stub = join(bin, 'ssh');
  writeFileSync(
    stub,
    `#!/bin/sh
set -eu
[ "$1" = -T ] || exit 8
while [ "$1" != -- ]; do shift; done
shift
case "$1" in
test-a|test-b) ;;
test-expired) exec node "$0.expired.mjs" "$0" ;;
test-authorization)
  printf '%s\\n' '{"authorize":true}'
  while IFS= read -r line; do
    case "$line" in
      *'"grant":true'*) echo grant > "$0.granted"; exit 1 ;;
      *'"stop":true'*) exit 0 ;;
    esac
  done
  exit 1 ;;
test-eof)
  exec 1>&-
  while IFS= read -r line; do
    case "$line" in *'"stop":true'*) exit 0 ;; esac
  done
  exit 1 ;;
test-invalid)
  printf '%s\\n' '{"pong":1}' '{"host":{"hostId":"id","hostEpoch":1,"ready":true,"resources":{},"alias":"local","root":"wrong"}}'
  read -r command
  exit 0 ;;
*) exit 9 ;;
esac
export PATH="$PATH:/usr/bin:/bin"
export HOME="$(dirname "$0")/.."
echo channel >> "$0.calls"
if [ -e "$0.cut" ]; then
  IFS= read -r request
  case "$(cat "$0.cut")" in
    once) rm "$0.cut" ;;
    twice) ;;
    *) : > "$(cat "$0.cut")" ;;
  esac
  printf '%s\\n' "$request" | /bin/sh -c "$2"
  exit
fi
if [ -e "$0.lose" ]; then
  mv "$0.lose" "$0.lost"
  /bin/sh -c "$2" | while IFS= read -r line; do
    case "$line" in *'"result":'*) exit 42 ;; esac
    printf '%s\\n' "$line"
  done
  exit 42
fi
if [ -e "$0.stall" ]; then
  mv "$0.stall" "$0.stalled"
  exec node --input-type=module -e '
    import { createInterface } from "node:readline";
    import { writeFileSync } from "node:fs";
    const send = x => console.log(JSON.stringify(x));
    createInterface({input:process.stdin}).on("line", line=>{
      const msg=JSON.parse(line);
      if(msg.stop)process.exit(0);
      if(msg.ping)send({pong:msg.ping});
      if(msg.action==="fetch" || msg.action==="reconcile") {
        if(msg.action==="fetch")send({file:"task.log",data:"YQ=="});
        writeFileSync(process.argv[1],String(process.pid));
        let n=0;
        setInterval(()=>send({ping:++n}),50);
      }
    });
    setTimeout(()=>process.exit(2),10000);
  ' "$0.pid"
fi
if [ -e "$0.drop" ]; then
  /bin/sh -c "$2" | while IFS= read -r line; do
    printf '%s\\n' "$line"
    case "$line" in *'"file":'*) exit 42 ;; esac
  done
else
  exec /bin/sh -c "$2"
fi
`,
    { mode: 0o700 }
  );
  return { stub, bin };
}

test('a one-sided EOF immediately fences the channel even if the command is still reading stdin', async (t) => {
  const { local } = fixture(t);
  const { bin } = loopback(local.root);
  const path = process.env.PATH;
  process.env.PATH = bin;
  const signal = AbortSignal.timeout(3000);
  try {
    await assert.rejects(openHost({ ...local, alias: 'test-eof', signal }), /without receipt/);
    assert.equal(signal.aborted, false);
  } finally {
    process.env.PATH = path;
  }
});

for (const exchange of [executeTask, reconcileTask])
  test(exchange.name + ' retains only negative evidence while closing an expired SSH channel', async (t) => {
    const { local, options } = fixture(t);
    const { stub, bin } = loopback(local.root);
    const host = { ...local, alias: 'test-expired', ready: true, hostId: 'original', hostEpoch: 1 };
    const task = options(host, 'after-expiry');
    const { identity } = task;
    const failed = { identity, kind: 'failed', message: 'late mismatch' };
    writeFileSync(
      stub + '.expired.mjs',
      `
      import {createInterface} from 'node:readline';
      import {readFileSync,writeFileSync} from 'node:fs';
      const path = process.argv[2];
      const send = message => console.log(JSON.stringify(message));
      const lines = createInterface({input:process.stdin});
      lines.on('line', line => {
        const msg = JSON.parse(line);
        if (msg.action) {
          send({event:{identity:msg.identity,kind:'accepted',seq:1}});
          send({event:{identity:msg.identity,kind:'progress',line:'late'}});
        }
        if (msg.grant) writeFileSync(path+'.granted','');
        if (msg.stop) {
          writeFileSync(path+'.stopped','');
          send({pong:1});
          send({authorize:true});
          for (const frame of JSON.parse(readFileSync(path+'.frames'))) send(frame);
          send({result:{status:'passed',groupGone:true}});
          lines.close();
          process.stdin.destroy();
        }
      });`
    );
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const path = process.env.PATH;
    process.env.PATH = bin;
    try {
      for (const [frames, expected, terminal] of [
        [[{ event: failed }], 'failed'],
        [[{ event: { ...failed, kind: 'invalid' } }], 'invalid'],
        [[{ event: { ...failed, identity: { ...identity, hostEpoch: 2 } } }], 'invalid'],
        [[{ event: failed, pong: 1 }], 'invalid'],
        [[{ result: { status: 'failed' } }], 'invalid'],
        ...['invalid', 'failed', 'oom', 'timeout', 'passed'].map((status) => [
          [{ event: { identity, kind: 'stopped', status, seq: 2 } }],
          'unresolved',
          status !== 'passed',
        ]),
        [[], 'unresolved'],
      ]) {
        writeFileSync(stub + '.frames', JSON.stringify(frames));
        const seen = [];
        const verified = t.mock.fn();
        const transferred = t.mock.fn();
        const result = await exchange({
          ...task,
          automatic: true,
          onEvent(event) {
            seen.push(event);
            if (event.kind === 'accepted') now += LEASE_MS + 1;
          },
          onVerified: verified,
          onTransfer: transferred,
        });
        assert.equal(verified.mock.callCount(), 0);
        assert.equal(transferred.mock.callCount(), 0);
        for (const event of seen) assert.deepEqual(event.identity, identity);
        assert.ok(existsSync(stub + '.stopped'));
        rmSync(stub + '.stopped');
        assert.equal(existsSync(stub + '.granted'), false);
        assert.equal(result.status, expected);
        assert.notEqual(result.groupGone, true);
        assert.deepEqual(
          seen.map((e) => e.kind),
          terminal ? ['accepted', 'stopped'] : expected === 'unresolved' ? ['accepted'] : ['accepted', expected]
        );
        if (expected === 'unresolved') assert.match(result.error, /communication lease expired/);
        else assert.equal(result.lookup, undefined);
      }
    } finally {
      process.env.PATH = path;
    }
  });

function loopbackTest(name, check) {
  test(name, async (t) => {
    const { local, options } = fixture(t);
    symlinkSync(join(repository, 'scripts'), join(local.root, 'scripts'));
    const { stub, bin } = loopback(local.root);
    const calls = () =>
      readFileSync(stub + '.calls', 'utf8')
        .trim()
        .split('\n').length;
    const path = process.env.PATH;
    let host;
    try {
      process.env.PATH = bin;
      host = await openHost({ ...local, alias: 'test-a' });
      await check({ local, host, options, stub, calls });
    } finally {
      process.env.PATH = path;
      await host?.close();
    }
  });
}

loopbackTest(
  'a worker exit stops dispatch even when both downloads fail, then reconciles after restart',
  async ({ host, stub, calls }) => {
    writeFileSync(join(host.root, 'node_modules/vitest/vitest.mjs'), 'process.exit(1)');
    const dir = join(host.root, 'controller');
    const ledger = new Ledger(dir, true);
    try {
      const batch = newBatch({ commit: '1'.repeat(40), tree: '2'.repeat(40), dirty: false }, null, ['engine']);
      batch.batchId = host.batchId;
      ledger.create(batch);
      const [plan] = commitPlans(ledger, batch.batchId, repository, host.buildDigest);
      const plans = new Map([[plan.runId, plan]]);
      const readBatch = () => ledger.batch(batch.batchId);
      Object.assign(host, { node: process.version, admitted: true, slots: 2, active: [], history: { times: {} } });
      const before = calls();
      writeFileSync(stub + '.drop', '');
      const c = new Controller(ledger, readBatch(), plans);
      await c.start(host, plan, plan.tasks[0]);
      assert.ifError(c.fatal);
      assert.equal(calls() - before, 3);
      const saved = readBatch();
      const [attempt] = saved.runs[0].attempts;
      const folder = attemptDirectory(dir, attempt.identity);
      assert.equal(existsSync(join(folder, 'attempt.json')), false);
      assert.equal(attempt.groupGone, false);
      assert.equal(saved.stopped, true);
      assert.equal(stopIssue(saved).kind, 'invalid');
      assert.equal(
        saved.issues.some((i) => i.kind === 'unresolved'),
        true
      );
      assert.throws(() => c.start(host, plan, plan.tasks[1]), /not dispatchable/);
      rmSync(stub + '.drop');
      recoverDispatches(saved, dir);
      const resumed = new Controller(ledger, saved, plans);
      await resumed.reconcile(host);
      assert.ifError(resumed.fatal);
      assert.equal(calls() - before, 5);
      assert.deepEqual(read(join(folder, 'attempt.json')).identity, attempt.identity);
      const settled = readBatch();
      assert.equal(settled.stopped, true);
      assert.equal(settled.runs[0].attempts.length, 1);
      assert.equal(settled.runs[0].attempts[0].groupGone, true);
      assert.deepEqual(settled.issues, [stopIssue(saved)]);
    } finally {
      ledger.close();
    }
  }
);

loopbackTest('fetch stdin EOF retries once without masking a damaged seal', async ({ host, options, stub, calls }) => {
  for (const fault of ['once', 'twice', 'corrupt']) {
    const task = options(host, fault);
    const remote = join(host.stateDir, 'worker-attempts', digest(task.identity.attemptId));
    const before = calls();
    const events = [];
    const result = await reconcileTask({
      ...task,
      automatic: true,
      onEvent(event) {
        events.push(event.kind);
        if (event.kind === 'neverStarted')
          writeFileSync(stub + '.cut', fault === 'corrupt' ? join(remote, 'failure.json') : fault);
      },
    });
    // One lookup, then at most two fetches of that exact dispatch.
    assert.equal(calls() - before, fault === 'corrupt' ? 2 : 3);
    assert.deepEqual(events, fault === 'corrupt' ? ['neverStarted', 'invalid'] : ['neverStarted']);
    assert.equal(result.lookup, undefined);
    if (fault === 'once') {
      assert.deepEqual(result, read(join(remote, 'attempt.json')));
      verifyReceipt(task.plan, task.task, task.identity, task.dir, 'neverStarted');
    } else {
      rmSync(stub + '.cut');
      assert.equal(result.status, fault === 'corrupt' ? 'invalid' : 'unresolved');
      assert.notEqual(result.groupGone, true);
      assert.deepEqual(readdirSync(task.dir), []);
      if (fault === 'corrupt') assert.match(result.error, /Remote receipt does not bind all originals/);
      else assert.deepEqual(await reconcileTask(task), read(join(remote, 'attempt.json')));
    }
  }
});

loopbackTest(
  'a lost SSH task channel can look up the same dispatch while the host stays open',
  async ({ local, host, options, stub }) => {
    const task = options(host, 'lost-channel');
    writeFileSync(stub + '.lose', '');
    const started = [];
    const lost = await executeTask({
      ...task,
      stallMs: 400,
      transferIdleMs: 20,
      onEvent(event) {
        if (event.kind === 'started') started.push(event);
      },
    });
    assert.equal(lost.status, 'unresolved');
    assert.equal(lost.lookup, 'lost');
    assert.equal(started.length, 1);
    assert.ok(host.ready);
    writeFileSync(stub + '.drop', '');
    const missed = await reconcileTask({ ...task, automatic: true });
    assert.equal(missed.status, 'unresolved');
    assert.equal(missed.lookup, undefined);
    assert.deepEqual(readdirSync(task.dir), []);
    rmSync(stub + '.drop');
    const replay = [];
    const recovered = await reconcileTask({ ...task, automatic: true, onEvent: (event) => replay.push(event) });
    assert.equal(recovered.status, 'timeout', recovered.error);
    assert.equal(recovered.lookup, undefined);
    assert.deepEqual(
      replay.filter((e) => e.kind === 'started'),
      started
    );
    verifyReceipt(task.plan, task.task, task.identity, task.dir, 'timeout');

    const waiting = options(host, 'no-seal');
    const dir = join(host.stateDir, 'worker-attempts', digest(waiting.identity.attemptId));
    dispatch({ ...local, ...waiting, action: 'start', dir }).close();
    const open = await reconcileTask({ ...waiting, automatic: true });
    assert.equal(open.status, 'unresolved');
    assert.equal(open.lookup, 'open');
    const unknown = await executeTask(options(host, 'unknown'));
    assert.equal(unknown.status, 'unresolved');
    assert.equal(unknown.groupGone, true);
    assert.equal(unknown.lookup, undefined);
    const refused = await reconcileTask({ ...task, automatic: true, host: { ...host, alias: 'test-authorization' } });
    assert.equal(refused.status, 'invalid');
    assert.equal(refused.lookup, undefined);
    assert.equal(existsSync(stub + '.granted'), false);
  }
);

loopbackTest(
  'a heartbeat-only lookup expires and aborting its transfer leaves no child, retry or staging files',
  async ({ host, options, stub, calls }) => {
    const reaped = () => {
      const pid = Number(readFileSync(stub + '.pid', 'utf8'));
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
      rmSync(stub + '.pid');
    };
    const task = { ...options(host, 'aborted-lookup'), automatic: true };
    writeFileSync(stub + '.stall', '');
    const timeout = await reconcileTask({ ...task, transferIdleMs: 1000 });
    assert.equal(timeout.status, 'unresolved');
    assert.equal(timeout.lookup, 'lost');
    assert.match(timeout.error, /No response to worker receipt lookup/);
    reaped();
    const before = calls();
    const cancel = new AbortController();
    const running = reconcileTask({
      ...task,
      signal: cancel.signal,
      onEvent: (e) => {
        if (e.kind === 'neverStarted') writeFileSync(stub + '.stall', '');
      },
    });
    for (let i = 0; !existsSync(stub + '.pid') && i < 250; i++) await sleep(20);
    cancel.abort();
    const stopped = await running;
    assert.equal(stopped.status, 'unresolved');
    assert.equal(stopped.lookup, undefined);
    reaped();
    assert.deepEqual(readdirSync(task.dir), []);
    assert.equal((await reconcileTask({ ...task, signal: cancel.signal })).lookup, undefined);
    assert.equal(calls() - before, 2);
    assert.equal((await reconcileTask(task)).status, 'neverStarted');
  }
);

loopbackTest(
  'a live SSH connection without more bytes retries only retrieval of the sealed attempt',
  async ({ host, options, stub }) => {
    const task = options(host, 'stalled-transfer');
    const controller = new AbortController();
    const events = [];
    const duration = [];
    const result = await executeTask({
      ...task,
      signal: controller.signal,
      transferIdleMs: 1000,
      onTransfer: (ms) => duration.push(ms),
      onEvent(event) {
        events.push(event.kind);
        if (event.kind === 'progress') {
          writeFileSync(stub + '.stall', '');
          controller.abort();
        }
      },
    });
    assert.ok(existsSync(stub + '.stalled'));
    assert.equal(result.status, 'interrupted', result.error);
    assert.deepEqual(
      events.filter((k) => k === 'started'),
      ['started']
    );
    assert.equal(duration.length, 1);
    assert.ok(duration[0] >= 1000 && duration[0] < 10000);
    assert.ok(!readdirSync(task.dir).some((name) => name.startsWith('.incoming-')));
    verifyReceipt(task.plan, task.task, task.identity, task.dir, 'interrupted');
  }
);

test('SSH loopback fences aliases, drops an in-flight file transfer and recovers the same receipt', async (t) => {
  const { local, options } = fixture(t);
  symlinkSync(join(repository, 'scripts'), join(local.root, 'scripts'));
  const { stub, bin } = loopback(local.root);
  const path = process.env.PATH;
  process.env.PATH = bin;
  let host;
  try {
    await assert.rejects(openHost({ ...local, alias: 'test-invalid' }), /Invalid worker host metadata/);
    host = await openHost({ ...local, alias: 'test-a' });
    await assert.rejects(openHost({ ...local, alias: 'test-b' }), /already occupied/);
    const task = options(host, 'lost-transfer');
    const controller = new AbortController();
    writeFileSync(stub + '.drop', '');
    const first = await executeTask({
      ...task,
      signal: controller.signal,
      onEvent: (event) => {
        if (event.kind === 'progress') controller.abort();
      },
    });
    assert.equal(first.status, 'unresolved', first.error);
    assert.equal(first.lookup, undefined);
    assert.deepEqual(readdirSync(task.dir), []);
    rmSync(stub + '.drop');
    await host.close();
    host = await openHost({ ...local, alias: 'test-b' });
    assert.equal(host.hostId, task.identity.hostId);
    const timings = [];
    const recovered = await reconcileTask({ ...task, host, onTransfer: (ms) => timings.push(ms) });
    assert.equal(timings.length, 1);
    assert.ok(timings[0] >= 0);
    assert.equal(Object.hasOwn(recovered, 'transferMs'), false);
    assert.equal(recovered.status, 'interrupted', recovered.error);
    verifyReceipt(task.plan, task.task, task.identity, task.dir, 'interrupted');
    assert.deepEqual(await reconcileTask({ ...task, host }), recovered);
    writeFileSync(join(task.dir, 'task.log'), 'conflict');
    assert.equal((await reconcileTask({ ...task, host })).status, 'invalid');
    assert.equal(readFileSync(join(task.dir, 'task.log'), 'utf8'), 'conflict');
    const remoteDir = join(host.stateDir, 'worker-attempts', digest(task.identity.attemptId));
    writeFileSync(
      join(remoteDir, 'failure.json'),
      JSON.stringify({ identity: task.identity, kind: 'property', message: 'late failure' })
    );
    const events = [];
    const transferred = t.mock.fn();
    const late = await reconcileTask({
      ...task,
      host,
      onEvent: (event) => events.push(event),
      onTransfer: transferred,
    });
    assert.equal(transferred.mock.callCount(), 0);
    assert.equal(late.status, 'failed');
    assert.equal(events.find((e) => e.kind === 'failed').message, 'late failure');
    assert.match(late.error, /Known failure in attempt/);
    assert.notEqual(late.groupGone, true);
  } finally {
    process.env.PATH = path;
    await host?.close();
  }
});

test('a seal published during replay waits for a fresh scan, then failure precedes even a lost transfer', async (t) => {
  const { local, options } = fixture(t);
  symlinkSync(join(repository, 'scripts'), join(local.root, 'scripts'));
  const { stub, bin } = loopback(local.root);
  const owner = claimHost(local.stateDir, local.batchId);
  const path = process.env.PATH;
  try {
    owner.refresh(Date.now() + 60000, true);
    const host = { ...local, ...owner, alias: 'test-a' };
    const original = options(host, 'late-failure');
    const { identity } = original;
    const dir = join(local.stateDir, 'worker-attempts', digest(identity.attemptId));
    const request = { ...local, ...original, dir, action: 'start' };
    dispatch(request).close();
    mkdirSync(dir, { recursive: true });
    const line = (data) => JSON.stringify({ identity, ...data }) + '\n';
    writeFileSync(join(dir, 'task.log'), line({}));
    writeFileSync(join(dir, 'events.jsonl'), line({ seq: 1, kind: 'accepted' }) + line({ seq: 2, kind: 'started' }));
    const first = await perform(
      { ...request, action: 'reconcile' },
      {
        send({ event }) {
          if (event.seq !== 1) return;
          writeFileSync(join(dir, 'failure.json'), line({ message: 'late failure' }));
          appendFileSync(
            join(dir, 'events.jsonl'),
            line({ seq: 3, kind: 'failed', message: 'late failure' }) +
              line({ seq: 4, kind: 'stopped', status: 'failed' })
          );
          const files = ['events.jsonl', 'task.log', 'failure.json'].map((name) => indexFile(dir, name));
          writeFileSync(join(dir, 'attempt.json'), line({ status: 'failed', groupGone: true, lastSeq: 4, files }));
        },
      }
    );
    assert.equal(first.status, 'unresolved');
    assert.equal(owner.completed(identity, dir), false);
    process.env.PATH = bin;
    const order = [];
    writeFileSync(stub + '.drop', '');
    const lost = await reconcileTask({
      ...original,
      automatic: true,
      onEvent: (e) => {
        if (e.kind === 'failed') order.push(e.message);
      },
      onTransfer: () => order.push('transfer'),
    });
    assert.deepEqual(order, ['late failure', 'transfer']);
    assert.equal(lost.status, 'failed');
    assert.equal(lost.lookup, undefined);
    assert.notEqual(lost.groupGone, true);
    assert.equal(existsSync(join(original.dir, 'attempt.json')), false);
    rmSync(stub + '.drop');
    assert.deepEqual(await reconcileTask(original), read(join(dir, 'attempt.json')));
  } finally {
    process.env.PATH = path;
    owner.close();
  }
});

test('closing the preparation pipe aborts a remote build before admission', async (t) => {
  const root = scratch(t);
  writeFileSync(join(root, 'worker-remote.mjs'), readFileSync(join(repository, 'scripts/soak/worker-remote.mjs')));
  writeFileSync(
    join(root, 'prepare.mjs'),
    `import {writeFileSync} from 'node:fs';
    export async function prepare(root,signal){
      process.stdout.write("ready");
      await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
      writeFileSync("stopped","yes");
    }`
  );
  const child = spawn(process.execPath, ['worker-remote.mjs', 'test'], { cwd: root });
  t.after(() => child.kill('SIGKILL'));
  const exited = once(child, 'exit');
  await once(child.stdout, 'data');
  child.stdin.end();
  assert.notEqual((await exited)[0], 0);
  assert.ok(existsSync(join(root, 'stopped')));
});

test('SSH loopback transfers a bundle and removes only its own isolated checkout', async (t) => {
  const tmp = scratch(t);
  const root = join(tmp, 'source');
  const { bin } = loopback(tmp);
  mkdirSync(join(root, 'scripts/soak'), { recursive: true });
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd();
  git('init', '--quiet');
  const tools = join(tmp, '.local/share/mise/installs');
  const node = join(tools, 'node/24.22.3/bin');
  const pnpm = join(tools, 'pnpm/11.20.0');
  mkdirSync(node, { recursive: true });
  mkdirSync(pnpm, { recursive: true });
  symlinkSync(process.execPath, join(node, 'node'));
  writeFileSync(join(pnpm, 'pnpm'), '#!/bin/sh\necho pinned\n', { mode: 0o700 });
  rmSync(join(bin, 'node'));
  writeFileSync(join(bin, 'node'), '#!/bin/sh\nexit 98\n', { mode: 0o700 });
  writeFileSync(join(root, '.nvmrc'), 'v24.22.3\n');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ packageManager: 'pnpm@11.20.0+sha512.fake' }));
  writeFileSync(
    join(root, 'scripts/soak/prepare.mjs'),
    `import {execFileSync} from 'node:child_process';
    import {writeFileSync} from 'node:fs';
    export function prepare(root, signal, log){
      const pnpm=execFileSync('pnpm').toString().trim();
      writeFileSync(log, 'private preparation output');
      if (pnpm === 'failed') throw Error('Failed install: '+log);
      return {buildDigest:'fixture',pnpm,
      commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()};}`
  );
  const workerFile = 'scripts/soak/worker-remote.mjs';
  writeFileSync(join(root, workerFile), readFileSync(join(repository, workerFile)));
  const runtimeFile = 'scripts/soak/runtime.mjs';
  writeFileSync(join(root, runtimeFile), readFileSync(join(repository, runtimeFile)));
  git('add', 'scripts/soak/prepare.mjs', workerFile, runtimeFile, '.nvmrc', 'package.json');
  const commit = git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=fixture@example.test',
    'commit-tree',
    git('write-tree'),
    '-m',
    'fixture'
  );
  const input = { alias: 'test-a', project: 'project', batchId: 'batch', root, commit };
  const path = process.env.PATH;
  process.env.PATH = bin;
  try {
    const remote = await prepareRemote(input);
    assert.equal(remote.commit, commit);
    assert.equal(remote.pnpm, 'pinned');
    assert.equal(remote.nodePath, process.execPath);
    assert.ok(workerCommand(remote.root, remote.nodePath).includes("exec '" + process.execPath + "'"));
    assert.ok(existsSync(join(remote.root, 'scripts/soak/prepare.mjs')));
    mkdirSync(remote.stateDir, { recursive: true });
    await assert.rejects(cleanupRemote({ ...input, root: '/wrong/' + remote.root.split('/').slice(-2).join('/') }));
    await cleanupRemote({ ...input, root: remote.root });
    assert.ok(!existsSync(remote.root));
    assert.ok(existsSync(remote.stateDir));
    // A working PATH installation takes precedence over the fallback.
    rmSync(join(bin, 'node'));
    symlinkSync(process.execPath, join(bin, 'node'));
    rmSync(join(node, 'node'));
    writeFileSync(join(node, 'node'), '#!/bin/sh\ntouch "$HOME/pin-used"\nexit 98\n', { mode: 0o700 });
    // The fixture's build omits its tree, so the pool must reject it
    // before opening a worker and still remove just this checkout.
    const batch = { repository: { commit, tree: git('write-tree') }, batchId: input.batchId, runs: [] };
    const pool = new Pool({ root, paths: { project: input.project }, batch });
    await assert.rejects(pool.prepare(input.alias, 1, new AbortController().signal), /Wrong source/);
    assert.ok(!existsSync(join(tmp, 'pin-used')));
    assert.deepEqual(readdirSync(dirname(dirname(remote.root))), []);
    assert.ok(existsSync(remote.stateDir));
    writeFileSync(join(pnpm, 'pnpm'), '#!/bin/sh\necho failed\n');
    await assert.rejects(prepareRemote(input), /Failed install/);
    const parent = dirname(dirname(remote.root));
    const files = readdirSync(parent);
    assert.equal(files.length, 1);
    assert.match(files[0], /^[a-f0-9-]{36}\.log$/);
    assert.equal(readFileSync(join(parent, files[0]), 'utf8'), 'private preparation output');
  } finally {
    process.env.PATH = path;
  }
});

test('bundle includes the selected commit without publishing or altering source refs', async (t) => {
  const tmp = scratch(t),
    source = join(tmp, 'source');
  mkdirSync(source);
  const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trimEnd();
  git('init', '--quiet');
  const tree = execFileSync('git', ['mktree'], { input: '', cwd: source, encoding: 'utf8' }).trim();
  const commit = git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=fixture@example.test',
    'commit-tree',
    tree,
    '-m',
    'fixture'
  );
  const path = await bundle(source, commit, tmp);
  assert.equal(git('bundle', 'list-heads', path), commit + ' refs/heads/soak');
  assert.equal(git('for-each-ref'), '');
});
