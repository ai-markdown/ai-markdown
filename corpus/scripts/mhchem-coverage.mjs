/**
 * What of mhchem a set of formulas exercises, read from mhchem itself.
 *
 * `\ce` and `\pu` are small languages: state machines whose rules each take
 * one pattern in some of the states, and a printer with one branch per output
 * type. A list of chemistry examples says nothing about how much of that it
 * reaches. A rule counts once for each pattern it lists: the same pattern does
 * something else in another state.
 *
 * KaTeX ships the extension's source, so it is evaluated here against a
 * private KaTeX macro table with two observers attached: a getter on every
 * transition's task (read only when its pattern matched) and a wrapper around
 * the four printer functions. No source text is patched, and the totals are
 * whatever the installed version defines.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SOURCE = join(dirname(require.resolve('katex/package.json')), 'contrib/mhchem/mhchem.js');

const PRINTERS = { _go2: 'output', _getArrow: 'arrow', _getBond: 'bond', _getOperator: 'operator' };

export function createMhchemCoverage() {
  const macros = new Map();
  const host = { __defineMacro: (name, body) => macros.set(name, body) };
  const body = readFileSync(SOURCE, 'utf8').replace(/^import katex from "katex";$/m, '');
  const { mhchemParser, texify } = new Function('katex', `${body}\nreturn { mhchemParser, texify };`)(host);

  const all = new Set();
  const hit = new Set();
  for (const [machine, { transitions }] of Object.entries(mhchemParser.stateMachines)) {
    // A rule names several states and is copied into each; its task is shared.
    const states = new Map();
    for (const [state, list] of Object.entries(transitions))
      for (const { task } of list) states.set(task, new Set(states.get(task)).add(state));
    for (const [state, list] of Object.entries(transitions)) {
      transitions[state] = list.map(({ pattern, task }) => {
        const id = `${machine} ${pattern} in ${[...states.get(task)].join('|')}`;
        all.add(id);
        return {
          pattern,
          get task() {
            hit.add(id);
            return task;
          },
        };
      });
    }
  }
  for (const [name, kind] of Object.entries(PRINTERS)) {
    const print = texify[name];
    // A label with an escape is written as in the source: "\\pm", "\u2192".
    for (const [, label] of print.toString().matchAll(/case ("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'):/g))
      all.add(`${kind} ${JSON.parse(`"${label.slice(1, -1)}"`)}`);
    texify[name] = function (value) {
      hit.add(`${kind} ${typeof value === 'string' ? value : value.type_}`);
      return print.apply(this, arguments);
    };
  }
  if (macros.size !== 3 || all.size < 200) throw new Error(`mhchem: ${SOURCE} no longer has the shape read here`);

  return {
    commands: [...macros.keys()],
    all,
    hit,
    /** Run one `\ce{…}` or `\pu{…}` argument; nested commands run with it. */
    read(command, argument) {
      return texify.go(mhchemParser.go(argument, command));
    },
  };
}

/** The outermost `\ce{…}` and `\pu{…}` arguments of a formula. `\verb` shows
 *  them as source. */
export function chemistryIn(text) {
  const found = [];
  const command = /\\verb\*?([^a-zA-Z*]).*?\1|\\(ce|pu)\s*\{/g;
  for (let m; (m = command.exec(text));) {
    if (!m[2]) continue;
    let depth = 1;
    let i = command.lastIndex;
    for (; i < text.length && depth; i++) {
      if (text[i] === '\\') i++;
      else if (text[i] === '{') depth++;
      else if (text[i] === '}') depth--;
    }
    if (depth) throw new Error(`unclosed \\${m[2]} in ${text.slice(m.index, m.index + 40)}`);
    found.push([m[2], text.slice(command.lastIndex, i - 1)]);
    command.lastIndex = i;
  }
  return found;
}
