/* global process, console */
import { execFileSync } from 'node:child_process';
import { TextDecoder } from 'node:util';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import { parse } from 'yaml';
import { RELEASE_TAG_PATTERN, releaseDirectories } from '../release-packages.mjs';
import { LEGS, SUITES, TASK_FILES, legSuite } from './soak-contract.mjs';

const canonical = (value) =>
  JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item
  );
/** Declaration packages carry no executable code. */
const isTypesPackage = (name) => name.startsWith('@types/');
/** pnpm peer suffixes name the @types versions a package resolved against, e.g.
 * `vite@8.2.1(@types/node@25.9.6)(esbuild@0.28.2)`. */
const withoutTypesPeers = (spec) => {
  let current = spec;
  for (let previous; previous !== current;) {
    previous = current;
    current = current.replace(/\(@types\/[^()]*\)/g, '');
  }
  return current;
};
// Only dev-only tooling is excluded from the full graph. A dependency reached
// through runtime dependencies is NEVER filtered by its name. Unknown engine
// dev dependencies stay significant (generators/oracles often live there).
const TEST_TOOLS = new Set([
  'vitest',
  '@vitest/browser',
  '@vitest/browser-playwright',
  '@vitest/coverage-v8',
  '@stryker-mutator/core',
  '@stryker-mutator/vitest-runner',
]);
const isTestTool = (name) => TEST_TOOLS.has(name);
const fullDevDependencies = (deps) =>
  Object.fromEntries(Object.entries(deps ?? {}).filter(([name]) => !isTestTool(name) && !isTypesPackage(name)));
const TOOL_ROOTS = ['vitest', 'yaml'];
const BUILD_ROOTS = ['typescript', 'tsdown'];
const TRAIN_BASE = 'scripts/soak/train-base.json';
const CONTROL_FILES = new Set([
  TRAIN_BASE,
  'scripts/soak/impact.mjs',
  'scripts/soak/eligibility.mjs',
  'scripts/soak/check-release.mjs',
  'scripts/soak/review.mjs',
  'scripts/soak/display.mjs',
  'scripts/soak/assert-coverage-map.mjs',
  'scripts/soak/coverage-map.json',
  'scripts/soak/coverage-census-faults.mjs',
  'scripts/soak/compare.mjs',
  'scripts/soak/probe-load.mjs',
  'scripts/soak/backup.mjs',
  'scripts/soak/gate-evidence.sh',
  'scripts/soak/optimization-evidence.mjs',
]);
const SMOKE_FILES = new Set([
  ...[
    'smoke',
    'controller',
    'cli',
    'ledger',
    'scheduler',
    'resources',
    'build',
    'prepare',
    'runtime',
    'supervisor',
    'transport',
    'worker',
    'worker-launch',
    'worker-state',
    'worker-remote',
    'worker-attempt',
    'worker-heartbeat',
    'reporter',
    'evidence',
    'planning',
    'pool',
    'replay',
    'daemon',
    'seeds',
  ].map((name) => `scripts/soak/${name}.mjs`),
  'scripts/soak/profiles/probe.json',
  'scripts/soak/task-setup.mjs',
  'scripts/soak/profiles/smoke.json',
]);
// The bounded smoke also validates real collection and parameter wiring
// for these contracts. The full release campaign remains mandatory.
const TASK_CONTRACT_FILES = new Set([
  'scripts/soak/soak-contract.mjs',
  'scripts/soak/coverage.mjs',
  'scripts/soak/test-inventory.json',
]);
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
  'peerDependenciesMeta',
];
const withoutTypesPackages = (map) =>
  map && Object.fromEntries(Object.entries(map).filter(([name]) => !isTypesPackage(name)));
/** A changed unit test is gated by CI, not by the soak: the campaign runs only
 * the leg files. */
