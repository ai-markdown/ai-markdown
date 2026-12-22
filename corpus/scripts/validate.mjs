#!/usr/bin/env node
/**
 * The corpus gate. Every claim this package makes about coverage is checked
 * here against the tool that would actually render it.
 *
 * The corpus aims at full coverage, and every denominator is read from the
 * code that defines it — a parser's token list, a schema, a registry, a state
 * machine — never written here by hand. What cannot be covered is listed by
 * name with its reason, and such a list fails too once it is wrong.
 *
 * Each check exists because the alternative is a corpus that looks
 * comprehensive and is not:
 *
 *  1. MERMAID PARSES. Every case goes through the installed `mermaid.parse`.
 *     Several registered types are beta and their grammar moves
 *     between minors; without this, an upgrade turns a diagram into a
 *     rendered error box and every benchmark keeps reporting a number.
 *
 *  2. MATH RENDERS. Every generated fragment goes through KaTeX with
 *     `throwOnError`. The generator already filtered on this, so a failure
 *     here means the checked-in file and the installed KaTeX have diverged —
 *     which is exactly what a dependency bump does.
 *
 *     The chemistry grammar, the Markdown surface, the sanitizer and the
 *     languages of the detector are measured the same way; see
 *     `mhchem-coverage.mjs` and `markdown-coverage.mjs`.
 *
 *  3. THE GENERATED FILE IS IN SYNC. Re-derives the math corpus and compares
 *     byte-for-byte with what is checked in. A stale generated file is the
 *     failure mode that hides the other two: it would keep passing checks 1
 *     and 2 against the OLD identifier set while the installed KaTeX has a
 *     new one.
 *
 *  4. THE COMMITTED DOCUMENTS ARE IN SYNC. Same shape as check 3, applied to
 *     `documents/`. Those files are the artefact a person actually reads, and
 *     committing them is what makes a corpus change visible in review; this
 *     is the gate that stops them drifting from the cases they were emitted
 *     from.
 *
 * WHO CONSUMES THIS PACKAGE: the engine's and core's math tests import the
 * cases. The other corpora do not, and that is a finding rather than an
 * omission. The five candidates were checked on 2026-09-03 and
 * each has a constraint that points the other way — `pinnedCorpus` is
 * deliberately frozen so boundary numbers stay comparable across revisions;
 * `engine/src/fixtures/scenarios.ts` is part of the engine's PUBLIC api and
 * cannot depend on a private package; `benchmarks/kit` generates
 * size-controlled content and would invalidate its baselines; core's story
 * fixtures forbid network resources, which the corpus's image placeholders
 * use. Those four constraints are why five separate corpora existed in the
 * first place. The package's `exports` map has been removed accordingly —
 * its `.` entry had pointed at a `src/index.ts` that was never written, and
 * nothing noticed, which is the tidiest possible proof that nothing imported
 * it.
 *
 * Run with `pnpm --filter @bench/corpus validate`.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const require = createRequire(import.meta.url);

let failed = 0;
const fail = (msg) => {
  failed += 1;
  process.stdout.write(`[corpus] FAIL ${msg}\n`);
};

/** One line per derived denominator. `stale` holds exceptions that no longer apply. */
function reportCoverage(what, { total, missing, stale = [] }) {
  if (missing.length) fail(`${what}: ${missing.length} of ${total} uncovered: ${missing.join(', ')}`);
  if (stale.length) fail(`${what}: listed as impossible but no longer so, or gone: ${stale.join(', ')}`);
  if (!missing.length && !stale.length) process.stdout.write(`[corpus] ${what}: ${total}/${total}\n`);
}

/** KaTeX warns about each unusual glyph; none of the checks reads that. */
const quietly = (run) => {
  const { warn } = console;
  console.warn = () => {};
  try {
    return run();
  } finally {
    console.warn = warn;
  }
};

// ── 1. mermaid ────────────────────────────────────────────────────────────

const { MERMAID_CASES, MERMAID_TYPES } = await import('../src/mermaid/diagrams.ts');
const { MERMAID_NON_ASCII_LIMITS } = await import('../src/mermaid/nonAscii.ts');

/**
 * mermaid needs a DOM even to PARSE, because it sanitises label text through
 * DOMPurify on the way in. A bare-node run reports
 * `DOMPurify.sanitize is not a function` for every diagram that has a label —
 * which reads exactly like a corpus error and is not one. The first version
 * of this gate looked green against a label-free `A-->B` and would have gone
 * on looking green while validating nothing.
 *
 * Installed before importing mermaid: the module captures `window` at load.
 */
