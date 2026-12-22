import { rehypeKatex } from '@ai-markdown/rehype-katex';
import type { Root, Element } from 'hast';
import { VFile } from 'vfile';
import { VERB_RE, escapeTextUnderscores } from '../preprocessors/latex';

const render = rehypeKatex();

// Only these commands have a *second* argument whose absence we can
// represent by an empty group. Never invent a color, unit, alignment or
// radicand. The two-argument commands may themselves nest.
const twoArguments = /^\\(?:[dtc]?frac|[dt]?binom|overset|underset|stackrel)$/;
const environment = /\s*\{([A-Za-z]+\*?)\}/y;
const specifier = /\s*\{[^{}]+\}/y;
const control = /\\(?:[A-Za-z]+|[\s\S])/y;
const delimiter = /\s*(\\[A-Za-z]+|\\[\s\S]|[^\\\s])/y;
const rootIndex = /\s*\[[^[\]]*\]/y;
const verbatim = new RegExp(VERB_RE);

interface Group {
  close: string;
  firstArgument?: boolean;
  /** What the group interrupted, resumed when it closes: a unit or another
   * formula can stand inside the condition of a reaction arrow. */
  outer?: { chemistry: string; condition: number };
  /** Where math nested in a text or chemistry argument starts, and its body. */
  nested?: { at: number; body: number };
}

