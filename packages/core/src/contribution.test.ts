import { describe, expect, test } from 'vitest';
import type { Root as MdastRoot } from 'mdast';
import type { Root as HastRoot } from 'hast';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  parseStage,
  sanitizeSchema,
  transformStage,
  type ChunkData,
} from '@ai-markdown/engine';
import { createContributionSession } from './contribution';

const pipelineOf = (content: string): { mdast: MdastRoot; hast: HastRoot } => {
  const parsed = parseStage({
    children: content,
    remarkPlugins: buildCoreRemarkPlugins([]),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'doc-'),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  });
  return { mdast: parsed.mdast as MdastRoot, hast: transformStage(parsed) as HastRoot };
};

describe('contribution session — duplicate definitions', () => {
  test('the first definition is fingerprinted and published, as the footer renders it', () => {
    const published: ChunkData[] = [];
    const registry = { contributeChunkData: (_symbol: symbol, data: ChunkData) => void published.push(data) };
    const session = createContributionSession();
    const sym = Symbol('chunk');
    const commit = (content: string) =>
      session.commit({
        pipeline: pipelineOf(content),
        ownLabels: { footnoteLabels: new Set(['A']), linkLabels: new Set(['L']) },
        registry,
        targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
        sym,
        clobberPrefix: 'doc-',
        chain: [],
      });
    const doc = (first: string, url: string) =>
      `See[^a] and [l].\n\n[^a]: ${first}\n\n[^a]: dog\n\n[l]: ${url}\n[l]: /second\n`;
    commit(doc('cat', '/one'));
    // An equal-length edit of the FIRST definition: the footer changes, so
    // the chunk must publish again.
    commit(doc('fox', '/one'));
    expect(published).toHaveLength(2);
    expect(published[1].defs.get('A')?.contentSource).toContain('fox');
    expect(published[1].linkDefs.get('L')?.url).toBe('/one');
  });

  test('a footer that raw html swallowed and gave back publishes again', () => {
    const published: ChunkData[] = [];
    const registry = { contributeChunkData: (_symbol: symbol, data: ChunkData) => void published.push(data) };
    const session = createContributionSession();
    const sym = Symbol('chunk');
    const commit = (content: string) =>
      session.commit({
        pipeline: pipelineOf(content),
        ownLabels: { footnoteLabels: new Set(['X']), linkLabels: new Set() },
        registry,
        targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
        sym,
        clobberPrefix: 'doc-',
        chain: [],
      });
    commit('Mark[^x].\n\n[^x]: body\n\n<template>');
    commit('Mark[^x].\n\n[^x]: body\n\n<template></template>');
    const last = published.at(-1);
    expect(last).toBeDefined();
    expect(last?.defs?.get('X')?.bodyHast?.length ?? 0).toBeGreaterThan(0);
  });
});
