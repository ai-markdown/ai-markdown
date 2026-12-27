import { randomInt } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './prepare.mjs';
import { LEGS, PINNED_SEED_KEYS, familySeedKeys, profileShards, seedKeys } from './soak-contract.mjs';

export function historicalSources(root) {
  // A linked worktree can be the first one to start the new controller.
  const folders = git(root, 'worktree', 'list', '--porcelain', '-z')
    .split('\0')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice(9));
  return folders.flatMap((folder) => ['.soak-state', '.soak-logs'].map((name) => join(folder, name)));
}

// Extract input identities only. No release result can be obtained from these files.
export function importedSeeds(sources) {
  const keys = new Set([
    ...PINNED_SEED_KEYS,
    // Default CI streams are already in use, even before the first release.
    'benign/20260717',
    'hazard/20260717',
    'dir/20260717',
    'benign/20260805',
    'hazard/20260805',
    'soup/20260903',
    'seam/20260903',
    'positive/20261218',
    'negative/' + (20261218 ^ 0x3344),
    'state/20261223',
    'replacement/20261223',
    'session/20261223',
  ]);
  const expand = ({ seedBase, shortSeedBase, shards = 100, legs = LEGS }) => {
    if (!Number.isSafeInteger(shards) || shards < 1 || shards > 100) throw Error('Invalid historical shard count');
    for (const leg of legs) for (const k of familySeedKeys(leg, seedBase, shards, shortSeedBase)) keys.add(k);
  };
  expand({ seedBase: 9210500, shortSeedBase: 9212500, shards: profileShards.baseline });
  // latexSoftAtoms and latexEntryFloor both measured sixty full streams.
  for (let i = 0; i < 60; i++)
    for (const n of [1 + i, 3000000 + i]) {
      keys.add('seam/' + n);
      keys.add('soup/' + n);
    }
  for (const n of [20261903, 3100005, 3100006]) keys.add('seam/' + n);
  // coverageFloor and the prior oracle blindness sweeps used these generator
  // seeds directly. Only the oracle hazard group has a +1 offset.
  for (let i = 0; i < 300; i++) keys.add('hazard/' + (2000000 + i));
  for (const base of [20400400, 20400700, 20401200, 20401000, 20401300]) {
    const count = base === 20401000 || base === 20401300 ? 1 : 12;
    for (let i = 0; i < count; i++) {
      keys.add('benign/' + (base + i));
      keys.add('hazard/' + (base + i + 1));
    }
  }
  for (const source of sources) {
    if (!existsSync(source)) continue;
    const registry = join(source, 'seed-registry.jsonl');
    if (existsSync(registry))
      for (const row of readFileSync(registry, 'utf8').split('\n')) if (row.trim()) expand(JSON.parse(row));
    const reservations = join(source, 'seed-reservations');
    if (existsSync(reservations))
      for (const name of readdirSync(reservations)) {
        const match = /^(\d+)-(.+)$/.exec(name);
        if (match) expand({ seedBase: Number(match[1]), legs: [match[2]] });
      }
    for (const item of readdirSync(source, { withFileTypes: true })) {
      if (!item.isDirectory()) continue;
      const file = join(source, item.name, 'manifest.json');
      if (existsSync(file)) expand(JSON.parse(readFileSync(file, 'utf8')));
    }
  }
  return keys;
}

export function initializeSeeds(ledger, sources) {
  const db = ledger.db;
  const prior = db.prepare("SELECT value FROM meta WHERE key='seedImport'").get();
  if (prior?.value === '2') return;
  if (prior && prior.value !== '1') throw Error('Unknown seed import version');
  // A previous importer already consumed the local history. On upgrade add
  // only the newly identified diagnostics, even if those folders are gone.
  const keys = importedSeeds(prior ? [] : sources);
  ledger.transaction(() => {
    const add = db.prepare('INSERT OR IGNORE INTO seeds VALUES(?)');
    for (const key of keys) add.run(key);
    db.exec("INSERT OR REPLACE INTO meta VALUES('seedImport','2')");
  });
}
export function allocate(db, plan, draw = randomInt) {
  const used = db.prepare('SELECT 1 FROM seeds WHERE key=?');
  for (let i = 0; i < 128; ++i) {
    plan.seedBase = draw(2147482649);
    plan.shortSeedBase = draw(2147483649 - plan.shards);
    let keys;
    try {
      keys = seedKeys(plan);
    } catch (error) {
      if (error.message !== 'duplicate or pinned soak seed') throw error;
      continue;
    }
    if (keys.every((k) => !used.get(k))) return keys;
  }
  throw Error('Failed to allocate disjoint generator streams');
}