const { JSDOM } = await import('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator;
globalThis.DOMPurify = undefined;

const mermaid = (await import('mermaid')).default;
const mermaidVersion = JSON.parse(
  readFileSync(join(dirname(require.resolve('mermaid/package.json')), 'package.json'), 'utf8')
).version;

mermaid.initialize({ startOnLoad: false, securityLevel: 'loose' });

const seenIds = new Set();
/** What mermaid itself detects each case as: the registry id, which is what coverage is about. */
const detectedAs = new Map();
for (const c of MERMAID_CASES) {
  if (seenIds.has(c.id)) fail(`mermaid: duplicate id ${c.id}`);
  seenIds.add(c.id);
  try {
    const { diagramType } = await mermaid.parse(c.src);
    detectedAs.set(c.id, diagramType);
  } catch (e) {
    fail(
      `mermaid ${c.id} (${c.type}): ${String(e.message ?? e)
        .split('\n')[0]
        .slice(0, 120)}`
    );
  }
}
process.stdout.write(
  `[corpus] mermaid ${mermaidVersion}: ${MERMAID_CASES.length} cases across ${MERMAID_TYPES.length} types\n`
);

/**
 * Coverage against what mermaid REGISTERS, not against a number written by
 * hand, and against the detector ids `mermaid.parse` reports — not the
 * directories under `dist/diagrams`. One directory can hold several types:
 * `railroad/` registers four (`railroad`, `railroadEbnf`, `railroadAbnf`,
 * `railroadPeg`), and a directory scan counted them as one, so three went
 * uncovered while this check reported full coverage.
 */
const registered = mermaid.getRegisteredDiagramsMetadata().map((d) => d.id);

/** Registered ids that are no diagram an author would ask for. Each must
 *  still be registered, so a stale entry here fails instead of hiding. */
const NOT_A_DOCUMENT_TYPE = {
  error: 'draws the error picture, for a failed parse or for the word itself',
  '---': 'matches a bare frontmatter block, which names no diagram',
};
for (const id of Object.keys(NOT_A_DOCUMENT_TYPE)) {
  if (!registered.includes(id)) fail(`mermaid: '${id}' is no longer registered — drop it from NOT_A_DOCUMENT_TYPE`);
}

const detected = new Set(detectedAs.values());
const uncovered = registered.filter((id) => !(id in NOT_A_DOCUMENT_TYPE) && !detected.has(id));
if (uncovered.length > 0) fail(`mermaid: ${uncovered.length} registered type(s) uncovered: ${uncovered.join(', ')}`);
else process.stdout.write(`[corpus] mermaid: ${detected.size}/${detected.size} registered types covered\n`);

/**
 * Shapes a flowchart node can name. The list has no public accessor, so it is
 * read from the bundled definitions; finding none fails.
 */
{
  const dist = join(dirname(require.resolve('mermaid/package.json')), 'dist/chunks/mermaid.core');
  const shapes = readdirSync(dist)
    .filter((name) => name.endsWith('.mjs'))
    .flatMap((name) => [
      ...readFileSync(join(dist, name), 'utf8').matchAll(
        /semanticName: "[^"]+",\s*name: "[^"]+",\s*shortName: "([^"]+)"/g
      ),
    ])
    .map((m) => m[1]);
  const flowcharts = MERMAID_CASES.filter((c) => c.type === 'flowchart').map((c) => c.src);
  const used = new Set(
    flowcharts.flatMap((src) =>
      // The property of a node, not the words of a label.
      [
        ...src
          .replace(/^\s*%%.*$/gm, '')
          .replace(/"[^"]*"/g, '""')
          .matchAll(/@\{[^}]*\bshape: ([\w-]+)/g),
      ].map((m) => m[1])
    )
  );
  if (shapes.length === 0) fail('mermaid: no shape definitions found — the bundle no longer has the form read here');
  reportCoverage('mermaid: named node shapes', {
    total: shapes.length,
    missing: shapes.filter((shape) => !used.has(shape)),
  });
}

/**
 * The INVERSE of the coverage check, and it exists because the coverage check
 * cannot see this: a case labelled with a type name that does not match what
 * mermaid detects — `'sequence'` where another case says `'sequenceDiagram'` —
 * inflates `MERMAID_TYPES`, which the corpus document prints as "covering all
 * N diagram types". Caught exactly that way on 2026-09-03, at 37 types against
 * a real 31. So the labels and the detected ids must map one to one.
 */
