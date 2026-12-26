/* global console, process */
/**
 * Run manually with node scripts/soak/coverage-census-faults.mjs.
 * Neither config can produce release evidence. Only the Vitest module loader
 * sees the injected stale cache. All three original assertions stay intact.
 */
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { promisify } from 'node:util';
import { profileParameters, taskEnvironment, TASK_FILES } from './soak-contract.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const file = join(root, TASK_FILES.census);
const original = readFileSync(file, 'utf8');
const digest = (text) => createHash('sha256').update(text).digest('hex');
const replaceOnce = (code, needle, replacement) => {
  assert.equal(code.split(needle).length, 2, 'refresh the census fault site: ' + needle);
  return code.replace(needle, replacement);
};

// Leak the actual last successful boundary into the first scan of a
// different document, once. The following band must still run normally.
let modified = replaceOnce(
  original,
  'function checkScannerResume(',
  `
let previousDoc,previousScan,leaked;
function checkScannerResume(`
);
modified = replaceOnce(
  modified,
  'const resumed = computeFreezeBoundary(snapshot, profile, checkpoint);',
  `
const current = computeFreezeBoundary(snapshot, profile, checkpoint);
const stale = !leaked && checkpoint===null && previousDoc!==doc && previousScan?.boundary>0;
const resumed = stale ? previousScan : current;
if (stale) leaked = true;
previousScan = current;
previousDoc = doc;`
);
// Simulate a cache key that ignores the BFS input after a prior scan.
// Running BFS by itself cannot expose this state dependency.
modified = replaceOnce(
  modified,
  'const cp = scanned.checkpoint as FreezeScanCheckpointInternal;',
  'const cp = (previousScan ?? scanned).checkpoint as FreezeScanCheckpointInternal;'
);

const plan = { profile: 'smoke', shards: 2, parameters: profileParameters('smoke') };
const env = { ...process.env, ...taskEnvironment(plan, 'census', 0) };
delete env.SOAK_TASK;
const work = mkdtempSync(join(tmpdir(), 'aimd-census-faults-'));
async function exercise(label, source, bfsOnly = false) {
  const config = join(work, label + '.config.mjs');
  const report = join(work, label + '.json');
  writeFileSync(
    config,
    'export default {test:{fsModuleCache:false},plugins:[{name:"census-diagnostic",enforce:"pre",load(id){if(id===' +
      JSON.stringify(file) +
      ')return ' +
      JSON.stringify(source) +
      '}}]}'
  );
  const args = [
    join(root, 'node_modules/vitest/vitest.mjs'),
    'run',
    file,
    '--maxWorkers=1',
    '--config',
    config,
    '--reporter=json',
    '--outputFile',
    report,
  ];
  if (bfsOnly) args.push('--testNamePattern', 'abstract state coverage');
  try {
    await promisify(execFile)(process.execPath, args, { cwd: join(root, 'packages/engine'), env, timeout: 600000 });
    assert.notEqual(label, 'faults', 'whole census missed both cache faults');
  } catch (error) {
    if (label !== 'faults' || error.code !== 1) throw error;
  }
  const output = JSON.parse(readFileSync(report, 'utf8'));
  const rows = output.testResults.flatMap((f) => f.assertionResults);
  return rows.map((t) => ({ title: t.title, status: t.status, error: t.failureMessages.join('\n').split('\n')[0] }));
}
try {
  const results = await Promise.allSettled([
    exercise('baseline', original),
    exercise('bfs-only', modified, true),
    exercise('faults', modified),
  ]);
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  const [baseline, bfs, failed] = results.map((r) => r.value);
  assert.deepEqual(
    baseline.map((t) => t.status),
    ['passed', 'passed', 'passed']
  );
  assert.deepEqual(
    bfs.filter((t) => t.status === 'passed').map((t) => t.title),
    [baseline[2].title]
  );
  assert.deepEqual(
    failed.map((t) => t.title),
    baseline.map((t) => t.title)
  );
  assert.deepEqual(
    failed.map((t) => t.status),
    ['failed', 'passed', 'failed']
  );
  assert.match(failed[0].error, /resume\/fresh divergence/);
  assert.match(failed[2].error, /F20 chain stage 1:type1-rawtext-open is no longer reachable/);
  console.log(
    JSON.stringify(
      {
        commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
        node: process.version,
        shard: env.EXHAUSTIVE_SHARD,
        k: env.EXHAUSTIVE_K,
        source: digest(original),
        mutant: digest(modified),
        baseline,
        bfs,
        failed,
      },
      null,
      2
    )
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}
