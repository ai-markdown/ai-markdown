import { DatabaseSync } from 'node:sqlite';
import {
  constants,
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  rmdirSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { Ledger, atomic, readJSON } from './ledger.mjs';
import { indexFile } from './worker-attempt.mjs';

const evidence = ['runs', 'checks', 'replays'];
const manifest = 'backup.json';
const dbFile = 'ledger.db';
function check(ok, message) {
  if (!ok) throw Error(message);
}

function summarize(ledger) {
  const { db } = ledger;
  check(
    db &&
      db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' &&
      !db.prepare('PRAGMA foreign_key_check').get(),
    'Invalid ledger'
  );
  const batches = ledger.batches();
  const pending = (attempt) => ['running', 'unresolved'].includes(attempt.status) || attempt.groupGone !== true;
  const byAttempt = new Map(
    db
      .prepare('SELECT attempt,count(*) AS n,min(seq) AS first,max(seq) AS last FROM events GROUP BY attempt')
      .all()
      .map((row) => [row.attempt, row])
  );
  for (const batch of batches) {
    check(
      !['preparing', 'running', 'draining', 'stopping', 'waiting'].includes(batch.phase),
      'Stop and reconcile the active batch before backup'
    );
    for (const run of batch.runs) {
      const plan = ledger.plan(run.runId);
      check(plan.batchId === batch.batchId, 'Plan attached to another batch');
      for (const attempt of run.attempts) {
        check(!pending(attempt), 'Reconcile unfinished attempts before backup');
        const id = attempt.identity.attemptId;
        const row = byAttempt.get(id);
        check(
          row?.first === 1 && row.n === row.last && row.last === attempt.lastSeq,
          'Incomplete attempt history: ' + id
        );
        check(attempt.identity.runId === run.runId, 'Attempt attached to another run: ' + id);
        for (const event of db.prepare('SELECT seq,payload FROM events WHERE attempt=?').iterate(id)) {
          const payload = JSON.parse(event.payload);
          check(
            payload.seq === event.seq && same(payload.identity, attempt.identity),
            'Conflicting attempt history: ' + id
          );
        }
        byAttempt.delete(id);
      }
    }
  }
  check(!byAttempt.size, 'Unexpected attempt history');
  return {
    snapshot: ledger.snapshot(),
    batches: batches.length,
    plans: db.prepare('SELECT count(*) AS n FROM plans').get().n,
    seeds: db.prepare('SELECT count(*) AS n FROM seeds').get().n,
    events: db.prepare('SELECT count(*) AS n FROM events').get().n,
  };
}

function inspect(path) {
  const ledger = new Ledger(path);
  try {
    return summarize(ledger);
  } finally {
    ledger.close();
  }
}

function sync(path) {
  const fd = openSync(path, 'r');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

// Only enumerate trusted roots on disk. A manifest supplied by another
// machine must never decide the source or destination path for a copy.
function files(root, includeLedger = true) {
  const result = includeLedger ? [indexFile(root, dbFile)] : [];
  function visit(path) {
    const stat = lstatSync(join(root, path));
    if (!stat.isDirectory()) result.push(indexFile(root, path));
    else for (const name of readdirSync(join(root, path)).sort()) visit(join(path, name));
  }
  for (const dir of evidence) {
    const item = lstatSync(join(root, dir), { throwIfNoEntry: false });
    if (!item) continue;
    check(item.isDirectory(), 'Unexpected evidence root: ' + dir);
    visit(dir);
  }
  return result;
}

function copy(source, to, path) {
  const out = join(to, path);
  mkdirSync(dirname(out), { recursive: true, mode: 0o700 });
  copyFileSync(join(source, path), out, constants.COPYFILE_EXCL);
  sync(out);
}

// Build beside the destination. Reserve its name with exclusive mkdir only
// after verification; even a racing restore cannot replace existing state.
function stage(source, destination, work) {
  const path = resolve(destination);
  const parent = dirname(path);
  const src = realpathSync(source);
  const below = (p) => !relative(src, p).startsWith('..' + sep) && relative(src, p) !== '..';
  check(!below(path), 'Destination must be outside the source');
  let ancestor = parent;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  check(!below(realpathSync(ancestor)), 'Destination must be outside the source');
  check(!lstatSync(path, { throwIfNoEntry: false }), 'Destination already exists');
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  const temp = mkdtempSync(join(parent, '.' + basename(path) + '-'));
  try {
    const metadata = work(temp);
    sync(temp);
    mkdirSync(path, { mode: 0o700 });
    try {
      renameSync(temp, path);
    } catch (error) {
      rmdirSync(path);
      throw error;
    }
    sync(parent);
    return { path, ...metadata };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function createBackup(ledger, destination) {
  check(ledger.lock?.isTransaction && !ledger.db.isTransaction, 'Offline ledger writer lock required');
  const root = ledger.stateDir;
  const lockFile = join(root, 'worker-owner.sqlite');
  const worker = existsSync(lockFile) ? new DatabaseSync(lockFile) : null;
  try {
    worker?.exec('BEGIN IMMEDIATE');
    const history = summarize(ledger);
    return stage(root, destination, (temp) => {
      // Includes committed WAL records. Never copy the live database file or
      // any host lock, host identity, checkout, install or performance cache.
      const path = join(temp, dbFile);
      ledger.db.prepare('VACUUM INTO ?').run(path);
      const snapshot = new DatabaseSync(path);
      try {
        snapshot.exec('PRAGMA journal_mode=DELETE');
      } finally {
        snapshot.close();
      }
      sync(path);
      for (const item of files(root, false)) {
        copy(root, temp, item.path);
        check(same(indexFile(temp, item.path), item), 'File changed during backup: ' + item.path);
      }
      check(same(inspect(temp), history), 'Snapshot differs from the source ledger');
      atomic(join(temp, manifest), { schemaVersion: 1, history, files: files(temp) });
      return history;
    });
  } finally {
    worker?.close();
  }
}

export function restoreBackup(source, stateDir) {
  check(lstatSync(source).isDirectory() && lstatSync(join(source, manifest)).isFile(), 'Invalid backup directory');
  const expected = readJSON(join(source, manifest));
  check(
    expected.schemaVersion === 1 && readdirSync(source).every((name) => [dbFile, manifest, ...evidence].includes(name)),
    'Unknown backup format or extra entry'
  );
  return stage(source, stateDir, (temp) => {
    const list = files(source);
    check(same(list, expected.files), 'Backup file list or checksum differs');
    for (const item of list) copy(source, temp, item.path);
    check(same(files(temp), list), 'Restore copy differs');
    const history = inspect(temp);
    check(same(history, expected.history), 'Restored ledger history differs');
    return history;
  });
}