const SOAK_LEG_FILES = new Set(Object.values(TASK_FILES));
/** Everything a suite may load. Used only where its module graph is incomplete. */
const SUITE_ROOTS = {
  engine: ['packages/engine/', 'packages/remark-mark-highlight/', 'packages/rehype-katex/', 'corpus/'],
};
SUITE_ROOTS.core = [...SUITE_ROOTS.engine, 'packages/core/', 'packages/code-language-detector/', 'tests/'];
for (const adapter of ['react', 'vue']) SUITE_ROOTS[adapter] = [...SUITE_ROOTS.core, `packages/${adapter}/`];
const suitesWithin = (file) => SUITES.filter((suite) => SUITE_ROOTS[suite].some((root) => file.startsWith(root)));
const isNonLegUnitTest = (file) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(file) && !/\.fuzz\.(test|spec)\./.test(file) && !SOAK_LEG_FILES.has(file);
const manifestInputs = (text) => {
  const p = JSON.parse(text);
  return canonical(
    Object.fromEntries(
      [...DEPENDENCY_FIELDS, 'scripts', 'engines', 'type', 'exports', 'main', 'module', 'sideEffects'].map((key) => [
        key,
        key === 'devDependencies'
          ? fullDevDependencies(p[key])
          : key === 'scripts'
            ? Object.fromEntries(
                Object.entries(p.scripts ?? {}).filter(([name]) =>
                  /^(prebuild|build|postbuild|preinstall|install|postinstall)$/.test(name)
                )
              )
            : DEPENDENCY_FIELDS.includes(key)
              ? withoutTypesPackages(p[key])
              : p[key],
      ])
    )
  );
};
function executable(text, file) {
  // Compare emitted JavaScript: erased types and comments cannot affect runtime,
  // except the directives Vitest and bundlers read from them.
  // Runtime re-exports remain significant because they may load different modules.
  const source = text;
  const { outputText } = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      removeComments: true,
    },
  });
  return [outputText, ...source.matchAll(/@(?:vitest|jest|module)-.*|@jsx.*|[@#]__\w+__/g)].join('\n');
}
function typesFreeSnapshot(snap) {
  const copy = { ...snap };
  for (const field of ['dependencies', 'optionalDependencies'])
    if (copy[field])
      copy[field] = Object.fromEntries(
        Object.entries(withoutTypesPackages(copy[field])).map(([name, version]) => [name, withoutTypesPeers(version)])
      );
  if (copy.transitivePeerDependencies)
    copy.transitivePeerDependencies = copy.transitivePeerDependencies.filter((name) => !isTypesPackage(name));
  return copy;
}
const TASK_SETUP = 'scripts/soak/task-setup.mjs';
const MODULE_ENDINGS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'];
const isCode = (file) => /\.[cm]?[jt]sx?$/.test(file);
/** Specifiers a module may load at run time, or null when one cannot be read
 * off the source or names a file to read as text. Counts every import that is
 * not declared type-only. */
function runtimeSpecifiers(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true);
  const specifiers = [];
  // The compiler adds the import this pragma names.
  let readable = !text.includes('@jsxImportSource');
  const add = (node) => {
    if (node && ts.isStringLiteralLike(node) && !node.text.includes('?')) specifiers.push(node.text);
    else readable = false;
  };
  const typeOnly = (clause) =>
    clause?.isTypeOnly ||
    (clause?.elements?.length > 0 && clause.elements.every((element) => element.isTypeOnly)) ||
    (clause?.namedBindings && !clause.name && typeOnly(clause.namedBindings));
  const visit = (node) => {
    if (ts.isTypeNode(node)) return;
    if (ts.isImportDeclaration(node)) {
      if (!typeOnly(node.importClause)) add(node.moduleSpecifier);
    } else if (ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && !node.isTypeOnly && !typeOnly(node.exportClause)) add(node.moduleSpecifier);
    } else if (ts.isImportEqualsDeclaration(node)) {
      if (!node.isTypeOnly && ts.isExternalModuleReference(node.moduleReference)) add(node.moduleReference.expression);
    } else if (ts.isCallExpression(node)) {
      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        /^(?:require|vi\.(?:importActual|importMock|mock|doMock))$/.test(node.expression.getText(source))
      )
        add(node.arguments[0]);
    } else if (
      ts.isPropertyAccessExpression(node) &&
      /^import\.meta\.(?:glob|url|dirname|filename)$/.test(node.getText(source))
    )
      readable = false;
    ts.forEachChild(node, visit);
  };
  visit(source);
  return readable ? specifiers : null;
}
/** What some leg of a suite may load: `files` of this repository, and
 * `dependencies` as importer and package name. Null when the graph is
 * incomplete: a leg file is missing, the test configuration names source of
 * its own, or a specifier is neither a file found here nor a declared package.
 *
 * Another workspace package is entered through its source, and its entry point
 * leads to everything it exports: the built package evaluates all of it. */
