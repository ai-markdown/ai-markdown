#!/usr/bin/env node
/**
 * Derive the exhaustive math corpus from KaTeX's OWN tables.
 *
 * WHY GENERATED AND NOT WRITTEN. KaTeX 0.16.47 defines 322 function names,
 * 649 symbols and 337 macros. A hand-written "comprehensive" math corpus is a
 * claim about coverage that nobody can check and that decays silently the
 * first time KaTeX adds a symbol. Reading the tables makes coverage a fact,
 * and `pnpm --filter @bench/corpus generate:math` re-derives it after an
 * upgrade — with the diff showing exactly what the new version added.
 *
 * WHY IT VALIDATES RATHER THAN TRUSTS. Not every identifier in those tables
 * is usable in a document. Some are TeX internals (`\@firstoftwo`,
 * `\expandafter`), some only parse inside a specific host construct, some are
 * infix, and some accept an argument shape this script cannot infer. So every
 * candidate is RENDERED with `throwOnError: true` and kept only if it
 * survives. What does not survive goes to `excluded.json` WITH the error
 * KaTeX raised, so the exclusion list is auditable rather than a silent gap —
 * an identifier missing from the corpus should always be traceable to a
 * reason.
 *
 * The output is a checked-in file. `validate.mjs` re-runs the derivation and
 * fails if it differs, which is what keeps the checked-in copy honest without
 * making the corpus depend on KaTeX's source layout at consumer build time.
 */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const require = createRequire(import.meta.url);

/** KaTeX ships `src/` in its npm tarball, which is what makes this possible.
 *  Resolved through the package rather than hard-coded so the corpus tracks
 *  whatever version the workspace actually installed. */
const KATEX_PKG = dirname(require.resolve('katex/package.json'));
const KATEX_SRC = join(KATEX_PKG, 'src');
const KATEX_VERSION = JSON.parse(readFileSync(join(KATEX_PKG, 'package.json'), 'utf8')).version;

const katex = require('katex');
const typesets = (tex) => {
  try {
    return !!katex.renderToString(tex, { strict: 'error' });
  } catch {
    return false;
  }
};

// ── read the tables ───────────────────────────────────────────────────────

/**
 * Every `.ts` under KaTeX's `src/`, read once.
 *
 * The readers below scan ALL of them rather than the file each definition
 * "should" live in, because this script guessed the layout three times and
 * was wrong three times: `defineMacro` turned up in `macros.ts`, then in
 * `functions/operatorname.ts` (which is where the public `\operatorname`
 * lives, while `macros.ts` had only the private `\operatorname@`), then in
 * `environments/array.ts` (`\notag`). Each miss was invisible — the
 * identifier simply was not in the corpus, and nothing said so.
 *
 * Keying on the CALL rather than on the file is what closes that class of
 * hole for good: a future KaTeX that moves a definition, or adds a fourth
 * home for one, changes nothing here.
 */
function allSources() {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      // Without line comments: a definition commented out is not a definition
      // (`// TODO: defineMacro("\\varcoppa", …)` was once read as one).
      else if (e.name.endsWith('.ts')) out.push(readFileSync(p, 'utf8').replace(/^\s*\/\/.*$/gm, ''));
    }
  };
  walk(KATEX_SRC);
  return out;
}

const SOURCES = allSources();

/**
 * Decode the escapes a `.ts` source spells out, so a name is compared as the
 * string KaTeX will see rather than as the characters that wrote it.
 *
 * A doubled backslash is the source's way of writing one — the command
 * prefix. A `u`-escape or `x`-escape is how KaTeX writes a literal CHARACTER,
 * and without this decode those were mistaken for command names: the table
 * defines capital Greek by its character, with no command form at all.
 *
 * 83 of those reached the corpus looking like commands, and they RENDERED —
 * because the escape's leading `u` is itself KaTeX's unicode-accent command,
 * so the six characters parsed as an accent applied to a digit. Every one was
 * exercising something other than what its name said, and no render check
 * could have caught it: verifying that a fragment renders says nothing about
 * whether it is the fragment you meant.
 */
