/* global process, console, structuredClone */
/**
 * Experiment behind "re-render only the blocks that cite a definition whose
 * url or title changed" — the residual cost of optimistic reference
 * freezing, where an answer's reference list streams in one character per
 * frame and every such frame is a full parse. Prints tables; asserts
 * nothing; implements nothing.
 *
 *   pnpm build
 *   node scripts/review/reference-url-experiment.mjs
 *
 * a. Frame classes. Each frame is parsed in full and its effective
 *    definitions read from the mdast (first definition per label: url and
 *    title; footnote definitions: existence — the engine's signature).
 *    Against the previous frame it is `same`, `existence` (a definition
 *    appeared or vanished) or `url/title` (same labels, a value changed).
 *    Only the last class could avoid a full parse: with existence unchanged
 *    micromark resolves the same references, so the prefix mdast is
 *    unchanged and only the hast of the references to the changed labels
 *    differs.
 *
 * b. Costs on the `url/title` frames, per frame (median):
 *    - parse side: today's full parse, against an estimate of the local
 *      path = a splice frame's cost in the same stream (the tail still
 *      re-parses) + `transformStage` over only the affected top-level blocks
 *      plus the current definitions (mdast-util-to-hast resolves references
 *      from the tree it transforms). The estimate leaves out the injection
 *      and alignment a real implementation needs, so it is a lower bound.
 *      Affected blocks are read from the mdast: a top-level block whose
 *      subtree has a linkReference/imageReference to a changed label.
 *    - render side (React): blockMemo used to key every block that holds a
 *      reference by `globalCtx`, which encodes every definition's url and
 *      title, so ALL such blocks missed on these frames; an ideal key misses
 *      only the affected ones. "shipped key" is the current key — core's
 *      `linkReferenceCtx` for link/image-only blocks, `globalCtx` for the
 *      rest — compared with the previous frame's. Measured as hast → JSX
 *      (`toJsxRuntime`) over each set — React's reconcile and commit come
 *      on top and scale with the same block counts.
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { buildBlocks, referenceList } from './ai-answer-corpus.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const engine = await import(pathToFileURL(resolve(root, 'packages/engine/dist/index.js')).href);
const core = await import(pathToFileURL(resolve(root, 'packages/core/dist/index.js')).href);
const reactRequire = createRequire(resolve(root, 'packages/react/package.json'));
const { toJsxRuntime } = await import(pathToFileURL(reactRequire.resolve('hast-util-to-jsx-runtime')).href);
const jsxRuntime = reactRequire('react/jsx-runtime');

const pipeline = {
  remarkPlugins: engine.buildCoreRemarkPlugins([]),
  rehypePlugins: engine.buildCoreRehypePlugins(engine.sanitizeSchema, 'experiment-'),
  remarkRehypeOptions: engine.buildCoreRemarkRehypeOptions(false),
};
const advanceOptions = {
  ...pipeline,
  depsKey: ['experiment'],
  defListEnabled: false,
  gfmTaskListItems: true,
  mathFlow: true,
  optimisticReferences: true,
};

const PHRASING = new Set(['paragraph', 'heading', 'table']);
/** The engine's definition signature (referenceSignature.ts), first wins. */
function definitionTable(mdast) {
  const table = new Map();
  const visit = (node) => {
    if (node.type === 'definition') {
      if (!table.has(`L${node.identifier}`)) table.set(`L${node.identifier}`, `${node.url}\u0000${node.title ?? ''}`);
      return;
    }
    if (node.type === 'footnoteDefinition' && !table.has(`F${node.identifier}`)) table.set(`F${node.identifier}`, '');
    if (PHRASING.has(node.type)) return;
    for (const child of node.children ?? []) visit(child);
  };
  visit(mdast);
  return table;
}
function firstDefinitions(mdast) {
  const seen = new Set();
  const out = [];
  const visit = (node) => {
    if (node.type === 'definition' && !seen.has(node.identifier)) {
      seen.add(node.identifier);
      out.push(node);
    }
    if (!PHRASING.has(node.type)) for (const child of node.children ?? []) visit(child);
  };
  visit(mdast);
  return out;
}
function cites(node, labels) {
  if ((node.type === 'linkReference' || node.type === 'imageReference') && labels.has(node.identifier)) return true;
  return (node.children ?? []).some((child) => cites(child, labels));
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0 ? NaN : sorted[Math.floor(sorted.length / 2)];
};
const time = (fn) => {
  const t = performance.now();
  const value = fn();
  return [performance.now() - t, value];
};
const toJsx = (el) => toJsxRuntime(el, { Fragment: jsxRuntime.Fragment, jsx: jsxRuntime.jsx, jsxs: jsxRuntime.jsxs });

