/* global process */
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  existsSync,
  chmodSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  realpathSync,
  lstatSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { git } from './prepare.mjs';
import { digest } from './evidence.mjs';

export const id = (prefix) => prefix + '-' + randomUUID();
export const readJSON = (file) => JSON.parse(readFileSync(file, 'utf8'));
// A committed transition may coincide with a heartbeat. Keep the recovery
// record independent of in-memory display counters even in that case.
function batchState(batch) {
  return JSON.stringify({
    ...batch,
    remainingMinutes: undefined,
    hosts: batch.hosts?.map((host) => ({
      ...host,
      lastRoundTripAt: undefined,
      rate: undefined,
      speed: undefined,
      ...(host.slots === undefined ? {} : { active: 0 }),
    })),
    runs: batch.runs.map((run) => ({
      ...run,
      attempts: run.attempts.map((a) => ({ ...a, progress: undefined, progressAt: undefined })),
    })),
  });
}
export function atomic(file, data) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600, flush: true });
  renameSync(temp, file);
}

export function locations(root) {
  const common = realpathSync(resolve(root, git(root, 'rev-parse', '--git-common-dir')));
  const hash = (name) => createHash('sha256').update(name).digest('hex').slice(0, 20);
  const project = 'ai-markdown-' + hash(common);
  const stateDir = resolve(process.env.SOAK_STATE_HOME || join(homedir(), '.local/state/ai-markdown-soak'), project);
  const cache = resolve(process.env.SOAK_CACHE_HOME || join(homedir(), '.cache/ai-markdown-soak'), project);
  const socket = join(tmpdir(), 'soak-' + hash(stateDir) + '.sock');
  return { project, stateDir, cache, socket };
}

export function runDirectory(stateDir, runId) {
  if (!/^[a-z0-9-]+$/.test(runId)) throw Error('Invalid run id');
  return join(stateDir, 'runs', runId);
}
export function attemptDirectory(stateDir, identity) {
  if (![identity.taskId, identity.attemptId].every((k) => /^[a-z0-9-]+$/.test(k))) throw Error('Invalid attempt');
  return join(runDirectory(stateDir, identity.runId), 'attempts', identity.taskId, identity.attemptId);
}

const ddl = `
 CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, state TEXT NOT NULL, version INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS plans(id TEXT PRIMARY KEY,batch TEXT NOT NULL REFERENCES batches(id),digest TEXT UNIQUE NOT NULL,original TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS seeds(key TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS events(attempt TEXT, seq INTEGER, payload TEXT NOT NULL, PRIMARY KEY(attempt,seq));
 CREATE TABLE IF NOT EXISTS repairs(id TEXT PRIMARY KEY,record TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS checks(id TEXT PRIMARY KEY,record TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS replays(id TEXT PRIMARY KEY,record TEXT NOT NULL);`;

