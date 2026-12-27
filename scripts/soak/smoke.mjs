/* global process, console */
import { mkdtempSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { Ledger, atomic } from './ledger.mjs';
import { SUITES } from './soak-contract.mjs';
import { newBatch } from './controller.mjs';
import { Pool } from './pool.mjs';
import { repository, preferLocalNode } from './prepare.mjs';
import { verifyArchive } from './planning.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
preferLocalNode(root, SUITES);
const folder = join(root, '.soak-smoke');
mkdirSync(folder, { recursive: true });
const stateDir = mkdtempSync(join(folder, 'development-'));
const ledger = new Ledger(stateDir, true);
const batch = newBatch(repository(root), null, SUITES, 'smoke');
const pool = new Pool({ ledger, batch, root, development: true, paths: { stateDir, cache: join(stateDir, 'cache') } });
const stop = () => pool.request({ command: 'pause', now: true });
process.once('SIGINT', stop);
try {
  ledger.create(batch);
  console.log('Development smoke archive: ' + stateDir);
  await pool.run([{ alias: 'local', limit: 4 }]);
  if (batch.phase !== 'passed' || batch.runs.length !== SUITES.length)
    throw Error(
      'Development smoke ' + batch.phase + ': ' + JSON.stringify({ issues: batch.issues, hosts: batch.hosts })
    );
  for (const run of batch.runs) verifyArchive(stateDir, run.runId, run);
  console.log(
    'Verified ' + batch.runs.reduce((n, r) => n + r.verified, 0) + ' tasks across ' + batch.runs.length + ' suites'
  );
} finally {
  atomic(join(stateDir, 'summary.json'), batch);
  ledger.close();
}