function decodeName(raw) {
  // LEFT TO RIGHT, one escape at a time — not a series of independent
  // `replace` calls.
  //
  // Escapes are prefix-consuming: `\\` eats BOTH characters, so nothing
  // inside it can start another escape. Order-independent replaces do not
  // know that, and the first version of this function destroyed real
  // commands with it — source text `"\\xcancel"` is backslash, backslash,
  // `xcancel`, and an `\x` rule scanning the whole string matched the second
  // backslash with `ca` and produced `\Êncel`. `\xcancel` is a public command
  // and it simply left the corpus. Same shape ate `\xdef`.
  //
  // Only the render check caught it, and only because the wreckage happened
  // to be an undefined control sequence. Had the mangled name been a valid
  // one, it would have rendered and stayed.
  let out = '';
  for (let i = 0; i < raw.length;) {
    if (raw[i] !== '\\') {
      out += raw[i];
      i += 1;
      continue;
    }
    const next = raw[i + 1];
    if (next === '\\') {
      out += '\\';
      i += 2;
    } else if (next === 'u' && raw[i + 2] === '{') {
      const close = raw.indexOf('}', i + 3);
      out += String.fromCodePoint(parseInt(raw.slice(i + 3, close), 16));
      i = close + 1;
    } else if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6))) {
      out += String.fromCharCode(parseInt(raw.slice(i + 2, i + 6), 16));
      i += 6;
    } else if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(raw.slice(i + 2, i + 4))) {
      out += String.fromCharCode(parseInt(raw.slice(i + 2, i + 4), 16));
      i += 4;
    } else {
      out += raw[i];
      i += 1;
    }
  }
  return out;
}

/** `defineSymbol(mode, font, group, "replace", "\\name", acceptUnicodeChar?)`.
 *  Mode and group both matter: a text-mode symbol has to be rendered inside
 *  `\text{}` or it fails for a reason that has nothing to do with support,
 *  and an `accent-token` takes an argument. */
function readSymbols() {
  const out = [];
  const re =
    /defineSymbol\(\s*(math|text)\s*,\s*\w+\s*,\s*([\w-]+)\s*,\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|null)\s*,\s*"((?:[^"\\]|\\.)*)"/g;
  for (const src of SOURCES) {
    for (const m of src.matchAll(re)) {
      const [, mode, group, rawName] = m;
      const name = decodeName(rawName);
      // Without a backslash it is a character: see `readCharacters`.
      if (name.startsWith('\\')) out.push({ name, mode, group });
    }
  }
  return out;
}

/**
 * The tables as KaTeX builds them, taken from its module scope.
 *
 * Characters need this. A few are written out in the source; most are
 * registered by a loop (𝐀 to 𝟿) or on the side by a command (`≤` with `\leq`),
 * and a scan of the source for names sees neither. The commands are checked
 * against the same tables below.
 */
const TABLES = [
  'symbols',
  '_functions',
  '_macros',
  '_environments',
  'unicodeSymbols',
  'unicodeAccents',
  'uSubsAndSups',
  'unicodeSubRegEx',
  'scriptData',
];
const tables = new Function(
  `${readFileSync(join(KATEX_PKG, 'dist/katex.mjs'), 'utf8').replace(/^export \{[^}]*\};$/m, '')}
return { ${TABLES.join(', ')} };`
)();

/** Every character each mode accepts: its symbols, its accented letters,
 *  the raised and lowered ones, and one for each block of a script that
 *  passes through to the page's own font. */
