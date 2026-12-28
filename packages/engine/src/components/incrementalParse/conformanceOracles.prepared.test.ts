import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Point } from 'unist';

import * as markdown from '../markdown';
import * as incremental from './advanceIncrementalParse';
import {
  engineProbe,
  newOracleSweepStats,
  oracleCheckDoc,
  prepareSnapshotRawCheck,
  type NodeLike,
} from './conformanceOracles';
import * as harness from './spliceArbiterHarness';
import { CATALOG } from './testPluginCatalog';

function freezeTree<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value !== 'object' || value === null || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freezeTree(child, seen);
  return Object.freeze(value);
}

afterEach(() => vi.restoreAllMocks());

describe('prepared conformance references', () => {
  test.each(['repaired', 'corrupted'])('detects a previous position %s by the next frame', (kind) => {
    const doc = 'a\n\nb\n\n';
    const base = harness.runFull(doc, CATALOG[0]);
    const advance = incremental.advanceIncrementalParse;
    let frame = 0;
    let point: Point;
    vi.spyOn(incremental, 'advanceIncrementalParse').mockImplementation((...args) => {
      const result = advance(...args);
      if (++frame === 2) {
        point = result.hast.children[0].position!.end;
        if (kind === 'repaired') point.offset!++;
      }
      if (frame === 3) point.offset! += kind === 'repaired' ? -1 : 1;
      return result;
    });
    expect(engineProbe(doc, 'plain tail\n', CATALOG[0], base).disagreement).toContain('INTERMEDIATE frame');
    expect(frame).toBe(3);
  });

  test('raw signature ignores attribute key order but preserves targets and token order', () => {
    const doc = '<a href="/a" title="t" rel="author external">see</a>\n\nB\n\n';
    const check = prepareSnapshotRawCheck(doc, doc.length, CATALOG[0]);
    const transform = markdown.transformStage;
    let change = 'keys';
    vi.spyOn(markdown, 'transformStage').mockImplementation((parsed) => {
      const tree = transform(parsed);
      const first = tree.children[0];
      const link = first.type === 'element' && first.children[0];
      if (!link || link.type !== 'element' || !Array.isArray(link.properties.rel)) throw Error('missing link');
      if (change === 'href') link.properties.href = '/wrong';
      if (change === 'tokens') link.properties.rel = [...link.properties.rel].reverse();
      link.properties = Object.fromEntries(Object.entries(link.properties).reverse());
      return tree;
    });
    const reordered = check('tail\n');
    expect(reordered.nodesCompared).toBeGreaterThan(0);
    expect(reordered.detail).toBeNull();
    change = 'href';
    expect(check('tail\n').detail).toMatch(/^P-snap:/);
    change = 'tokens';
    expect(check('tail\n').detail).toMatch(/^P-snap:/);
  });

  test('optimistic repairs do not count toward the stable-definition splice floor', async () => {
    vi.stubEnv('INCREMENTAL_REFERENCES', 'optimistic');
    vi.resetModules();
    try {
      const oracle = await import('./conformanceOracles');
      const stats = oracle.newOracleSweepStats();
      const findings = oracle.oracleCheckDoc('a\n\nSee [id]\n\n[id]: /a', CATALOG[0], stats);
      expect(findings.filter((finding) => finding.severity === 'defect')).toEqual([]);
      expect(stats.definitionChangingSplices).toBeGreaterThan(0);
      expect(stats.eligibleIncrementalProbes).toBe(stats.incrementalProbes - stats.definitionChangingSplices);
      expect(stats.eligibleIncrementalProbes).toBeGreaterThan(0);
      expect(stats.eligibleIncrementalProbes).toBeLessThanOrEqual(oracle.spliceFloorBase(stats));
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  test('reuses only the frozen baseline and still detects a late reference definition on repeated probes', () => {
    const doc = 'uses [x] here\n\n';
    const config = CATALOG[0];
    const mdast = freezeTree(harness.runFull(doc, config).mdast);
    const parse = vi.spyOn(markdown, 'parseStage');
    const check = prepareSnapshotRawCheck(doc, 15, config, mdast as NodeLike);
    const first = check('[x]: /u\n');
    expect(first.nodesCompared).toBeGreaterThan(0);
    expect(first.detail).toMatch(/^P-snap:/);
    expect(check('plain tail\n').detail).toBeNull();
    expect(check('[x]: /u\n')).toEqual(first);
    // The baseline runs once; all three appended probes still parse, even
    // when a tail repeats. No output or probe-result cache hides a call.
    expect(parse.mock.calls.map(([options]) => options.children)).toEqual([
      doc,
      doc + '[x]: /u\n',
      doc + 'plain tail\n',
      doc + '[x]: /u\n',
    ]);
  });

  test('keeps raw-text swallowing visible and isolates prepared documents and configs', () => {
    const doc = '<iframe>\n\n<div>probe</div>\n\n';
    const rawText = prepareSnapshotRawCheck(doc, 28, CATALOG[0]);
    const plain = prepareSnapshotRawCheck('settled text\n\n', 14, CATALOG[1]);
    const before = rawText('</iframe>\n');
    expect(before.nodesCompared).toBeGreaterThan(0);
    expect(before.detail).toMatch(/^P-snap:/);
    expect(plain('more text\n').detail).toBeNull();
    expect(rawText('</iframe>\n')).toEqual(before);
  });

  test('shares read-only references while executing all engine frames, empty probes and zero-distance recursion', () => {
    const runFull = harness.runFull;
    const full = vi.spyOn(harness, 'runFull').mockImplementation((...args) => freezeTree(runFull(...args)));
    const advance = vi.spyOn(incremental, 'advanceIncrementalParse');
    const parseStage = markdown.parseStage;
    const transformStage = markdown.transformStage;
    const rawParsed = new WeakSet<markdown.ParsedMarkdown>();
    const parse = vi.spyOn(markdown, 'parseStage').mockImplementation((options) => {
      const parsed = parseStage(options);
      if (options.rehypePlugins?.length === 1) rawParsed.add(parsed);
      return parsed;
    });
    vi.spyOn(markdown, 'transformStage').mockImplementation((parsed) => {
      const tree = transformStage(parsed);
      return rawParsed.has(parsed) ? freezeTree(tree) : tree;
    });
    const stats = newOracleSweepStats();
    const findings = oracleCheckDoc('alpha\n\nomega\n', CATALOG[0], stats, 0, { idealIdentity: true });

    expect(findings.filter((finding) => finding.severity === 'defect')).toEqual([]);
    expect(stats.probesRun).toBe(30);
    expect(stats.spliceableProbes).toBe(26);
    expect(stats.documentsProbed).toBe(1);
    expect(stats.fullyBlindDocs).toBe(0);
    expect(stats.snapshotNodesCompared).toBeGreaterThan(0);
    expect(advance).toHaveBeenCalledTimes(stats.probesRun * 3);
    const fullInputs = full.mock.calls.map(([content]) => content);
    expect(new Set(fullInputs).size).toBe(fullInputs.length);
    // Only raw references use the truncated, one-plugin rehype chain.
    const rawInputs = parse.mock.calls
      .filter(([options]) => options.rehypePlugins?.length === 1)
      .map(([options]) => options.children);
    expect(rawInputs.length).toBeGreaterThan(0);
    expect(new Set(rawInputs).size).toBe(rawInputs.length);

    const referenceTrees = new Set(full.mock.results.flatMap((result) => [result.value.mdast, result.value.hast]));
    for (const result of advance.mock.results) {
      expect(referenceTrees.has(result.value.mdast)).toBe(false);
      expect(referenceTrees.has(result.value.hast)).toBe(false);
    }
  });

  test('reference reuse does not hide an intermediate engine-frame defect', () => {
    const advance = incremental.advanceIncrementalParse;
    vi.spyOn(incremental, 'advanceIncrementalParse').mockImplementation((...args) => {
      const result = advance(...args);
      return { ...result, mdast: { ...result.mdast, children: [] } };
    });
    const stats = newOracleSweepStats();
    const findings = oracleCheckDoc('alpha\n\nomega\n', CATALOG[0], stats, 0, { idealIdentity: true });
    const engineDefects = findings.filter(
      (finding) => finding.severity === 'defect' && finding.detail.startsWith('engine:')
    );
    expect(engineDefects).toHaveLength(stats.probesRun);
    expect(engineDefects.every((finding) => finding.detail.includes('INTERMEDIATE frame'))).toBe(true);
  });
});