const labelOf = new Map();
for (const c of MERMAID_CASES) {
  const id = detectedAs.get(c.id);
  if (id === undefined) continue;
  const label = labelOf.get(id);
  if (label === undefined) labelOf.set(id, c.type);
  else if (label !== c.type)
    fail(`mermaid ${c.id}: labelled '${c.type}', but '${label}' is already the label for ${id}`);
}
if (labelOf.size !== MERMAID_TYPES.length) {
  fail(`mermaid: ${MERMAID_TYPES.length} type labels for ${labelOf.size} detected types — a label is spelled two ways`);
}

/**
 * Pinned limitations, asserted in BOTH directions.
 *
 * The `accepted` half is the ordinary one: the documented workaround has to
 * keep working. The `rejected` half is the half that earns its keep — when
 * mermaid fixes one of these, this goes red and someone updates the corpus,
 * instead of the corpus quietly going on recommending a workaround nobody
 * needs. A limitation that stopped being one is how a corpus starts teaching
 * people to write worse source than they have to.
 *
 * `alsoRejects` carries the non-CJK witnesses. They are asserted for a
 * specific failure mode: an upstream fix that widens the identifier class to
 * CJK and stops there would flip `rejected` while leaving `développement`
 * broken, and without these the corpus would call that done.
 */
const parses = async (src) => {
  try {
    await mermaid.parse(src);
    return true;
  } catch {
    return false;
  }
};

let limitsChecked = 0;
for (const c of MERMAID_NON_ASCII_LIMITS) {
  if (seenIds.has(c.id)) fail(`mermaid limits: id ${c.id} collides with a parsing case`);
  seenIds.add(c.id);
  if (await parses(c.rejected)) {
    fail(`mermaid limit ${c.id}: the rejected form now PARSES — mermaid ${mermaidVersion} fixed it, update the corpus`);
  }
  if (c.accepted !== null && !(await parses(c.accepted))) {
    fail(`mermaid limit ${c.id}: the documented working form no longer parses`);
  }
  for (const witness of c.alsoRejects ?? []) {
    if (await parses(witness)) {
      fail(`mermaid limit ${c.id}: a non-CJK witness now parses — the predicate has narrowed, re-derive it`);
    }
  }
  limitsChecked += 1;
}
const noWorkaround = MERMAID_NON_ASCII_LIMITS.filter((c) => c.accepted === null).length;
const notScript = MERMAID_NON_ASCII_LIMITS.filter((c) => !c.asciiAccepted).length;
process.stdout.write(
  `[corpus] mermaid: ${limitsChecked} pinned limitations still hold ` +
    `(${noWorkaround} with no working form, ${notScript} not script-related)\n`
);

// ── 2. math renders ───────────────────────────────────────────────────────

const katex = require('katex');
const katexVersion = JSON.parse(
  readFileSync(join(dirname(require.resolve('katex/package.json')), 'package.json'), 'utf8')
).version;
const math = await import('../src/math/generated.ts');

if (math.KATEX_VERSION !== katexVersion) {
  fail(`math: generated against katex ${math.KATEX_VERSION}, installed is ${katexVersion} — run generate:math`);
}

const checkAll = (name, list, displayMode) => {
  let bad = 0;
  for (const tex of list) {
    try {
      katex.renderToString(tex, { throwOnError: true, displayMode });
    } catch (e) {
      if (bad === 0) fail(`math ${name}: ${String(e.message ?? e).slice(0, 120)}`);
      bad += 1;
    }
  }
  if (bad > 0) fail(`math ${name}: ${bad} of ${list.length} fragments do not render`);
  return list.length;
};

let mathFragments = 0;
mathFragments += checkAll('LITERAL_CHARS', math.LITERAL_CHARS, false);
mathFragments += checkAll('MATH_SYMBOLS', math.MATH_SYMBOLS, false);
mathFragments += checkAll('TEXT_SYMBOLS', math.TEXT_SYMBOLS, false);
mathFragments += checkAll('MATH_FUNCTIONS', math.MATH_FUNCTIONS, false);
mathFragments += checkAll('MATH_MACROS', math.MATH_MACROS, false);
mathFragments += checkAll('MATH_ENVIRONMENTS', math.MATH_ENVIRONMENTS, false);
mathFragments += checkAll('DISPLAY_ONLY', math.DISPLAY_ONLY, true);
process.stdout.write(
  `[corpus] katex ${katexVersion}: ${mathFragments} fragments render, ` +
    `${math.GENERATED_IDENTIFIER_COUNT} identifiers covered\n`
);