function readCharacters() {
  const out = [];
  const add = (mode, char, tex = char) => out.push({ mode, char, tex: mode === 'text' ? `\\text{${tex}}` : tex });
  for (const mode of ['math', 'text']) {
    for (const char of Object.keys(tables.symbols[mode])) if (!char.startsWith('\\')) add(mode, char);
    for (const [char, spelled] of Object.entries(tables.unicodeSymbols)) {
      // The double acute and the cedilla exist in text only.
      if ([...spelled].slice(1).every((accent) => tables.unicodeAccents[accent][mode]) && !tables.symbols[mode][char])
        add(mode, char);
    }
  }
  // `≠` is a macro and `∑` a function.
  for (const char of Object.keys({ ...tables._macros, ...tables._functions }))
    if (char === '$') add('text', char, '$x$');
    else if (!char.startsWith('\\')) {
      add('math', char);
      // The tables do not say which of them text accepts too.
      if (typesets(`\\text{${char}}`)) add('text', char);
    }
  for (const char of Object.keys(tables.uSubsAndSups)) add('math', char, `x${char}`);
  for (const { blocks } of tables.scriptData)
    for (const [first, last] of blocks) {
      const block = Array.from({ length: last - first + 1 }, (_, i) => String.fromCodePoint(first + i));
      const letter = block.find((char) => /\p{L}/u.test(char));
      // The combining marks are the one block without letters.
      if (letter) add('text', letter);
      else add('text', block[0], `x${block[0]}x`);
    }
  return out;
}

/** `defineFunction({ names: [...], props: { numArgs: N } })`. The block is
 *  matched loosely and then the two fields are pulled out of it, because the
 *  handlers in between contain every bracket shape imaginable. */