// Keep the ownership transaction separate: read-only observers can see each
// committed transition while no second process can take the writer lease.
export class Ledger {
  constructor(stateDir, writable = false) {
    this.stateDir = stateDir;
    const file = join(stateDir, 'ledger.db');
    const existing = existsSync(file);
    const traces = ['owner.db', 'runs', 'checks', 'replays', 'worker.sqlite', 'ledger.db-wal', 'ledger.db-shm'];
    if (!existing && traces.some((name) => existsSync(join(stateDir, name)))) throw Error('Missing project ledger');
    if (existing) {
      const stat = lstatSync(file);
      if (!stat.isFile() || !stat.size) throw Error('Invalid project ledger');
    }
    if (writable) {
      mkdirSync(join(stateDir, 'work'), { recursive: true, mode: 0o700 });
      chmodSync(stateDir, 0o700);
      this.lock = new DatabaseSync(join(stateDir, 'owner.db'));
      try {
        this.lock.exec('BEGIN IMMEDIATE');
      } catch (error) {
        this.lock.close();
        throw error;
      }
    } else if (!existsSync(file)) {
      return;
    }
    try {
      this.db = new DatabaseSync(file, { readOnly: !writable });
      // Creating missing tables on a damaged ledger would erase the distinction
      // between lost evidence and a project with no previous runs.
      if (existing) {
        for (const [, name] of ddl.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g))
          this.db.prepare('SELECT * FROM ' + name + ' LIMIT 0').all();
      }
      if (writable) {
        this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;');
        if (!existing) this.transaction(() => this.db.exec(ddl));
      }
    } catch (error) {
      this.close();
      throw error;
    }
  }
  close() {
    this.db?.close();
    this.lock?.close();
  }
  transaction(action) {
    if (!this.lock) throw Error('Read-only ledger');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      if (result?.then) throw Error('Ledger transitions must be synchronous');
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
  create(batch) {
    this.db.prepare('INSERT INTO batches VALUES(?,?,1)').run(batch.batchId, batchState(batch));
  }
  batches() {
    return (
      this.db
        ?.prepare('SELECT state FROM batches ORDER BY rowid DESC')
        .all()
        .map((r) => JSON.parse(r.state)) ?? []
    );
  }
  batch(batchId) {
    const row = this.db?.prepare('SELECT state FROM batches WHERE id=?').get(batchId);
    if (!row) throw Error('Unknown batch ' + batchId);
    return JSON.parse(row.state);
  }
  save(batch) {
    batch.updatedAt = Date.now();
    if (
      !this.db.prepare('UPDATE batches SET state=?,version=version+1 WHERE id=?').run(batchState(batch), batch.batchId)
        .changes
    )
      throw Error('Missing batch');
  }
  plan(runId) {
    const row = this.db?.prepare('SELECT * FROM plans WHERE id=?').get(runId);
    if (!row) throw Error('Unknown run ' + runId);
    const plan = JSON.parse(row.original);
    if (plan.runId !== runId || plan.batchId !== row.batch || digest(plan) !== row.digest)
      throw Error('Inconsistent plan');
    return plan;
  }
  addPlan(plan, keys) {
    const statement = this.db.prepare('INSERT INTO seeds VALUES(?)');
    for (const key of keys) statement.run(key);
    this.db
      .prepare('INSERT INTO plans VALUES(?,?,?,?)')
      .run(plan.runId, plan.batchId, digest(plan), JSON.stringify(plan));
  }
  record(event) {
    if (!Number.isSafeInteger(event.seq) || event.seq <= 0) throw Error('Invalid event sequence');
    const args = [event.identity.attemptId, event.seq];
    const previous = this.db.prepare('SELECT payload FROM events WHERE attempt=? AND seq=?').get(...args);
    if (previous) {
      if (digest(JSON.parse(previous.payload)) !== digest(event)) throw Error('Conflicting event');
      return false;
    }
    this.db.prepare('INSERT INTO events VALUES(?,?,?)').run(...args, JSON.stringify(event));
    return true;
  }
  contiguous(attemptId) {
    let last = 0;
    for (const { seq } of this.db.prepare('SELECT seq FROM events WHERE attempt=? ORDER BY seq').iterate(attemptId)) {
      if (seq !== last + 1) break;
      last = seq;
    }
    return last;
  }
  verifyJournal({ identity, lastSeq }, original) {
    // A contiguous prefix alone would miss a stray row beyond a gap.
    const rows = this.db
      .prepare('SELECT seq, payload FROM events WHERE attempt=? ORDER BY seq')
      .all(identity.attemptId);
    if (
      rows.length !== lastSeq ||
      rows.some((row, i) => row.seq !== i + 1) ||
      digest(rows.map((row) => JSON.parse(row.payload))) !== digest(original)
    )
      throw Error('Incomplete or conflicting controller journal');
  }
  history(table) {
    if (!['checks', 'repairs', 'replays'].includes(table)) throw Error('Unknown ledger table');
    return (
      this.db
        ?.prepare('SELECT record FROM ' + table + ' ORDER BY rowid')
        .all()
        .map((r) => JSON.parse(r.record)) ?? []
    );
  }
  append(table, key, data) {
    if (!['checks', 'repairs', 'replays'].includes(table)) throw Error('Unknown ledger table');
    this.db.prepare('INSERT INTO ' + table + ' VALUES(?,?)').run(key, JSON.stringify(data));
  }
  snapshot() {
    if (!this.db) throw Error('Missing project ledger');
    const rows = (table) => this.db.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').all();
    return digest({
      batches: rows('batches'),
      plans: rows('plans'),
      events: rows('events'),
      repairs: rows('repairs'),
      replays: rows('replays'),
      seeds: rows('seeds'),
    });
  }
}