{
  const { excluded, internals, untrusted } = JSON.parse(readFileSync(join(ROOT, 'src/math/excluded.json'), 'utf8'));
  // Private names stay out: `isPrivate` in the generator says which. The
  // public ones print to the console or only report a mismatch.
  const SILENT = ['\\]', '\\errmessage', '\\message', '\\show'];
  const isPublic = (id) => !/^\\(?:\\.|.*@)/.test(id);
  reportCoverage('katex: public identifiers and characters', {
    total: math.GENERATED_IDENTIFIER_COUNT + math.GENERATED_CHARACTER_COUNT + excluded.length,
    missing: [...excluded.map((entry) => entry.id), ...internals.filter((id) => isPublic(id) && !SILENT.includes(id))],
    stale: SILENT.filter((id) => !internals.includes(id)),
  });
  // Their fragments show a name, so the corpus covers the refusal and nothing
  // else. With trust each has to typeset, or it is a plain failure.
  for (const id of untrusted) {
    const fragment = math.MATH_FUNCTIONS.flatMap((line) => line.split(' \\quad ')).find((tex) => tex.includes(id));
    const html = katex.renderToString(fragment, { trust: true, strict: false });
    if (html.includes('#cc0000')) fail(`katex ${id}: shows an error even for a trusted document`);
  }
  process.stdout.write(
    `[corpus] katex: ${untrusted.length} of them only show their name, as links and HTML need trust\n`
  );
}

// ── 2b. the written formulas render ───────────────────────────────────────

/**
 * Every case goes through the whole pipeline, as the Markdown it is, and has
 * to show the number of formulas it says it holds, none of them an error. A
 * case that holds none is one the engine must leave alone.
 *
 * The unsupported ones carry the opposite obligation: each formula KaTeX
 * cannot typeset has to leave its source on the page, in the error colour.
 */
const authored = await import('../src/math/authored.ts');
const chemistry = await import('../src/math/chemistry.ts');
const markdownCoverage = await import('./markdown-coverage.mjs');

const ERROR_COLOR = 'color:#cc0000';
const renderCase = (markdown) =>
  quietly(() => {
    // `glyphs` is the text a reader sees, without the source KaTeX keeps in its MathML.
    const seen = { katex: 0, failed: 0, text: '', glyphs: '', errors: [] };
    const textOf = (n) => (n.type === 'text' ? n.value : (n.children ?? []).map(textOf).join(''));
    (function scan(n, hidden = false) {
      const { className, style } = n.properties ?? {};
      hidden ||= Array.isArray(className) && className.includes('katex-mathml');
      if (n.type === 'text') {
        seen.text += n.value;
        if (!hidden) seen.glyphs += n.value;
      }
      const before = seen.errors.length;
      const formula = Array.isArray(className) && className.includes('katex');
      const rejected = Array.isArray(className) && className.includes('katex-error');
      if (String(style).replace(/\s/g, '').includes(ERROR_COLOR)) seen.errors.push(textOf(n));
      for (const child of n.children ?? []) scan(child, hidden);
      if (formula || rejected) seen.katex += 1;
      if (rejected || (formula && seen.errors.length > before)) seen.failed += 1;
    })(markdownCoverage.render(markdown));
    return seen;
  });

const SUPPORTED_MATH = [
  ...authored.MATH_SEAM_CASES,
  ...authored.MATH_AUTHORED,
  ...chemistry.CHEMISTRY_CASES,
  ...chemistry.CHEMISTRY_SYNTAX,
];
const UNSUPPORTED_MATH = [...authored.MATH_UNSUPPORTED, ...chemistry.CHEMISTRY_UNSUPPORTED];
{
  let formulas = 0;
  for (const c of [...SUPPORTED_MATH, ...UNSUPPORTED_MATH]) {
    const { katex: count, failed, errors } = renderCase(c.src);
    formulas += count;
    if (count !== c.formulas) fail(`math ${c.id}: ${count} formula(s) rendered, ${c.formulas} expected`);
    if (UNSUPPORTED_MATH.includes(c)) {
      if (!errors.length || failed < count)
        fail(`math ${c.id}: KaTeX typesets ${count - failed} of its formulas — move them out of the unsupported cases`);
      if (errors.some((source) => !source.trim())) fail(`math ${c.id}: an error shows no source`);
    } else if (errors.length) fail(`math ${c.id}: does not typeset ${errors[0].slice(0, 110)}`);
  }
  process.stdout.write(
    `[corpus] katex: ${formulas} formulas in ${SUPPORTED_MATH.length} written cases, ` +
      `${UNSUPPORTED_MATH.length} more that keep their source visible\n`
  );
}