function readFunctions() {
  const out = [];
  for (const src of SOURCES) {
    for (const block of src.matchAll(/defineFunction\(\{([\s\S]*?)\n\}\)/g)) {
      const body = block[1];
      const namesMatch = body.match(/names:\s*\[([\s\S]*?)\]/);
      if (namesMatch === null) continue;
      const numArgs = Number(body.match(/numArgs:\s*(\d+)/)?.[1] ?? 0);
      const infix = /infix:\s*true/.test(body);
      for (const nm of namesMatch[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
        const name = decodeName(nm[1]);
        if (!name.startsWith('\\')) continue;
        out.push({ name, numArgs, infix });
      }
    }
  }
  return out;
}

/**
 * `defineMacro("\\name", ...)`, from `macros.ts` AND from the function files.
 *
 * Both, because KaTeX does not keep them in one place and reading only
 * `macros.ts` silently lost the public names of anything whose macro sits
 * beside its implementation. `\operatorname` is the clearest case: the
 * FUNCTION is `\operatorname@` (private, correctly skipped) and the name a
 * document actually writes is a macro declared in `functions/operatorname.ts`.
 * Scanning one file kept the private half and dropped the public one.
 */
function readMacros() {
  const out = [];
  const seenNames = new Set();
  for (const src of SOURCES) {
    for (const m of src.matchAll(/defineMacro\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      const name = decodeName(m[1]);
      if (name.startsWith('\\') && !seenNames.has(name)) {
        seenNames.add(name);
        out.push({ name });
      }
    }
  }
  return out;
}

/** Environment names, read from the `\begin{...}` side rather than guessed. */
function readEnvironments() {
  const out = new Set();
  for (const src of SOURCES) {
    for (const block of src.matchAll(/defineEnvironment\(\{([\s\S]*?)\n\}\)/g)) {
      const namesMatch = block[1].match(/names:\s*\[([\s\S]*?)\]/);
      if (namesMatch === null) continue;
      for (const nm of namesMatch[1].matchAll(/"([^"]*)"/g)) out.add(nm[1]);
    }
  }
  return [...out];
}

// ── turn each identifier into a candidate fragment ────────────────────────

/** A placeholder argument that is valid in every position KaTeX accepts one.
 *  `x` rather than something longer so a 6-argument function stays readable. */
const ARG = 'x';

/**
 * The generic ladder of argument shapes, tried in order until one renders.
 *
 * Guessing beats a per-name table for the same reason the whole file is
 * generated: a table goes stale. The FIRST pass of this script used only the
 * `numArgs` KaTeX declares and dropped 175 identifiers — including every
 * display environment, the whole `\left`/`\right`/`\big` delimiter family and
 * 105 argument-taking macros, none of which are unsupported. They were
 * missing because the shape was wrong, and a corpus that silently omits
 * `\left(…\right)` while claiming full coverage is worse than one that
 * claims less.
 */
const LADDER = [
  (n) => n,
  (n) => `${n}{${ARG}}`,
  (n) => `${n}{${ARG}}{${ARG}}`,
  (n) => `${n}{${ARG}}{${ARG}}{${ARG}}`,
  // Dimensions: `\kern`, `\rule`, `\raisebox`, `\above` and friends reject a
  // group and want a length.
  (n) => `${n}{1em}`,
  (n) => `${n}{1em}{1em}`,
  (n) => `${n}1em`,
  (n) => `${n}{1em}{${ARG}}`,
  // Delimiter takers: `\big`, `\bigl`, `\Bigm`, … want a delimiter CHARACTER,
  // not a group.
  (n) => `${n}(`,
  (n) => `${n}( ${ARG} ${n}`.replace(/l\($/, 'r)'),
];

/** Shapes no ladder can reach, each because the construct spans more than the
 *  command itself. Kept deliberately small — every entry is a thing TeX
 *  genuinely requires, not a workaround for a bad guess. */
const EXPLICIT = {
  '\\left': ['\\left( ' + ARG + ' \\right)'],
  '\\right': ['\\left( ' + ARG + ' \\right)'],
  '\\middle': ['\\left( ' + ARG + ' \\middle| ' + ARG + ' \\right)'],
  '\\verb': ['\\verb|' + ARG + '|'],
  '\\char': ['\\char"41'],
  '\\htmlData': ['\\htmlData{a=b}{' + ARG + '}'],
  '\\genfrac': ['\\genfrac{(}{)}{0pt}{0}{' + ARG + '}{' + ARG + '}'],
  '\\above': [ARG + ' \\above 1pt ' + ARG],
  '\\abovewithdelims': [ARG + ' \\abovewithdelims ( ) 1pt ' + ARG],
  '\\atopwithdelims': [ARG + ' \\atopwithdelims ( ) ' + ARG],
  '\\overwithdelims': [ARG + ' \\overwithdelims ( ) ' + ARG],
  '\\raisebox': ['\\raisebox{1em}{' + ARG + '}'],
  '\\rule': ['\\rule{1em}{1em}'],
  '\\hskip': ['\\hskip 1em'],
  '\\kern': ['\\kern 1em'],
  '\\mkern': ['\\mkern 1mu'],
  '\\mskip': ['\\mskip 1mu'],
  '\\hspace': ['\\hspace{1em}'],
  '\\includegraphics': ['\\includegraphics[height=1em]{x.png}'],
  // Valid only inside a host construct.
  '\\(': ['\\text{\\(' + ARG + '\\)}'],
  '\\)': ['\\text{\\(' + ARG + '\\)}'],
  '\\hline': [`\\begin{array}{c}${ARG} \\\\ \\hline ${ARG}\\end{array}`],
  '\\hdashline': [`\\begin{array}{c}${ARG} \\\\ \\hdashline ${ARG}\\end{array}`],
  '\\begin': [`\\begin{matrix}${ARG}\\end{matrix}`],
  '\\end': [`\\begin{matrix}${ARG}\\end{matrix}`],
  '\\bgroup': [`\\bgroup ${ARG} \\egroup`],
  '\\egroup': [`\\bgroup ${ARG} \\egroup`],
  '\\tmspace': [`${ARG} \\tmspace+{3mu}{.1667em} ${ARG}`],
  '\\relax': [ARG + ' \\relax'],
  // Definitions: each defines a name of its own and uses it. A model writes
  // these at the top of a long derivation.
  '\\def': [`\\def\\defA{${ARG}} \\defA`],
  '\\edef': ['\\edef\\defB{\\alpha} \\defB'],
  '\\gdef': [`\\gdef\\defC{${ARG}} \\defC`],
  '\\xdef': [`\\xdef\\defD{${ARG}} \\defD`],
  '\\let': ['\\let\\defE=\\alpha \\defE'],
  '\\futurelet': [`\\futurelet\\defF\\relax ${ARG}`],
  '\\global': [`\\global\\def\\defG{${ARG}} \\defG`],
  '\\long': [`\\long\\def\\defH{${ARG}} \\defH`],
  '\\expandafter': [`\\def\\defI{${ARG}} \\expandafter\\mathbf\\defI`],
  '\\noexpand': ['\\edef\\defJ{\\noexpand\\alpha} \\defJ'],
  '\\newcommand': [`\\newcommand{\\defK}{${ARG}} \\defK`],
  '\\renewcommand': [`\\renewcommand{\\R}{${ARG}} \\R`],
  '\\providecommand': [`\\providecommand{\\defL}{${ARG}} \\defL`],
};

/**
 * KaTeX's own `// terminal (console) tools`. They typeset the empty string and
 * write to the console, so a fragment would be an invisible no-op that prints.
 * `\]` has a handler that only reports a mismatch. These are the public names
 * left out, and the gate holds the list to them.
 */
const INTERNALS = new Set(['\\message', '\\errmessage', '\\show', '\\]']);

/** Internal helpers. An `@` marks TeX's private namespace (`\bra@ket`,
 *  `\@firstoftwo`); KaTeX does not enforce it, but no document is meant to
 *  write one. A name that starts with two backslashes (`\\cdleft`) cannot be
 *  written at all: it reads as a line break and a word. */
const isPrivate = (name) => /^\\(?:\\.|.*@)/.test(name);

function candidatesForSymbol(sym) {
  // `accent-token` is the one group whose members are incomplete on their
  // own: `\acute` is an error, `\acute{x}` is an accent. Text-mode accents
  // need the same treatment INSIDE the `\text{}`, which the first pass got
  // wrong for `\'`, `` \` ``, `\^`, `\c`, `\H`, `\r`, `\u` and `\v`.
  const bodies = sym.group === 'accent-token' ? [`${sym.name}{${ARG}}`, sym.name] : [sym.name, `${sym.name}{${ARG}}`];
  return sym.mode === 'text' ? bodies.map((b) => `\\text{${b}}`) : bodies;
}

function candidatesForFunction(fn) {
  if (EXPLICIT[fn.name] !== undefined) return EXPLICIT[fn.name];
  // An infix operator needs something on both sides — `\over` alone is a
  // parse error, `x \over y` is a fraction.
  if (fn.infix) return [`${ARG} ${fn.name} ${ARG}`];
  const declared = fn.name + `{${ARG}}`.repeat(fn.numArgs);
  // An accent such as `\c` works in text only.
  return [declared, ...LADDER.map((f) => f(fn.name)), `\\text{${declared}}`];
}

function candidatesForMacro(name) {
  if (EXPLICIT[name] !== undefined) return EXPLICIT[name];
  return LADDER.map((f) => f(name));
}

/** Environments need a body, and the body shape differs by family. Rather
 *  than encode a table of shapes, try a few and keep the first that renders:
 *  the point here is coverage, and which body got it there does not matter.
 *  `align`, `gather`, `equation`, `split`, `alignat` and `CD` are display-only
 *  — `renders()` retries in display mode, which is what admits them. */
function candidatesForEnvironment(env) {
  const bodies = [`${ARG} & ${ARG} \\\\ ${ARG} & ${ARG}`, `${ARG} \\\\ ${ARG}`, ARG];
  const args = ['', '{cc}', '{c}', '{2}'];
  const out = [];
  for (const a of args) for (const b of bodies) out.push(`\\begin{${env}}${a}${b}\\end{${env}}`);
  return out;
}

// ── validate ──────────────────────────────────────────────────────────────

/** Returns null when the fragment renders, else the error. Display mode is
 *  tried as a fallback rather than as the default: inline is the commoner
 *  form, and a fragment that only works in display mode should be recorded as
 *  such so the corpus puts it in a `$$` block. */
function renders(tex) {
  let firstError = null;
  for (const displayMode of [false, true]) {
    try {
      const html = katex.renderToString(tex, { throwOnError: true, displayMode, output: 'html' });
      // A phantom is laid out in transparent ink.
      const text = html.replace(/<[^>]*color:transparent[^>]*>[^<]*/g, '').replace(/<[^>]*>/g, '');
      return {
        displayMode,
        refused: html.includes('#cc0000'),
        visible: /<svg|<img/.test(html) || /[^\s\u200b]/.test(text),
      };
    } catch (e) {
      firstError ??= String(e.message ?? e)
        .replace(/\s+/g, ' ')
        .slice(0, 160);
    }
  }
  return { error: firstError };
}

// ── main ──────────────────────────────────────────────────────────────────

const symbols = readSymbols();
const functions = readFunctions();
const macros = readMacros();
const environments = readEnvironments();
const characters = readCharacters();

// What the source writes some other way than as a quoted name (the size
// commands come from a list), taken from the tables instead.
{
  // Kind by kind: `\c` is a symbol and also a function.
  const missingFrom = (list) => {
    const read = new Set(list.map(({ name, mode }) => `${mode} ${name}`));
    return (name, mode) => /^\\./.test(name) && !read.has(`${mode} ${name}`);
  };
  const [symbol, fn, macro] = [symbols, functions, macros].map(missingFrom);
  for (const mode of ['math', 'text'])
    for (const [name, { group }] of Object.entries(tables.symbols[mode]))
      if (symbol(name, mode)) symbols.push({ name, mode, group });
  for (const [name, { numArgs, infix }] of Object.entries(tables._functions))
    if (fn(name)) functions.push({ name, numArgs, infix });
  for (const name of Object.keys(tables._macros)) if (macro(name)) macros.push({ name });
  environments.push(...Object.keys(tables._environments).filter((name) => !environments.includes(name)));
}

const kept = { symbolsMath: [], symbolsText: [], characters: [], functions: [], macros: [], environments: [] };
const excluded = [];
/** Commands KaTeX shows by name in the error colour unless its host trusts
 *  the document. The engine does not. */
const untrusted = [];
const internals = [];

const seen = new Set();
const consider = (kind, id, candidates, meta) => {
  const key = `${kind}:${id}`;
  if (seen.has(key)) return;
  seen.add(key);
  if (INTERNALS.has(id) || isPrivate(id)) {
    internals.push({ kind, id });
    return;
  }
  let firstError = null;
  for (let tex of candidates) {
    let r = renders(tex);
    if (r.error === undefined) {
      // A font switch, a style or a space shows nothing by itself, and an
      // empty box would pass for coverage. Give it something to act on.
      if (!r.visible) {
        const applied = `${tex} ${ARG}`;
        const shown = renders(applied);
        if (shown.visible) [tex, r] = [applied, shown];
      }
      if (r.refused) untrusted.push(id);
      kept[kind].push({ id, tex, displayOnly: r.displayMode, ...meta });
      return;
    }
    firstError ??= r.error;
  }
  excluded.push({ kind, id, tried: candidates, error: firstError });
};

for (const s of symbols) {
  const bucket = s.mode === 'text' ? 'symbolsText' : 'symbolsMath';
  consider(bucket, s.name, candidatesForSymbol(s), {
    group: s.group,
  });
}
for (const f of functions) {
  consider('functions', f.name, candidatesForFunction(f), { numArgs: f.numArgs, infix: f.infix });
}
for (const m of macros) {
  consider('macros', m.name, candidatesForMacro(m.name), {});
}
for (const e of environments) {
  consider('environments', e, candidatesForEnvironment(e), {});
}
for (const c of characters) consider('characters', `${c.mode} ${c.char}`, [c.tex], c);

// ── emit ──────────────────────────────────────────────────────────────────

/** Pack fragments into lines of a readable width. A corpus of 600 one-symbol
 *  formulas would be 600 block elements and would say more about block
 *  overhead than about math; grouping keeps the DOM shape plausible while the
 *  coverage stays complete. */
function pack(items, perLine) {
  const lines = [];
  // A single fragment left over joins the line before it.
  for (let i = 0, end; i < items.length; i = end) {
    end = items.length - i === perLine + 1 ? items.length : i + perLine;
    // Each fragment gets its own group. Without the braces, TeX's "only one
    // infix operator per group" rule fires as soon as two of `\\over`,
    // `\\choose`, `\\atop`, `\\brace` or `\\brack` land on the same packed
    // line — which they did, and the corpus shipped a line that threw.
    lines.push(
      items
        .slice(i, end)
        .map((it) => `{${it.tex}}`)
        .join(' \\quad ')
    );
  }
  return lines;
}

/** Characters stand in runs, as text does: over a thousand of them, each
 *  between spaces, would be a document of its own. ASCII punctuation has
 *  meanings in TeX and Markdown, so it stays apart, and the letters and digits
 *  of math form a sum. Runs start on an operator, as a word, an amount or an
 *  operator alone is not read as a formula while it is open. */
function packCharacters(items) {
  const runs = new Map();
  const apart = [];
  for (const item of items) {
    const plain = /^[A-Za-z\d]$/.test(item.char);
    if (!plain && /^[\p{ASCII}\p{M}\s]+$/u.test(item.char)) {
      apart.push(item);
      continue;
    }
    let kind = item.mode;
    if (item.tex === `x${item.char}`) kind = tables.unicodeSubRegEx.test(item.char) ? 'lowered' : 'raised';
    else if (plain && kind === 'math') kind = 'sum';
    if (!runs.has(kind)) runs.set(kind, []);
    runs.get(kind).push(item.char);
  }
  const wrap = {
    sum: (part) => `x + ${part.join(' + ')}`,
    math: (part) => `x = ${part.join('')}`,
    text: (part) => `\\text{${part.join('')}}`,
    lowered: (part) => `y = x${part.join('')}`,
    raised: (part) => `y = x${part.join('')}`,
  };
  // Two backticks in one formula would be a code span.
  const lines = [
    ...pack(
      apart.filter((item) => !item.char.includes('`')),
      24
    ),
    ...apart.filter((item) => item.char.includes('`')).map((item) => `{x + y} \\quad {${item.tex}}`),
  ];
  for (const [kind, run] of runs) for (let i = 0; i < run.length; i += 32) lines.push(wrap[kind](run.slice(i, i + 32)));
  return lines;
}

/** Split what renders inline from what only renders in display mode. Packing
 *  a display-only construct into an inline run would put a fragment in the
 *  corpus that throws in the very context the corpus places it. */
const inline = (list) => list.filter((it) => it.displayOnly !== true);
const displayOnly = (list) => list.filter((it) => it.displayOnly === true);
const ALL_DISPLAY_ONLY = [
  ...displayOnly(kept.symbolsMath),
  ...displayOnly(kept.symbolsText),
  ...displayOnly(kept.characters),
  ...displayOnly(kept.functions),
  ...displayOnly(kept.macros),
  ...displayOnly(kept.environments),
];

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

/** Distinct public names of a kind, rendered or not: the denominator. */
const publicCount = (kind) => String(kept[kind].length + excluded.filter((e) => e.kind === kind).length).padStart(4);

const total =
  kept.symbolsMath.length +
  kept.symbolsText.length +
  kept.functions.length +
  kept.macros.length +
  kept.environments.length;

const out = `/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Re-derive with \`pnpm --filter @bench/corpus generate:math\`.
 * \`pnpm --filter @bench/corpus validate\` fails if this file and the
 * installed KaTeX have drifted apart.
 *
 * Derived from KaTeX ${KATEX_VERSION}'s own tables and then filtered by
 * rendering every candidate with \`throwOnError\`. Coverage below is what
 * survived out of the distinct public names; \`excluded.json\` lists what
 * is left out: private names, and four commands that show nothing. The gate
 * accepts nothing else there.
 *
 *   math symbols   ${String(kept.symbolsMath.length).padStart(4)} of ${publicCount('symbolsMath')}
 *   text symbols   ${String(kept.symbolsText.length).padStart(4)} of ${publicCount('symbolsText')}
 *   characters     ${String(kept.characters.length).padStart(4)} of ${publicCount('characters')}
 *   functions      ${String(kept.functions.length).padStart(4)} of ${publicCount('functions')}
 *   macros         ${String(kept.macros.length).padStart(4)} of ${publicCount('macros')}
 *   environments   ${String(kept.environments.length).padStart(4)} of ${publicCount('environments')}
 */

export const KATEX_VERSION = '${KATEX_VERSION}';

/** Every math-mode symbol KaTeX defines, grouped into inline formulas. */
export const MATH_SYMBOLS: readonly string[] = [
${pack(inline(kept.symbolsMath), 12)
  .map((l) => `  \`${esc(l)}\`,`)
  .join('\n')}
];