// Stop before an incomplete token. A control word at EOF can *always*
// grow, so '\in' and '\inf' in the middle of '\infty' never get tried.
// One linear pass computes the suffix; no searches for arbitrary repairs.
function complete(tex: string) {
  const stack: Group[] = [];
  let i = 0;
  let previous = '';
  let missingSecond = false;
  let fallback = -1;
  let chemistry = '';
  let condition = -1;
  const interrupt = (by: string) => {
    const outer = { chemistry, condition };
    chemistry = by;
    condition = -1;
    return outer;
  };
  const resume = ({ outer }: Group) => {
    if (outer) ({ chemistry, condition } = outer);
  };
  while (i < tex.length) {
    const c = tex[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '\\') {
      control.lastIndex = i;
      const match = control.exec(tex);
      if (!match || (control.lastIndex === tex.length && /[A-Za-z]$/.test(match[0]))) break;
      const command = match[0];
      let end = control.lastIndex;
      fallback = i;
      if (command === '\\begin' || command === '\\end') {
        environment.lastIndex = end;
        const name = environment.exec(tex)?.[1];
        if (!name) break;
        const close = '\\end{' + name + '}';
        end = environment.lastIndex;
        if (command === '\\end') {
          if (stack.at(-1)?.close !== close) break;
          stack.pop();
        } else {
          if (/^(?:[d]?array|subarray|align(?:ed)?at\*?)$/.test(name)) {
            specifier.lastIndex = end;
            if (!specifier.test(tex)) break;
            end = specifier.lastIndex;
          }
          stack.push({ close });
        }
      } else if (command === '\\left' || command === '\\right') {
        delimiter.lastIndex = end;
        const symbol = delimiter.exec(tex)?.[1];
        if (!symbol || (delimiter.lastIndex === tex.length && /^\\[A-Za-z]/.test(symbol))) break;
        end = delimiter.lastIndex;
        if (command === '\\left') stack.push({ close: '\\right.' });
        else if (stack.at(-1)?.close === '\\right.') stack.pop();
        else break;
      } else if (command === '\\sqrt') {
        rootIndex.lastIndex = end;
        if (rootIndex.test(tex)) end = rootIndex.lastIndex;
        else if (/^\s*\[/.test(tex.slice(end))) break;
      } else if (command === '\\verb') {
        verbatim.lastIndex = i;
        if (!verbatim.test(tex)) break;
        end = verbatim.lastIndex;
      } else if (command === '\\(') {
        stack.push({ close: '\\)', outer: interrupt(''), nested: { at: i, body: end } });
      } else if (command === '\\)') {
        if (stack.at(-1)?.close !== '\\)') break;
        resume(stack.pop()!);
      } else if (/^\\(?:color|textcolor|colorbox|fcolorbox)$/.test(command)) {
        specifier.lastIndex = end;
        if (!specifier.test(tex) || (command === '\\fcolorbox' && !specifier.test(tex))) break;
        end = specifier.lastIndex;
      }
      i = end;
      previous = command;
      missingSecond = false;
    } else {
      if ((c === '_' || c === '^' || c === '$') && !tex.slice(i + 1).trim()) break;
      if (c === '%' && !chemistry) {
        const nl = tex.indexOf('\n', i);
        if (nl < 0) break;
        i = nl + 1;
        continue;
      }
      missingSecond = false;
      if (c === '@' && stack.at(-1)?.close === '\\end{CD}') fallback = i;
      if (c === '{') {
        const group: Group = { close: '}', firstArgument: twoArguments.test(previous) };
        if (previous === '\\ce' || previous === '\\pu') group.outer = interrupt(previous);
        stack.push(group);
      } else if (c === '}') {
        const group = stack.at(-1);
        if (group?.close !== '}') break;
        stack.pop();
        resume(group);
        missingSecond = !!group.firstArgument;
      } else if (c === '$') {
        const group = stack.at(-1);
        if (group?.close === '$') resume(stack.pop()!);
        else stack.push({ close: '$', outer: interrupt(''), nested: { at: i, body: i + 1 } });
      } else if (chemistry === '\\ce') {
        if (c === '[') condition = i;
        if (c === ']') condition = -1;
      } else if (chemistry === '\\pu' && c === '/' && /^\/{1,2}\s*$/.test(tex.slice(i))) break;
      previous = '';
      i++;
    }
    if (stack.length > 128) break;
  }
  // A reaction condition may contain arbitrary TeX. Wait for the
  // matching bracket rather than balancing it as ordinary TeX braces.
  condition = stack.find((group) => (group.outer?.condition ?? -1) >= 0)?.outer?.condition ?? condition;
  if (condition >= 0) return { value: '', fallback: condition };
  // Nested math with nothing in it yet ($n$ before the n) would close as $$.
  const nested = stack.at(-1)?.nested;
  if (nested && !tex.slice(nested.body, i).trim()) {
    i = nested.at;
    stack.pop();
  }
  // A pending script followed by an unfinished control word (x^\in)
  // still has no operand after the control word has been withheld.
  let value = tex
    .slice(0, i)
    .trimEnd()
    .replace(/(?<!\\)[_^]$/, '');
  if (value) {
    if (missingSecond) value += '{}';
    for (let j = stack.length - 1; j >= 0; j--) value += stack[j].firstArgument ? '}{}' : stack[j].close;
  }
  return { value, fallback };
}

function* candidates(tex: string) {
  // At most three strict attempts including the longest candidate. The
  // fallback starts before a command, never halfway through a word.
  for (let attempts = 0; attempts < 3 && tex; attempts++) {
    const { value, fallback } = complete(tex);
    if (value) yield value;
    if (fallback <= 0) return;
    tex = tex.slice(0, fallback);
  }
}

function visible(html: Element): boolean {
  const classes = html.properties.className;
  if (html.tagName === 'svg' || (Array.isArray(classes) && classes.includes('frac-line'))) return true;
  return html.children.some((node) =>
    node.type === 'element' ? visible(node) : node.type === 'text' && /[^\s\u200b]/.test(node.value)
  );
}

/** Render one isolated candidate. A recovered error can have normal KaTeX
 * markup, so accept only successful, diagnostic-free attempts. */
export function renderMathPreview(tex: string, displayMode: boolean): Root | null {
  for (const candidate of candidates(tex)) {
    const tree: Root = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'code',
          properties: { className: [displayMode ? 'math-display' : 'math-inline'] },
          children: [{ type: 'text', value: escapeTextUnderscores(candidate) }],
        },
      ],
    };
    const file = new VFile();
    render(tree, file);
    if (file.messages.length) continue;
    const root = tree.children[0];
    const math = root?.type === 'element' && displayMode ? root.children[0] : root;
    if (math?.type !== 'element') continue;
    // The MathML branch would expose synthetic closing tokens in an
    // annotation. The visual branch is aria-hidden, and the real formula
    // will receive the full accessible tree once its delimiter arrives.
    const html = math.children.find(
      (child) =>
        child.type === 'element' &&
        Array.isArray(child.properties.className) &&
        child.properties.className.includes('katex-html')
    );
    if (html?.type !== 'element' || !visible(html)) continue;
    math.children = [html];
    return tree;
  }
  return null;
}