/** The grammar of `\ce` and `\pu`, which no list of identifiers shows. */
{
  const { createMhchemCoverage, chemistryIn } = await import('./mhchem-coverage.mjs');
  const { all, hit, read } = createMhchemCoverage();
  for (const c of [...SUPPORTED_MATH, ...UNSUPPORTED_MATH])
    for (const [command, argument] of markdownCoverage.mathIn(c.src).flatMap(chemistryIn)) read(command, argument);
  const unreachable = Object.keys(chemistry.CHEMISTRY_UNREACHABLE);
  reportCoverage('mhchem: rules, output types, arrows, bonds and operators', {
    total: all.size - unreachable.length,
    missing: [...all].filter((id) => !hit.has(id) && !unreachable.includes(id)),
    stale: unreachable.filter((id) => hit.has(id) || !all.has(id)),
  });
}

// ── 2c. every code fence names a language the highlighter knows ───────────

/**
 * A fence tagged with an unregistered language does not fail — it renders as
 * plain text. So a corpus can claim to cover Solidity, quietly get plaintext,
 * and post a number for it forever. `lang` is therefore resolved against the
 * installed highlight.js, and the languages that are deliberately unknown are
 * checked to still BE unknown: if a future highlight.js registers one,
 * promoting it to `CODE_LANGUAGES` should be a decision someone makes rather
 * than a silent change in what the corpus measures.
 */
const code = await import('../src/code/languages.ts');
const detector = await import('@ai-markdown/code-language-detector');
const hljs = (await import('highlight.js')).default;
const hljsVersion = JSON.parse(
  readFileSync(join(dirname(require.resolve('highlight.js/package.json')), 'package.json'), 'utf8')
).version;

/** The grammar a fence tag selects: `vue` is highlighted as `xml`. */
const grammarOf = (lang) => detector.normalizeHighlightJsLanguage(lang) ?? lang;

const codeIds = new Set();
let langCases = 0;
for (const c of [...code.CODE_LANGUAGES, ...code.CODE_STRUCTURES, ...code.CODE_EDGE, ...code.CODE_INLINE]) {
  if (codeIds.has(c.id)) fail(`code: duplicate id ${c.id}`);
  codeIds.add(c.id);
  if (c.lang === '') continue; // a bare fence, deliberately untagged
  langCases += 1;
  if (hljs.getLanguage(grammarOf(c.lang)) === undefined) {
    fail(`code ${c.id}: highlight.js ${hljsVersion} does not know '${c.lang}'`);
  }
}
for (const c of code.CODE_UNKNOWN) {
  if (codeIds.has(c.id)) fail(`code: duplicate id ${c.id}`);
  codeIds.add(c.id);
  if (hljs.getLanguage(grammarOf(c.lang)) !== undefined) {
    fail(`code ${c.id}: highlight.js ${hljsVersion} now registers '${c.lang}' — move it to CODE_LANGUAGES`);
  }
}
process.stdout.write(
  `[corpus] highlight.js ${hljsVersion}: ${langCases} tagged fences resolve, ` +
    `${code.CODE_UNKNOWN.length} deliberately unknown\n`
);

{
  const languages = Object.values(detector.CodeLanguage);
  const tagged = new Set(
    [...code.CODE_LANGUAGES, ...code.CODE_STRUCTURES, ...code.CODE_EDGE, ...code.CODE_UNKNOWN].map((c) =>
      detector.normalizeCodeLanguage(c.lang)
    )
  );
  reportCoverage('code: languages the detector names', {
    total: languages.length,
    missing: languages.filter((language) => !tagged.has(language)),
  });
}

/**
 * The tag resolving is necessary and not sufficient: a fence tagged `rust`
 * whose body is prose resolves fine and highlights into nothing. So each
 * fixture is highlighted and required to produce real tokens.
 *
 * Calibrated against the measured floor rather than guessed: the least-marked
 * fixtures in the set have eight or nine spans (`lang-groovy`, `data-ini`).
 * 5 sits below that with room, and well below anything a genuinely-wrong fixture would reach.
 */
const MIN_SPANS = 5;
for (const c of [...code.CODE_LANGUAGES, ...code.CODE_STRUCTURES]) {
  const spans = (hljs.highlight(c.src, { language: grammarOf(c.lang) }).value.match(/<span/g) ?? []).length;
  if (spans < MIN_SPANS) {
    fail(`code ${c.id}: highlights into only ${spans} spans — the body may not be ${c.lang}`);
  }
}

