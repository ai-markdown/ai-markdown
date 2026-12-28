#!/usr/bin/env node
/* global process, console */

// Sync all versions across the monorepo.
//
// Usage: node scripts/version-packages.mjs <new-version>
//
// - Updates "version" for packages in TRAIN and skips independently versioned packages
// - Pins every peer on another release-train package (the Mantine integration's React adapter, the
//   adapters' optional stylesheet package) to exactly <new-version>
// - Updates selected version examples in READMEs and bilingual guides

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { TRAIN } from './release-packages.mjs';

const newVersion = process.argv[2];
if (!newVersion) {
  console.error('Usage: node scripts/version-packages.mjs <new-version>');
  process.exit(1);
}

if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(newVersion)) {
  console.error(`Invalid version: "${newVersion}". Expected format: x.y.z or x.y.z-tag`);
  process.exit(1);
}

const ROOT = resolve(import.meta.dirname, '..');
const PACKAGES_DIR = join(ROOT, 'packages');
const REACT_PKG_NAME = '@ai-markdown/react';

// Update root package.json
const rootPkgPath = join(ROOT, 'package.json');
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf-8'));
const rootOldVersion = rootPkg.version;
rootPkg.version = newVersion;
writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + '\n');
console.log(`${rootPkg.name} (root): ${rootOldVersion} → ${newVersion}`);

// Update each package
const packageDirs = readdirSync(PACKAGES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const dir of packageDirs) {
  const pkgPath = join(PACKAGES_DIR, dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  const oldVersion = pkg.version;

  if (pkg.private) {
    console.log(`${pkg.name}: ${oldVersion} (private workspace — not published)`);
    continue;
  }

  if (!TRAIN.includes(dir)) {
    console.log(`${pkg.name}: ${oldVersion} (independent — not part of the release train)`);
    continue;
  }

  pkg.version = newVersion;

  // The train ships together, so a peer on another train package is that exact version:
  // a package manager then reports any mix of train versions.
  for (const peer of Object.keys(pkg.peerDependencies ?? {}))
    if (TRAIN.some((train) => peer === `@ai-markdown/${train}`)) pkg.peerDependencies[peer] = newVersion;

  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`${pkg.name}: ${oldVersion} → ${newVersion}`);
}

// Sync React version references in READMEs, adapter references and allowlisted guides
// (peer-dep install snippets like `"@ai-markdown/react": "^1.4.5"` and inline
// examples like `@ai-markdown/react@1.4.5`) so docs don't drift behind
// releases. The peer snippet takes the exact version package.json receives,
// except in the guide for third-party integration packages: those do not ship
// with the train, so it recommends a caret range on the current version.
//
// Guides are an explicit allowlist, never a directory glob: release notes,
// migration guides, release records and any guide that describes a specific
// past release (release-highlights.md, migrating-to-v2.md,
// framework-transition.md, releasing-3.0.md, architecture.md's "stable
// @ai-markdown/vue@3.0.0 adapter") carry version references that must stay
// as written. Add a guide here only when its install or peer snippet is
// meant to move with every train version.
const GUIDES_DIR = join(ROOT, 'apps', 'docs', 'content', 'guides');
const TRANSLATED_CONTENT_DIR = join(
  ROOT,
  'apps',
  'docs',
  'content',
  'translations',
  'zh-cn',
  'apps',
  'docs',
  'content'
);
const TRACKING_GUIDES = ['extending-via-subpackage.md', 'getting-started.md'];
const THIRD_PARTY_GUIDE = 'extending-via-subpackage.md';
// These guides also discuss older versions. Only move the example that
// matches the previous train, leaving every other version reference alone.
const tagLink = (version) => `[\`v${version}\`](https://github.com/ai-markdown/ai-markdown/tree/v${version})`;
const exampleUpdates = new Map();
for (const dir of [GUIDES_DIR, join(TRANSLATED_CONTENT_DIR, 'guides')]) {
  exampleUpdates.set(join(dir, 'troubleshooting.md'), (text) =>
    text.replace(/^pnpm add --save-exact @ai-markdown\/styles@(\S+)$/gm, (command, version) =>
      version === rootOldVersion ? command.replace(version, newVersion) : command
    )
  );
  exampleUpdates.set(join(dir, 'api-conventions.md'), (text) =>
    text.replace(tagLink(rootOldVersion), tagLink(newVersion))
  );
}
const readmePaths = [
  join(ROOT, 'README.md'),
  ...packageDirs.map((dir) => join(PACKAGES_DIR, dir, 'README.md')),
  ...TRACKING_GUIDES.map((name) => join(GUIDES_DIR, name)),
  ...['react', 'vue', 'react-mantine'].map((name) => join(ROOT, 'apps', 'docs', 'content', 'reference', `${name}.md`)),
  ...TRACKING_GUIDES.map((name) => join(TRANSLATED_CONTENT_DIR, 'guides', name)),
  ...['react', 'vue', 'react-mantine'].map((name) => join(TRANSLATED_CONTENT_DIR, 'reference', `${name}.md`)),
  ...exampleUpdates.keys(),
];
const VERSION = String.raw`\d+\.\d+\.\d+(?:-[\w.]+)?`;
const PEER_SNIPPET = new RegExp(`("${REACT_PKG_NAME}":\\s*")\\^?${VERSION}(")`, 'g');
const INLINE_REFERENCE = new RegExp(`(${REACT_PKG_NAME}@)${VERSION}`, 'g');
for (const readmePath of readmePaths) {
  if (!existsSync(readmePath)) continue;
  const before = readFileSync(readmePath, 'utf-8');
  const range = readmePath.endsWith(THIRD_PARTY_GUIDE) && !newVersion.includes('-') ? `^${newVersion}` : newVersion;
  const updateExample = exampleUpdates.get(readmePath);
  let after = updateExample
    ? updateExample(before)
    : before.replace(PEER_SNIPPET, `$1${range}$2`).replace(INLINE_REFERENCE, `$1${newVersion}`);
  // The requirements page names the checkout's train explicitly. Keep the
  // versioned statement narrow so historical release descriptions never move.
  if (readmePath === join(GUIDES_DIR, 'getting-started.md')) {
    after = after.replace(
      new RegExp('This guide targets the `' + VERSION + '` package train\\.'),
      'This guide targets the `' + newVersion + '` package train.'
    );
  }
  // The translated requirements page carries the same statement.
  if (readmePath === join(TRANSLATED_CONTENT_DIR, 'guides', 'getting-started.md')) {
    after = after.replace(
      new RegExp('本指南针对 `' + VERSION + '` 版本系列。'),
      '本指南针对 `' + newVersion + '` 版本系列。'
    );
  }
  if (after !== before) {
    writeFileSync(readmePath, after);
    console.log(`${readmePath.slice(ROOT.length + 1)}: Current version refs → ${newVersion}`);
  }
}

console.log('\nDone. Run `pnpm install` to update the lockfile.');
