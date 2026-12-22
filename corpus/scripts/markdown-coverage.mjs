/**
 * What of the engine's Markdown surface the documents exercise.
 *
 * Five questions, and each takes its denominator from the code that defines
 * it: the tokens the parser can emit, the nodes the renderer handles, the
 * plugins the engine installs, the HTML its sanitize schema decides about, and
 * which construct can stand directly inside which. Each function returns `{ total, missing }`, so an
 * upgrade that adds a token, a plugin or an attribute fails the gate instead
 * of shrinking what "covered" means.
 */
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { parse, postprocess, preprocess } from 'micromark';
import { types } from 'micromark-util-symbol';
import remarkParse from 'remark-parse';
import remarkRehype, { defaultHandlers } from 'remark-rehype';
import { unified } from 'unified';
import * as engine from '@ai-markdown/engine';

const REMARK = engine.buildCoreRemarkPlugins(engine.defaultEnginePlugins);
const REHYPE = engine.buildCoreRehypePlugins(engine.sanitizeSchema, 'corpus-', { provenance: 'corpus' });

export function pipeline(remarkPlugins = REMARK, rehypePlugins = REHYPE) {
  return unified()
    .use(remarkParse)
    .use(remarkPlugins)
    .use(remarkRehype, engine.buildCoreRemarkRehypeOptions(true))
    .use(rehypePlugins)
    .freeze();
}

const parser = pipeline();

export function render(markdown, processor = parser) {
  const text = engine.preprocessLaTeX(markdown);
  return processor.runSync(processor.parse(text), text);
}

const walk = (node, visit) => {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
};

/** The TeX that reaches KaTeX: math nodes and `math` fences, not code. */
export function mathIn(markdown) {
  const found = [];
  walk(parser.parse(engine.preprocessLaTeX(markdown)), ({ type, lang, value }) => {
    if (type === 'math' || type === 'inlineMath' || (type === 'code' && lang === 'math')) found.push(value);
  });
  return found;
}

// ── tokens ────────────────────────────────────────────────────────────────

/** Token types no document can produce as an event, with the reason. */
export const INTERNAL_TOKENS = {
  labelLink: 'replaced by `label` when the bracket resolves, or by data when it does not',
  labelImage: 'replaced by `label` when the bracket resolves, or by data when it does not',
  labelEnd: 'replaced by `label` when the bracket resolves, or by data when it does not',
  chunkDocument: 'expanded into the tokens of its content',
  chunkContent: 'expanded into the tokens of its content',
  chunkFlow: 'expanded into the tokens of its content',
  chunkText: 'expanded into the tokens of its content',
  chunkString: 'expanded into the tokens of its content',
  space: 'merged into the data or the padding of inline code and math',
  attentionSequence: 'renamed when the run pairs, or replaced by data when it does not',
  strikethroughSequenceTemporary: 'renamed when the run pairs, or replaced by data when it does not',
  highlightSequenceTemporary: 'renamed when the run pairs, or replaced by data when it does not',
  mark: 'the node that `highlight` becomes, written in the same file as the tokens',
};

/** `package.json` of a dependency, looked up the way Node does. */
function manifestOf(name, from) {
  for (let dir = dirname(from); dir !== dirname(dir); dir = dirname(dir)) {
    try {
      return realpathSync(join(dir, 'node_modules', name, 'package.json'));
    } catch {
      // One level up.
    }
  }
  return undefined;
}