function experiment(kb) {
  const body = buildBlocks(kb * 1024).join('\n\n') + '\n\n## References\n\n';
  const list = referenceList();
  const frames = Array.from({ length: list.length }, (_, i) => body + list.slice(0, i + 1));

  // Splice cost in the same stream: what the tail parse costs per frame.
  let state = null;
  const spliceTimes = [];
  for (const content of frames) {
    const [ms, result] = time(() => engine.advanceIncrementalParse(state, content, advanceOptions));
    if (result.usedIncremental) spliceTimes.push(ms);
    state = result.nextState;
  }
  const tail = median(spliceTimes);

  const counts = { same: 0, existence: 0, values: 0 };
  const full = [];
  const local = [];
  const renderAll = [];
  const renderAffected = [];
  const renderShipped = [];
  const shippedShare = [];
  const blockShare = [];
  const refBlockShare = [];
  let previous = null;
  let previousKeys = new Map();
  for (const content of frames) {
    const [parseMs, parsed] = time(() => engine.parseStage({ ...pipeline, children: content }));
    const [transformMs, hast] = time(() => engine.transformStage(parsed));
    const mdast = parsed.mdast;
    const table = definitionTable(mdast);
    if (previous !== null) {
      const sameKeys = table.size === previous.size && [...table.keys()].every((key) => previous.has(key));
      const changed = new Set(
        [...table].filter(([key, value]) => previous.get(key) !== value).map(([key]) => key.slice(1))
      );
      if (!sameKeys) counts.existence += 1;
      else if (changed.size === 0) counts.same += 1;
      else {
        counts.values += 1;
        full.push(parseMs + transformMs);
        const affected = mdast.children.filter((child) => cites(child, changed));
        // A fresh parse supplies the processor and file; the transform may
        // mutate the mdast it runs on, so it gets a copy (copy not timed).
        const scratch = engine.parseStage({ ...pipeline, children: content });
        const subset = structuredClone({ type: 'root', children: [...affected, ...firstDefinitions(mdast)] });
        const [subsetMs] = time(() => engine.transformStage({ ...scratch, mdast: subset }));
        local.push(tail + subsetMs);

        const planned = core.createBlockPlanner()(mdast, hast, content);
        const blockEls = planned.plan.filter((item) => item.kind === 'block').map((item) => item.el);
        if (blockEls.length !== planned.blocks.length) throw new Error('plan/block mismatch');
        const affectedStarts = new Set(affected.map((child) => child.position.start.offset));
        const withRefs = blockEls.filter((_, i) => planned.blocks[i].hasReference);
        const hit = blockEls.filter((_, i) => affectedStarts.has(planned.blocks[i].startOffset));
        // The shipped key (core's linkReferenceCtx, else globalCtx): a
        // reference block re-renders when its key differs from last frame's.
        const keyOf = (block) => core.linkReferenceCtx(block, planned.linkDefinitions) ?? planned.globalCtx;
        const shipped = blockEls.filter(
          (_, i) =>
            planned.blocks[i].hasReference &&
            previousKeys.get(planned.blocks[i].startOffset) !== keyOf(planned.blocks[i])
        );
        renderShipped.push(time(() => shipped.forEach(toJsx))[0]);
        shippedShare.push(shipped.length / blockEls.length);
        renderAll.push(time(() => withRefs.forEach(toJsx))[0]);
        renderAffected.push(time(() => hit.forEach(toJsx))[0]);
        blockShare.push(hit.length / blockEls.length);
        refBlockShare.push(withRefs.length / blockEls.length);
      }
    }
    previous = table;
    const planned = core.createBlockPlanner()(mdast, hast, content);
    previousKeys = new Map(
      planned.blocks.map((block) => [
        block.startOffset,
        core.linkReferenceCtx(block, planned.linkDefinitions) ?? planned.globalCtx,
      ])
    );
  }
  return {
    kb,
    frames: frames.length,
    counts,
    tail,
    full,
    local,
    renderAll,
    renderAffected,
    renderShipped,
    blockShare,
    refBlockShare,
    shippedShare,
  };
}

console.log(`node ${process.version}`);
const results = [20, 80].map((kb) => {
  experiment(kb); // warm-up
  return experiment(kb);
});
console.log('\na. frame classes (definition table against the previous frame)');
console.log('corpus\tframes\tsame\texistence\turl/title');
for (const r of results)
  console.log(`${r.kb} KB\t${r.frames}\t${r.counts.same}\t${r.counts.existence}\t${r.counts.values}`);
console.log('\nb. url/title frames, median per frame');
console.log(
  'corpus\tfull parse ms\tlocal estimate ms\trender: blocks with refs ms\trender: affected ms\trender: shipped key ms\taffected/blocks\tblocks with refs/blocks\tshipped key misses/blocks'
);
for (const r of results)
  console.log(
    [
      `${r.kb} KB`,
      median(r.full).toFixed(2),
      median(r.local).toFixed(2),
      median(r.renderAll).toFixed(2),
      median(r.renderAffected).toFixed(2),
      median(r.renderShipped).toFixed(2),
      `${(median(r.blockShare) * 100).toFixed(0)}%`,
      `${(median(r.refBlockShare) * 100).toFixed(0)}%`,
      `${(median(r.shippedShare) * 100).toFixed(0)}%`,
    ].join('\t')
  );
console.log(
  `\nlocal estimate = splice frame median (${results.map((r) => `${r.kb} KB ${r.tail.toFixed(2)} ms`).join(', ')}) + transform of the affected blocks.`
);
