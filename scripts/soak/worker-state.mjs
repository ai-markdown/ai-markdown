/* global process */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

// Use a separate lock database; the journal must commit while the lease is held.
// Both files belong to this project, outside any disposable checkout.
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function journal(dir, create = false) {
  const db = new DatabaseSync(join(dir, 'worker.sqlite'), { timeout: 5000 });
  db.exec('PRAGMA synchronous=FULL');
  if (create)
    db.exec(`
    CREATE TABLE IF NOT EXISTS lease(
      id TEXT PRIMARY KEY, epoch INTEGER NOT NULL, batch TEXT, expires INTEGER, ready INTEGER
    );
    CREATE TABLE IF NOT EXISTS dispatch(
      id TEXT PRIMARY KEY, identity TEXT NOT NULL, location TEXT NOT NULL, epoch INTEGER NOT NULL, done INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS probe(
      id TEXT PRIMARY KEY, supervisor INTEGER NOT NULL, pgid INTEGER
    );
    CREATE INDEX IF NOT EXISTS unfinished ON dispatch(epoch) WHERE done=0;
  `);
  return db;
}
const lease = (db) => db.prepare('SELECT * FROM lease').get();
// Signal zero only checks existence. A reused PID, permission error or
// ambiguous result keeps the host fenced. Never terminate a historic PID.
function absent(pid) {
  if (!Number.isSafeInteger(pid) || Math.abs(pid) <= 1) return false;
  try {
    process.kill(pid, 0);
  } catch (error) {
    return error.code === 'ESRCH';
  }
  return false;
}

function pending(db) {
  // Admission probes have no controller ledger entry to reconcile. Retire
  // only their old host fence, never a real task or an evidence receipt.
  const old = db
    .prepare(
      `SELECT d.id, p.supervisor, p.pgid FROM dispatch d LEFT JOIN probe p ON p.id=d.id
    WHERE d.done=0 AND d.epoch < (SELECT epoch FROM lease)`
    )
    .all();
  let count = 0;
  for (const { id, supervisor, pgid } of old) {
    if (absent(supervisor) && (pgid === null || absent(-pgid))) {
      db.prepare('UPDATE dispatch SET done=1 WHERE id=?').run(id);
    } else ++count;
  }
  return count;
}
const lockFile = (dir) => join(dir, 'worker-owner.sqlite');
export function claimHost(dir, batchId) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = new DatabaseSync(lockFile(dir));
  try {
    lock.exec('BEGIN IMMEDIATE');
  } catch {
    lock.close();
    throw Error('This host is already occupied');
  }
  let db;
  try {
    db = journal(dir, true);
    const { id, epoch } = transaction(db, () => {
      if (!lease(db)) db.prepare('INSERT INTO lease(id,epoch) VALUES (?,0)').run(randomUUID());
      db.prepare('UPDATE lease SET epoch=epoch+1,batch=?,expires=0,ready=0').run(batchId);
      return lease(db);
    });
    return {
      hostId: id,
      hostEpoch: epoch,
      completed(identity, location) {
        const row = db.prepare('SELECT * FROM dispatch WHERE id=? AND done=1').get(identity.attemptId);
        return (
          identity.hostId === id && row?.location === location && isDeepStrictEqual(JSON.parse(row.identity), identity)
        );
      },
      refresh(expires, healthy) {
        return transaction(db, () => {
          const ready = healthy && pending(db) === 0;
          db.prepare('UPDATE lease SET expires=?,ready=? WHERE epoch=?').run(expires, Number(ready), epoch);
          return ready;
        });
      },
      close() {
        try {
          db.prepare('UPDATE lease SET expires=0,ready=0 WHERE epoch=?').run(epoch);
        } finally {
          db.close();
          lock.close();
        }
      },
    };
  } catch (error) {
    db?.close();
    lock.close();
    throw error;
  }
}

// A crash releases the owner lock before its last journal expiry. Probe it
// independently so a task heartbeat cannot keep a dead host lease alive.
function held(lock) {
  try {
    lock.exec('BEGIN IMMEDIATE');
  } catch (error) {
    if (error.errcode === 5) return true;
    throw error;
  }
  lock.exec('ROLLBACK');
  return false;
}
export class DispatchConflict extends Error {}

export function dispatch({ stateDir, plan, identity, dir, action }) {
  const db = journal(stateDir);
  const owner = new DatabaseSync(lockFile(stateDir));
  const current = (starting = false) => {
    const row = lease(db);
    return (
      row.id === identity.hostId &&
      row.epoch === identity.hostEpoch &&
      row.batch === plan.batchId &&
      row.expires > Date.now() &&
      (!starting || row.ready === 1) &&
      held(owner)
    );
  };
  const key = identity.attemptId;
  const close = () => {
    owner.close();
    db.close();
  };
  try {
    const mode = transaction(db, () => {
      const row = lease(db);
      if (row.id !== identity.hostId || row.epoch < identity.hostEpoch)
        throw new DispatchConflict('Wrong execution host or generation');
      const prior = db.prepare('SELECT * FROM dispatch WHERE id=?').get(key);
      if (prior) {
        if (!isDeepStrictEqual(JSON.parse(prior.identity), identity) || prior.location !== dir)
          throw new DispatchConflict('Conflicting attempt identity or location');
        return 'existing';
      }
      // The negative result and a fence against a late delivery are atomic.
      // A new host cannot attest to a request never having reached an old host.
      if (action !== 'reconcile' && !current(true)) throw Error('Stale or unavailable host lease');
      db.prepare('INSERT INTO dispatch(id,identity,location,epoch) VALUES (?,?,?,?)').run(
        key,
        JSON.stringify(identity),
        dir,
        identity.hostEpoch
      );
      if (plan.profile === 'probe') db.prepare('INSERT INTO probe(id,supervisor) VALUES (?,?)').run(key, process.pid);
      return action === 'reconcile' ? 'neverStarted' : 'accepted';
    });
    function launching(pid) {
      if (plan.profile !== 'probe') return;
      if (
        !db.prepare('UPDATE probe SET pgid=? WHERE id=? AND supervisor=? AND pgid IS NULL').run(pid, key, process.pid)
          .changes
      )
        throw Error('Missing admission probe launch record');
    }
    return {
      mode,
      current,
      close,
      launching,
      finish: () => db.prepare('UPDATE dispatch SET done=1 WHERE id=?').run(key),
    };
  } catch (error) {
    close();
    throw error;
  }
}
