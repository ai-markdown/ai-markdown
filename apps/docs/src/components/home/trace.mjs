import { strict as assert } from 'node:assert';
import { createPipelineSession } from '@ai-markdown/core';
import * as e from '@ai-markdown/engine';
import { toHtml } from 'hast-util-to-html';
const plugins = e.defaultEnginePlugins;
const defList = plugins.some((p) => p.name === 'definitionList');
const options = {
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  remarkPlugins: e.buildCoreRemarkPlugins(plugins),
  rehypePlugins: e.buildCoreRehypePlugins(e.sanitizeSchema, 'probe-'),
  remarkRehypeOptions: e.buildCoreRemarkRehypeOptions(defList),
  preserveForBodyHarvest: false,
  documentId: 'probe',
  provenance: 'probe',
  defListEnabled: defList,
  gfmTaskListItems: true,
  mathFlow: true,
};
const source = 'https://science.nasa.gov/moon/moon-phases/';
const lead = '## A lunar month\n\nThe Moon goes through eight [phases] in about **29.5 days**.\n\n';
const rows = '| Phase | What we see |\n| --- | --- |\n| New moon | Dark |\n| First quarter | Half lit |';
const steps = [
  lead + rows,
  lead + rows + '\n| Full moon | Fully lit |\n| Last quarter | Half lit |\n\n',
  lead + rows + '\n| Full moon | Fully lit |\n| Last quarter | Half lit |\n\n[phases]: ' + source,
];
const pipe = createPipelineSession();
let prev;
const snapshots = steps.map((content) => {
  const tree = pipe.parse({ ...options, content, incrementalParse: true });
  assert.deepEqual(tree, createPipelineSession().parse({ ...options, content, incrementalParse: false }));
  const blocks = tree.hast.children.filter((n) => n.type === 'element');
  const result = {
    content,
    html: toHtml(tree.hast),
    reused: blocks.filter((node, k) => prev?.[k] === node).map((node) => node.tagName),
  };
  prev = blocks;
  return result;
});
assert.deepEqual(snapshots[1].reused, ['h2', 'p']);
assert.ok(snapshots[2].html.includes('href="' + source + '"'));
assert.ok(!snapshots[1].html.includes('href='));
export { snapshots };