export function legModules(read, suite = 'engine') {
  // A path in the Vitest config can load package code too.
  const config = `packages/${suite}/vitest.config.ts`;
  const paths = executable(read(config) ?? '', config).matchAll(/['"`]((?:\.{1,2}\/|src\/(?!\*\*))[^'"`]*)/g);
  for (const [, file] of paths) if (path.posix.join(path.posix.dirname(config), file) !== TASK_SETUP) return null;
  const declared = new Map();
  const declares = (importer, name) => {
    if (!declared.has(importer)) {
      const manifest = JSON.parse(read(path.posix.join(importer, 'package.json')) || '{}');
      declared.set(
        importer,
        new Set(
          ['dependencies', 'devDependencies', 'peerDependencies'].flatMap((field) => Object.keys(manifest[field] ?? {}))
        )
      );
    }
    return declared.get(importer).has(name);
  };
  /** All files a path could name, not the one a resolver prefers. */
  const candidates = (base) =>
    [base, base.replace(/\.[cm]?jsx?$/, '')]
      .flatMap((name) => [name, ...MODULE_ENDINGS.flatMap((end) => [name + end, `${name}/index${end}`])])
      .filter((name) => /\.\w+$/.test(name) && read(name));
  /** The source of a workspace package's entry point: the one its build names,
   * else the file of that name. */
  const entry = (name, exported = 'index') => {
    const build = read(`packages/${name}/tsdown.config.ts`);
    const named = new RegExp(`[{,\\s]['"]?${exported}(?:/index)?['"]?: ['"](src/[^'"]+)['"]`).exec(build);
    return `packages/${name}/${named?.[1] ?? `src/${exported}`}`;
  };
  const files = new Set();
  const dependencies = new Set();
  const legs = LEGS.filter((leg) => legSuite(leg) === suite).map((leg) => TASK_FILES[leg]);
  const queue = [...legs, ...[TASK_SETUP].filter(read)];
  while (queue.length > 0) {
    const file = queue.pop();
    if (files.has(file)) continue;
    files.add(file);
    if (!isCode(file)) continue;
    const specifiers = read(file) ? runtimeSpecifiers(file, read(file)) : null;
    if (specifiers === null) return null;
    for (const specifier of specifiers) {
      const name = /^(?:@[^/]+\/)?[^/]+/.exec(specifier)?.[0];
      const workspace = /^@ai-markdown\/([^/]+)(?:\/(.+))?$/.exec(specifier);
      if (specifier.startsWith('.') || (workspace && read(`packages/${workspace[1]}/package.json`))) {
        const targets = candidates(
          workspace ? entry(workspace[1], workspace[2]) : path.posix.join(path.posix.dirname(file), specifier)
        );
        if (targets.length === 0) return null;
        queue.push(...targets);
      } else if (!specifier.startsWith('node:')) {
        const own = /^packages\/[^/]+/.exec(file)?.[0] ?? '.';
        const importer = [own, `packages/${suite}`, '.'].find((from) => declares(from, name));
        if (!importer) return null;
        if (!isTestTool(name)) dependencies.add(`${importer} ${name}`);
      }
    }
  }
  return { files, dependencies };
}
/** Resolved packages reached from a lockfile's importers, collected in `result`. */
function lockWalker(lock, result) {
  const visited = new Set();
  function snapshot(name, version, importer) {
    if (isTypesPackage(name)) return;
    if (version.startsWith('link:')) {
      workspace(path.posix.normalize(path.posix.join(importer, version.slice(5))));
      return;
    }
    const key = [`${name}@${version}`, version.replace(/^npm:/, '')].find((candidate) => lock.snapshots?.[candidate]);
    if (!key) throw new Error(`Unresolved dependency ${name}@${version}`);
    if (visited.has(key)) return;
    visited.add(key);
    const snap = lock.snapshots[key];
    result[withoutTypesPeers(key)] = { snapshot: typesFreeSnapshot(snap), package: lock.packages?.[key.split('(')[0]] };
    for (const [child, v] of Object.entries({ ...snap.dependencies, ...snap.optionalDependencies }))
      snapshot(child, v, importer);
  }
  function workspace(importer) {
    const key = `workspace:${importer}`;
    if (visited.has(key)) return;
    visited.add(key);
    const item = lock.importers?.[importer];
    if (!item) throw new Error(`Missing importer ${importer}`);
    const deps = withoutTypesPackages({
      ...fullDevDependencies(item.devDependencies),
      ...item.dependencies,
      ...item.optionalDependencies,
    });
    // The resolved version, not the requested range, determines executed code.
    result[key] = Object.fromEntries(
      Object.entries(deps).map(([name, data]) => [name, withoutTypesPeers(data.version)])
    );
    for (const [name, data] of Object.entries(deps)) snapshot(name, data.version, importer);
  }
  return { snapshot, workspace };
}
/** The resolved packages an adapter suite loads. Without a module graph, every
 * dependency of its package counts. */
export function suiteDependencies(lockText, suite, modules) {
  return suiteGraph(parse(lockText), suite, modules);
}
function suiteGraph(lock, suite, modules) {
  const result = {},
    { snapshot, workspace } = lockWalker(lock, result);
  if (!modules) {
    if (lock?.importers?.[`packages/${suite}`]) workspace(`packages/${suite}`);
    return canonical(result);
  }
  for (const entry of modules.dependencies) {
    const [importer, name] = entry.split(' ');
    const item = lock?.importers?.[importer];
    const { version } = item?.dependencies?.[name] ?? item?.devDependencies?.[name] ?? {};
    // A peer is provided by whoever declares it as a development dependency.
    if (!version) throw new Error(`Unresolved dependency ${entry}`);
    result[entry] = withoutTypesPeers(version);
    snapshot(name, version, importer);
  }
  return canonical(result);
}
export function dependencyGraph(lockText, kind = 'full') {
  return resolvedGraph(parse(lockText), kind);
}
function resolvedGraph(lock, kind) {
  const result = {};
  if (!lock?.importers?.['packages/engine']) throw new Error('Missing engine importer');
  const { snapshot, workspace } = lockWalker(lock, result);
  if (kind === 'full') workspace('packages/engine');
  const roots = kind === 'full' ? BUILD_ROOTS : TOOL_ROOTS;
  for (const importer of ['.', 'packages/engine', 'packages/remark-mark-highlight', 'packages/rehype-katex']) {
    const item = lock.importers?.[importer];
    for (const name of roots) {
      const dep = item?.devDependencies?.[name] ?? item?.dependencies?.[name];
      if (dep) {
        result[`tool:${importer}:${name}`] = withoutTypesPeers(dep.version);
        snapshot(name, dep.version, importer);
      }
    }
  }
  // Global override/patch tables include unrelated UI and mutation tools.
  // Resolved snapshots capture overrides; only patches reaching this graph matter.
  for (const [selector, hash] of Object.entries(lock.patchedDependencies ?? {}))
    if (patchReaches(selector, result)) result[`patch:${selector}`] = hash;
  return canonical(result);
}
function patchReaches(selector, graph) {
  const name = selector.match(/^(?:@[^/]+\/)?[^@]+/)[0];
  const version = selector.slice(name.length + 1);
  return Object.keys(graph).some((key) =>
    /^\d+\.\d+\.\d+(?:[-+].*)?$/.test(version) ? key.split('(')[0] === `${name}@${version}` : key.startsWith(`${name}@`)
  );
}
function relevantPatches(workspaceText, graph) {
  const config = parse(workspaceText);
  if (!config || typeof config !== 'object') throw new Error('Missing workspace config');
  return Object.fromEntries(
    Object.entries(config.patchedDependencies ?? {}).filter(([selector]) => patchReaches(selector, graph))
  );
}
/** Compare effective membership and installation mechanics. Resolution policy is
 * represented by the frozen lockfile graph, not by unrelated global overrides.
 * Never consult the currently installed node_modules for a historical range. */
export function workspaceInputs(text, lockText) {
  return workspaceConfig(text, (kind) => JSON.parse(dependencyGraph(lockText, kind)));
}
function workspaceConfig(text, graphOf) {
  const config = parse(text);
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Invalid workspace config');
  const {
    packages = ['**'],
    overrides: _overrides,
    catalog: _catalog,
    catalogs: _catalogs,
    patchedDependencies: _patches,
    peerDependencyRules: _peers,
    minimumReleaseAge: _age,
    minimumReleaseAgeExclude: _ageExclude,
    ...options
  } = config;
  if (!Array.isArray(packages) || !packages.every((pattern) => typeof pattern === 'string' && pattern.length > 0))
    throw new Error('Invalid workspace patterns');
  const graph = { ...graphOf('full'), ...graphOf('smoke') };
  options.allowBuilds = Object.fromEntries(
    Object.entries(options.allowBuilds ?? {}).filter(
      ([selector]) => selector.includes('*') || patchReaches(selector, graph)
    )
  );
  const inputs = [
    ...new Set([
      'packages/engine',
      'packages/remark-mark-highlight',
      'packages/rehype-katex',
      'corpus',
      ...Object.keys(graph)
        .filter((key) => key.startsWith('workspace:'))
        .map((key) => key.slice('workspace:'.length)),
    ]),
  ].sort();
  const positive = packages.filter((pattern) => !pattern.startsWith('!'));
  const negative = packages.filter((pattern) => pattern.startsWith('!')).map((pattern) => pattern.slice(1));
  const included = inputs.map((directory) => [
    directory,
    positive.some((pattern) => path.posix.matchesGlob(directory, pattern)) &&
      !negative.some((pattern) => path.posix.matchesGlob(directory, pattern)),
  ]);
  if (included.some(([, present]) => !present)) throw new Error('Engine verification workspace is excluded');
  return canonical({ options, included, patches: relevantPatches(text, graph) });
}
/** Job id → sorted Node pins (`node@x.y.z`) from `with.runtime` steps and
 *  `strategy.matrix.node` entries of a CI or release workflow. */
export function jobRuntimes(text) {
  const workflow = parse(text) ?? {};
  return new Map(
    Object.entries(workflow.jobs ?? {})
      .filter(
        ([id, job]) =>
          ['ci', 'verify', 'release', 'soak-impact', 'soak-smoke'].includes(id) ||
          (job.steps ?? []).some((step) =>
            /\bpnpm (?:run )?(?:build|test:unit|test:soak-smoke)(?:\s|$)/.test(step.run ?? '')
          )
      )
      .map(([id, job]) => [
        id,
        [
          ...(job.steps ?? []).filter((step) => step.with?.runtime).map((step) => String(step.with.runtime)),
          ...(job.strategy?.matrix?.node ?? []).map((node) => `node@${node}`),
        ].sort(),
      ])
  );
}
export function workflowRuntimeChanged(before, after) {
  const beforePins = new Set([...before.values()].flat());
  for (const [id, was] of before) {
    const now = after.get(id);
    // A removed job's identity cannot prove its verification still runs
    // elsewhere (a rename plus an upgrade keeps every pin present somewhere),
    // so any removed job that carried a pin is a change, a pure rename too.
    if (now ? canonical(was) !== canonical(now) : was.length > 0) return true;
  }
  for (const [id, now] of after) if (!before.has(id) && now.some((pin) => !beforePins.has(pin))) return true;
  return false;
}
// Removing only literal execution knobs lets cache/parallelism migrations use
// smoke, while aliases, setup hooks, test selection and unknown config stay full.
function configBehavior(text) {
  const source = ts.createSourceFile('vitest.config.ts', text, ts.ScriptTarget.Latest, true);
  const knobs = new Set([
    'fsModuleCache',
    'maxWorkers',
    'fileParallelism',
    'testTimeout',
    'hookTimeout',
    'teardownTimeout',
  ]);
  const transformed = ts.transform(source, [
    (context) => (root) => {
      const visit = (node) => {
        if (
          ts.isExportAssignment(node) &&
          ts.isCallExpression(node.expression) &&
          node.expression.expression.getText(source) === 'defineConfig'
        ) {
          const call = node.expression;
          const config = call.arguments[0];
          if (call.arguments.length === 1 && ts.isObjectLiteralExpression(config)) {
            const properties = config.properties.map((property) => {
              if (
                !ts.isPropertyAssignment(property) ||
                property.name.getText(source) !== 'test' ||
                !ts.isObjectLiteralExpression(property.initializer)
              )
                return property;
              const kept = property.initializer.properties.filter(
                (option) =>
                  !(
                    ts.isPropertyAssignment(option) &&
                    knobs.has(option.name.getText(source)) &&
                    (ts.isNumericLiteral(option.initializer) ||
                      [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(option.initializer.kind))
                  )
              );
              return ts.factory.updatePropertyAssignment(
                property,
                property.name,
                ts.factory.updateObjectLiteralExpression(property.initializer, kept)
              );
            });
            return ts.factory.updateExportAssignment(
              node,
              node.modifiers,
              ts.factory.updateCallExpression(call, call.expression, call.typeArguments, [
                ts.factory.updateObjectLiteralExpression(config, properties),
              ])
            );
          }
        }
        return ts.visitEachChild(node, visit, context);
      };
      return ts.visitNode(root, visit);
    },
  ]);
  try {
    return executable(ts.createPrinter().printFile(transformed.transformed[0]), 'vitest.config.ts');
  } finally {
    transformed.dispose();
  }
}
function decision(reasons, smokeReasons = [], suites = SUITES) {
  return {
    required: reasons.length > 0,
    smokeRequired: smokeReasons.length > 0,
    suites: reasons.length > 0 ? SUITES.filter((suite) => [...suites].includes(suite)) : [],
    reasons,
    smokeReasons,
  };
}
export function classify(paths, before, after) {
  const smokeReasons = [];
  const suites = new Set();
  /** Full-soak reasons. One that names no suite concerns them all. */
  const reasons = {
    list: [],
    push(reason, affected = SUITES) {
      reasons.list.push(reason);
      for (const suite of affected) suites.add(suite);
    },
  };
  const graphs = new Map();
  const inputs = (read) => {
    if (!graphs.has(read)) graphs.set(read, { lock: parse(read('pnpm-lock.yaml')) });
    return graphs.get(read);
  };
  const graph = (read, kind) => {
    const data = inputs(read);
    return (data[kind] ??= JSON.parse(resolvedGraph(data.lock, kind)));
  };
  // The suites with a leg that loads the file before or after the change. An
  // incomplete graph answers yes for everything the suite could load.
  const modulesOf = new Map(
    [before, after].map((read) => {
      const known = new Map();
      return [
        read,
        (suite) => {
          if (!known.has(suite)) known.set(suite, legModules(read, suite));
          return known.get(suite);
        },
      ];
    })
  );
  /** Read by the engine legs without an import. */
  const corpusInput = /^corpus\/(?:documents|src\/math)\//;
  const suitesLoading = (file) =>
    SUITES.filter((suite) =>
      [before, after].some((read) => {
        const modules = modulesOf.get(read)(suite);
        return modules ? modules.files.has(file) : suitesWithin(file).includes(suite);
      })
    );
  for (const file of paths) {
    const a = before(file),
      b = after(file);
    if (a === b || (/^(?:packages|tests)\//.test(file) && /\.d\.[cm]?ts$/i.test(file))) continue;
    if (file === 'pnpm-lock.yaml') {
      try {
        if (canonical(graph(before, 'full')) !== canonical(graph(after, 'full')))
          reasons.push(`${file}: engine, generator or build dependency graph changed`);
        const adapters = SUITES.filter((suite) => {
          if (suite === 'engine') return false;
          const [was, now] = [before, after].map((read) =>
            suiteGraph(inputs(read).lock, suite, modulesOf.get(read)(suite))
          );
          return was !== now;
        });
        if (adapters.length > 0) reasons.push(`${file}: dependencies of the mounted sessions changed`, adapters);
        if (canonical(graph(before, 'smoke')) !== canonical(graph(after, 'smoke')))
          smokeReasons.push(`${file}: soak execution toolchain changed`);
      } catch {
        reasons.push(`${file}: dependency impact could not be resolved`);
      }
    } else if (file === 'pnpm-workspace.yaml') {
      try {
        if (workspaceConfig(a, (kind) => graph(before, kind)) !== workspaceConfig(b, (kind) => graph(after, kind)))
          smokeReasons.push(`${file}: engine workspace installation changed`);
      } catch {
        reasons.push(`${file}: engine workspace impact could not be resolved`);
      }
    } else if (file.startsWith('patches/')) {
      if (file.endsWith('.md')) continue;
      try {
        for (const [kind, target] of [
          ['full', reasons],
          ['smoke', smokeReasons],
        ])
          if (
            [before, after].some((read) =>
              Object.values(relevantPatches(read('pnpm-workspace.yaml'), graph(read, kind))).includes(file)
            )
          )
            target.push(
              `${file}: patch reaches the ${kind === 'full' ? 'engine/generator/build' : 'soak tool'} dependency graph`
            );
      } catch {
        reasons.push(`${file}: patch impact could not be resolved`);
      }
    } else if (file === 'package.json') {
      const build = (text) =>
        canonical(
          Object.entries(JSON.parse(text || '{}').scripts ?? {})
            .filter(([name]) => /^(prebuild|build|postbuild|preinstall|install|postinstall)$/.test(name))
            .sort(([x], [y]) => x.localeCompare(y))
        );
      if (build(a) !== build(b)) reasons.push(file + ': root installation or build changed');
      const inputs = (text) => {
        const manifest = JSON.parse(text || '{}');
        return canonical({
          packageManager: manifest.packageManager,
          scripts: Object.fromEntries(
            Object.entries(manifest.scripts ?? {}).filter(([name]) => name === 'test:soak-smoke' || name === 'soak')
          ),
        });
      };
      if (inputs(a) !== inputs(b)) smokeReasons.push(`${file}: package manager or smoke entry point changed`);
    } else if (/^\.github\/workflows\/(release|ci)\.yml$/.test(file)) {
      if (workflowRuntimeChanged(jobRuntimes(a), jobRuntimes(b)))
        smokeReasons.push(`${file}: verification Node runtime changed`);
    } else if (/^packages\/(engine|remark-mark-highlight|rehype-katex)\/package.json$/.test(file)) {
      if (!a || !b || manifestInputs(a) !== manifestInputs(b))
        reasons.push(`${file}: runtime, generator or build contract changed`);
      const tools = (text) => {
        const manifest = JSON.parse(text || '{}');
        return canonical(
          Object.fromEntries(
            Object.entries(manifest.devDependencies ?? {}).filter(([name]) => TOOL_ROOTS.includes(name))
          )
        );
      };
      if (tools(a) !== tools(b)) smokeReasons.push(`${file}: soak execution dependencies changed`);
    } else if (/^packages\/(engine|remark-mark-highlight|rehype-katex)\//.test(file)) {
      const source = /^packages\/[^/]+\/src\//.test(file);
      if (
        (/\.(md|txt)$|\/LICENSE$/.test(file) ||
          isNonLegUnitTest(file) ||
          /\.(bench|evidence)\.[cm]?[jt]sx?$/.test(file)) &&
        !(source && /\.(md|txt)$/.test(file) && suitesLoading(file).length > 0)
      )
        continue;
      if (
        /^packages\/(engine|remark-mark-highlight|rehype-katex)\/(stryker\.conf\.json|stryker\.vitest\.config\.ts|vitest\.evidence\.config\.ts)$/.test(
          file
        ) ||
        file === 'packages/remark-mark-highlight/vitest.config.ts' ||
        file === 'packages/rehype-katex/vitest.config.ts'
      )
        continue;
      if (/\.[cm]?[jt]sx?$/.test(file) && a && b && executable(a, file) === executable(b, file)) continue;
      const affected = source && isCode(file) ? suitesLoading(file) : SUITES;
      if (affected.length === 0) continue;
      if (SOAK_LEG_FILES.has(file)) smokeReasons.push(`${file}: soak test entry changed`);
      if (file === 'packages/engine/vitest.config.ts' && a && b && configBehavior(a) === configBehavior(b))
        smokeReasons.push(`${file}: test execution settings changed`);
      else
        reasons.push(
          `${file}: engine/plugin implementation or verification changed`,
          file === 'packages/engine/vitest.config.ts' ? ['engine'] : affected
        );
    } else if (/^(?:packages|tests)\//.test(file)) {
      const [, name, rest] = /^packages\/([^/]+)\/(.+)$/.exec(file) ?? [];
      if (isNonLegUnitTest(file) || (/\.(md|txt)$/.test(file) && suitesLoading(file).length === 0)) continue;
      if (rest === 'vitest.config.ts' && SUITES.includes(name)) {
        if (a && b && executable(a, file) === executable(b, file)) continue;
        if (a && b && configBehavior(a) === configBehavior(b))
          smokeReasons.push(`${file}: test execution settings changed`);
        else reasons.push(`${file}: test configuration changed`, [name]);
        continue;
      }
      if (rest === 'package.json') {
        // The lockfile shows which of its development dependencies matter, and
        // the sources of the other packages here what a new version changes.
        const contract = (text) => {
          const { devDependencies: _, ...manifest } = JSON.parse(text || '{}');
          for (const field of ['dependencies', 'peerDependencies'])
            for (const name of Object.keys(manifest[field] ?? {}))
              if (name.startsWith('@ai-markdown/')) manifest[field][name] = '*';
          return manifestInputs(JSON.stringify(manifest));
        };
        const users = suitesWithin(file);
        if (users.length > 0 && contract(a) !== contract(b))
          reasons.push(`${file}: runtime or build contract changed`, users);
        continue;
      }
      if (isCode(file) && a && b && executable(a, file) === executable(b, file)) continue;
      const affected = /^(?:tsdown\.config\.ts|tsconfig\.json)$/.test(rest ?? '')
        ? suitesWithin(file)
        : suitesLoading(file);
      if (affected.length === 0) continue;
      if (SOAK_LEG_FILES.has(file)) smokeReasons.push(`${file}: soak test entry changed`);
      reasons.push(`${file}: code or verification of the mounted sessions changed`, affected);
    } else if (file.startsWith('corpus/') && (corpusInput.test(file) || suitesLoading(file).length > 0)) {
      reasons.push(
        `${file}: differential verification input changed`,
        SUITES.filter((suite) => (suite === 'engine' && corpusInput.test(file)) || suitesLoading(file).includes(suite))
      );
    } else if (file.startsWith('scripts/soak/')) {
      if (file.endsWith('.md') || file.endsWith('.test.mjs') || CONTROL_FILES.has(file)) continue;
      if (/\.[cm]?js$/.test(file) && a && b && executable(a, file) === executable(b, file)) continue;
      if (TASK_CONTRACT_FILES.has(file)) smokeReasons.push(`${file}: soak task collection or parameters changed`);
      (SMOKE_FILES.has(file) ? smokeReasons : reasons).push(
        `${file}: soak ${SMOKE_FILES.has(file) ? 'execution/evidence tooling' : 'sampling or verification contract'} changed`
      );
    } else if (file === '.nvmrc') {
      smokeReasons.push(file + ': Node runtime changed');
    } else if (file === 'tsconfig.base.json') {
      reasons.push(`${file}: shared compiler configuration changed`);
    } else if (before('pnpm-lock.yaml') || after('pnpm-lock.yaml')) {
      // Linked generator/build packages can live outside packages/engine.
      try {
        for (const kind of ['full', 'smoke']) {
          if (
            [before, after].some((read) =>
              Object.keys(graph(read, kind)).some(
                (key) => key.startsWith('workspace:') && file.startsWith(`${key.slice(10)}/`)
              )
            )
          ) {
            if (/\.(md|txt)$/.test(file) || isNonLegUnitTest(file)) continue;
            if (/\.[cm]?[jt]sx?$/.test(file) && a && b && executable(a, file) === executable(b, file)) continue;
            (kind === 'full' ? reasons : smokeReasons).push(
              `${file}: linked ${kind === 'full' ? 'engine' : 'tool'} workspace input changed`
            );
          }
        }
      } catch {
        reasons.push(`${file}: linked workspace impact could not be resolved`);
      }
    }
  }
  return decision(reasons.list, smokeReasons, suites);
}

// Maintainers advance this reviewed pointer only after a successful train.
// A pushed tag alone can describe a failed or partially uploaded release.
function publishedBase(git, target, recovery) {
  try {
    const record = JSON.parse(git(['show', target + ':' + TRAIN_BASE]));
    const { tag, commit } = record;
    if (
      Object.keys(record).length !== 2 ||
      typeof tag !== 'string' ||
      !tag.startsWith('v') ||
      !RELEASE_TAG_PATTERN.test(tag) ||
      commit === target ||
      git(['rev-parse', '--verify', 'refs/tags/' + tag + '^{commit}']) !== commit ||
      JSON.parse(git(['show', commit + ':package.json'])).version !== tag.slice(1) ||
      !git(['rev-list', '--first-parent', target]).split('\n').includes(commit)
    )
      return null;
    // A newer train may have shipped before the pointer was updated.
    // Only a recovery of that exact tagged commit can account for it.
    const tags = git(['tag', '--merged', target, '--no-merged', commit, '--list', 'v[0-9]*']);
    for (const newer of tags.split('\n')) {
      if (!RELEASE_TAG_PATTERN.test(newer)) continue;
      const tagged = git(['rev-parse', '--verify', 'refs/tags/' + newer + '^{commit}']);
      if (tagged === target) continue;
      if (newer !== recovery?.tag || tagged !== recovery.commit) return null;
    }
    return commit;
  } catch {
    // Missing tags, shallow history and malformed metadata all widen scope.
    return null;
  }
}

export function inspect(base, head = 'HEAD', cwd = process.cwd(), include = () => true, recovery) {
  const show = (args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: Infinity, stdio: ['ignore', 'pipe', 'pipe'] });
  const git = (args) => show(args).trim();
  const target = git(['rev-parse', '--verify', '--end-of-options', `${head}^{commit}`]);
  if (!base) {
    base = publishedBase(git, target, recovery);
    if (!base) {
      const reason = 'No verified published train base in the candidate history';
      return { base: null, head: target, ...decision([reason], [reason]) };
    }
  }
  base = git(['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]);
  git(['merge-base', '--is-ancestor', base, target]);
  const names = (args) => {
    // Preserve a leading U+FEFF as part of the path. Decode before splitting,
    // with invalid UTF-8 fatal so two different names cannot become aliases.
    const raw = execFileSync('git', args, { cwd, maxBuffer: Infinity });
    if (!raw.length) return [];
    const paths = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw).split('\0');
    if (paths.pop() !== '' || paths.includes('')) throw Error('Malformed NUL-delimited Git path list');
    return paths;
  };
  const paths = names(['diff', '--name-only', '--no-renames', '-z', base, target, '--']);
  // Resolve object ids separately from names. Batch reads cannot interpret a
  // newline, colon or leading space in a path as part of the Git protocol.
  const changed = new Set(paths);
  const blobs = new Map();
  const read = (ref) => {
    const files = new Map();
    const wanted = new Set();
    for (const entry of names(['ls-tree', '-rz', '--full-tree', ref])) {
      const split = entry.indexOf('\t');
      const [, kind, oid] = entry.slice(0, split).split(' ');
      const file = entry.slice(split + 1);
      if (split < 0 || !file || !oid || files.has(file)) throw Error('Malformed Git tree entry');
      files.set(file, oid);
      if (changed.has(file) || (/^(packages|scripts\/soak|tests)\//.test(file) && isCode(file))) {
        if (kind !== 'blob') throw Error('Expected blob: ' + file);
        if (!blobs.has(oid)) wanted.add(oid);
      }
    }
    if (wanted.size) {
      const bytes = execFileSync('git', ['cat-file', '--batch'], {
        cwd,
        input: [...wanted].join('\n') + '\n',
        maxBuffer: Infinity,
      });
      let pos = 0;
      for (const id of wanted) {
        const newline = bytes.indexOf(10, pos);
        const [actual, type, length] = bytes.toString('ascii', pos, newline).split(' ');
        const end = newline + 1 + Number(length);
        if (actual !== id || type !== 'blob' || bytes[end] !== 10) throw Error('Invalid Git batch response for ' + id);
        blobs.set(id, bytes.toString('utf8', newline + 1, end));
        pos = end + 1;
      }
      if (pos !== bytes.length) throw Error('Unexpected data after Git batch');
    }
    return (file) => {
      const oid = files.get(file);
      if (!oid) return undefined;
      if (!blobs.has(oid)) blobs.set(oid, show(['cat-file', 'blob', oid]));
      return blobs.get(oid);
    };
  };
  const before = read(base),
    after = read(target);
  for (const file of paths)
    if (before(file) === undefined && after(file) === undefined)
      throw Error(`Missing Git path on both sides: ${JSON.stringify(file)}`);
  return { base, head: target, ...classify(paths.filter(include), before, after) };
}
// An independent tag doesn't ship the engine or reset the next train's baseline.
export function forRelease(impact, tag) {
  if (!RELEASE_TAG_PATTERN.test(tag ?? '')) throw new Error(`Invalid release tag: ${tag}`);
  const packages = releaseDirectories(tag);
  if (packages.includes('engine')) return impact;
  return { ...impact, required: false, independentPackage: packages[0] };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const value = (flag) => {
    const i = process.argv.indexOf(flag);
    return i < 0 ? undefined : process.argv[i + 1];
  };
  const recovery =
    process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_EVENT_NAME === 'workflow_dispatch'
      ? { tag: value('--release-tag'), commit: process.env.REVIEWED_TAG_SHA }
      : undefined;
  const impact = inspect(value('--base'), value('--head'), undefined, undefined, recovery);
  const result = process.argv.includes('--release-tag') ? forRelease(impact, value('--release-tag')) : impact;
  console.log(JSON.stringify(result, null, 2));
  const legs = LEGS.filter((leg) => result.suites.includes(legSuite(leg)));
  const decisionLabel = result.required
    ? `FULL soak required before publication (${result.suites.join(', ')})`
    : result.smokeRequired
      ? 'SMOKE verification required; full soak not required'
      : 'No soak required';
  const label = result.independentPackage
    ? `${result.independentPackage} only (engine excluded). ${decisionLabel}`
    : decisionLabel;
  if (process.env.GITHUB_ACTIONS === 'true')
    console.log(`::notice title=Soak impact::${label}. See the job summary for the baseline and reasons.`);
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `required=${result.required}\nsuites=${result.suites.join(',')}\nsmoke_required=${result.smokeRequired}\nhead=${result.head}\n`
    );
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Soak impact\n\nDecision: **${label}**\n\nBase: \`${result.base}\`\nCandidate: \`${result.head}\`\n\n${legs.length ? `Legs: \`${legs.join(',')}\`\n\n` : ''}### Full campaign reasons for the release train\n\n${result.reasons.map((r) => `- ${r}`).join('\n') || 'None.'}\n\n### Bounded smoke reasons\n\n${result.smokeReasons.map((r) => `- ${r}`).join('\n') || 'None.'}\n\nThis report is informational, not passing evidence. CI and release verification run the bounded smoke when requested. Full campaigns remain a local release gate. The automatic range starts at the recorded published train. Release CI reassesses the final candidate.\n`
    );
}