/** Every CHARACTER KaTeX accepts as input, in math and in \\text{}. */
export const LITERAL_CHARS: readonly string[] = [
${packCharacters(inline(kept.characters))
  .map((l) => `  \`${esc(l)}\`,`)
  .join('\n')}
];

/** Every text-mode symbol, each already wrapped in \\text{}. */
export const TEXT_SYMBOLS: readonly string[] = [
${pack(inline(kept.symbolsText), 12)
  .map((l) => `  \`${esc(l)}\`,`)
  .join('\n')}
];

/** Every callable function name, applied to placeholder arguments. */
export const MATH_FUNCTIONS: readonly string[] = [
${pack(inline(kept.functions), 8)
  .map((l) => `  \`${esc(l)}\`,`)
  .join('\n')}
];

/** Every macro that renders standalone. */
export const MATH_MACROS: readonly string[] = [
${pack(inline(kept.macros), 10)
  .map((l) => `  \`${esc(l)}\`,`)
  .join('\n')}
];

/** Every environment, with a body shaped to fit it. One per entry — these are
 *  display-level constructs and packing them would change what is measured. */
export const MATH_ENVIRONMENTS: readonly string[] = [
${inline(kept.environments)
  .map((e) => `  \`${esc(e.tex)}\`,`)
  .join('\n')}
];

