/* global process,console */
import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { review } from './review.mjs';
import { Ledger, locations, id, atomic, readJSON } from './ledger.mjs';
import { git, repository, preferLocalNode } from './prepare.mjs';
import { digest } from './evidence.mjs';
import { releaseTarget } from './eligibility.mjs';
import { newBatch, pausedRun } from './controller.mjs';
import { Pool } from './pool.mjs';
import { SUITES } from './soak-contract.mjs';
import { releaseDirectories, releaseVersion, RELEASE_TAG_PATTERN } from '../release-packages.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const paths = locations(root);
function options() {
  let values, tokens;
  try {
    ({ values, tokens } = parseArgs({
      tokens: true,
      options: {
        tag: { type: 'string' },
        'workflow-sha': { type: 'string' },
        check: { type: 'string' },
        json: { type: 'boolean' },
      },
    }));
    const names = tokens.map((token) => token.name);
    if (
      names.length !== new Set(names).size ||
      tokens.some((token) => token.value !== undefined && !token.value.trim())
    )
      throw Error('Empty or duplicate release option');
  } catch {
    throw Error(
      'Release validation checks HEAD or the resolved release tag against the verified published train base. Use check:soak-impact for custom ranges.'
    );
  }
  const tag = values.tag ?? 'v' + readJSON(join(root, 'packages/engine/package.json')).version;
  if (!RELEASE_TAG_PATTERN.test(tag)) throw Error('Invalid release tag');
  if (values['workflow-sha'] && git(root, 'tag', '--list', tag) !== tag)
    throw Error('Manual recovery requires the original release tag');
  const target = tag.startsWith('v') ? 'engine' : releaseDirectories(tag)[0];
  if (readJSON(join(root, 'packages', target, 'package.json')).version !== releaseVersion(tag))
    throw Error('Tag differs from the package version');
  return { tag, workflowSha: values['workflow-sha'], check: values.check };
}

async function check(ledger, opts) {
  const current = repository(root);
  if (current.dirty) throw Error('Commit the candidate before release validation');
  const original = opts.check && ledger.history('checks').find((c) => c.checkId === opts.check);
  if (opts.check && !original) throw Error('Unknown approval summary');
  let decision = review(root, ledger, opts);
  const target = releaseTarget(current, decision);
  const recheck = () => {
    if (opts.workflowSha && git(root, 'tag', '--list', opts.tag) !== opts.tag)
      throw Error('Original release tag disappeared during validation');
    const next = review(root, ledger, opts);
    if (releaseTarget(current, next) !== target) throw Error('Release target or baseline changed during validation');
    return next;
  };
  // A recheck must validate the evidence already reviewed. Never replace a
  // resumable smoke or launch one before the required suites are complete.
  const ready = decision.needsSmoke && !decision.missing.length && !decision.blocked.length;
  if (ready && !original && !decision.resumeSmoke) {
    const batch = newBatch(current, decision.evidenceBase, SUITES, 'smoke');
    ledger.create(batch);
    const pool = new Pool({ ledger, batch, root, paths });
    await pool.run([{ alias: 'local' }]);
    if (batch.phase !== 'passed') throw Error('Candidate smoke ' + batch.phase + ' ' + batch.batchId);
    decision = recheck();
  }
  const snapshot = ledger.snapshot();
  const input = { ...decision, snapshot };
  if (!decision.eligible) {
    const batchId = ready && decision.resumeSmoke;
    return {
      ...input,
      eligible: 'no',
      next: batchId
        ? 'pnpm soak resume ' + (pausedRun(ledger.batch(batchId))?.runId ?? '--batch ' + batchId)
        : undefined,
      exitCode: decision.blocked.length ? 1 : 4,
    };
  }
  const record = { ...input, eligible: 'yes', checkId: id('check'), createdAt: Date.now(), inputDigest: digest(input) };
  // Bind the actual reviewed fields as well as the stored input digest.
  // Only the issuance ID and time come from the previous check.
  if (original && digest(original) !== digest({ ...record, checkId: original.checkId, createdAt: original.createdAt }))
    throw Error('Unknown or stale approval summary. Recheck this candidate.');
  const file = join(paths.stateDir, 'checks', (original ?? record).checkId + '.json');
  if (!original) atomic(file, record);
  const final = recheck();
  if (
    digest({ ...final, snapshot: ledger.snapshot() }) !== record.inputDigest ||
    digest(readJSON(file)) !== digest(original ?? record)
  )
    throw Error('Candidate, ledger or approval summary changed');
  if (!original) ledger.append('checks', record.checkId, record);
  return { ...(original ?? record), file, exitCode: 0 };
}
async function main() {
  let ledger;
  try {
    const opts = options();
    preferLocalNode(root, SUITES);
    try {
      ledger = new Ledger(paths.stateDir, true);
    } catch (error) {
      if (error.errcode !== 5) throw error;
      throw Object.assign(Error('Soak controller is busy. Check pnpm soak status and retry after it stops.'), {
        exitCode: 4,
      });
    }
    const result = await check(ledger, opts);
    console.log(
      JSON.stringify(
        { schemaVersion: 3, command: 'check:release-soak', outcome: result.exitCode ? 'blocked' : 'ok', ...result },
        null,
        process.argv.includes('--json') ? undefined : 2
      )
    );
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(error.message);
    if (process.argv.includes('--json'))
      console.log(
        JSON.stringify({
          schemaVersion: 3,
          command: 'check:release-soak',
          eligible: 'no',
          outcome: error.exitCode === 4 ? 'incomplete' : 'error',
          exitCode: error.exitCode ?? 3,
          error: error.message,
        })
      );
    process.exitCode = error.exitCode ?? 3;
  } finally {
    ledger?.close();
  }
}
await main();