/** The ways a syntax extension writes a token name. */
const TOKEN_NAMES = [
  /\b(?:enter|exit)\(\s*["'](\w+)["']/g,
  /\bfactorySpace\([^"']*["'](\w+)["']/g,
  /\btype(?::|\s*=)\s*["'](\w+)["']/g,
  // The table extension picks its names in conditionals.
  /[?:] ["'](table[A-Z]\w*)["']/g,
  /\b(?:const|var) \w+ = ["'](\w+)["']/g,
  /\b(\w+): ["']\1["']/g,
];

/** Token names written in the syntax extensions the engine's plugins bring. */
function extensionTokens() {
  const names = new Set();
  const read = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory() && !/^(?:node_modules|dev)$/.test(entry.name)) read(path);
      // `html.js` compiles to HTML and names no token.
      if (!/(?<!test)\.js$/.test(entry.name) || entry.name === 'html.js') continue;
      const source = readFileSync(path, 'utf8').replace(/^\s*\/\/.*$/gm, '');
      for (const form of TOKEN_NAMES) for (const [, name] of source.matchAll(form)) names.add(name);
    }
  };
  const seen = new Set();
  const visit = (manifest) => {
    if (seen.has(manifest)) return;
    seen.add(manifest);
    const { name, dependencies, devDependencies } = JSON.parse(readFileSync(manifest, 'utf8'));
    if (name.startsWith('micromark-extension-') || name === '@ai-markdown/remark-mark-highlight')
      read(dirname(manifest));
    const engineItself = name === '@ai-markdown/engine';
    for (const dependency of Object.keys({ ...dependencies, ...(engineItself && devDependencies) })) {
      if (!/remark|micromark-extension/.test(dependency)) continue;
      const found = manifestOf(dependency, manifest);
      if (found) visit(found);
    }
  };
  const entry = createRequire(import.meta.url).resolve('@ai-markdown/engine');
  visit(join(dirname(dirname(entry)), 'package.json'));
  return names;
}

/** Every token of CommonMark, and every token an installed extension writes or handles. */
export function tokenCoverage(documents) {
  const { micromarkExtensions = [], fromMarkdownExtensions = [] } = parser.data();
  const all = new Set([...Object.values(types), ...extensionTokens()]);
  for (const extension of fromMarkdownExtensions.flat())
    for (const side of [extension.enter, extension.exit]) for (const type of Object.keys(side ?? {})) all.add(type);
  const seen = new Set();
  for (const markdown of documents) {
    const chunks = preprocess()(engine.preprocessLaTeX(markdown), undefined, true);
    const events = postprocess(parse({ extensions: micromarkExtensions.flat() }).document().write(chunks));
    for (const [, token] of events) seen.add(token.type);
  }
  // The names are read out of source text, so check them against the parser.
  const unread = [...seen].filter((type) => !all.has(type));
  if (unread.length) throw new Error(`tokens the parser emits and the reading missed: ${unread.join(', ')}`);
  return {
    total: [...all].filter((type) => !(type in INTERNAL_TOKENS)).length,
    missing: [...all].filter((type) => !seen.has(type) && !(type in INTERNAL_TOKENS)),
    stale: Object.keys(INTERNAL_TOKENS).filter((type) => seen.has(type) || !all.has(type)),
  };
}

// ── nodes ─────────────────────────────────────────────────────────────────

/** Nodes the renderer handles and the parser never builds. */
export const IMPOSSIBLE_NODES = {
  toml: 'the engine installs no frontmatter syntax',
  yaml: 'the engine installs no frontmatter syntax',
};

/** Every mdast node there is a handler for, default or the engine's own, and
 *  every one a syntax extension builds. */
export function nodeCoverage(documents) {
  const built = parser
    .data()
    .fromMarkdownExtensions.flat()
    .flatMap(({ enter, exit }) => [...Object.values(enter ?? {}), ...Object.values(exit ?? {})])
    .flatMap((handler) => [...String(handler).matchAll(/\btype: ["'](\w+)["']/g)].map((m) => m[1]))
    // Not a node of its own: the hast that inline math carries along.
    .filter((type) => type !== 'element');
  const handled = Object.keys({ ...defaultHandlers, ...engine.buildCoreRemarkRehypeOptions(true).handlers });
  const all = [...new Set([...handled, ...built])];
  const seen = new Set();
  for (const markdown of documents) walk(parser.parse(engine.preprocessLaTeX(markdown)), (node) => seen.add(node.type));
  // A line ending becomes a break in the plugin of that name.
  const remark = unified().use(remarkParse).use(REMARK).freeze();
  for (const markdown of documents)
    walk(remark.runSync(remark.parse(engine.preprocessLaTeX(markdown))), (node) => seen.add(node.type));
  return {
    total: all.filter((type) => !(type in IMPOSSIBLE_NODES)).length,
    missing: all.filter((type) => !seen.has(type) && !(type in IMPOSSIBLE_NODES)),
    stale: Object.keys(IMPOSSIBLE_NODES).filter((type) => seen.has(type) || !all.includes(type)),
  };
}

// ── plugins ───────────────────────────────────────────────────────────────

/** Installed plugins a document alone cannot give anything to do. */
export const IDLE_PLUGINS = {
  rehypeUnwrapCrossChunkImages: 'acts on placeholders that only a document split across several renderers has',
};

/** Leave each installed plugin out in turn: some document must notice. */
export function pluginCoverage(documents) {
  const output = (processor, markdown) => JSON.stringify(render(markdown, processor));
  // Without a plugin another may throw, which is noticing too. The full
  // pipeline may not: its errors are left to surface.
  const without = (processor, markdown) => {
    try {
      return output(processor, markdown);
    } catch (error) {
      return `threw ${error}`;
    }
  };
  // Smallest first: `some` stops at the first document that notices.
  const inputs = [...documents].sort((a, b) => a.length - b.length);
  const expected = [];
  const idle = [];
  let total = 0;
  for (const [stage, list] of [
    ['remark', REMARK],
    ['rehype', REHYPE],
  ]) {
    list.forEach((entry, i) => {
      const rest = list.filter((_, at) => at !== i);
      const processor = stage === 'remark' ? pipeline(rest) : pipeline(REMARK, rest);
      const name = (Array.isArray(entry) ? entry[0] : entry).name || `${stage}[${i}]`;
      total += 1;
      const notices = (markdown, at) => without(processor, markdown) !== (expected[at] ??= output(parser, markdown));
      if (!inputs.some(notices)) idle.push(name);
    });
  }
  return {
    total: total - Object.keys(IDLE_PLUGINS).length,
    missing: idle.filter((name) => !(name in IDLE_PLUGINS)),
    stale: Object.keys(IDLE_PLUGINS).filter((name) => !idle.includes(name)),
  };
}

// ── HTML ──────────────────────────────────────────────────────────────────

/** The engine's own HTML parsing step, the first of its plugins. */
const parseHtml = unified().use([REHYPE[0]]).freeze();

/** Properties of the engine's placeholder tags that no document can write: the
 *  names have capitals, and HTML lowers the case of an attribute. */
export const ENGINE_PROPERTIES = [
  ...['referenceType', 'documentId', 'localUrl', 'localTitle'].flatMap((name) => [
    `cross-chunk-link ${name}`,
    `cross-chunk-image ${name}`,
  ]),
  ...['localOccurrence', 'localNumber', 'documentId'].map((name) => `footnote-sup ${name}`),
];

/** Everything `sanitizeSchema` names, against the HTML authors wrote: the
 *  elements and properties the sanitizer is handed for it. */
export function htmlCoverage(documents) {
  const { tagNames, strip, attributes, protocols } = engine.sanitizeSchema;
  /** Values written, by `tag property` and by `* property`. */
  const written = new Map();
  const tags = new Set();
  const admitted = [];
  const visit = ({ type, tagName, properties }, html) => {
    // The parser adds elements such as `<tbody>` that nobody wrote.
    if (type !== 'element' || !html.includes(`<${tagName}`)) return;
    tags.add(tagName);
    for (const [name, value] of Object.entries(properties)) {
      const values = Array.isArray(value) ? value : [value];
      for (const id of [`${tagName} ${name}`, `* ${name}`]) {
        if (!written.has(id)) written.set(id, []);
        written.get(id).push(...values);
      }
      const allowed = [...(attributes[tagName] ?? []), ...attributes['*']].some((entry) => [entry].flat()[0] === name);
      if (allowed) admitted.push([name, String(value).toLowerCase()]);
    }
  };
  for (const markdown of documents)
    walk(parser.parse(engine.preprocessLaTeX(markdown)), ({ children = [] }) => {
      // Inline, every tag is a node of its own, so siblings are read together.
      if (!children.some(({ type }) => type === 'html')) return;
      const value = children.map((child) => (child.type === 'html' ? child.value : ' ')).join('');
      const source = value.toLowerCase();
      walk(parseHtml.runSync({ type: 'root', children: [{ type: 'raw', value }] }), (node) => visit(node, source));
    });
  const covered = new Map([...tagNames, ...strip].map((tag) => [`<${tag}>`, tags.has(tag)]));
  for (const [tag, list] of Object.entries(attributes))
    for (const entry of list) {
      // `['type', 'checkbox']` allows those values only, a class one by one.
      const [name, ...values] = [entry].flat();
      const id = `${tag} ${name}`;
      const found = written.get(id) ?? [];
      covered.set(id, found.length > 0);
      for (const value of values)
        covered.set(
          `${id}=${value}`,
          found.some((text) => (value instanceof RegExp ? value.test(text) : text === value))
        );
    }
  for (const [name, list] of Object.entries(protocols))
    for (const protocol of list)
      covered.set(
        `${name}=${protocol}:`,
        admitted.some(([property, url]) => property === name && url.startsWith(`${protocol}:`))
      );
  const authored = [...covered.keys()].filter((id) => !ENGINE_PROPERTIES.includes(id));
  return {
    total: authored.length,
    missing: authored.filter((id) => !covered.get(id)),
    stale: ENGINE_PROPERTIES.filter((id) => covered.get(id) !== false),
  };
}

// ── nesting ───────────────────────────────────────────────────────────────

/** Pairs Markdown cannot express, or the parser never builds. */
export const IMPOSSIBLE_PAIRS = {
  'link > link': 'a link cannot hold a link',
  'link > linkReference': 'a link cannot hold a link',
  'linkReference > link': 'a link cannot hold a link',
  'linkReference > linkReference': 'a link cannot hold a link',
  'tableCell > break': 'a table row is one line',
  'listItem > defList': 'the extension opens no definition list behind indentation',
  'footnoteDefinition > defList': 'the extension opens no definition list behind indentation',
};

/** Containers that hold one kind of node only: their items, rows or cells. */
const FIXED_CONTENT = ['list', 'table', 'tableRow', 'defList'];

/**
 * Every construct directly inside every container.
 *
 * The content model is read off the trees: what holds text is an inline
 * container, what holds paragraphs is a block container, and whatever stands
 * in one container of a kind has to stand in all of them. A construct the
 * documents lack altogether is for the token, node and plugin gates to report.
 */
export function nestingCoverage(documents) {
  const children = new Map();
  for (const markdown of documents) {
    walk(parser.parse(engine.preprocessLaTeX(markdown)), (node) => {
      if (!node.children) return;
      const set = children.get(node.type) ?? new Set();
      for (const child of node.children) set.add(child.type);
      children.set(node.type, set);
    });
  }
  // A container of the kind holds the witness, or something only its kind holds.
  const contentOf = (containers) => new Set(containers.flatMap(([, set]) => [...set]));
  const holding = (witness) => [...children].filter(([, set]) => set.has(witness));
  const kinds = { text: contentOf(holding('text')), paragraph: contentOf(holding('paragraph')) };
  const pairs = [];
  for (const [witness, other] of [
    ['text', 'paragraph'],
    ['paragraph', 'text'],
  ]) {
    const own = [...kinds[witness]].filter((type) => !kinds[other].has(type));
    const containers = [...children].filter(([, set]) => own.some((type) => set.has(type)));
    const content = contentOf(containers);
    for (const [container, set] of containers)
      for (const leaf of content) pairs.push([`${container} > ${leaf}`, set.has(leaf)]);
  }
  // One that shows neither kind must not leave the count that way.
  const known = new Set(pairs.map(([pair]) => pair.split(' > ')[0]));
  for (const container of children.keys())
    if (!known.has(container) && !FIXED_CONTENT.includes(container)) pairs.push([`${container} > its content`, false]);
  const possible = pairs.filter(([pair]) => !(pair in IMPOSSIBLE_PAIRS));
  return {
    total: possible.length,
    missing: possible.filter(([, present]) => !present).map(([pair]) => pair),
    stale: Object.keys(IMPOSSIBLE_PAIRS).filter((pair) => pairs.find(([p]) => p === pair)?.[1] !== false),
  };
}
