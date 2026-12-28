/** Independent observations for math tests. Look only at the visible HTML
 * branch. Reading a MathML annotation would accept unrendered TeX. */
import type { Root, Nodes } from 'hast';
import { VFile } from 'vfile';
import { createProcessor } from '../components/markdown';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
} from '../components/pluginChain';
import { sanitizeSchema } from '../components/sanitizeSchema';
import { defaultEnginePlugins } from '../plugins/catalog';
import { renderMathPreview } from '../components/renderMathPreview';
import type { preprocessAIMDFrame } from './index';
import type { MathPreviewTail } from './mathTail';

export function observe(root: Root | null) {
  let text = '';
  let prose = '';
  const images: unknown[] = [];
  let count = 0;
  let displays = 0;
  const classes = new Set<string>();
  let scriptRows = '';
  // Inline markup and link targets outside formulas, in document order.
  const markup: string[] = [];
  const links: unknown[] = [];
  // Visible formula text and the prose outside formulas per table cell, in
  // document order.
  const cells: string[] = [];
  const cellProse: string[] = [];
  const cellNotes: string[][] = [];
  const notes: string[] = [];
  let cell = -1;
  function read(node: Nodes, visible: boolean) {
    if (node.type === 'element' && (node.tagName === 'td' || node.tagName === 'th')) {
      const outer = cell;
      cell = cells.push('') - 1;
      cellProse.push('');
      cellNotes.push([]);
      for (const child of node.children) read(child, visible);
      cell = outer;
      return;
    }
    // mhchem inserts transparent Xs to align labels and scripts.
    if (visible && node.type === 'element' && String(node.properties.style).includes('color:transparent')) return;
    if (node.type === 'text') {
      if (visible) text += node.value;
      else prose += node.value;
      if (visible && cell >= 0) cells[cell] += node.value.replace(/[\s\u200b]/g, '');
      if (!visible && cell >= 0) cellProse[cell] += node.value;
    }
    if (node.type === 'element' && node.tagName === 'img') images.push(node.properties.src);
    if (
      !visible &&
      node.type === 'element' &&
      /^(?:a|b|del|em|i|span|strong)$/.test(node.tagName) &&
      !String(node.properties.className ?? '').includes('katex')
    ) {
      markup.push(node.tagName);
      if (node.tagName === 'a') links.push(node.properties.href);
    }
    if (node.type === 'element' && Array.isArray(node.properties.className)) {
      for (const name of node.properties.className) {
        if (name === 'katex-mathml') {
          // The TeX a formula was rendered from, for checks of ownership
          // only: never evidence that it rendered.
          const note = (n: Nodes): string =>
            n.type === 'text' ? n.value : 'children' in n ? n.children.map(note).join('') : '';
          const find = (n: Nodes): Nodes | undefined =>
            n.type === 'element' && n.tagName === 'annotation'
              ? n
              : 'children' in n
                ? n.children.map(find).find(Boolean)
                : undefined;
          const annotation = find(node);
          notes.push(annotation ? note(annotation) : '');
          if (cell >= 0) cellNotes[cell].push(notes.at(-1)!);
          return;
        }
        if (name === 'katex-html') {
          visible = true;
          count++;
        }
        if (name === 'katex-display') displays++;
        // Fractions and radicals can already supply both vertical-list
        // classes. Keep the row counts of visible scripts in reading order.
        if (visible && name === 'msupsub') {
          const list = node.children[0];
          const names = list?.type === 'element' && list.properties.className;
          scriptRows += Array.isArray(names) && names.includes('vlist-t2') ? '2' : '1';
        }
        classes.add(String(name));
      }
    }
    if ('children' in node) for (const child of node.children) read(child, visible);
  }
  if (root) read(root, false);
  return {
    prose,
    images,
    text: text.replace(/[\s\u200b]/g, ''),
    count,
    displays,
    classes,
    scriptRows,
    markup,
    links,
    cells,
    cellProse: cellProse.map((s) => s.trim()),
    notes,
    cellNotes,
  };
}

type Observation = ReturnType<typeof observe>;
type Frame = ReturnType<typeof preprocessAIMDFrame>;

// The engine has no ambient Node types. Keep the comparison in the test harness.
const { isDeepStrictEqual } = (
  process as unknown as {
    getBuiltinModule(name: 'node:util'): { isDeepStrictEqual(a: unknown, b: unknown): boolean };
  }
).getBuiltinModule('node:util');

export function sameFrame(a: Frame, b: Frame) {
  return isDeepStrictEqual(a, b);
}

// Compare a complete preview with the same formula rendered after closure.
// Subscripts and superscripts can have identical glyphs in the same order.
export function sameFormula(a: Observation, b: Observation) {
  return a.text === b.text && a.scriptRows === b.scriptRows && isDeepStrictEqual(a.classes, b.classes);
}

export function sameMarkup(a: Observation, b: Observation) {
  return isDeepStrictEqual(a.links, b.links) && isDeepStrictEqual(a.markup, b.markup);
}

export function probe(preview: MathPreviewTail | undefined) {
  return observe(preview?.marker ? renderMathPreview(preview.tex, preview.kind !== 'inline') : null);
}

export function renderer(math = true, extras = true) {
  const processor = createProcessor({
    remarkPlugins: buildCoreRemarkPlugins(extras ? defaultEnginePlugins : [], math),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(extras),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, '', { math, provenance: 'probe' }),
  });
  return (source: string) => {
    const file = new VFile(source);
    const tree = processor.runSync(processor.parse(file), file);
    if (file.messages.some((message) => message.source === 'rehype-katex'))
      throw new Error('KaTeX rejected ' + JSON.stringify(source));
    return observe(tree);
  };
}
