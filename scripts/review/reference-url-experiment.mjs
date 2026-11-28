/* global process, console */
/**
 * Experiment behind "re-render only the blocks that cite a definition whose
 * url or title changed" — the residual cost of optimistic reference
 * freezing, where an answer's reference list streams in one character per
 * frame and every such frame used to be a full parse. The engine now
 * re-renders the affected frozen blocks instead (referenceRepair.ts) and
 * React re-renders only those blocks (core's `linkReferenceCtx`). Prints
 * tables; asserts nothing.
 *
 *   pnpm build
 *   node scripts/review/reference-url-experiment.mjs
 *
 * a. Frame classes. Each frame is parsed in full and its effective
 *    definitions read from the mdast (first definition per label: url and
 *    title; footnote definitions: existence — the engine's signature).
 *    Against the previous frame it is `same`, `existence` (a definition
 *    appeared or vanished) or `url/title` (same labels, a value changed).
 *    Only the last class can avoid a full parse: with existence unchanged
 *    micromark resolves the same references, so the prefix mdast is
 *    unchanged and only the hast of the references to the changed labels
 *    differs.
 *
 * b. Costs on the `url/title` frames, per frame (median):
 *    - parse side: a full parse, against what `advanceIncrementalParse`
 *      takes on the same frame of the stream (the splice plus the re-render
 *      of the affected frozen blocks). Affected blocks are read from the
 *      mdast: a top-level block whose subtree has a linkReference /
 *      imageReference to a changed label.
 *    - render side (React): blockMemo used to key every block that holds a
 *      reference by `globalCtx`, which encodes every definition's url and
 *      title, so ALL such blocks missed on these frames; an ideal key misses
 *      only the affected ones. "shipped key" is the current key — core's
 *      `linkReferenceCtx` for link/image-only blocks, `globalCtx` for the
 *      rest — compared with the previous frame's. Measured as hast → JSX
 *      (`toJsxRuntime`) over each set — React's reconcile and commit come
 *      on top and scale with the same block counts.
 *
 * c. The same stream on corpus variants whose blocks hold what the repair
 *    witnesses instead of refusing: a `<br>` in table cells, closed inline
 *    html in prose, footnote references in citing prose (numbered by the
 *    document, not the block). Per variant: how many url/title frames the
 *    engine spliced, and its median time on them.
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

  // What the engine takes per frame of the stream.
  let state = null;
  const engineTimes = frames.map((content) => {
    const [ms, result] = time(() => engine.advanceIncrementalParse(state, content, advanceOptions));
    state = result.nextState;
    return ms;
  });

  const counts = { same: 0, existence: 0, values: 0 };
  const full = [];
  const engineMs = [];
  const renderAll = [];
  const renderAffected = [];
  const renderShipped = [];
  const shippedShare = [];
  const blockShare = [];
  const refBlockShare = [];
  let previous = null;
  let previousKeys = new Map();
  for (const [frameIndex, content] of frames.entries()) {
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
        engineMs.push(engineTimes[frameIndex]);
        const affected = mdast.children.filter((child) => cites(child, changed));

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
    full,
    engineMs,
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
  'corpus\tfull parse ms\tengine ms\trender: blocks with refs ms\trender: affected ms\trender: shipped key ms\taffected/blocks\tblocks with refs/blocks\tshipped key misses/blocks'
);
for (const r of results)
  console.log(
    [
      `${r.kb} KB`,
      median(r.full).toFixed(2),
      median(r.engineMs).toFixed(2),
      median(r.renderAll).toFixed(2),
      median(r.renderAffected).toFixed(2),
      median(r.renderShipped).toFixed(2),
      `${(median(r.blockShare) * 100).toFixed(0)}%`,
      `${(median(r.refBlockShare) * 100).toFixed(0)}%`,
      `${(median(r.shippedShare) * 100).toFixed(0)}%`,
    ].join('\t')
  );

/** Deterministic variants of the corpus blocks (section c). */
function variants() {
  let seed = 11;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const prose = (block) => !/^(\||```|\$\$|#)/.test(block);
  return {
    plain: (blocks) => blocks,
    'table <br>': (blocks) =>
      blocks.map((block) =>
        block.startsWith('|') && r() < 0.5 ? block.replace(/\| see \[2\] \|/, '| see [2]<br>more |') : block
      ),
    'inline html': (blocks) =>
      blocks.map((block) => (prose(block) && r() < 0.1 ? block.replace('.', ' <kbd>Ctrl</kbd>.') : block)),
    footnotes: (blocks) => [
      ...blocks.map((block) => (prose(block) && r() < 0.15 ? block.replace('.', '[^n1].') : block)),
      '[^n1]: A footnote.',
    ],
  };
}

console.log('\nc. url/title frames on corpus variants');
console.log('corpus\tvariant\turl/title frames\tspliced\tengine ms');
for (const kb of [20, 80]) {
  for (const [name, transform] of Object.entries(variants())) {
    const body = transform(buildBlocks(kb * 1024)).join('\n\n') + '\n\n## References\n\n';
    const list = referenceList();
    let state = null;
    let previous = null;
    let spliced = 0;
    const ms = [];
    for (let i = 0; i < list.length; i++) {
      const content = body + list.slice(0, i + 1);
      const [t, result] = time(() => engine.advanceIncrementalParse(state, content, advanceOptions));
      state = result.nextState;
      const table = definitionTable(result.mdast);
      const valueFrame =
        previous !== null &&
        table.size === previous.size &&
        [...table.keys()].every((key) => previous.has(key)) &&
        [...table].some(([key, value]) => previous.get(key) !== value);
      previous = table;
      if (!valueFrame) continue;
      ms.push(t);
      if (result.usedIncremental) spliced += 1;
    }
    console.log(`${kb} KB\t${name}\t${ms.length}\t${spliced}\t${median(ms).toFixed(2)}`);
  }
}