/** Fragments that KaTeX accepts ONLY in display mode — \`align\`, \`gather\`,
 *  \`equation\`, \`split\`, \`alignat\`, \`CD\` and anything else the generator
 *  found to behave that way. Consumers must wrap these in \`$$\`; putting one
 *  between single dollars throws, which is why they are a separate export
 *  rather than mixed into the lists above. */
export const DISPLAY_ONLY: readonly string[] = [
${ALL_DISPLAY_ONLY.map((e) => `  \`${esc(e.tex)}\`,`).join('\n')}
];

/** Total distinct KaTeX identifiers exercised by the lists above. */
export const GENERATED_IDENTIFIER_COUNT = ${total};

/** Total characters in LITERAL_CHARS, math and text counted apart. */
export const GENERATED_CHARACTER_COUNT = ${kept.characters.length};
`;

mkdirSync(join(ROOT, 'src/math'), { recursive: true });
writeFileSync(join(ROOT, 'src/math/generated.ts'), out);
writeFileSync(
  join(ROOT, 'src/math/excluded.json'),
  `${JSON.stringify(
    {
      katexVersion: KATEX_VERSION,
      note: 'Identifiers NOT in the corpus. `internals` is a decision (see INTERNALS and isPrivate in scripts/generate-math.mjs); `excluded` is everything no candidate shape could render, kept with the error, and the gate requires it to be empty. `untrusted` are in the corpus and show their name instead of a result, because the host does not trust the document.',
      internals: internals.map((i) => i.id).sort(),
      untrusted: untrusted.sort(),
      excluded: excluded.sort((a, b) => a.id.localeCompare(b.id)),
    },
    null,
    2
  )}\n`
);

process.stdout.write(
  `[corpus] katex ${KATEX_VERSION}\n` +
    `[corpus]   math symbols  ${kept.symbolsMath.length}\n` +
    `[corpus]   text symbols  ${kept.symbolsText.length}\n` +
    `[corpus]   characters    ${kept.characters.length}\n` +
    `[corpus]   functions     ${kept.functions.length}\n` +
    `[corpus]   macros        ${kept.macros.length}\n` +
    `[corpus]   environments  ${kept.environments.length}\n` +
    `[corpus]   display-only  ${ALL_DISPLAY_ONLY.length} (of the above)\n` +
    `[corpus]   identifiers   ${total}\n` +
    `[corpus]   internals     ${internals.length} (deliberately not exercised)\n` +
    `[corpus]   excluded      ${excluded.length} (see src/math/excluded.json)\n`
);
