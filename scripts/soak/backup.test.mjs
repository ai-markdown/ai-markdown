import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, existsSync, writeFileSync, readFileSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Ledger, atomic, readJSON } from './ledger.mjs';
import { createBackup, restoreBackup } from './backup.mjs';

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'backup-test-'));
  const root = join(parent, 'state'),
    target = join(parent, 'cold'),
    restored = join(parent, 'restored');
  const ledger = new Ledger(root, true);
  t.after(() => {
    ledger.close();
    rmSync(parent, { recursive: true, force: true });
  });
  const identity = { attemptId: 'attempt', runId: 'plan', taskId: 'dir-0-0' };
  const batch = {
    batchId: 'b',
    phase: 'paused',
    runs: [{ runId: 'plan', attempts: [{ identity, status: 'interrupted', groupGone: true, lastSeq: 2 }] }],
  };
  ledger.transaction(() => {
    ledger.create(batch);
    ledger.addPlan({ runId: 'plan', batchId: 'b' }, ['soup/42']);
    for (const seq of [1, 2]) ledger.record({ identity, seq, kind: seq === 1 ? 'accepted' : 'stopped' });
    ledger.append('repairs', 'fix', { failureId: 'failure' });
  });
  for (const dir of ['replays', 'runs', 'checks']) atomic(join(root, dir, 'id', 'example.json'), { dir });
  return { ledger, root, target, restored, batch };
}

test('offline backup includes WAL history, preserved evidence, but no host identity or build cache', (t) => {
  const { ledger, root, target, restored, batch } = fixture(t);
  writeFileSync(join(root, 'work', 'scratch'), 'discard');
  writeFileSync(join(root, 'worker.sqlite'), 'old-host');
  const backup = createBackup(ledger, target);
  assert.equal(backup.events, 2);
  assert.equal(backup.seeds, 1);
  ledger.db.prepare('INSERT INTO seeds VALUES (?)').run('later');
  const result = restoreBackup(target, restored);
  assert.equal(result.snapshot, backup.snapshot);
  for (const dir of ['runs', 'replays', 'checks'])
    assert.deepEqual(readJSON(join(restored, dir, 'id', 'example.json')), { dir });
  for (const path of ['worker.sqlite', 'owner.db', 'work', 'ledger.db-wal'])
    assert.equal(existsSync(join(restored, path)), false);
  const next = new Ledger(restored, true);
  try {
    assert.deepEqual(next.batch('b'), batch);
    assert.equal(next.history('repairs')[0].failureId, 'failure');
    assert.deepEqual(
      next.db
        .prepare('SELECT key FROM seeds')
        .all()
        .map((x) => x.key),
      ['soup/42']
    );
    assert.equal(next.plan('plan').batchId, 'b');
  } finally {
    next.close();
  }
});

test('restore is exclusive and rejects missing, replaced, unexpected or linked files', (t) => {
  const { ledger, target, restored } = fixture(t);
  createBackup(ledger, target);
  assert.throws(() => createBackup(ledger, target), /exists/);
  mkdirSync(restored);
  assert.throws(() => restoreBackup(target, restored), /exists/);
  rmSync(restored, { recursive: true });
  const file = join(target, 'runs', 'id', 'example.json');
  const bytes = readFileSync(file);
  writeFileSync(file, bytes.toString().replace('runs', 'file'));
  assert.throws(() => restoreBackup(target, restored), /checksum/);
  rmSync(file);
  assert.throws(() => restoreBackup(target, restored), /checksum/);
  symlinkSync(join(target, 'ledger.db'), file);
  assert.throws(() => restoreBackup(target, restored), /Invalid evidence/);
  rmSync(file);
  writeFileSync(file, bytes);
  writeFileSync(join(target, 'ledger.db-wal'), 'untrusted');
  assert.throws(() => restoreBackup(target, restored), /extra entry/);
  assert.ok(!existsSync(restored));
});

test('active runs, missing events and unfinished attempts cannot produce a cold backup', (t) => {
  const { ledger, root, target, batch } = fixture(t);
  assert.throws(() => createBackup(ledger, join(root, 'copy')), /outside/);
  const observer = new Ledger(root);
  try {
    assert.throws(() => createBackup(observer, target), /lock/);
  } finally {
    observer.close();
  }
  for (const phase of ['preparing', 'running', 'draining', 'stopping', 'waiting']) {
    ledger.save({ ...batch, phase });
    assert.throws(() => createBackup(ledger, target), /active batch/);
  }
  for (const status of ['running', 'unresolved']) {
    batch.runs[0].attempts[0].status = status;
    ledger.save(batch);
    assert.throws(() => createBackup(ledger, target), /unfinished/);
  }
  batch.runs[0].attempts[0].status = 'interrupted';
  ledger.save(batch);
  ledger.db.exec('DELETE FROM events WHERE seq=1');
  assert.throws(() => createBackup(ledger, target), /Incomplete/);
  assert.equal(existsSync(target), false);
});

test('backup rejects a contiguous journal bound to a different attempt', (t) => {
  const { ledger, target } = fixture(t);
  ledger.db
    .prepare('UPDATE events SET payload=? WHERE seq=2')
    .run(JSON.stringify({ seq: 2, identity: { attemptId: 'other' } }));
  assert.throws(() => createBackup(ledger, target), /Conflicting attempt history/);
  assert.equal(existsSync(target), false);
});