/** The three fence-level fixtures are assembled from parts, so a typo would
 *  produce a document with an unbalanced fence and no error anywhere. */
const fenceRuns = (s) => (s.match(/^\s*(`{3,}|~{3,})/gm) ?? []).length;
if (fenceRuns(code.TILDE_FENCE_DOC) !== 4) fail('code: TILDE_FENCE_DOC does not have four fence markers');
if (fenceRuns(code.NESTED_FENCE_DOC) !== 4) fail('code: NESTED_FENCE_DOC does not have four fence markers');
if (fenceRuns(code.UNCLOSED_FENCE_DOC) !== 1) fail('code: UNCLOSED_FENCE_DOC should have exactly one, unclosed');

const collected = await import('../src/math/collected.ts');
// ── 2c-bis. markdown cases parse, and ids are unique across every domain ──

/**
 * Two checks the domains need because there are several of them.
 *
 * IDS ARE GLOBALLY UNIQUE. Each domain checked its own ids and none checked
 * across, which was fine with one list and is not with four: benchmark
 * scenarios are keyed by case id, so a `basic` in two domains would make two
 * different cells share a name and a comparison silently average them.
 *
 * EVERY MARKDOWN CASE PRODUCES NODES. A markdown fixture cannot fail loudly —
 * a typo just yields a paragraph of literal text, which renders, measures and
 * proves nothing. Requiring at least one node is a floor, not a proof; the
 * real check is that roughly half of these cases are NEGATIVE and pin things
 * that must not change, which belongs in the engine's tests, not here.
 */
const markdown = await import('../src/markdown/constructs.ts');

const allIds = new Map();
const addIds = (domain, cases) => {
  for (const c of cases) {
    const prev = allIds.get(c.id);
    if (prev !== undefined) fail(`ids: '${c.id}' is used by both ${prev} and ${domain}`);
    else allIds.set(c.id, domain);
  }
};
addIds('mermaid', MERMAID_CASES);
addIds('math', [...SUPPORTED_MATH, ...UNSUPPORTED_MATH]);
addIds('collected', collected.COLLECTED_MATH_CASES);
addIds('code', [
  ...code.CODE_LANGUAGES,
  ...code.CODE_STRUCTURES,
  ...code.CODE_EDGE,
  ...code.CODE_INLINE,
  ...code.CODE_UNKNOWN,
]);
addIds('markdown', markdown.MARKDOWN_CASES);

/** The parsers both remaining gates need. Declared once, before either. */
const { unified } = await import('unified');
const remarkParse = (await import('remark-parse')).default;
const remarkMath = (await import('remark-math')).default;
const mdParser = unified().use(remarkParse).use(remarkMath);

// ── 2c-ter. the collected cases render as annotated ──────────────────────

/**
 * The real-use cases, checked against the FULL pipeline rather than against
 * mdast.
 *
 * The layer matters and this gate learned it the hard way. Counting `math`
 * nodes after `remark-parse` + the core remark chain reported three failures;
 * running the same 95 cases through remark-rehype and the core rehype chain
 * and counting rendered KaTeX roots reported two, and not the same two. One
 * finding appeared only in the fuller chain and one disappeared. A gate that
 * stops one layer short of what the user sees is measuring a different
 * question.
 *
 * `repair` asserts that the loose form and the normalised form RENDER THE
 * SAME, not that either equals a string — an engine change that alters the
 * intermediate text without changing the output should not fail.
 *
 * `ambig` asserts only reproducibility: the same input, rendered twice, must
 * give the same answer. It is the one expectation that compares a case
 * against itself, and it is the reason the scheme was worth importing.
 */
const knownGaps = new Set(collected.COLLECTED_KNOWN_GAPS);
let collectedBad = 0;
for (const c of collected.COLLECTED_MATH_CASES) {
  const r = renderCase(c.src);
  let ok;
  switch (c.expectation) {
    case 'math':
    case 'mixed':
      ok = r.katex >= 1;
      break;
    case 'text':
    case 'raw':
      ok = r.katex === 0;
      break;
    case 'repair': {
      if (c.equivalentTo === undefined) {
        fail(`collected ${c.id}: expectation 'repair' needs an equivalentTo form`);
        ok = false;
        break;
      }
      const normal = renderCase(c.equivalentTo);
      ok = r.katex >= 1 && r.katex === normal.katex && r.glyphs === normal.glyphs;
      break;
    }
    case 'ambig':
      // Either reading is fine; rendering it twice must not disagree.
      ok = r.katex === renderCase(c.src).katex && r.text === renderCase(c.src).text;
      break;
    default:
      fail(`collected ${c.id}: unknown expectation '${c.expectation}'`);
      ok = false;
  }
  if (knownGaps.has(c.id)) {
    if (ok) fail(`collected ${c.id}: listed as a known gap but it now passes — remove it from COLLECTED_KNOWN_GAPS`);
    continue;
  }
  if (!ok) {
    fail(
      `collected ${c.id} [${c.expectation}]: ${r.katex} katex root(s); visible ${JSON.stringify(r.text.replace(/\s+/g, ' ')).slice(0, 90)}`
    );
    collectedBad += 1;
  }
}
if (collectedBad === 0) {
  process.stdout.write(
    `[corpus] collected: ${collected.COLLECTED_MATH_CASES.length} real-use cases render as annotated ` +
      `(${knownGaps.size} known gaps held open)\n`
  );
}

// ── 2d. no document swallows its own tail ────────────────────────────────

/**
 * Append a sentinel to every document and require it to come out as a
 * top-level heading.
 *
 * This replaces a `$$`-parity counter, and the replacement is the point.
 * Parity was a PROXY for the hazard, and the proxy stopped matching the
 * moment the engine was fixed: an unclosed `$$` that sits mid-line leaves an
 * odd count and is completely harmless, because mathFlow is a leaf block and
 * cannot open there. The counter would have failed a document that renders
 * perfectly — the same keying mistake the engine bug was, made in the gate
 * that was supposed to catch it.
 *
 * A sentinel measures the hazard itself: did anything in this document
 * swallow what follows it. It renders through the real pipeline, so it cannot
 * drift from the actual rules the way a reimplementation of them would, and it
 * covers unclosed fences, math and HTML with one check.
 */
const documents = await import('../src/documents.ts');
const exempt = new Set(documents.UNBALANCED_BY_DESIGN);

for (const name of exempt) {
  if (documents.DOCUMENTS[name] === undefined) {
    fail(`documents: UNBALANCED_BY_DESIGN names '${name}', which is not a document`);
  }
}

const SENTINEL = 'corpus-tail-sentinel';

/**
 * The exempt documents are this gate's POSITIVE CONTROLS, and that is the only
 * reason they exist — see the header `terminalDocument` writes into them.
 *
 * Without this floor the gate has a hole with no symptom: delete the terminal
 * documents AND their entries here, and every remaining document has a
 * surviving tail, so the detector is never once asked to notice a swallow. It
 * could then return `true` unconditionally and this whole section would stay
 * green. Measured by mutating it to do exactly that — those documents were
 * the only failures, so removing them removes the entire signal.
 *
 * One per HAZARD KIND, not just one overall: a single control would let the
 * other kinds' detection rot unnoticed. The kind is read off the parse tree
 * rather than off the file name: whichever node ends up holding the sentinel
 * text is the construct that swallowed it, and a heading that parsed as one
 * and is missing from the page was lost to HTML.
 */
{
  const swallower = async (body) => {
    const tree = await mdParser.run(mdParser.parse(`${body}\n\n## ${SENTINEL}\n`));
    let found = null;
    (function walk(n) {
      if (found !== null) return;
      if (typeof n.value === 'string' && n.value.includes(SENTINEL)) found = n.type === 'text' ? 'html' : n.type;
      for (const c of n.children ?? []) walk(c);
    })(tree);
    return found;
  };
  const kinds = new Set();
  for (const name of exempt) kinds.add(await swallower(documents.DOCUMENTS[name]));
  for (const kind of ['code', 'math', 'html']) {
    if (!kinds.has(kind)) {
      fail(
        `documents: no positive control whose tail is swallowed by a '${kind}' node — ` +
          `the sentinel detector cannot be shown to notice that kind at all`
      );
    }
  }
}

const tailSurvives = (body) =>
  quietly(() => markdownCoverage.render(`${body}\n\n## ${SENTINEL}\n`)).children.some(
    (n) => n.tagName === 'h2' && JSON.stringify(n).includes(SENTINEL)
  );

for (const [name, body] of Object.entries(documents.DOCUMENTS)) {
  const survives = tailSurvives(body);
  if (exempt.has(name)) {
    if (survives) {
      fail(`documents ${name}: listed as swallowing its tail, but the tail survived — drop it from the list`);
    }
    continue;
  }
  if (!survives) {
    fail(
      `documents ${name}: something in it swallows everything after — an unclosed fence, a line-start $$ or raw HTML`
    );
  }
}
let mdEmpty = 0;
for (const c of markdown.MARKDOWN_CASES) {
  const tree = await mdParser.run(mdParser.parse(c.src));
  if (tree.children.length === 0) {
    fail(`markdown ${c.id}: parses to nothing`);
    mdEmpty += 1;
  }
}
if (mdEmpty === 0) {
  process.stdout.write(
    `[corpus] markdown: ${markdown.MARKDOWN_CASES.length} cases parse, ` +
      `${allIds.size} case ids unique across the domains\n`
  );
}

process.stdout.write(
  `[corpus] documents: ${Object.keys(documents.DOCUMENTS).length} assembled, ` +
    `${exempt.size} swallow their tail by design\n`
);

// ── 3. the generated file is in sync ──────────────────────────────────────

const generated = () =>
  ['generated.ts', 'excluded.json'].map((name) => readFileSync(join(ROOT, 'src/math', name), 'utf8')).join();
const before = generated();
execFileSync(process.execPath, [join(HERE, 'generate-math.mjs')], { cwd: ROOT, stdio: 'ignore' });
if (before !== generated()) {
  fail('math: src/math/generated.ts or excluded.json is stale — re-run generate:math and commit the result');
} else {
  process.stdout.write('[corpus] math: generated.ts and excluded.json match a fresh derivation\n');
}

// ── 3b. the Markdown surface, derived ─────────────────────────────────────

/**
 * All of it over the documents, through the chain a reader gets. A gate that
 * stops one layer short of that measures a different question: without the
 * preprocessor `$x$` never becomes inline math, and without the selectable
 * plugins no definition list or highlight exists.
 */
{
  const bodies = Object.values(documents.DOCUMENTS);
  const { tokenCoverage, nodeCoverage, nestingCoverage, htmlCoverage, pluginCoverage } = markdownCoverage;
  reportCoverage('markdown: tokens the parser can emit', tokenCoverage(bodies));
  reportCoverage('markdown: nodes the renderer handles', nodeCoverage(bodies));
  reportCoverage('markdown: constructs directly inside a container', nestingCoverage(bodies));
  reportCoverage('html: tags, attributes and protocols of the sanitize schema', htmlCoverage(bodies));
  reportCoverage(
    'plugins: each changes the output of some document',
    quietly(() => pluginCoverage(bodies))
  );
}

// ── 4. the committed documents are in sync ────────────────────────────────

/**
 * `documents/` is committed, so a corpus change shows up as a readable diff.
 * That only holds while the files match the cases they came from, which is
 * what this compares — in memory, without writing, so a validate run never
 * silently "fixes" the very drift it is supposed to report.
 *
 * The tail newline mirrors `emit.mjs`, which appends one when a document does
 * not end in it. Comparing against the raw document instead would fail every
 * file for a byte the emitter is meant to add.
 */
{
  const { DOCUMENTS } = await import('../src/documents.ts');
  const dir = join(ROOT, 'documents');
  const { readdirSync, existsSync } = require('node:fs');
  const expected = Object.keys(DOCUMENTS).sort();
  const onDisk = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.md'))
        .sort()
    : [];

  const missing = expected.filter((n) => !onDisk.includes(n));
  const extra = onDisk.filter((n) => !expected.includes(n));
  if (missing.length > 0) fail(`documents: not emitted — ${missing.join(', ')} (run \`pnpm emit\`)`);
  // An extra file is not cosmetic: a renamed document leaves its old copy
  // behind, and the stale one keeps looking like part of the corpus.
  if (extra.length > 0) fail(`documents: orphaned files — ${extra.join(', ')} (delete them)`);

  let stale = 0;
  for (const name of expected) {
    if (missing.includes(name)) continue;
    const want = DOCUMENTS[name].endsWith('\n') ? DOCUMENTS[name] : `${DOCUMENTS[name]}\n`;
    if (readFileSync(join(dir, name), 'utf8') !== want) {
      fail(`documents: ${name} differs from a fresh emit — re-run \`pnpm emit\` and commit it`);
      stale += 1;
    }
  }
  if (stale === 0 && missing.length === 0 && extra.length === 0) {
    process.stdout.write(`[corpus] documents: ${expected.length} committed files match a fresh emit\n`);
  }
}

// ── verdict ───────────────────────────────────────────────────────────────

if (failed > 0) {
  process.stdout.write(`\n[corpus] ${failed} check(s) failed\n`);
  process.exit(1);
}
process.stdout.write('\n[corpus] ALL CLEAN\n');
