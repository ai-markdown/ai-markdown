/**
 * `incrementalParse: true` freezes references optimistically: a citation
 * without a definition no longer holds the frozen prefix at zero. What the session
 * hands downstream — trees, the block plan built by the identity-reusing
 * planner, the tail signal — must equal what a fresh full parse and a fresh
 * planner produce for every frame, including the frames where a late
 * definition turns frozen literal text into references and the engine
 * re-parses in full (fresh nodes, so the planner must not reuse its prefix).
 */
import { describe, expect, test } from 'vitest';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  parseStage,
  sanitizeSchema,
  transformStage,
} from '@ai-markdown/engine';
import { createBlockPlanner, createPipelineSession, deriveTailSignal, type PipelineFrameOptions } from './index';

const options: PipelineFrameOptions = {
  content: '',
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  remarkPlugins: buildCoreRemarkPlugins([]),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'optimistic-test-'),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  preserveForBodyHarvest: false,
  documentId: 'optimistic',
  provenance: 'optimistic-test',
  incrementalParse: true,
  defListEnabled: false,
  gfmTaskListItems: true,
  mathFlow: true,
};

function full(content: string) {
  const parsed = parseStage({ ...options, children: content });
  return { mdast: parsed.mdast, hast: transformStage(parsed) };
}

const SOURCE =
  'Survey results [1] and a note[^n].\n\nSecond paragraph.\n\n- item [2]\n\nThird paragraph.\n\n' +
  '[1]: https://example.test/one "One"\n\n[^n]: The note.\n\nAfter [1] and [^n].\n\n[2]: /two\n';

describe('pipeline session — optimistic references', () => {
  test('every frame: trees, block plan and tail signal equal a fresh full parse and a fresh planner', () => {
    const session = createPipelineSession();
    const planner = createBlockPlanner();
    const strip = (result: ReturnType<ReturnType<typeof createBlockPlanner>>) => ({
      keys: result.plan.map((item) => item.key),
      blocks: result.blocks,
      globalCtx: result.globalCtx,
    });
    for (const content of Array.from({ length: SOURCE.length }, (_, i) => SOURCE.slice(0, i + 1))) {
      const frame = session.parse({ ...options, content });
      const expected = full(content);
      expect(frame, content).toEqual(expected);
      const planned = planner(frame.mdast, frame.hast, content);
      const fresh = createBlockPlanner()(expected.mdast, expected.hast, content);
      expect(strip(planned), content).toEqual(strip(fresh));
      expect(deriveTailSignal(frame.mdast, content.length)).toEqual(deriveTailSignal(expected.mdast, content.length));
    }
  });

  test("the citation freezes under `true`; `'conservative'` restores the L4 rule", () => {
    const head = 'Cites [1] first.\n\nSecond paragraph.\n\n';
    const grown = `${head}Third paragraph.\n\n`;
    const optimistic = createPipelineSession();
    const a = optimistic.parse({ ...options, content: head });
    expect(optimistic.parse({ ...options, content: grown }).mdast.children[0]).toBe(a.mdast.children[0]);

    const l4 = createPipelineSession();
    const b = l4.parse({ ...options, incrementalParse: 'conservative', content: head });
    const c = l4.parse({ ...options, incrementalParse: 'conservative', content: grown });
    expect(c.mdast.children[0]).not.toBe(b.mdast.children[0]);
    expect(c).toEqual(full(grown));
  });
});
