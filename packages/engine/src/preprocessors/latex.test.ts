import { expectLinearGrowth } from '../expectLinearGrowth';
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import type { Root as MdastRoot } from 'mdast';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import {
  convertLatexDelimiters,
  createIncrementalLatexPreprocessor,
  preprocessLaTeX,
  splitByProtectedRegions,
} from './latex';
import { parseStage, transformStage } from '../components/markdown';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
} from '../components/pluginChain';
import { sanitizeSchema } from '../components/sanitizeSchema';
import { defaultEnginePlugins, definitionList } from '../plugins/catalog';

const hasLineEnding = (text: string): boolean => text.includes('\n') || text.includes('\r');

describe('preprocessLaTeX', () => {
  test('returns the same string if no LaTeX patterns are found', () => {
    const content = 'This is a test string without LaTeX or dollar signs';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('preserves existing LaTeX expressions', () => {
    const content = 'Inline $x^2 + y^2 = z^2$ and block $$E = mc^2$$';
    const expected = 'Inline $$x^2 + y^2 = z^2$$ and block $$E = mc^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('converts LaTeX delimiters', () => {
    const content = 'Brackets \\[x^2\\] and parentheses \\(y^2\\)';
    const expected = 'Brackets $$x^2$$ and parentheses $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('passes mhchem commands to KaTeX without inserting a TeX line break', () => {
    const content = '$\\ce{H2O}$ and $\\pu{123 J}$';
    const expected = '$$\\ce{H2O}$$ and $$\\pu{123 J}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles complex mixed content', () => {
    const content = `
LaTeX inline $x^2$ and block $$y^2$$
Chemical $\\ce{H2O}$
Brackets \\[z^2\\]
`;
    const expected = `
LaTeX inline $$x^2$$ and block $$y^2$$
Chemical $$\\ce{H2O}$$
Brackets $$z^2$$
`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles empty string', () => {
    expect(preprocessLaTeX('')).toBe('');
  });

  test('preserves code blocks', () => {
    const content = '```\n$100\n```\nOutside $200';
    const expected = '```\n$100\n```\nOutside \\$200';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves LaTeX expressions with numbers', () => {
    const content = 'The equation is $f(x) = 2x + 3$ where x is a variable.';
    const expected = 'The equation is $$f(x) = 2x + 3$$ where x is a variable.';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves LaTeX expressions with special characters', () => {
    const content = 'The set is defined as $\\{x | x > 0\\}$.';
    const expected = 'The set is defined as $$\\{x \\vert{} x > 0\\}$$.';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves valid double dollar delimiters', () => {
    const content = 'This is valid: $$x^2 + y^2 = z^2$$';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('converts single dollar delimiters to double dollars', () => {
    const content = 'Inline math: $x^2 + y^2 = z^2$';
    const expected = 'Inline math: $$x^2 + y^2 = z^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('converts multiple single dollar expressions', () => {
    const content = 'First $a + b = c$ and second $x^2 + y^2 = z^2$';
    const expected = 'First $$a + b = c$$ and second $$x^2 + y^2 = z^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes currency dollar signs', () => {
    const content = 'Price is $50 and $100';
    const expected = 'Price is \\$50 and \\$100';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes currency with spaces', () => {
    const content = '$50 is $20 + $30';
    const expected = '\\$50 is \\$20 + \\$30';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not escape dollar signs not followed by digits', () => {
    const content = 'This $variable is not escaped';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('escapes currency with commas', () => {
    const content = 'The price is $1,000,000 for this item.';
    const expected = 'The price is \\$1,000,000 for this item.';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes currency with decimals', () => {
    const content = 'Total: $29.50 plus tax';
    const expected = 'Total: \\$29.50 plus tax';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('converts LaTeX expressions while escaping currency', () => {
    const content = 'LaTeX $x^2$ and price $50';
    const expected = 'LaTeX $$x^2$$ and price \\$50';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles Goldbach Conjecture example', () => {
    const content = '- **Goldbach Conjecture**: $2n = p + q$ (every even integer > 2)';
    const expected = '- **Goldbach Conjecture**: $$2n = p + q$$ (every even integer > 2)';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not escape already escaped dollar signs', () => {
    const content = 'Already escaped \\$50 and \\$100';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('does not convert already escaped single dollars', () => {
    const content = 'Escaped \\$x^2\\$ should not change';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('handles complex mixed content with currency', () => {
    const content = `Valid double $$y^2$$
Currency $100 and $200
Single dollar math $x^2 + y^2$
Chemical $\\ce{H2O}$
Valid brackets \\[z^2\\]`;
    const expected = `Valid double $$y^2$$
Currency \\$100 and \\$200
Single dollar math $$x^2 + y^2$$
Chemical $$\\ce{H2O}$$
Valid brackets $$z^2$$`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles multiple equations with currency', () => {
    const content = `- **Euler's Totient Function**: $\\phi(n) = n \\prod_{p|n} \\left(1 - \\frac{1}{p}\\right)$
- **Total Savings**: $500 + $200 + $150 = $850`;
    const expected = `- **Euler's Totient Function**: $$\\phi(n) = n \\prod_{p\\vert{}n} \\left(1 - \\frac{1}{p}\\right)$$
- **Total Savings**: \\$500 + \\$200 + \\$150 = \\$850`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles inline code blocks', () => {
    const content = 'Outside $x^2$ and inside code: `$100`';
    const expected = 'Outside $$x^2$$ and inside code: `$100`';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles multiline code blocks', () => {
    const content = '```\n$100\n$variable\n```\nOutside $x^2$';
    const expected = '```\n$100\n$variable\n```\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles tilde fenced code blocks', () => {
    const content = '~~~\n$100\n$variable\n~~~\nOutside $x^2$';
    const expected = '~~~\n$100\n$variable\n~~~\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles complex physics equations', () => {
    const content = `- **Schrödinger Equation**: $i\\hbar\\frac{\\partial}{\\partial t}|\\psi\\rangle = \\hat{H}|\\psi\\rangle$
- **Einstein Field Equations**: $G_{\\mu\\nu} = \\frac{8\\pi G}{c^4} T_{\\mu\\nu}$`;
    const expected = `- **Schrödinger Equation**: $$i\\hbar\\frac{\\partial}{\\partial t}\\vert{}\\psi\\rangle = \\hat{H}\\vert{}\\psi\\rangle$$
- **Einstein Field Equations**: $$G_{\\mu\\nu} = \\frac{8\\pi G}{c^4} T_{\\mu\\nu}$$`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles financial calculations with currency', () => {
    const content = `- **Simple Interest**: $A = P + Prt = $1,000 + ($1,000)(0.05)(2) = $1,100$
- **ROI**: $\\text{ROI} = \\frac{$1,200 - $1,000}{$1,000} \\times 100\\% = 20\\%$`;
    const expected = `- **Simple Interest**: $$A = P + Prt = \\$1,000 + (\\$1,000)(0.05)(2) = \\$1,100$$
- **ROI**: $$\\text{ROI} = \\frac{\\$1,200 - \\$1,000}{\\$1,000} \\times 100\\% = 20\\%$$`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not convert partial or malformed expressions', () => {
    const content = 'A single $ sign should not be converted';
    const expected = 'A single $ sign should not be converted';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles nested parentheses in LaTeX', () => {
    const content =
      'Matrix determinant: $\\det(A) = \\sum_{\\sigma \\in S_n} \\text{sgn}(\\sigma) \\prod_{i=1}^n a_{i,\\sigma(i)}$';
    const expected =
      'Matrix determinant: $$\\det(A) = \\sum_{\\sigma \\in S_n} \\text{sgn}(\\sigma) \\prod_{i=1}^n a_{i,\\sigma(i)}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves spacing in equations', () => {
    const content = 'Equation: $f(x) = 2x + 3$ where x is a variable.';
    const expected = 'Equation: $$f(x) = 2x + 3$$ where x is a variable.';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles LaTeX with newlines inside should not be converted', () => {
    const content = `This has $x
y$ which spans lines`;
    const expected = `This has $x
y$ which spans lines`;
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles multiple dollar signs in text', () => {
    const content = 'Price $100 then equation $x + y = z$ then another price $50';
    const expected = 'Price \\$100 then equation $$x + y = z$$ then another price \\$50';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles complex LaTeX with currency in same expression', () => {
    const content = 'Calculate $\\text{Total} = \\$500 + \\$200$';
    const expected = 'Calculate $$\\text{Total} = \\$500 + \\$200$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves already escaped dollars in LaTeX', () => {
    const content = 'The formula $f(x) = \\$2x$ represents cost';
    const expected = 'The formula $$f(x) = \\$2x$$ represents cost';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles adjacent LaTeX and currency', () => {
    const content = 'Formula $x^2$ costs $25';
    const expected = 'Formula $$x^2$$ costs \\$25';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles LaTeX with special characters and currency', () => {
    const content = 'Set $\\{x | x > \\$0\\}$ for positive prices';
    const expected = 'Set $$\\{x \\vert{} x > \\$0\\}$$ for positive prices';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not convert when closing dollar is preceded by backtick', () => {
    const content = 'The error "invalid $lookup namespace" occurs when using `$lookup` operator';
    const expected = 'The error "invalid $lookup namespace" occurs when using `$lookup` operator';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles mixed backtick and non-backtick cases', () => {
    const content = 'Use $x + y$ in math but `$lookup` in code';
    const expected = 'Use $$x + y$$ in math but `$lookup` in code';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes currency amounts without commas', () => {
    const content = 'The total amount invested is $1157.90 (existing amount) + $500 (new investment) = $1657.90.';
    const expected =
      'The total amount invested is \\$1157.90 (existing amount) + \\$500 (new investment) = \\$1657.90.';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles large currency amounts', () => {
    const content = 'You can win $1000000 or even $9999999.99!';
    const expected = 'You can win \\$1000000 or even \\$9999999.99!';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes currency with many decimal places', () => {
    const content = 'Bitcoin: $0.00001234, Gas: $3.999, Rate: $1.234567890';
    const expected = 'Bitcoin: \\$0.00001234, Gas: \\$3.999, Rate: \\$1.234567890';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes abbreviated currency notation', () => {
    const content = '$250k is 25% of $1M';
    const expected = '\\$250k is 25% of \\$1M';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles various abbreviated currency formats', () => {
    const content = 'Revenue: $5M to $10M, funding: $1.5B, price: $5K';
    const expected = 'Revenue: \\$5M to \\$10M, funding: \\$1.5B, price: \\$5K';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not escape dollar-number pattern when it is part of a LaTeX expression', () => {
    const content = '- 占用：$8.29 \\text{ B} \\times 4 \\text{ bytes} \\times 2 = \\mathbf{66.3 \\text{ GB}}$';
    const expected = '- 占用：$$8.29 \\text{ B} \\times 4 \\text{ bytes} \\times 2 = \\mathbf{66.3 \\text{ GB}}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Code block splitting edge cases ---

  test('does not duplicate content when stray backtick precedes a code block', () => {
    const content = 'text `start ```\ncode\n``` end` done $x^2$';
    const expected = 'text `start ```\ncode\n``` end` done $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not duplicate content with stray backtick and currency in code block', () => {
    const content = 'has ` backtick\n```\n$100\n```\nformula `var` and $x^2$';
    const expected = 'has ` backtick\n```\n$100\n```\nformula `var` and $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves mhchem inside inline code', () => {
    const content = 'Use `$\\ce{H2O}$` for water';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('preserves mhchem inside multiline code block', () => {
    const content = '```\n$\\ce{H2O}$\n```\nOutside $x^2$';
    const expected = '```\n$\\ce{H2O}$\n```\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles multiple code blocks with text between them', () => {
    const content = '`$a`  $x^2$  `$b`';
    const expected = '`$a`  $$x^2$$  `$b`';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles code block at the very start', () => {
    const content = '```\ncode\n```\n$x^2$';
    const expected = '```\ncode\n```\n$$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
    // Text glued to the closing run makes it NOT a closer (CommonMark): the
    // block stays open and the `$x^2$` is code, left untouched.
    expect(preprocessLaTeX('```\ncode\n```$x^2$')).toBe('```\ncode\n```$x^2$');
  });

  test('handles code block at the very end', () => {
    const content = '$x^2$```\ncode\n```';
    const expected = '$$x^2$$```\ncode\n```';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not protect mid-line ``` as a fence (CommonMark line-start rule)', () => {
    // Mid-line ``` is never a fence opener — at best it is an inline-code-span
    // opener of N=3 backticks. Without a matching closing run of exactly 3
    // backticks, the run stays literal and surrounding `$` / `$100` are
    // normalized like any other prose.
    const content = 'before ```\n$100\nno closing fence $x^2$';
    const expected = 'before ```\n\\$100\nno closing fence $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not protect mid-line ~~~ as a fence (CommonMark line-start rule)', () => {
    // `~` is never an inline-code-span delimiter either, so mid-line `~~~`
    // is just literal text and the prose is processed normally.
    const content = 'before ~~~\n$100\nno closing fence $x^2$';
    const expected = 'before ~~~\n\\$100\nno closing fence $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles fenced code blocks opened and closed with four backticks', () => {
    const content = '````ts\nconst price = $100\n````\nOutside $x^2$';
    const expected = '````ts\nconst price = $100\n````\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles fenced code blocks opened and closed with four tildes', () => {
    const content = '~~~~\n$100\n$variable\n~~~~\nOutside $x^2$';
    const expected = '~~~~\n$100\n$variable\n~~~~\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('allows a longer closing fence than the opening fence', () => {
    const content = '```\n$100\n````\nOutside $x^2$';
    const expected = '```\n$100\n````\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('treats a shorter closing fence as still unclosed', () => {
    const content = '````\n$100\n```\nOutside $x^2$';
    const expected = '````\n$100\n```\nOutside $x^2$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('v2.4.1 review P2: a fence line with trailing text is not a closer (CommonMark)', () => {
    // ` ``` not-a-closer ` stays inside the block; only the bare ``` closes it.
    const content = '```\n$b$\n``` not-a-closer\n$c$\n```\nOutside $x^2$';
    const expected = '```\n$b$\n``` not-a-closer\n$c$\n```\nOutside $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
    // Trailing spaces/tabs after the closer are fine.
    const spaced = '```\n$100\n```  \t\nOutside $x^2$';
    expect(preprocessLaTeX(spaced)).toBe('```\n$100\n```  \t\nOutside $$x^2$$');
    // A backtick fence whose info string holds a backtick is a paragraph,
    // not an opener — the next line is live text.
    const info = '``` js `x`\n$x^2$';
    expect(preprocessLaTeX(info)).toBe('``` js `x`\n$$x^2$$');
  });

  test('2026-08-19 review r2 P1-1: display `$$` delimiters honour `\\$` escapes', () => {
    // `\$` + `$` is not a display opener — it used to pair with the real
    // `$$` far below and rewrite every `|` of the table in between.
    const doc = 'Cost \\$$x$ each.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n$$\nE = mc^2\n$$\n';
    expect(preprocessLaTeX(doc)).toBe(doc);
    // `\$$` is not a closer either.
    expect(preprocessLaTeX('$$ a | b \\$$ c $$\n')).toBe('$$ a \\vert{} b \\$$ c $$\n');
    // Real display blocks still escape pipes.
    expect(preprocessLaTeX('$$\na | b\n$$\n')).toBe('$$\na \\vert{} b\n$$\n');
    // Same lexicon as findUnclosedDelimiterStart: `$$$$` is an EMPTY display
    // (the `|` after it is outside), an even backslash run does not escape.
    expect(preprocessLaTeX('a $$$$ |b')).toBe('a $$$$ |b');
    expect(preprocessLaTeX('a \\\\$$b|c$$ d')).toBe('a \\\\$$b\\vert{}c$$ d');
    expect(preprocessLaTeX('\\$$$x|y$$ z')).toBe('\\$$$x\\vert{}y$$ z');
  });

  test('2026-08-19 review P2-2: a code span cannot cross a blank line — lone backticks in different paragraphs stay literal', () => {
    // Two paragraphs each holding one stray backtick: CommonMark never pairs
    // them, so the math between them is live and converts.
    const content = 'Press the ` key to open.\n\nEuler: $e^{i\\pi} = -1$ inline.\n\nType ` again to close.\n';
    const expected = 'Press the ` key to open.\n\nEuler: $$e^{i\\pi} = -1$$ inline.\n\nType ` again to close.\n';
    expect(preprocessLaTeX(content)).toBe(expected);
    // Whitespace-only lines are blank too (spaces / tabs), under any line
    // ending — `\r\n` and a lone `\r` included (r2 P3).
    expect(preprocessLaTeX('a ` b\n \t\r\n$x$\n\nc ` d')).toBe('a ` b\n \t\r\n$$x$$\n\nc ` d');
    expect(preprocessLaTeX('a ` b\r\r$x$\r c ` d')).toBe('a ` b\r\r$$x$$\r c ` d');
    expect(preprocessLaTeX('a ` b\r\n\r\n$x$\r\nc ` d')).toBe('a ` b\r\n\r\n$$x$$\r\nc ` d');
    // A soft line break (single ending) still pairs.
    expect(preprocessLaTeX('a `code\r$x$ more` b')).toBe('a `code\r$x$ more` b');
    // A span that wraps a soft line break inside ONE paragraph still pairs
    // and still protects its content.
    expect(preprocessLaTeX('a `code\n$x$ more` b\n\n$y$')).toBe('a `code\n$x$ more` b\n\n$$y$$');
  });

  test('handles unclosed inline code backtick gracefully', () => {
    const content = 'text ` unclosed $x^2$';
    const expected = 'text ` unclosed $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Pipe escaping in LaTeX environments ---

  test('preserves pipes in array column specifiers', () => {
    const content = '$$\\begin{array}{cc|c} 1 & 0 & a \\end{array}$$';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('preserves pipes in tabular column specifiers', () => {
    const content = '$$\\begin{tabular}{|l|c|r|}a & b & c\\end{tabular}$$';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('preserves pipes in array while escaping pipes in math', () => {
    const content = '$$|x| + \\begin{array}{c|c} a & b \\end{array}$$';
    const expected = '$$\\vert{}x\\vert{} + \\begin{array}{c|c} a & b \\end{array}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves pipes in multiline array (not converted to double dollar)', () => {
    const content = `$$\\begin{array}{cc|c}
1 & 0 & a \\\\
0 & 1 & b
\\end{array}$$`;
    // Keep the column spec in the body, out of remark-math's metadata.
    const normalized = '$$\n' + content.slice(2, -2) + '\n$$';
    expect(preprocessLaTeX(content)).toBe(normalized);
    expect(mathShape(normalized)).toEqual([`math ${JSON.stringify(content.slice(2, -2))}`]);
  });

  // --- Underscore escaping in \\text{} ---

  test('escapes underscores in \\text{} commands', () => {
    const content = '$\\text{node_domain}$';
    const expected = '$$\\text{node\\_domain}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not double-escape already escaped underscores in \\text{}', () => {
    const content = '$\\text{node\\_domain}$';
    const expected = '$$\\text{node\\_domain}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Adjacent and consecutive edge cases ---

  test('handles consecutive inline code blocks', () => {
    const content = '`$a` `$b` $x^2$';
    const expected = '`$a` `$b` $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles empty inline code', () => {
    const content = '`` $x^2$';
    const expected = '`` $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles text with only code blocks and no LaTeX', () => {
    const content = 'No math `code` here ```\nblock\n``` end';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('handles code block with language specifier', () => {
    const content = '```python\nx = $100\n```\nMath: $x^2$';
    const expected = '```python\nx = $100\n```\nMath: $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('currency escaping on one very long line is linear in its dollar count (was quadratic)', () => {
    // A 240 KB line holding 32k `$` (`'cost $5 and $6 '.repeat(16000)`)
    // took 3.0 s, 2.5 s of it in appendToLine: `currentLineProcessed +=
    // piece` followed by indexing the last character flattened V8's rope
    // on every match. The string was only ever read for its last two
    // characters, which are tracked on their own now.
    const time = (repeats: number): number => {
      const doc = 'cost $5 and $6 '.repeat(repeats);
      const t = performance.now();
      preprocessLaTeX(doc);
      return performance.now() - t;
    };
    time(4000);
    const t4 = time(4000);
    const t16 = time(16000);
    // Quadratic is 16x; linear is 4x. The floor absorbs timer noise.
    expect(t16, `4000 repeats: ${t4.toFixed(1)} ms, 16000 repeats: ${t16.toFixed(1)} ms`).toBeLessThan(
      Math.max(150, 8 * t4)
    );
    // And the bytes are what they always were.
    expect(preprocessLaTeX('cost $5 and $6 '.repeat(3))).toBe('cost \\$5 and \\$6 '.repeat(3));
  });

  // --- HTML tag protection ---

  test('does not treat $ inside <span> as LaTeX delimiter', () => {
    const content = 'To split <span>$</span>100 in half, we calculate $100/2$';
    const expected = 'To split <span>$</span>100 in half, we calculate $$100/2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles <span>$</span> with adjacent LaTeX expression', () => {
    const content = 'Price is <span>$</span>100 and formula $x^2$';
    const expected = 'Price is <span>$</span>100 and formula $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles multiple <span>$</span> currency markers', () => {
    const content = '<span>$</span>50 is half of <span>$</span>100';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('handles self-closing HTML tags near LaTeX', () => {
    const content = 'Formula $x^2$ then <br/> and $y^2$';
    const expected = 'Formula $$x^2$$ then <br/> and $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not treat Obsidian-style angle bracket links as HTML', () => {
    const content = '[Slides Demo](<Slides Demo>) and $x^2$';
    const expected = '[Slides Demo](<Slides Demo>) and $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not treat arbitrary angle brackets as HTML tags', () => {
    const content = 'See <Section A> for $x^2$ details';
    const expected = 'See <Section A> for $$x^2$$ details';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- A tag match is bounded: attribute grammar, and never a blank line ---
  //
  // `<` + a known tag name used to match `(?:\s[^>]*)?` — anything up to the
  // NEXT `>`, paragraphs away if need be. `a<b` in prose therefore opened a
  // "tag" that swallowed every `$…$` up to a later `>`, and a document with
  // many `<b` and no `>` re-scanned to the end for each one (quadratic). An
  // open tag's attributes now have to look like CommonMark attributes (a
  // name, optionally `=` and an unquoted or quoted value), and the whole
  // match must sit inside one paragraph: a tag never crosses a blank line.

  test('a<b prose is not a tag: the math after it converts and the later > is text', () => {
    expect(preprocessLaTeX('When a<b we have $x^2$ and c>d')).toBe('When a<b we have $$x^2$$ and c>d');
    expect(splitByProtectedRegions('When a<b we have $x^2$ and c>d')).toEqual([
      { kind: 'text', text: 'When a<b we have $x^2$ and c>d' },
    ]);
  });

  test('a tag never crosses a blank line, in whitespace or inside a quoted value', () => {
    expect(preprocessLaTeX('a <b\n\nwe have $x^2$ and c>d')).toBe('a <b\n\nwe have $$x^2$$ and c>d');
    expect(preprocessLaTeX('<span title="a\n\n$x$">')).toBe('<span title="a\n\n$$x$$">');
    expect(preprocessLaTeX('<div class="x"\n\n>$y$')).toBe('<div class="x"\n\n>$$y$$');
    // CRLF and lone-CR blank lines count too.
    expect(preprocessLaTeX('<span title="a\r\n\r\n$x$">')).toBe('<span title="a\r\n\r\n$$x$$">');
    expect(preprocessLaTeX('<span title="a\r\r$x$">')).toBe('<span title="a\r\r$$x$$">');
  });

  test('a legitimate multi-line tag is still protected', () => {
    expect(preprocessLaTeX('<div\n  class="x" title="$5">$y$')).toBe('<div\n  class="x" title="$5">$$y$$');
    expect(splitByProtectedRegions('<div\n  class="x" title="$5">$y$')).toEqual([
      { kind: 'multilineTag', text: '<div\n  class="x" title="$5">' },
      { kind: 'text', text: '$y$' },
    ]);
    // A quoted value may hold a plain line ending, `|`, `<` and `$` — but
    // not `>`: a tag ends at the first `>` after its `<`, which is what the
    // incremental cut rule relies on (see HTML_ATTRIBUTE).
    expect(splitByProtectedRegions('<span title="a\nb<c|$1">$x$')).toEqual([
      { kind: 'multilineTag', text: '<span title="a\nb<c|$1">' },
      { kind: 'text', text: '$x$' },
    ]);
    expect(splitByProtectedRegions('<span title="a>b">$x$')).toEqual([{ kind: 'text', text: '<span title="a>b">$x$' }]);
    // Unquoted values, valueless attributes, self-closing forms.
    for (const tag of ['<a href=x>', '<input disabled>', '<br/>', '<br />', '<img src="a" alt=b />', '<b\n>']) {
      expect(splitByProtectedRegions(`${tag}$x$`), tag).toEqual([
        { kind: hasLineEnding(tag) ? 'multilineTag' : 'tag', text: tag },
        { kind: 'text', text: '$x$' },
      ]);
    }
  });

  test('tag scanning is linear in the number of unclosed < (was quadratic)', () => {
    // 2000/4000/8000 lines of `a <b x $1` took 31/114/405 ms before: every
    // `<b` scanned to the end of the document for a `>` that never came.
    // A `$1` cannot be an attribute, so each match now fails on the spot.
    const time = (lines: number): number => {
      const doc = Array.from({ length: lines }, () => 'a <b x $1').join('\n');
      const t = performance.now();
      preprocessLaTeX(doc);
      return performance.now() - t;
    };
    time(2000);
    const t2 = time(2000);
    const t8 = time(8000);
    // Quadratic is 16x; linear is 4x. The floor absorbs timer noise on a
    // fast run where t2 is a couple of milliseconds.
    expect(t8, `2000 lines: ${t2.toFixed(1)} ms, 8000 lines: ${t8.toFixed(1)} ms`).toBeLessThan(Math.max(60, 8 * t2));
  });

  test('the list item walk behind an indented $$ opener is linear in the document (was quadratic)', () => {
    // `listContentIndent` reads the lines above an indented opener back to
    // the first column-0 line. Unbounded, that re-read every earlier line
    // of the same item for every opener: 2000/4000/8000 `$$ x $$` lines
    // in one item took 494 / 1972 / 7914 ms, and 1000/2000/4000 repeats
    // of an indented top-level block (no column-0 line at all) 190 / 707 /
    // 2832 ms. Each walk now records its verdicts under its opener's line
    // start and a later walk stops at the first recorded line it reaches.
    // The pair pass's closure check keeps a cursor for the same reason
    // (2000/4000/8000 items ending a block at a dedent: 10 / 34 / 132 ms).
    const shapes: Array<[string, (n: number) => string]> = [
      ['items, each with an indented pair', (n) => '- Item\n\n  $$ x $$\n\n'.repeat(n)],
      [
        'one long indented paragraph, then an opener',
        (n) => '- Item\n' + '  a line of text\n'.repeat(n) + '\n  $$\n  x\n\nAfter',
      ],
      ['one item holding many openers', (n) => '- Item\n\n' + '  $$ x $$\n  text\n'.repeat(n)],
      ['items whose blocks end at a dedent', (n) => '- Item\n\n  $$\n  x\n\nAfter | a | b\n\n'.repeat(n)],
      ['repeated indented top-level blocks', (n) => '  $$\n  x\n  $$\n\n'.repeat(n)],
    ];
    // Best of three per size: a single measurement at the 10 ms scale
    // moves by a GC pause or a shared CI core (the v3.1.0 release run saw
    // 11.6 ms at 2000 and 36.9 ms at 4000 for a linear walk, 3.2x), and
    // the minimum is the reading that noise cannot inflate. Quadratic is
    // still 4x per doubling and 16x over the range, well past the bound.
    const time = (doc: string): number => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        preprocessLaTeX(doc);
        best = Math.min(best, performance.now() - t);
      }
      return best;
    };
    for (const [name, make] of shapes) {
      time(make(1000));
      const [t1, t2, t4] = [1000, 2000, 4000].map((n) => time(make(n)));
      const readout = `${name}: 1000: ${t1.toFixed(1)} ms, 2000: ${t2.toFixed(1)} ms, 4000: ${t4.toFixed(1)} ms`;
      // Over the whole range linear is 4x and quadratic 16x; 8x is the
      // midpoint, two-fold headroom either way. A per-doubling 3x bound
      // failed twice on shared CI cores for linear walks (3.2x and 3.4x
      // between 2000 and 4000) because one slow doubling is enough; the
      // range bound needs the noise to persist across both. The floor
      // absorbs timer noise where a run is a few milliseconds.
      expect(t4, readout).toBeLessThan(Math.max(80, 8 * t1));
      expect(t2, readout).toBeLessThan(Math.max(40, 4 * t1));
    }
  });

  // --- Paired literal-content HTML containers (issue: $ inside <code> etc.) ---

  test('does not rewrite $ inside <code>...</code>', () => {
    const content = 'inline <code>$x^2$</code> and real $y^2$';
    const expected = 'inline <code>$x^2$</code> and real $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not escape currency $ inside <code>...</code>', () => {
    const content = 'see <code>$100</code> and math $z^2$';
    const expected = 'see <code>$100</code> and math $$z^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not rewrite $ inside <pre>...</pre>', () => {
    const content = '<pre>$x^2$</pre> but $y^2$';
    const expected = '<pre>$x^2$</pre> but $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not rewrite $ inside <kbd>...</kbd>', () => {
    const content = 'press <kbd>$</kbd> then type $x^2$';
    const expected = 'press <kbd>$</kbd> then type $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not rewrite $ inside <samp>...</samp>', () => {
    const content = 'output <samp>$100</samp> vs math $x^2$';
    const expected = 'output <samp>$100</samp> vs math $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not rewrite $ inside <math>...</math>', () => {
    const content = '<math>$a$</math> and real $b$';
    const expected = '<math>$a$</math> and real $$b$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not rewrite $ inside <svg>...</svg>', () => {
    const content = '<svg><text>$100</text></svg> price is $50';
    const expected = '<svg><text>$100</text></svg> price is \\$50';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('handles case-insensitive literal-content tag matching', () => {
    const content = '<CODE>$x^2$</CODE> and $y^2$';
    const expected = '<CODE>$x^2$</CODE> and $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not mutate $ inside an unclosed <code> during streaming', () => {
    // M3 contract: before the `</code>` closer streams in, protect the tail
    // so `$100` and `$x$` are never rewritten.
    const content = 'see <code>$100 and $x^2$';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('does not mutate a fenced-looking sequence inside an unclosed <pre>', () => {
    // Protect-to-end should also swallow code-fence lookalikes inside the
    // unclosed container so the scanner never mis-identifies them.
    const content = '<pre>```\n$50 inside pre\n```';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  // --- Markdown escaped brackets vs LaTeX delimiters ---

  test('does not convert escaped markdown image \\![...\\](url) as LaTeX', () => {
    const content = '\\![AltText\\|100x100\\](https://url/to/image.png)';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('does not convert escaped markdown link \\[...\\](url) as LaTeX', () => {
    const content = 'See \\[docs\\](https://example.com) for info';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('still converts real LaTeX \\[...\\] display math', () => {
    const content = 'Display: \\[x^2 + y^2 = z^2\\]';
    const expected = 'Display: $$x^2 + y^2 = z^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Cross-line pipe safety (Oracle review) ---

  test('does not cross-line pair $ signs for pipe escaping', () => {
    const content = 'variable $a and\nnew line with | pipe then $b formula';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('display math $$ still allows multiline with pipes', () => {
    const content = '$$x +\n| y |$$';
    const expected = '$$x +\n\\vert{} y \\vert{}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- A stray single `$` is line-local ---
  //
  // Inline `$…$` never spans a line ending anywhere in this file (the
  // closed-pair regexes forbid `\n`, the currency parity is per line), so an
  // unpaired single `$` on a finished line cannot open anything below it. It
  // used to: `findUnclosedDelimiterStart('both')` toggled on every `$` in the
  // whole run, and one `US$` in a sentence turned every `|` of a table three
  // paragraphs later into `\vert{}`.
  //
  // The stray `$` here is `lone $`. It used to be `US$`, which no longer
  // stays bare: a currency code before a `$` is escaped as currency (see
  // CURRENCY_SUFFIX_REGEX), and an escaped `$` cannot open anything.

  test('a stray single $ on an earlier line leaves a later table intact', () => {
    const content = 'Prices are quoted in lone $ per unit.\n\n| a | b |\n|---|---|\n| 1 | 2 |';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('a stray single $ mid-line leaves pipes on the following line alone', () => {
    const content = 'lone $ today\nx | y';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('a genuine inline $a | b$ on one line still escapes its pipe', () => {
    expect(preprocessLaTeX('$a | b$')).toBe('$$a \\vert{} b$$');
    expect(preprocessLaTeX('lone $ first\n$a | b$ later')).toBe('lone $ first\n$$a \\vert{} b$$ later');
  });

  test('an unclosed inline $ on the LAST line still escapes the pipes after it (streaming)', () => {
    expect(preprocessLaTeX('lone $ first\n\n$a | b')).toBe('lone $ first\n\n$a \\vert{} b');
  });

  test('a closed $$…$$ spanning lines still escapes the pipes inside it', () => {
    const content = 'lone $ first\n\n$$\n| a | b |\n$$\n\n| c | d |';
    const expected = 'lone $ first\n\n$$\n\\vert{} a \\vert{} b \\vert{}\n$$\n\n| c | d |';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('an unclosed line-start $$ spanning lines still escapes and truncates', () => {
    expect(preprocessLaTeX('lone $ first\n\n$$\n| a | b |\n| c |')).toBe('lone $ first');
  });

  test('a single $ inside an open $$ block is content, not a closer', () => {
    // A closed block holding an inline `$x$`: the table below it survives.
    const closed = '$$\n a $x$ b\n$$\n\n| t | t |';
    expect(preprocessLaTeX(closed)).toBe('$$\n a $$x$$ b\n$$\n\n| t | t |');
    // The same block still streaming: it is unclosed, so it is truncated —
    // the old toggle read the converted `$$x$$` as closer + mid-line opener
    // and left the half block for remark-math to swallow the page with.
    expect(preprocessLaTeX('before\n\n$$\n a $x$ b\n')).toBe('before');
    // On the opener's own line the next `$$` closes, whatever follows.
    expect(preprocessLaTeX('$$|a|$$ then $$|b\\rangle')).toBe('$$\\vert{}a\\vert{}$$ then $$\\vert{}b\\rangle');
  });

  test('a stray single $ followed by $$ on the same line: the $$ opens', () => {
    expect(preprocessLaTeX('$a $$b | c$$ d | e')).toBe('$a $$b \\vert{} c$$ d | e');
  });

  // --- Unclosed LaTeX blocks (streaming) ---

  test('truncates unclosed $$ with pipes (streaming)', () => {
    const content = '$$|\\psi\\rangle = \\alpha|0\\rangle';
    expect(preprocessLaTeX(content)).toBe('');
  });

  test('truncates unclosed $$ with pipes after text (streaming)', () => {
    const content = 'before\n\n$$|\\psi\\rangle = \\alpha|0\\rangle + \\beta|1\\rangle';
    expect(preprocessLaTeX(content)).toBe('before');
  });

  test('escapes pipes in unclosed $ block (streaming inline)', () => {
    const content = '其中 $$\\vert{}0\\rangle$$ 和 $|1\\ran';
    const expected = '其中 $$\\vert{}0\\rangle$$ 和 $\\vert{}1\\ran';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not double-escape pipes in already closed blocks', () => {
    const content = '$$\\vert{}x\\vert{}$$ and $$|y|$$';
    const expected = '$$\\vert{}x\\vert{}$$ and $$\\vert{}y\\vert{}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does NOT truncate an unclosed $$ that sits mid-line', () => {
    // mathFlow is a leaf block: it only opens on a line whose first non-space
    // character starts the run. Verified against remark-math — this document
    // parses as paragraph/heading/paragraph with nothing swallowed, so
    // removing the tail would delete content to prevent nothing.
    const content = '$$|a|$$ then $$|b\\rangle';
    const expected = '$$\\vert{}a\\vert{}$$ then $$\\vert{}b\\rangle';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('preserves table pipes when no unclosed LaTeX block', () => {
    const content = '$$|x|$$\n\n| a | b |\n|---|---|\n| 1 | 2 |';
    const expected = '$$\\vert{}x\\vert{}$$\n\n| a | b |\n|---|---|\n| 1 | 2 |';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Truncate unclosed LaTeX blocks (streaming mathFlow protection) ---

  test('truncates trailing unclosed $$ block to prevent mathFlow takeover', () => {
    const content = '写作：\n\n$$\\vert{}\\psi\\rangle = \\alpha\\vert{}0\\rangle';
    const expected = '写作：';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('truncates unclosed $$ after closed blocks (pre-escaped pipes)', () => {
    const content = '$$\\vert{}a\\vert{}$$\n\n$$\\vert{}b\\rangle';
    const expected = '$$\\vert{}a\\vert{}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not truncate when all $$ blocks are closed', () => {
    const content = '$$|x|$$\n\ntext\n\n$$|y|$$';
    const expected = '$$\\vert{}x\\vert{}$$\n\ntext\n\n$$\\vert{}y\\vert{}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not truncate unclosed single $ (no mathFlow risk)', () => {
    const content = '其中 $$\\vert{}0\\rangle$$ 和 $\\vert{}1\\ran';
    const expected = '其中 $$\\vert{}0\\rangle$$ 和 $\\vert{}1\\ran';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('does not truncate closed inline math', () => {
    const content = '其中 $|0\\rangle$ 和 $|1\\rangle$ 是计算基';
    const expected = '其中 $$\\vert{}0\\rangle$$ 和 $$\\vert{}1\\rangle$$ 是计算基';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Only a line-start $$ opens a math flow ---
  //
  // The predicate is positional because mathFlow's is: it opens on a line
  // whose first non-space character starts the run, indented at most three
  // spaces. Every expectation below was measured against remark-math on
  // 2026-09-01 by appending a heading and a paragraph and checking whether
  // they landed inside the math node.
  //
  // The bug this replaced: a finished document containing a price written
  // `$$100` lost everything after it. The currency rule escapes a single `$`
  // only, so the doubled one read as an opener, and the whole page after it
  // was removed to prevent a swallow that would never have happened.

  test('does not truncate a price written with a doubled dollar sign', () => {
    const content = 'The server costs $$100 per month.\n\n## Still here\n\nplain.';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('truncates a line-start $$ at zero indent', () => {
    const content = 'before\n\n$$\n\\frac{a}{b}\n\n## Swallowed\n\nplain.';
    expect(preprocessLaTeX(content)).toBe('before');
  });

  test('truncates a line-start $$ indented three spaces', () => {
    const content = 'before\n\n   $$\n\\frac{a}{b}\n\n## Swallowed';
    expect(preprocessLaTeX(content)).toBe('before');
  });

  test('does not truncate at four spaces — that is an indented code block', () => {
    const content = 'before\n\n    $$\n\\frac{a}{b}\n\n## Still here\n\nplain.';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('does not truncate after a tab — a tab is four columns', () => {
    const content = 'before\n\n\t$$\n\\frac{a}{b}\n\n## Still here\n\nplain.';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  // --- An inline `$$` opener does not survive a blank line ---
  //
  // remark-math pairs a mid-line `$$` (math TEXT) only inside its paragraph:
  // when the paragraph ends without a closer the `$$` is literal. Only a
  // line-start `$$` (math FLOW) runs on across blank lines to its closing
  // fence — that is the block the truncation exists for. The scan used to
  // toggle on every `$$` regardless, so a price written `$$100` "closed" at
  // the next display block's opener, the block's closer became an unclosed
  // opener, and everything from the block onwards was truncated.

  test('an unpaired mid-line $$ before a blank line does not truncate a later display block', () => {
    const content = 'It costs $$100 per month.\n\n$$\nE = mc^2\n$$\n\nAfter the block.';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('an unpaired mid-line $$ before a blank line does not pair pipes across the blank', () => {
    const content = 'It costs $$100 | per month.\n\n$$\n| a |\n$$\n\n| c | d |';
    const expected = 'It costs $$100 | per month.\n\n$$\n\\vert{} a \\vert{}\n$$\n\n| c | d |';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('a real streaming tail after such a price is still truncated', () => {
    expect(preprocessLaTeX('It costs $$100 per month.\n\n$$\nE =')).toBe('It costs $$100 per month.');
    expect(preprocessLaTeX('text\n\n$$\nE =')).toBe('text');
  });

  test('a mid-line $$ still pairs across a plain line ending inside its paragraph', () => {
    // No blank line between them: inline math may span a soft break.
    expect(preprocessLaTeX('so $$a |\nb$$ done')).toBe('so $$a \\vert{}\nb$$ done');
  });

  test('a line-start $$ block still spans blank lines to its closer', () => {
    const content = '$$\n| a |\n\n| b |\n$$\n\nafter';
    const expected = '$$\n\\vert{} a \\vert{}\n\n\\vert{} b \\vert{}\n$$\n\nafter';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('a mid-line $$ still open at the end of input is unclosed until its paragraph ends', () => {
    // Nothing after it settles the question yet: the pipes after it are
    // escaped (as for any unclosed tail) and nothing is truncated (mid-line).
    expect(preprocessLaTeX('so $$a | b\nc | d')).toBe('so $$a \\vert{} b\nc \\vert{} d');
  });

  // --- Escaped $$ should not trigger unclosed-block truncation (H3) ---

  test('does not truncate on escaped \\$$ currency followed by digits', () => {
    const content = 'Cost is \\$$100 and more content.';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('does not truncate on escaped \\$$ followed by more text', () => {
    const content = 'prefix \\$$ then trailing text';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('double backslash before $$ is treated as unescaped (even-count parity)', () => {
    // `\\$$...` means literal `\`, then a real `$$` delimiter — the parity
    // check still has to see it as a delimiter rather than as escaped.
    //
    // It is NOT truncated, because the delimiter is mid-line and mathFlow
    // cannot open there. What this test now pins is the parity reading alone;
    // the truncation half moved to the line-start cases below.
    const content = 'prefix \\\\$$unclosed block';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('triple backslash before $$ is treated as escaped (odd-count parity)', () => {
    // `\\\$$` = literal `\` + escaped `$$`. The `$$` is NOT a delimiter and
    // the content must not be truncated.
    const content = 'prefix \\\\\\$$100 continues';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  // --- Cross-segment unclosed $$ (H4) ---
  //
  // When a code block sits between an unclosed `$$` and its closer, each
  // preprocessing segment is processed independently. `truncateUnclosedLatexBlock`
  // therefore only sees per-segment state, so an unclosed `$$` *inside* the
  // pre-code segment gets truncated even if a closing `$$` exists after the
  // code fence. This asserts that contract and protects against regressions
  // that would leak partial math across segment boundaries.

  test('per-segment truncation: a mid-line unclosed $$ before a fence survives', () => {
    // Segments are still processed independently — that is what the next test
    // pins. This one no longer truncates, because `$$E = mc` is mid-line and
    // opens no math flow. Verified against remark-math: the document parses as
    // paragraph/code/paragraph with nothing swallowed.
    const content = 'before $$E = mc\n```\ncode\n```\nand $$after$$';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('per-segment truncation: closed $$ inside pre-code segment survives', () => {
    const content = '$$a$$ and more\n```\ncode\n```\nafter';
    const expected = '$$a$$ and more\n```\ncode\n```\nafter';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Multi-backtick inline code spans (CommonMark delimiter runs) ---
  //
  // CommonMark: a code span is opened by a run of N backticks and closed by a
  // run of *exactly* N backticks. The content between must NOT be rewritten —
  // it is literal. Runs of a different length inside are literal backticks,
  // not openers/closers. A run with no matching closer leaves the backticks
  // as prose (not a code span at all).

  test('protects a `` ``...`` `` code span that embeds a literal backtick', () => {
    // Valid CommonMark: open with 2 backticks, content is `$x` then close with
    // 2 backticks. The library must not rewrite the embedded `$x$` to `$$x$$`.
    const content = 'before `` `$x^2$` `` after $y^2$';
    const expected = 'before `` `$x^2$` `` after $$y^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('protects a triple-backtick inline code span mid-line', () => {
    // Two ``` runs on the same line form an inline code span of N=3. The
    // `$y$` between them must not be rewritten to `$$y$$`.
    const content = 'before ``` and $y$ then ``` after $z$';
    const expected = 'before ``` and $y$ then ``` after $$z$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('treats an unmatched mid-line ``` run as literal text', () => {
    // No matching run of exactly 3 backticks anywhere after — the backticks
    // stay literal and the prose is processed normally.
    const content = 'The token ``` should be shown, then $y$';
    const expected = 'The token ``` should be shown, then $$y$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('runs of unequal length do not close multi-backtick code spans', () => {
    // The opening run has length 2; the first run inside is length 3 and must
    // NOT close it. The closing match is the run of exactly 2 at the end.
    const content = 'pre `` a ``` b `` post $x^2$';
    const expected = 'pre `` a ``` b `` post $$x^2$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('inline code spans may span newlines and keep `$` inside literal', () => {
    // CommonMark allows newlines inside inline code spans; `$100` must not be
    // escaped to `\$100` because the code span still protects it.
    const content = 'see ``$100\nnext line`` and $y$';
    const expected = 'see ``$100\nnext line`` and $$y$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // --- Brace-aware \text{...} underscore escaping ---

  test('escapes underscores inside \\text{} with nested {} groups', () => {
    // Regression for the old `[^}]*` regex: the nested `{inner}` caused the
    // body match to stop early, leaving `_x` unescaped.
    const content = '$\\text{outer {inner}_x}$';
    const expected = '$$\\text{outer {inner}\\_x}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('escapes underscores at every nesting depth inside \\text{}', () => {
    const content = '$\\text{a_b {c_d {e_f}}}$';
    const expected = '$$\\text{a\\_b {c\\_d {e\\_f}}}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('respects \\{ and \\} escapes when scanning \\text{} body', () => {
    // `\{` / `\}` inside the body must not shift the brace depth, so the real
    // matching `}` is the final one.
    const content = '$\\text{a\\{b_c\\}_d}$';
    const expected = '$$\\text{a\\{b\\_c\\}\\_d}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('leaves an unclosed \\text{ body untouched (streaming)', () => {
    // No closing brace yet — the preprocessor must not mangle a partial
    // body before a later streaming chunk completes it.
    const content = '$\\text{foo_bar and more';
    expect(preprocessLaTeX(content)).toBe(content);
  });

  test('handles multiple \\text{} occurrences, some with nested braces', () => {
    const content = '$\\text{a_1} + \\text{b {c}_2} = \\text{d_3}$';
    const expected = '$$\\text{a\\_1} + \\text{b {c}\\_2} = \\text{d\\_3}$$';
    expect(preprocessLaTeX(content)).toBe(expected);
  });
});

/** The block shape remark-math gives `markdown` (with `singleDollarTextMath`
 *  off, as the production chain sets it): one line per node, nested by
 *  indent, `math`/`inlineMath` with their value. */
function mathShape(markdown: string): string[] {
  const processor = unified().use(remarkParse).use(remarkMath, { singleDollarTextMath: false });
  const tree = processor.runSync(processor.parse(markdown)) as MdastRoot;
  const lines: string[] = [];
  const walk = (node: { type: string; value?: string; children?: unknown[] }, depth: number): void => {
    const value = node.type === 'math' || node.type === 'inlineMath' ? ` ${JSON.stringify(node.value)}` : '';
    lines.push(`${'  '.repeat(depth)}${node.type}${value}`);
    for (const child of node.children ?? []) walk(child as never, depth + 1);
  };
  for (const child of tree.children) walk(child as never, 0);
  return lines;
}

describe('preprocessLaTeX — formula text on a display opener line', () => {
  // remark-math reads text after a line-start `$$` as metadata. When it
  // reads as part of the formula it moves onto its own body line, as the
  // `\begin{env}` recovery and the bracket form already do.
  test.each(['\n', '\r\n'])('keeps the first line of the formula (%j)', (nl) => {
    const cases: [string[], string][] = [
      [['$$\\frac{a}{b}', '\\cdot c', '$$'], '\\frac{a}{b}\n\\cdot c'],
      [['$$ E = mc^2', '\\quad c', '$$'], ' E = mc^2\n\\quad c'],
      [['$$\\sum_{i=1}^n i', '= \\frac{n(n+1)}{2}', '$$'], '\\sum_{i=1}^n i\n= \\frac{n(n+1)}{2}'],
      [['$$a + b', '= c', '$$'], 'a + b\n= c'],
      [['$$\\frac{a}{b}', '\\cdot c$$'], '\\frac{a}{b}\n\\cdot c'],
      [['$$\\begin{aligned}', 'a&=b', '\\end{aligned}', '$$'], '\\begin{aligned}\na&=b\n\\end{aligned}'],
    ];
    for (const [lines, body] of cases) {
      const shape = mathShape(preprocessLaTeX(lines.join(nl) + nl + nl + 'After'));
      expect(shape, lines.join('|')).toEqual([
        `math ${JSON.stringify(body.replaceAll('\n', nl))}`,
        'paragraph',
        '  text',
      ]);
    }
  });

  test('keeps TeX groups, equations, subscripts and differences distinct from attributes and labels', () => {
    const groups = ['{a}{b}', '{a=b}', '{x=1.5}', '{x=0.25}', '{x=.5}', '{.5}', '{x_1=2}', '{abc=x_i}'];
    const algebra = ['xy=1', 'PV=nRT', 'a-b', 'ab-c', 'x-1', 'a-b-c', 'x_i-y_i', 'x_i-1', 'a_{i-1}', 'x-y=z'];
    for (const tex of [...groups, ...algebra]) {
      expect(preprocessLaTeX('$$' + tex + '\nx^2\n$$'), tex).toBe('$$\n' + tex + '\nx^2\n$$');
    }
  });

  test('keeps it inside a list item', () => {
    const source = '- item\n  $$\\frac{a}{b}\n  \\cdot c\n  $$\n- next';
    expect(preprocessLaTeX(source)).toBe('- item\n  $$\n  \\frac{a}{b}\n  \\cdot c\n  $$\n- next');
  });

  test('preserves metadata, inline pairs, separate lines and code', () => {
    for (const source of [
      '$$ label\nx\n$$',
      '$$ tex\ny\n$$',
      '$$ 公式\nx\n$$',
      '$$x^2$$ and $$y$$',
      '$$\nx\n$$',
      '```\n$$\\frac{a}{b}\nc\n$$\n```',
      '    $$\\frac{a}{b}\n    c\n    $$',
    ]) {
      expect(preprocessLaTeX(source), source).toBe(source);
    }
    expect(mathShape('$$ label\nx\n$$')).toEqual(['math "x"']);
  });
});

describe('preprocessLaTeX — the kind-aware scanner keeps valid multiline math', () => {
  // The scan that decides "unclosed" is kind-aware (flow / inline `$$` /
  // single `$`). These pin that the shapes remark-math accepts across line
  // endings still reach it whole, and that the streaming tail is still cut.

  test('a flow block with a blank line inside survives and is one display block', () => {
    const content = '$$\nA\n\nB\n$$\n\nafter';
    expect(preprocessLaTeX(content)).toBe(content);
    expect(mathShape(preprocessLaTeX(content))).toEqual(['math "A\\n\\nB"', 'paragraph', '  text']);
  });

  test('inline $$ spanning a single newline inside a paragraph survives as inline math', () => {
    const content = 'text $$a\nb$$ text';
    expect(preprocessLaTeX(content)).toBe(content);
    expect(mathShape(preprocessLaTeX(content))).toEqual(['paragraph', '  text', '  inlineMath "a\\nb"', '  text']);
  });

  test('a $$ fenced block with $ inside is neither closed early nor truncated', () => {
    // A bare `$` is content inside a flow block. A `$x$` pair inside it is
    // rewritten to `$$x$$` by convertSingleToDoubleDollar (as it always
    // was) — the point here is that the scan pairs those per line and the
    // block's real closer still closes it, so nothing after it is lost.
    const bare = '$$\na $ b\n$$\n\nafter';
    expect(preprocessLaTeX(bare)).toBe(bare);
    expect(mathShape(preprocessLaTeX(bare))).toEqual(['math "a $ b"', 'paragraph', '  text']);
    const pair = '$$\n$x$ + $y$\n$$\n\nafter';
    expect(preprocessLaTeX(pair)).toBe('$$\n$$x$$ + $$y$$\n$$\n\nafter');
    expect(mathShape(preprocessLaTeX(pair))).toEqual(['math "$$x$$ + $$y$$"', 'paragraph', '  text']);
  });

  test('the streaming tail `text\\n\\n$$\\nE =` is still truncated', () => {
    expect(preprocessLaTeX('text\n\n$$\nE =')).toBe('text');
    expect(mathShape(preprocessLaTeX('text\n\n$$\nE ='))).toEqual(['paragraph', '  text']);
  });
});

describe('preprocessLaTeX — the pipe pass takes its flow blocks from the unclosed scan', () => {
  // Release soak (latex leg, seam family, seed 202719523, sample 4939):
  // per remark-math, line 2 `$$` opens a flow block, the `$$\int…$$` on
  // line 3 is content (a closer is a `$$` alone on its line), line 5 `$$`
  // closes it, `| a | b |` is prose and line 8 `$$` is the unclosed tail.
  // The lazy pair pass paired the opener with the first token of line 3,
  // refused the next pair across the blank line and then took line 5 as
  // an opener, escaping the prose pipes — stateless only, the incremental
  // path having frozen the settled block. Blocks now come from the scan.
  const SOAK_DOC =
    'settled prose with $x^2$ and \\(y\\) inline, nothing open.\n$$\n$$\\int_0^1 x\\,dx$$\n\n$$\n| a | b |\n\n$$\n';
  const SOAK_OUT =
    'settled prose with $$x^2$$ and $$y$$ inline, nothing open.\n$$\n$$\\int_0^1 x\\,dx$$\n\n$$\n| a | b |';

  test("the soak sample renders main's bytes, stateless and on every char-granular frame", () => {
    expect(preprocessLaTeX(SOAK_DOC)).toBe(SOAK_OUT);
    for (const options of [{ freezeThreshold: 0, backoff: false }, { freezeThreshold: 0 }, {}] as const) {
      const incremental = createIncrementalLatexPreprocessor(options);
      for (let i = 1; i <= SOAK_DOC.length; i++) {
        const frame = SOAK_DOC.slice(0, i);
        expect(incremental(frame), `${JSON.stringify(options)} len=${i}`).toBe(preprocessLaTeX(frame));
      }
    }
  });

  // 36 documents x 3 incremental configurations x every prefix length of a
  // 700-byte document: about 80,000 preprocessor calls, 5 s on a fast core
  // and past vitest's default timeout on a shared CI core.
  test(
    'a closed block whose body holds `$$…$$` lines is one block, at 0-3 spaces, after short and long prefixes',
    { timeout: 60_000 },
    () => {
      const prefixes = ['', 'p $x$\n', 'settled prose with $x^2$ and \\(y\\) inline, nothing open.\n'.repeat(12)];
      expect(prefixes[2].length).toBeGreaterThan(512);
      for (const prefix of prefixes) {
        for (const indent of ['', ' ', '  ', '   ']) {
          for (const body of ['$$\\int_0^1 x\\,dx$$', '$$a$$ and $$b$$', '$$a | b$$\n$$c$$']) {
            const doc = `${prefix}${indent}$$\n${body}\n\n$$\n| a | b |\n\n$$\n`;
            const out = preprocessLaTeX(doc);
            // The prose pipes stay literal; the block's own pipe is escaped.
            expect(out.endsWith('$$\n| a | b |'), JSON.stringify(doc)).toBe(true);
            if (body.includes('|')) expect(out).toContain('$$a \\vert{} b$$');
            for (const options of [{ freezeThreshold: 0, backoff: false }, { freezeThreshold: 0 }, {}] as const) {
              const incremental = createIncrementalLatexPreprocessor(options);
              for (let i = 1; i <= doc.length; i++) {
                const frame = doc.slice(0, i);
                expect(incremental(frame), `${JSON.stringify(doc)} ${JSON.stringify(options)} len=${i}`).toBe(
                  preprocessLaTeX(frame)
                );
              }
            }
          }
        }
      }
    }
  );

  test('a block closed on its opener line, and a closer with trailing text, still close', () => {
    expect(preprocessLaTeX('$$|a|$$ then | b')).toBe('$$\\vert{}a\\vert{}$$ then | b');
    expect(preprocessLaTeX('$$\n| a |\nE = mc^2 $$ then | b\n')).toBe(
      '$$\n\\vert{} a \\vert{}\nE = mc^2 $$ then | b\n'
    );
  });
});

describe('preprocessLaTeX — an indented $$ opener is bounded by its container', () => {
  // remark-math scopes a `$$` fence inside a list item to the item: the
  // first line indented less than the item's content ends the item, and
  // the fence with it. The truncation used to cut from the opener to the
  // end of input, which dropped the paragraph after the list from a
  // finished document (`- Item` was all that was left).

  test('a dedented paragraph after a blank line ends the block; nothing is truncated', () => {
    const content = '- Item\n\n  $$\n  x\n\nAfter the list.';
    expect(preprocessLaTeX(content)).toBe(content);
    expect(mathShape(content)).toEqual([
      'list',
      '  listItem',
      '    paragraph',
      '      text',
      '    math "x"',
      'paragraph',
      '  text',
    ]);
  });

  test('a dedented line without a blank line before it ends the block too (remark-math agrees)', () => {
    const content = '- Item\n\n  $$\n  x\nAfter the list.';
    expect(preprocessLaTeX(content)).toBe(content);
    expect(mathShape(content).slice(-2)).toEqual(['paragraph', '  text']);
    const next = '- Item\n\n  $$\n  x\n- Next';
    expect(preprocessLaTeX(next)).toBe(next);
  });

  test('a truly unclosed tail inside the item is still truncated (streaming)', () => {
    expect(preprocessLaTeX('- Item\n\n  $$\n  x')).toBe('- Item');
    // A trailing blank line, or a partial next line of spaces, is no verdict.
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\n')).toBe('- Item');
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\n  ')).toBe('- Item');
  });

  test('a line indented at least as much as the opener stays in the block', () => {
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\n  still\n\n  more')).toBe('- Item');
    // A tab is four columns: never a dedent.
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n\n\tAfter')).toBe('- Item');
  });

  test('the block ended by its container does not pair with a later top-level block', () => {
    const content = '- Item\n\n  $$\n  a | b\n\nAfter | text\n\n$$\n| c |\n$$';
    const expected = '- Item\n\n  $$\n  a \\vert{} b\n\nAfter | text\n\n$$\n\\vert{} c \\vert{}\n$$';
    // The item's block is math up to the item's end (remark-math renders it
    // so), and its pipe is escaped like any other block's; the prose after
    // the list keeps its pipe.
    expect(preprocessLaTeX(content)).toBe(expected);
    expect(mathShape(expected)).toEqual([
      'list',
      '  listItem',
      '    paragraph',
      '      text',
      '    math "a \\\\vert{} b"',
      'paragraph',
      '  text',
      'math "\\\\vert{} c \\\\vert{}"',
    ]);
  });

  test('a column-0 $$ after the item opens a new top-level block, which is truncated', () => {
    // The dedented `$$` ends the item (remark-math: the item's math is `x`)
    // and opens an unclosed top-level flow — the streaming tail, cut as ever.
    expect(preprocessLaTeX('- Item\n\n  $$\n  x\n$$')).toBe('- Item\n\n  $$\n  x');
  });

  test('a blockquote opener is not a flow opener; nothing after it is truncated (pinned)', () => {
    for (const content of ['> $$\nx\n\nAfter', '> $$\n> x\n\nAfter']) {
      expect(preprocessLaTeX(content)).toBe(content);
      expect(mathShape(content).slice(-2)).toEqual(['paragraph', '  text']);
    }
  });

  test('a same-line opener `- $$ x` is mid-line for the scan; nothing is truncated (pinned)', () => {
    expect(preprocessLaTeX('- $$ x')).toBe('- $$ x');
    const content = '- $$ x\n\nAfter';
    expect(preprocessLaTeX(content)).toBe(content);
    expect(mathShape(content)).toEqual(['list', '  listItem', '    math ""', 'paragraph', '  text']);
  });

  test('a top-level opener indented 1-3 spaces with an unindented body and closer keeps the prose after it', () => {
    // remark-math allows up to three spaces of optional indent on a
    // top-level fence. An indent-only container rule ended the block at
    // the column-0 body, read the real closer as a new unclosed opener and
    // truncated `After` (reviewer repro). The container comes from the
    // lines above the opener now, and there is no list item here.
    for (const indent of [' ', '  ', '   ']) {
      const content = `${indent}$$\nx+y\n$$\n\nAfter`;
      expect(preprocessLaTeX(content)).toBe(content);
      expect(mathShape(content)).toEqual(['math "x+y"', 'paragraph', '  text']);
      const noBlank = `${indent}$$\nx+y\n$$\nAfter`;
      expect(preprocessLaTeX(noBlank)).toBe(noBlank);
      const second = `${indent}$$\nx+y\n$$\n\nAfter\n\n$$\nE\n$$\n\nMore`;
      expect(preprocessLaTeX(second)).toBe(second);
      // The streaming tail after such a block is still truncated.
      expect(preprocessLaTeX(`${indent}$$\nx+y\n$$\n\nAfter\n\n$$\nE =`)).toBe(`${indent}$$\nx+y\n$$\n\nAfter`);
    }
    // Four spaces is an indented code block: no math, nothing truncated.
    const code = '    $$\nx+y\n$$\n\nAfter';
    expect(preprocessLaTeX(code)).toBe(code);
    expect(mathShape(code)[0]).toBe('code');
  });

  test('a top-level indented opener with no closer is the streaming tail, as it always was', () => {
    // No list item above it, so nothing bounds the block: remark-math
    // would swallow `After` into the open block, and the truncation hides
    // the block until its closer arrives.
    expect(preprocessLaTeX('  $$\n  x\n\nAfter')).toBe('');
    expect(preprocessLaTeX('  $$\n  x')).toBe('');
    expect(preprocessLaTeX('before\n\n   $$\n\\frac{a}{b}\n\n## Swallowed')).toBe('before');
  });

  test('the container is read from the lines above the opener, not from its indent', () => {
    // Ordered list: content indent 3.
    const ordered = '1. Item\n\n   $$\n   x\n\nAfter';
    expect(preprocessLaTeX(ordered)).toBe(ordered);
    expect(preprocessLaTeX('1. Item\n\n   $$\n   x')).toBe('1. Item');
    // Opener deeper than the item's content: a line at the content indent
    // is still inside the item, so the block is still open there.
    expect(preprocessLaTeX('- Item\n\n   $$\n   x\n\n  After')).toBe('- Item');
    expect(preprocessLaTeX('- Item\n\n   $$\n   x\n\nAfter')).toBe('- Item\n\n   $$\n   x\n\nAfter');
    // The walk passes item continuation lines to reach the marker, and a
    // nested item's marker whose content is deeper than the opener.
    const continuation = '- Item\n  more text\n\n  $$\n  x\n\nAfter';
    expect(preprocessLaTeX(continuation)).toBe(continuation);
    const nested = '- a\n  - b\n\n  $$\n  x\n\nAfter';
    expect(preprocessLaTeX(nested)).toBe(nested);
    // A top-level paragraph's continuation line above the opener is not a
    // list item: the block runs on, and the streaming tail is truncated.
    expect(preprocessLaTeX('para\n  cont\n\n  $$\n  x\n\nAfter')).toBe('para\n  cont');
    // `-x` and `---` are not list markers.
    expect(preprocessLaTeX('-x\n\n  $$\n  x\n\nAfter')).toBe('-x');
    expect(preprocessLaTeX('---\n\n  $$\n  x\n\nAfter')).toBe('---');
    // The reviewer's case, and its blank-line-free form, still hold.
    const reviewer = '- Item\n\n  $$\n  x\n\nAfter the list.';
    expect(preprocessLaTeX(reviewer)).toBe(reviewer);
  });
});

describe('preprocessLaTeX idempotence', () => {
  // Asserts f(f(x)) === f(x): applying the preprocessor to its own output
  // must be a no-op. Any regex change that over-eagerly re-converts a
  // stabilized form (e.g. turning `$$...$$` back into `$...$`, escaping a
  // `\$` twice, or mis-handling `\text{\_}`) will surface here, even if
  // none of the concrete input→expected pairs above happen to cover it.
  test.each([
    // --- basics ---
    'plain text without LaTeX',
    '',
    '   \n\n  ',
    // --- single/double dollar ---
    '$x^2 + y^2 = z^2$',
    '$$E = mc^2$$',
    'Inline $$a+b$$ and display $$c+d$$',
    // --- currency ---
    'Price is $100',
    'Total: $29.50 plus tax',
    '$250k is 25% of $1M',
    // --- escaped currency (already processed form) ---
    'Already escaped \\$50 and \\$100',
    // --- bracket delimiters ---
    '\\[x^2\\] and \\(y^2\\)',
    // --- mhchem ---
    '$\\ce{H2O}$ and $\\pu{123 J}$',
    // --- code protection ---
    '`$lookup` in code',
    '```\n$100\n```\nOutside $x^2$',
    'Mixed $$x$$ and `code with $100` text',
    // --- underscore in \text ---
    '$\\text{node_domain}$',
    '$\\text{node\\_domain}$',
    // --- pipes ---
    '$|x|$',
    '$$\\begin{array}{cc|c} 1 & 0 & a \\end{array}$$',
    '$$|x| + \\begin{array}{c|c} a & b \\end{array}$$',
    // --- HTML tag protection ---
    'Use <span>$</span>100 and $x^2$',
    'text <br/> and $y^2$',
    // --- currency inside LaTeX ---
    '$\\text{Total} = \\$500 + \\$200$',
    '- **Simple Interest**: $A = P + Prt = $1,000 + ($1,000)(0.05)(2) = $1,100$',
    // --- streaming partial (gets truncated) ---
    'writing: $$\\vert{}\\psi\\rangle = \\alpha\\vert{}0\\rangle',
    '$$|a|$$ then $$|b\\rangle',
    // --- CJK mixed ---
    '中文 $x^2$ 混合内容',
    '占用：$8.29 \\text{ B} \\times 4 \\text{ bytes} \\times 2 = \\mathbf{66.3 \\text{ GB}}$',
    // --- Multi-backtick code spans ---
    'before `` `$x^2$` `` after $y^2$',
    'pre ``` a $y$ then ``` post $z$',
    'see ``$100\nnext`` and $y$',
    // --- Brace-aware \text{} ---
    '$\\text{outer {inner}_x}$',
    '$\\text{a_b {c_d {e_f}}}$',
    '$\\text{a\\{b_c\\}_d}$',
    // --- Unmatched mid-line backtick runs stay literal ---
    'The token ``` should be shown, then $y$',
  ])('f(f(x)) === f(x) for: %s', (input) => {
    const once = preprocessLaTeX(input);
    const twice = preprocessLaTeX(once);
    expect(twice).toBe(once);
  });
});

describe('preprocessLaTeX streaming (incremental prefix)', () => {
  // Feeds growing prefixes of a representative streaming message through the
  // preprocessor. Asserts:
  //  - no prefix throws;
  //  - the final output is stable (once the full message is streamed, the
  //    result equals the one-shot result);
  //  - `f(f(prefix)) === f(prefix)` holds at every step (streaming idempotence).
  //
  // This codifies the contract the recent fixes target — the pipeline must
  // stay robust against partial/incomplete input at any token boundary.

  const STREAMING_MESSAGES = [
    // Mix: closed display math, inline math, currency, CJK, and a trailing
    // unclosed $$ that only closes at the very end.
    '## 费用说明\n\n单价为 $50,总计 \\$x^2 + y^2 = z^2\\$。\n\n公式:\n\n$$E = mc^2$$\n\n再看 $\\phi(n) = n$。\n\n未完: $$|\\psi\\rangle = \\alpha|0\\rangle + \\beta|1\\rangle$$',
    // Code block followed by math — tests cross-segment behavior under streaming.
    'Step 1:\n\n```ts\nconst price = $100;\n```\n\nThen $f(x) = x^2$ and \\[y = x^3\\].',
    // LaTeX bracket delimiters + backslash-escaped $$
    'Total: \\$$100 done. Formula \\[a^2 + b^2 = c^2\\] end.',
    // Literal-content HTML container that is opened mid-stream.
    'inline <code>$x^2$</code> then open <code>$y^2$ before closing</code> and $z^2$',
  ];

  test.each(STREAMING_MESSAGES)('streaming prefixes never throw — %#', (message) => {
    for (let i = 0; i <= message.length; i++) {
      const prefix = message.substring(0, i);
      expect(() => preprocessLaTeX(prefix)).not.toThrow();
    }
  });

  test.each(STREAMING_MESSAGES)('final streamed result equals one-shot result — %#', (message) => {
    const oneShot = preprocessLaTeX(message);
    const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let end = 1; end < message.length; end++) stream(message.slice(0, end));
    const streamedFinal = stream(message);
    expect(streamedFinal).toBe(oneShot);
  });

  test.each(STREAMING_MESSAGES)('every streaming prefix is idempotent — %#', (message) => {
    // Step in reasonable increments so the test runs fast but still covers
    // boundary-crossing prefixes (every 4 chars of a typical stream chunk).
    const step = Math.max(1, Math.floor(message.length / 64));
    for (let i = 0; i <= message.length; i += step) {
      const prefix = message.substring(0, i);
      const once = preprocessLaTeX(prefix);
      const twice = preprocessLaTeX(once);
      expect(twice).toBe(once);
    }
  });

  test('streaming $$ block never leaks into the rest of the document before it closes', () => {
    // An unclosed $$ should always be truncated — never swallow subsequent
    // content. Once the closing $$ arrives, the full block is preserved.
    const full = 'before\n\n$$x^2 + y^2 = z^2$$\n\nafter';
    for (let i = 0; i < full.length; i++) {
      const prefix = full.substring(0, i);
      const out = preprocessLaTeX(prefix);
      // Invariant: output never contains a stray unclosed $$ block.
      const unclosed = /\$\$[\S\s]*?$/m.test(out) && (out.match(/\$\$/g)?.length ?? 0) % 2 !== 0;
      expect(unclosed).toBe(false);
    }
    // When the full message has streamed, the closed block is preserved.
    expect(preprocessLaTeX(full)).toBe(full);
  });
});

describe('splitByProtectedRegions', () => {
  test('returns single text segment for plain text', () => {
    expect(splitByProtectedRegions('hello world')).toEqual([{ kind: 'text', text: 'hello world' }]);
  });

  test('returns empty array for empty string', () => {
    expect(splitByProtectedRegions('')).toEqual([]);
  });

  test('identifies inline code as protected', () => {
    expect(splitByProtectedRegions('before `code` after')).toEqual([
      { kind: 'text', text: 'before ' },
      { kind: 'code', text: '`code`' },
      { kind: 'text', text: ' after' },
    ]);
  });

  test('identifies backtick fenced code block as protected', () => {
    expect(splitByProtectedRegions('before\n```\ncode\n```\nafter')).toEqual([
      { kind: 'text', text: 'before\n' },
      { kind: 'code', text: '```\ncode\n```' },
      { kind: 'text', text: '\nafter' },
    ]);
  });

  test('identifies tilde fenced code block as protected', () => {
    expect(splitByProtectedRegions('before\n~~~\ncode\n~~~\nafter')).toEqual([
      { kind: 'text', text: 'before\n' },
      { kind: 'code', text: '~~~\ncode\n~~~' },
      { kind: 'text', text: '\nafter' },
    ]);
  });

  test('identifies known HTML tags as protected', () => {
    expect(splitByProtectedRegions('text <span>$</span> more')).toEqual([
      { kind: 'text', text: 'text ' },
      { kind: 'tag', text: '<span>' },
      { kind: 'text', text: '$' },
      { kind: 'tag', text: '</span>' },
      { kind: 'text', text: ' more' },
    ]);
  });

  test('identifies HTML tag at position 0 (sticky regex regression)', () => {
    // Regression test for the sticky-regex approach: ensures we correctly
    // matched at position 0 (the `^` anchor was removed when switching to `/y`).
    expect(splitByProtectedRegions('<span>x</span>')).toEqual([
      { kind: 'tag', text: '<span>' },
      { kind: 'text', text: 'x' },
      { kind: 'tag', text: '</span>' },
    ]);
  });

  test('does not treat mid-line ``` as a fence opener (CommonMark)', () => {
    // `before \`\`\`` is mid-line; it is not a fence opener. It is only an
    // inline-code-span opener of N=3, but without a matching closing run of
    // exactly 3 backticks the whole sequence stays literal.
    expect(splitByProtectedRegions('before ```\ncode $100')).toEqual([{ kind: 'text', text: 'before ```\ncode $100' }]);
  });

  test('does not treat mid-line ~~~ as a fence opener (CommonMark)', () => {
    // `~` is never an inline-code-span delimiter; mid-line `~~~` is plain text.
    expect(splitByProtectedRegions('before ~~~\ncode $100')).toEqual([{ kind: 'text', text: 'before ~~~\ncode $100' }]);
  });

  test('does not treat unclosed inline backtick as protected', () => {
    expect(splitByProtectedRegions('text ` unclosed $x^2$')).toEqual([{ kind: 'text', text: 'text ` unclosed $x^2$' }]);
  });

  test('inline code span of length N swallows intervening ``` runs', () => {
    // The single backtick at pos 5 opens an inline code span of length 1. The
    // two mid-line ``` runs are of length 3 and therefore cannot close it;
    // the span keeps scanning until the matching single backtick before ` done`.
    expect(splitByProtectedRegions('text `start ```\ncode\n``` end` done')).toEqual([
      { kind: 'text', text: 'text ' },
      { kind: 'code', text: '`start ```\ncode\n``` end`' },
      { kind: 'text', text: ' done' },
    ]);
  });

  test('requires matching fence length to close (shorter fence stays open)', () => {
    expect(splitByProtectedRegions('````\ncode\n```\nmore')).toEqual([{ kind: 'code', text: '````\ncode\n```\nmore' }]);
  });

  test('allows longer fence to close shorter opening', () => {
    expect(splitByProtectedRegions('```\ncode\n````\nafter')).toEqual([
      { kind: 'code', text: '```\ncode\n````' },
      { kind: 'text', text: '\nafter' },
    ]);
  });

  test('does not treat non-HTML angle brackets as protected', () => {
    expect(splitByProtectedRegions('a < b and <Custom> tag')).toEqual([
      { kind: 'text', text: 'a < b and <Custom> tag' },
    ]);
  });

  test('handles multiple adjacent inline code blocks', () => {
    expect(splitByProtectedRegions('`a` `b` text')).toEqual([
      { kind: 'code', text: '`a`' },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: '`b`' },
      { kind: 'text', text: ' text' },
    ]);
  });

  test('handles self-closing HTML tags', () => {
    expect(splitByProtectedRegions('text <br/> more')).toEqual([
      { kind: 'text', text: 'text ' },
      { kind: 'tag', text: '<br/>' },
      { kind: 'text', text: ' more' },
    ]);
  });

  test('handles code block with language specifier', () => {
    expect(splitByProtectedRegions('```python\nprint()\n```')).toEqual([
      { kind: 'code', text: '```python\nprint()\n```' },
    ]);
  });

  test('does not cross fence marker types (backtick open, tilde close)', () => {
    expect(splitByProtectedRegions('```\ncode\n~~~\nmore')).toEqual([{ kind: 'code', text: '```\ncode\n~~~\nmore' }]);
  });

  test('handles HTML tags with attributes', () => {
    expect(splitByProtectedRegions('text <span class="x">$</span> end')).toEqual([
      { kind: 'text', text: 'text ' },
      { kind: 'tag', text: '<span class="x">' },
      { kind: 'text', text: '$' },
      { kind: 'tag', text: '</span>' },
      { kind: 'text', text: ' end' },
    ]);
  });

  test('protects entire <code>...</code> including inner text', () => {
    expect(splitByProtectedRegions('pre <code>$x^2$</code> post')).toEqual([
      { kind: 'text', text: 'pre ' },
      { kind: 'literal', text: '<code>$x^2$</code>' },
      { kind: 'text', text: ' post' },
    ]);
  });

  test('protects entire <pre>...</pre> including inner text', () => {
    expect(splitByProtectedRegions('<pre>$100</pre> x')).toEqual([
      { kind: 'literal', text: '<pre>$100</pre>' },
      { kind: 'text', text: ' x' },
    ]);
  });

  test('protects entire <math>...</math> including inner text', () => {
    expect(splitByProtectedRegions('<math>$a$</math>')).toEqual([{ kind: 'literal', text: '<math>$a$</math>' }]);
  });

  test('protects <code> with attributes', () => {
    expect(splitByProtectedRegions('<code class="x">$y$</code>')).toEqual([
      { kind: 'literal', text: '<code class="x">$y$</code>' },
    ]);
  });

  test('case-insensitive match for <CODE>...</CODE>', () => {
    expect(splitByProtectedRegions('<CODE>$x$</CODE>')).toEqual([{ kind: 'literal', text: '<CODE>$x$</CODE>' }]);
  });

  test('unclosed <code> protects everything to end of input (streaming)', () => {
    // When the closer hasn't streamed in yet, protect the tail to avoid
    // mutating `$x$` before the `</code>` arrives in a later chunk.
    expect(splitByProtectedRegions('<code>$x$ tail')).toEqual([{ kind: 'literal', text: '<code>$x$ tail' }]);
  });

  test('self-closing <math/> is not treated as paired container', () => {
    expect(splitByProtectedRegions('<math/>$a$')).toEqual([
      { kind: 'tag', text: '<math/>' },
      { kind: 'text', text: '$a$' },
    ]);
  });

  // --- CommonMark delimiter-run correctness ---

  test('protects `` ``...`` `` multi-backtick code span containing literal backticks', () => {
    expect(splitByProtectedRegions('before `` `x` `` after')).toEqual([
      { kind: 'text', text: 'before ' },
      { kind: 'code', text: '`` `x` ``' },
      { kind: 'text', text: ' after' },
    ]);
  });

  test('protects an inline code span of length 3 delimited by mid-line ``` runs', () => {
    expect(splitByProtectedRegions('pre ``` a $x$ b ``` post')).toEqual([
      { kind: 'text', text: 'pre ' },
      { kind: 'code', text: '``` a $x$ b ```' },
      { kind: 'text', text: ' post' },
    ]);
  });

  test('skips backtick runs of the wrong length when matching a code-span closer', () => {
    // Opening run of 2; the mid run of 3 is NOT a valid closer, so the span
    // continues until the matching run of exactly 2.
    expect(splitByProtectedRegions('pre `` x ``` y `` post')).toEqual([
      { kind: 'text', text: 'pre ' },
      { kind: 'code', text: '`` x ``` y ``' },
      { kind: 'text', text: ' post' },
    ]);
  });

  test('treats an unmatched mid-line ``` run as literal (no code-span close)', () => {
    expect(splitByProtectedRegions('a ``` b then $x$')).toEqual([{ kind: 'text', text: 'a ``` b then $x$' }]);
  });

  test('requires fence closer to be at line start (≤3 space indent)', () => {
    // Opening fence is at line start. A run of 3 backticks mid-line inside the
    // block (`foo \`\`\` bar`) must NOT close the fence — only the run on its
    // own line does.
    expect(splitByProtectedRegions('```\nfoo ``` bar\n```\nafter')).toEqual([
      { kind: 'code', text: '```\nfoo ``` bar\n```' },
      { kind: 'text', text: '\nafter' },
    ]);
  });

  test('allows any indentation before a fence opener/closer (container-relative rule not modelled)', () => {
    expect(splitByProtectedRegions('text\n   ```\ncode\n   ```\nafter')).toEqual([
      { kind: 'text', text: 'text\n   ' },
      { kind: 'code', text: '```\ncode\n   ```' },
      { kind: 'text', text: '\nafter' },
    ]);
    // v2.4.2 review P1-3: a fence two list levels deep sits at column 4.
    const nested = '- a\n  - b\n    ~~~\n    price = $100 total\n    ~~~\n\n$x$';
    expect(preprocessLaTeX(nested)).toBe('- a\n  - b\n    ~~~\n    price = $100 total\n    ~~~\n\n$$x$$');
    const nestedTicks = '- a\n  - b\n    ```\n    price = $100 total\n    ```\n\n$x$';
    expect(preprocessLaTeX(nestedTicks)).toBe('- a\n  - b\n    ```\n    price = $100 total\n    ```\n\n$$x$$');
    // A tab-indented fence too.
    expect(preprocessLaTeX('\t~~~\n\t$100\n\t~~~\n$x$')).toBe('\t~~~\n\t$100\n\t~~~\n$$x$$');
  });

  test('a closer indented more than 3 columns past its opener is content, not a closer', () => {
    // A markdown tutorial: an outer column-0 fence showing a nested-list
    // fence at column 4. The inner ``` lines are CONTENT of the outer block.
    const doc = '```markdown\n- item\n    ```js\n    x\n    ```\nprice = $100 and $200 here\n```\n\nafter $x$ math\n';
    expect(preprocessLaTeX(doc)).toBe(
      '```markdown\n- item\n    ```js\n    x\n    ```\nprice = $100 and $200 here\n```\n\nafter $$x$$ math\n'
    );
    // …while a closer up to 3 columns deeper than its opener still closes.
    expect(preprocessLaTeX('```\n$100\n   ```\n$x$')).toBe('```\n$100\n   ```\n$$x$$');
  });

  test.each([
    '    export PATH="$HOME/bin:$PATH"',
    ' \t$\\ce{CO2}$\n     $x$\n\n',
    '1.     $x$',
    '- a\n  - b\n\n    -     $x$',
    '\tconst cost = "$5 and $8"',
    '  \techo "$var$"',
    'para\n\n    $x$ and $100\n\nafter',
    '    echo "$x$"\n\n    echo "\\(y\\)"',
    'intro\r\n\r\n    $x$\r\n\r\noutro',
    '>     $x$',
    '- item\n\n      $x$',
    '-     $x$',
  ])('preserves indented code verbatim in both paths: %j', (source) => {
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    expect(preprocessLaTeX(source)).toBe(source);
    for (let end = 1; end <= source.length; end++) {
      const prefix = source.slice(0, end);
      expect(incremental(prefix)).toBe(preprocessLaTeX(prefix));
    }
    expect(incremental(source)).toBe(source);
  });

  test.each([
    ['    $x$\n\n$y$', '    $x$\n\n$$y$$'],
    ['paragraph\n    $x$', 'paragraph\n    $$x$$'],
    ['- item\n\n    $x$', '- item\n\n    $$x$$'],
    ['- a\n  - b\n\n    $x$', '- a\n  - b\n\n    $$x$$'],
    ['- a\n\n      $x$\n\n    $y$', '- a\n\n      $x$\n\n    $$y$$'],
    ['    ```\n    $x$\n\n$y$', '    ```\n    $x$\n\n$$y$$'],
  ])('distinguishes indented code from math in prose and containers: %j', (source, expected) => {
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let end = 1; end <= source.length; end++) {
      const prefix = source.slice(0, end);
      expect(incremental(prefix)).toBe(preprocessLaTeX(prefix));
    }
    expect(preprocessLaTeX(source)).toBe(expected);
    expect(incremental(source)).toBe(expected);
  });
});

describe('preprocessLaTeX — currency after a number or a currency code', () => {
  // Only `$`-before-number was currency. A `$` after a number (`5$`), after
  // a currency code (`US$`, `A$`) or after a number and a space (`5 $ now`)
  // was left bare, and the single-dollar pass then paired two of them:
  // `costs 5$ and 10$` became `costs 5$$ and 10$$`, an inlineMath " and 10".

  test.each([
    ['costs 5$ and 10$', 'costs 5\\$ and 10\\$'],
    ['Prices in US$ and CA$ differ', 'Prices in US\\$ and CA\\$ differ'],
    ['A$ 5 and A$ 10', 'A\\$ 5 and A\\$ 10'],
    ['Pay 5 $ now and 10 $ later', 'Pay 5 \\$ now and 10 \\$ later'],
    ['1,000.50$ total', '1,000.50\\$ total'],
    ['HK$ 100, NZ$ 20 and S$ 3', 'HK\\$ 100, NZ\\$ 20 and S\\$ 3'],
    ['(5$) and 5$.', '(5\\$) and 5\\$.'],
    ['US$5 and 5$6', 'US\\$5 and 5\\$6'],
    ['$x$ costs 5$', '$$x$$ costs 5\\$'],
    ['Let $n = 5$ and pay 5$ or US$ 6', 'Let $$n = 5$$ and pay 5\\$ or US\\$ 6'],
    ['| 5$ | US$ 10 |\n|---|---|', '| 5\\$ | US\\$ 10 |\n|---|---|'],
  ])('escapes the trailing form in %j', (content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test.each([
    ['$x$', '$$x$$'],
    ['$5$', '$$5$$'],
    ['$a$ and $b$', '$$a$$ and $$b$$'],
    ['$x = 5$', '$$x = 5$$'],
    ['$2 + 2 = 4$ and $A$', '$$2 + 2 = 4$$ and $$A$$'],
    ['$8.29 \\text{ B} \\times 4$', '$$8.29 \\text{ B} \\times 4$$'],
    ['$US$ and $x^A$', '$$US$$ and $$x^A$$'],
    ['$$x = 5$$', '$$x = 5$$'],
    ['$$\nx = 5\n$$', '$$\nx = 5\n$$'],
    ['\\$5 and 5\\$', '\\$5 and 5\\$'],
    ['xUS$ today', 'xUS$ today'],
    ['5$x', '5$x'],
    ['price $5 to $10', 'price \\$5 to \\$10'],
  ])('keeps math and the leading rule as they were in %j', (content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('the incremental entry point agrees on the trailing forms', () => {
    const doc =
      'costs 5$ and 10$\n\nPrices in US$ and CA$ differ\n\nA$ 5 and $x = 5$ and 5 $ now\n\n| 5$ | b |\n|---|---|\n';
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let i = 1; i <= doc.length; i++) {
      const prefix = doc.slice(0, i);
      expect(incremental(prefix)).toBe(preprocessLaTeX(prefix));
    }
  });

  /** What the production chain makes of `markdown` after preprocessing:
   *  every `inlineMath` / `math` value in the parse-stage mdast, and the
   *  text of the transformed hast. */
  function pipeline(markdown: string) {
    const parsed = parseStage({
      children: preprocessLaTeX(markdown),
      remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'p-', { provenance: 'test' }),
      remarkRehypeOptions: buildCoreRemarkRehypeOptions(defaultEnginePlugins.includes(definitionList)),
    });
    const math: string[] = [];
    visit(parsed.mdast, (node) => {
      if (node.type === 'inlineMath' || node.type === 'math') math.push((node as { value: string }).value);
    });
    const textOf = (node: { type: string; value?: string; children?: unknown[] }): string => {
      if (node.type === 'text') return node.value ?? '';
      return (node.children ?? []).map((child) => textOf(child as never)).join('');
    };
    const tree = transformStage(parsed);
    const urls: string[] = [];
    visit(tree, 'element', (node) => {
      if (node.tagName === 'a' && typeof node.properties.href === 'string') urls.push(node.properties.href);
    });
    return { math, text: textOf(tree as never), urls };
  }

  test.each([
    ['\\verb|x|', 'x'],
    ['\\verb*|a b|', 'a␣b'],
    ['\\verb!a|b!', 'a|b'],
    ['\\verb|a!b|', 'a!b'],
  ])('GFM preserves both math cells around %s', (verb, value) => {
    const row = pipeline('| first | second |\n| --- | --- |\n| $' + verb + '$ | $|y|$ |');
    expect(row.math).toHaveLength(2);
    expect(row.math[1]).toBe('\\vert{}y\\vert{}');
    expect(row.text).toContain(value);
  });

  test.each([
    ['r=50% $$', 'r=50\\%'],
    ['r=50\\% $$', 'r=50\\%'],
    ['r=50% \\times y $$', 'r=50\\% \\times y'],
    ['x % energy $$', 'x % energy '],
    ['x=1\n    $$', 'x=1'],
    ['x=1$$', 'x=1'],
  ])('the rendered message retains prose and the next display after %s', (formula, value) => {
    const result = pipeline('$$\n' + formula + '\nResult\n\n$$\ny=2\n$$\n\nOutside\n\n## End');
    expect(result.math).toEqual([value, 'y=2']);
    expect(result.text).toMatch(/Result[\s\S]*Outside\s*End/);
  });

  test.each([
    ['r=50% $$', 'r=50\\%'],
    ['y=2\n    $$', 'y=2'],
    ['y=2 $$', 'y=2'],
  ])('successive recoverable displays retain both bodies when the second ends with %s', (body, expected) => {
    const result = pipeline('$$\nx=1% $$\n\nResult\n\n$$\n' + body + '\n\nOutside\n\n## End');
    expect(result.math).toEqual(['x=1\\%', expected]);
    expect(result.text).toMatch(/Result[\s\S]*Outside\s*End/);
  });

  test.each(['\\[x = 1\n+ 2\\]', '\\[x = 1\n+ 2\n\\]'])(
    'a multiline bracket display keeps the first line of %s',
    (display) => {
      const result = pipeline(display + '\n\nafter');
      expect(result.math).toEqual(['x = 1\n+ 2']);
      expect(result.text).toContain('after');
    }
  );

  test.each([
    ['$$\na\n$$.', 'a', '.'],
    ['$$\na $$。', 'a', '。'],
    ['\\[\na\n\\],', 'a', ','],
    ['\\[x\n+ y\\]！', 'x\n+ y', '！'],
    ['$$\\begin{aligned}\na&=b\n\\end{aligned}$$', '\\begin{aligned}\na&=b\n\\end{aligned}', ''],
  ])('keeps the paragraph outside the display after %s', (source, expected, punctuation) => {
    const result = pipeline(source + '\n\nAfter\n\n[link](/$a/$b)\n\n    echo $HOME\n\n$$\nb\n$$');
    expect(result.math).toEqual([expected, 'b']);
    expect(result.text.replaceAll('\n', '')).toContain(punctuation + 'After');
    expect(result.text).toContain('echo $HOME');
    expect(result.urls).toEqual(['/$a/$b']);
  });

  test('a display following a complete HTML block keeps the next quote out of the formula', () => {
    const result = pipeline('<div>X</div>\n$$\na\n\n    b\n$$\n> Quote\n\nEnd');
    expect(result.math).toEqual(['a\n\n    b']);
    expect(result.text).toMatch(/Quote\s*End/);
  });

  test('a repaired display followed by an indented formula retains the rest of the document', () => {
    const result = pipeline('$$\na = b $$\n\n$$\n    c = d\n$$\n\n## Conclusion\n\nEnd');
    expect(result.math).toEqual(['a = b', '    c = d']);
    expect(result.text).toMatch(/Conclusion\s*End/);
  });

  test('GFM splits cells only after verbatim math in a nested scope is protected', () => {
    const row = pipeline('| A | B |\n| --- | --- |\n| <b>$\\verb|x|$</b> | TailCell |');
    expect(row.math).toEqual(['\\verb!x!']);
    expect(row.text).toContain('TailCell');
  });

  test('single-column GFM tables preserve the entire verbatim atom including empty text', () => {
    const header = '| A |\n| --- |\n';
    expect(pipeline(header + '$\\verb|x|$').math).toEqual(['\\verb!x!']);
    expect(pipeline(header + '| $\\verb||$ |').math).toEqual(['\\verb!!']);
    expect(pipeline(header + '| $\\verb|ab!cd|_2$ |').math[0]).toMatch(/^\\verb(.)ab!cd\1_2$/);
    const bar = pipeline(header + '$\\verb!x|y!_2$');
    expect(bar.math[0]).toMatch(/^\{.*\}_2$/);
    expect(bar.text).toContain('x|y');
  });

  test('through the real pipeline the currency examples produce no math nodes', () => {
    expect(pipeline('costs 5$ and 10$')).toEqual({ math: [], urls: [], text: 'costs 5$ and 10$' });
    expect(pipeline('Prices in US$ and CA$ differ')).toEqual({
      math: [],
      urls: [],
      text: 'Prices in US$ and CA$ differ',
    });
    expect(pipeline('A$ 5 and A$ 10')).toEqual({ math: [], urls: [], text: 'A$ 5 and A$ 10' });
    expect(pipeline('Pay 5 $ now and 10 $ later')).toEqual({ math: [], urls: [], text: 'Pay 5 $ now and 10 $ later' });
    // …and math around them still does.
    expect(pipeline('$x = 5$ costs 5$ and $A$').math).toEqual(['x = 5', 'A']);
    expect(pipeline('$$E = mc^2$$ and US$ 3').math).toEqual(['E = mc^2']);
  });
});

describe('preprocessLaTeX — currency after a number and a no-break space', () => {
  // French writes `10,50 $` with U+00A0 or U+202F before the sign. Neither
  // was read by the trailing rule, so two such signs, or one and the opener
  // of a formula, paired around the prose between them.
  const spaces = [
    ['U+00A0', '\u00a0'],
    ['U+202F', '\u202f'],
  ] as const;
  const cases = spaces.flatMap(([name, s]) =>
    (
      [
        ['Le prix est de 10,50~$ et le taux est $r=0{,}05$.', 'Le prix est de 10,50~\\$ et le taux est $$r=0{,}05$$.'],
        ['4~$ für \\(2x\\)', '4~\\$ für $$2x$$'],
        ['4~$ pour \\[2x\\] puis 3~$ et \\(4x\\)', '4~\\$ pour $$2x$$ puis 3~\\$ et $$4x$$'],
        ['4~$ pour \\(2x\\) puis $a=4$.', '4~\\$ pour $$2x$$ puis $$a=4$$.'],
        ['10,50~$ plus 2~$ de frais de port.', '10,50~\\$ plus 2~\\$ de frais de port.'],
        ['Le prix est de 10,50~$. Le taux est $r$.', 'Le prix est de 10,50~\\$. Le taux est $$r$$.'],
        ['10,50~$, puis $r$.', '10,50~\\$, puis $$r$$.'],
        ['(10,50~$) et $r$', '(10,50~\\$) et $$r$$'],
        ['10,50~$ à l’unité et $r$.', '10,50~\\$ à l’unité et $$r$$.'],
        ['10,50~$ a\u0300 l’unité et $r$.', '10,50~\\$ a\u0300 l’unité et $$r$$.'],
        ['10,50~$ également, soit $r$.', '10,50~\\$ également, soit $$r$$.'],
        ['10,50~$ y la tasa es $r$.', '10,50~\\$ y la tasa es $$r$$.'],
        ['10,50~$ et le taux est [ici](/doc) : $r$.', '10,50~\\$ et le taux est [ici](/doc) : $$r$$.'],
        ['10,50~$ (voir [ici](/doc?a=1_b)) et $x_i$.', '10,50~\\$ (voir [ici](/doc?a=1_b)) et $$x_i$$.'],
        ['1~000,50~$ et $r$.', '1~000,50~\\$ et $$r$$.'],
        ['Total 10~$', 'Total 10~\\$'],
        ['Total 10~$\net $r$', 'Total 10~\\$\net $$r$$'],
        ['5~$ ou $8.29 \\times 4$ en tout', '5~\\$ ou $$8.29 \\times 4$$ en tout'],
        ['5~$ et 3 \\$ de plus, soit $x_i$', '5~\\$ et 3 \\$ de plus, soit $$x_i$$'],
        // An operator set off from what follows it starts no formula.
        ['5~$ + 2~$ de port', '5~\\$ + 2~\\$ de port'],
        // A space, and a word that starts with a letter outside ASCII.
        ['10,50 $ été comme hiver et $r$.', '10,50 \\$ été comme hiver et $$r$$.'],
        ['10,50 $ à l’unité et $r$.', '10,50 \\$ à l’unité et $$r$$.'],
        ['价格 10 $ 以及 $r$。', '价格 10 \\$ 以及 $$r$$。'],
      ] as const
    ).map(([content, expected]) => [name, content.replaceAll('~', s), expected.replaceAll('~', s)] as const)
  );
  test.each(cases)('%s: escapes the sign in %j', (_, content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // A dollar after a number and such a space is still a delimiter wherever
  // the text it opens may be a formula, or where it closes one.
  const kept = spaces.flatMap(([name, s]) =>
    (
      [
        ['Exercice 2~$ xy $ puis \\[2x', 'Exercice 2~$$ xy $$ puis \\[2x'],
        ['Exercice 2~$ xy $ puis \\(2x\\)', 'Exercice 2~$$ xy $$ puis $$2x$$'],
        ['Exercice 2~$ xy \\times z $ puis \\(2x\\)', 'Exercice 2~$$ xy \\times z $$ puis $$2x$$'],
        ['Exercice 2~$ x_i=5 $ et $a=4$.', 'Exercice 2~$$ x_i=5 $$ et $$a=4$$.'],
        ['La mesure 10,50~$ x_i=5 $ et $a=4$.', 'La mesure 10,50~$$ x_i=5 $$ et $$a=4$$.'],
        ['Exercice 2~$x_i=5$ et $a=4$.', 'Exercice 2~$$x_i=5$$ et $$a=4$$.'],
        ['On a $x = 2~$ et $a=4$.', 'On a $$x = 2~$$ et $$a=4$$.'],
        ['Exercice 2~$ x $ et $ y $.', 'Exercice 2~$$ x $$ et $$ y $$.'],
        ['Exercice 2~$ \\alpha $ et $b$.', 'Exercice 2~$$ \\alpha $$ et $$b$$.'],
        ['Exercice 2~$ a + b $ et $c$.', 'Exercice 2~$$ a + b $$ et $$c$$.'],
        ['Exercice 2~$ ab = c $ et $d$.', 'Exercice 2~$$ ab = c $$ et $$d$$.'],
        ['Exercice 2~$\\alpha$ et 3~$$x$$', 'Exercice 2~$$\\alpha$$ et 3~$$x$$'],
        // A Greek letter is a variable, and a point before a digit a decimal.
        ['Exercice 2~$ α $ et $b$.', 'Exercice 2~$$ α $$ et $$b$$.'],
        ['Exercice 2 $ α $ et $b$.', 'Exercice 2 $$ α $$ et $$b$$.'],
        ['Facteur 2~$.5$ et $b$.', 'Facteur 2~$$.5$$ et $$b$$.'],
        ['Facteur 2~$,5$ et $b$.', 'Facteur 2~$$,5$$ et $$b$$.'],
        ['Exercice 2 $ é = 3 $ et $b$.', 'Exercice 2 $$ é = 3 $$ et $$b$$.'],
        // No evidence either way: as before.
        ['5~$ a b et $y_i$', '5~$$ a b et $$y_i$'],
      ] as const
    ).map(([content, expected]) => [name, content.replaceAll('~', s), expected.replaceAll('~', s)] as const)
  );
  test.each(kept)('%s: keeps the delimiters of %j', (_, content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test.each([
    ['Exercice 2 $ x_i=5 $ et $a=4$.', 'Exercice 2 $$ x_i=5 $$ et $$a=4$$.'],
    ['Soit 2 $ x + 1 $ et $a=4$.', 'Soit 2 $$ x + 1 $$ et $$a=4$$.'],
    ['Exercice 2 $ x_i=5 ', 'Exercice 2 \\$ x_i=5 '],
    ['5 $ a b et $y_i$', '5 \\$ a b et $$y_i$$'],
    ['5 $ US = 8 $ CA', '5 \\$ US = 8 \\$ CA'],
    ['5 $ US = $8 CA', '5 \\$ US = \\$8 CA'],
  ])('requires a clear formula to override a plain-space price in %j', (content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // The space, the euro and the escaped sign read as they did.
  test.each([
    ['Le prix est de 10,50 $ et le taux est $r=0{,}05$.', 'Le prix est de 10,50 \\$ et le taux est $$r=0{,}05$$.'],
    [
      'Le prix est de 10,50\u00a0€ et le taux est $r=0{,}05$.',
      'Le prix est de 10,50\u00a0€ et le taux est $$r=0{,}05$$.',
    ],
    [
      'Le prix est de 10,50\u00a0\\$ et le taux est $r=0{,}05$.',
      'Le prix est de 10,50\u00a0\\$ et le taux est $$r=0{,}05$$.',
    ],
    ['x\u00a0$ et $y$', 'x\u00a0$$ et $$y$'],
  ])('leaves %j as it was', (content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // Written by hand: ¤ is a dollar that is currency, «tex» a formula between
  // two dollars, ~ the space before a trailing sign. The source has a `$` for
  // each; the expected text has `\$` for ¤ and `$$tex$$` for «tex».
  const written = (dsl: string, s: string) => {
    const text = dsl.replaceAll('~', s);
    return [
      text.replaceAll('¤', '$').replace(/«([^»]*)»/g, '$$$1$$'),
      text.replaceAll('¤', '\\$').replace(/«([^»]*)»/g, '$$$$$1$$$$'),
    ] as const;
  };
  const three = [...spaces, ['U+0020', ' ']] as const;
  const rows = (list: readonly (readonly [string, string])[], dsls: readonly string[]) =>
    list.flatMap(([name, s]) => dsls.map((dsl) => [name, ...written(dsl, s)] as const));

  // A pair set off by spaces after a number is a formula when its second
  // dollar closes: a space, punctuation or the end of the line follows it.
  // One word, an operator between operands or TeX: none of it is an amount
  // and the prose after it.
  const tail = ' puis [vérifiez](/doc) «a=4».';
  const loose = rows(spaces, [
    ...[
      'xy - z',
      'AB / CD',
      'xy + z',
      'xy − z',
      'xy × z',
      'xy ÷ z',
      'AB · CD',
      'xy: z',
      'AB = CD',
      'sin(x)',
      'AB',
      'xy',
    ].map((tex) => 'Exercice 2~« ' + tex + ' »' + tail),
    ...[
      'dx',
      'AB - CD',
      '(x + 3) / y',
      'xy(z - 1)',
      'P(A)',
      'xy - 1',
      'AB/CD',
      'AB-CD',
      'x y',
      '-x',
      'f(x) dx',
      '2x',
      'dx dy',
    ].map((tex) => 'Exercice 2~« ' + tex + ' »' + tail),
    ...[
      'Ejercicio 2',
      'Aufgabe 2',
      'Exercitium 2',
      'Exercise 2',
      '练习 2',
      '練習 2',
      '演習 2',
      '연습 2',
      'Capitulum secu\u0304ndum 2',
    ].map((heading) => heading + '~« xy - z »' + tail),
    'Soit 2~« xy » et «a=4».',
    'On note 2~« ab ».',
    'Exercice 2~« xy - z »',
    'Exercice 2~« xy - z ».',
    'Exercice 2~« xy » et « ab ».',
    'Exercice 2~« xy » et « x ».',
    'Exercice 2~« xy » + « ab » = « c ».',
    'Exercice 2~« AB » 3 fois.',
    'Exercice 2~« AB » 3',
    '- Exercice 2~« xy - z »\n- Exercice 3~« AB »\n',
    // Each pair is read on its own: a formula, then an amount, and the reverse.
    'Exercice 2~« xy - z » coûte 3~¤.',
    'Le prix est de 10~¤ pour le calcul « x + y ».',
  ]);
  test.each(loose)('%s: a pair set off by spaces is a formula in %j', (_, content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  // The same amounts with a plain space before the sign.
  const amounts = rows(three, [
    'Le prix est de 10,50~¤. Le taux est «r».',
    'Prix : 10~¤, 20~¤ ou 30~¤.',
    'Prix unitaire : 8,29~¤ ; pour «n = 4», le total est de 33,16~¤.',
    'Le prix est de 10,50~¤ : «x_i=5».',
    'Le prix est de 10~¤ ! Le taux est «r».',
    'Le prix est de 10,50~¤ — soit «r».',
    'Le forfait est de 10~¤ / mois et «r».',
    'Le prix est de 10~¤ + 2~¤ de livraison. Le total est «C=12».',
    'Le prix est de 10~¤ (TTC) et «r».',
    // Marks of emphasis around the amount or after it.
    'Le prix est de **10,50~¤**, et le taux est «r».',
    'Le prix est de 10,50~¤, *hors taxes*, et le taux est «r».',
    'Le prix est de 10,50~¤ **TTC** et «r».',
    'Le prix est de 10,50~¤ *fixe* et «r».',
    'Le prix est de 10~¤ hors **taxes**. Le taux est [ici](/doc) : «r».',
    // An elision, a compound, a word before a number or a clause.
    "Le prix est de 10,50~¤ l'unité et le taux est «r».",
    'Le prix est de 10,50~¤ l’unité, c’est «r».',
    'Les frais sont de 5~¤ d’envoi et «r».',
    'Le prix est de 10~¤ peut-être, voir «r».',
    'Le tarif est de 10~¤ aller-retour : «r».',
    'Le prix est de 10~¤ hors **taxes** «r».',
    'Le prix est de 10~¤ hors *taxes* et «r».',
    // A word in letters outside ASCII, with no other word next to it, and
    // a space before the punctuation of a clause.
    'Le prix est de 7~¤ à l’unité : 5~¤ en tout.',
    'Le prix est de 10~¤ pour ; 12~¤ en tout.',
    'Le prix est de 10~¤ environ，12~¤ au plus.',
    // The dollar after one word opens a formula set off by spaces: an
    // amount, then that formula.
    'Le prix est de 10~¤ et « x + y ».',
    'Le prix est de 10~¤ ou « x » au choix.',
    'Le prix est de 10~¤ soit « x_i=5 » environ.',
    'Total : 10,50~¤ (TTC). On a « x_i=5 ».',
    // …or touches its first letters.
    'Le prix est de 10~¤ et «xy» au choix.',
    // A word in brackets ends a clause.
    'Total : 10,50~¤ (TTC), 12~¤ (HT).',
    // Two words in a row, and nothing else to read them by.
    'Le prix est de 10~¤ tout compris — 12~¤ net.',
    'Le prix est de 10~¤ environ, 20~¤ au plus.',
    'Le prix est de 10~¤ à 20~¤.',
    'Les tarifs vont de 10~¤ à 20~¤ par mois.',
    'Frais de port : 5~¤ en plus des 10~¤ du livre.',
    'Le prix est de 10~¤ plus 2~¤ de livraison.',
    'Le livre coûte 10~¤ US et le stylo 2~¤ US.',
    'Entre 10~¤ et 20~¤, on paie «p \\le 20».',
    // The cells of a table: the bar that ends a cell starts no formula.
    '| Livre | 10,50~¤ | 12,07~¤ |',
    '| Livre | 10,50~¤ | «p=12» |',
    '| Livre | **10,50~¤** | «r» |',
    '| Livre | 10,50~¤ | 12,07~¤ |\n| Cahier | 7~¤ | 8~¤ |',
  ]);
  test.each(amounts)('%s: the sign is an amount in %j', (_, content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });
  test.each(three)('%s: the sign is an amount before a closing quotation mark', (_, s) => {
    expect(preprocessLaTeX('Il dit \u00ab\u00a010,50' + s + '$\u00a0\u00bb et pose $r$.')).toBe(
      'Il dit \u00ab\u00a010,50' + s + '\\$\u00a0\u00bb et pose $$r$$.'
    );
  });

  // A formula that starts with a number keeps its opener when a trailing
  // amount stands after its closer: that sign is no delimiter for the
  // opener's count. With or without a space before the sign.
  const leading = [
    ...rows(three, [
      'Pour «5 + x» articles, le prix est de 10~¤.',
      'Le calcul est «8.29 \\times 4» et le total est de 33,16~¤.',
      'Avec «100\\%» de remise, le prix est 0~¤.',
      'Pour «3 \\times 5» euros ou 15~¤, c’est pareil.',
      '| Livre | «5 + x» | 12,07~¤ |',
      'Chaque billet coûte 8,29~¤. Pour quatre billets, on calcule «8.29 \\times 4».',
      'Le prix est de 10~¤ pour «5 + x» articles.',
      // The count was odd, and is: a sign that closes is a delimiter.
      'On a «2 = 2~» et «a=4».',
      'On a «x = 2~» et «a=4».',
      '| Livre | «x = 2~» | «a=4» |',
      'Si «x = 10» et «y = 5», le coût est 15~¤.',
      // A relation before a space and the closer, then an amount.
      'On a «2 = 2~» puis le prix est de 10~¤.',
      'On a «2 = 2~», et le total est de 33,16~¤ ; on pose «r».',
    ]),
    ...rows(
      [['no space', '']],
      [
        'Le calcul est «8.29 \\times 4» et le total est de 33,16~¤.',
        'We compute «8.29 \\times 4» and the total is 33.16~¤.',
        'Pour «5 + x» articles, le prix est de 10~¤.',
        // No formula on its own evidence: the amounts stay amounts.
        'Entre ¤5 et 10¤ on paie 15¤.',
        'From ¤5 to 10¤ you pay 15¤.',
        'Costs ¤5 or «x = 10» whatever',
        'Was ¤5, now 3¤ or 2¤.',
        // A sum before a space and a sign may be a price and its surcharge.
        '¤5 + 2 ¤ de frais et 10 ¤ en tout',
        // The dollar after the text touches an operand or another dollar:
        // it closes nothing, and the line reads as it did.
        'Pour ¤5 + x$$y$$ et 10¤ ou 12¤.',
        'Paid ¤5 + x«y and 10» in all.',
      ]
    ),
  ];
  test.each(leading)('%s: the opener of a formula before a trailing amount in %j', (_, content, expected) => {
    expect(preprocessLaTeX(content)).toBe(expected);
  });

  test('the incremental entry point agrees at every prefix', () => {
    const doc = [...cases, ...kept].map(([, content]) => content).join('\n\n') + '\n';
    for (const freezeThreshold of [0, undefined]) {
      const incremental = createIncrementalLatexPreprocessor({ freezeThreshold, backoff: false });
      for (let i = 1; i <= doc.length; i++) {
        const prefix = doc.slice(0, i);
        expect(incremental(prefix)).toBe(preprocessLaTeX(prefix));
      }
    }
  });

  // The same for the pairs, amounts and openers above, a dozen paragraphs to
  // a document.
  const documents: string[] = [];
  const paragraphs = [...loose, ...amounts, ...leading].map(([, content]) => content);
  for (let i = 0; i < paragraphs.length; i += 12) documents.push(paragraphs.slice(i, i + 12).join('\n\n') + '\n');
  test.each(documents.map((doc, n) => [n, doc] as const))(
    'the incremental entry point agrees at every prefix of document %i',
    (_, doc) => {
      for (const freezeThreshold of [0, undefined]) {
        const incremental = createIncrementalLatexPreprocessor({ freezeThreshold, backoff: false });
        for (let i = 1; i <= doc.length; i++) {
          const prefix = doc.slice(0, i);
          expect(incremental(prefix)).toBe(preprocessLaTeX(prefix));
        }
      }
    }
  );

  test('many signs on one long line cost a linear scan', () => {
    const line = ('Le prix est de 10,50\u00a0$ et ' + 'x'.repeat(40) + ' ').repeat(4000);
    const started = performance.now();
    const out = preprocessLaTeX(line + '$r=1$');
    expect(out.split('\\$').length - 1).toBe(4000);
    expect(out.endsWith('$$r=1$$')).toBe(true);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  test.each(['*', '_'])('scans one long run of %s marks in linear time', (mark) => {
    const line = (n: number) => '10\u00a0$ hors ' + mark.repeat(n) + 'taxes.';
    expectLinearGrowth('run of ' + mark, line(1024), line(4096), preprocessLaTeX);
  });

  test('pairs, amounts and openers on one long line cost a linear scan', () => {
    // Each sign reads to the next one only, and an opener that starts with a
    // number counts its line once, to the next such opener.
    const unit = 'Exercice 2\u00a0$ xy - z $ coûte 3\u00a0$ ; pour $5 + x$ articles, 10,50\u202f$ **TTC** et 7 $. ';
    const line = unit.repeat(3000);
    const started = performance.now();
    const out = preprocessLaTeX(line + '$r=1$');
    expect(out.split('\\$').length - 1).toBe(9000);
    expect(out.split('$$ xy - z $$').length - 1).toBe(3000);
    expect(out.split('$$5 + x$$').length - 1).toBe(3000);
    expect(out.endsWith('$$r=1$$')).toBe(true);
    expect(performance.now() - started).toBeLessThan(2000);
    expectLinearGrowth('spaced signs', unit.repeat(1000), unit.repeat(4000), preprocessLaTeX);
  });
});

describe('convertLatexDelimiters', () => {
  test.each([
    ['\\[x\\] and \\(y\\)', '$$x$$ and $y$'],
    ['!\\[img\\] and \\[t\\](u)', '!\\[img\\] and \\[t\\](u)'],
    ['\\(a\nb\\)', '\\(a\nb\\)'],
    ['\\[a\nb\\]', '$$a\nb$$'],
    ['\\[a\\\\]', '\\[a\\\\]'],
    ['\\[\\]', '\\[\\]'],
    ['\\[a\\\\] and \\[\\]', '$$a\\\\] and \\[$$'],
    ['\\( \\( x \\) and \\[ \\[ y \\]', '$ \\( x $ and $$ \\[ y $$'],
    ['\\\\[x\\]', '\\$$x$$'],
    ['\\(\\) \\(\\\\)', '$$ $\\$'],
    ['open \\( here\nclosed \\(x\\) there', 'open \\( here\nclosed $x$ there'],
  ])('converts %j', (content, expected) => {
    expect(convertLatexDelimiters(content)).toBe(expected);
  });

  test('agrees with the regex it replaced', () => {
    const legacy = /(?<!!)\\\[([\S\s]*?[^\\])\\](?!\()|\\\((.*?)\\\)/g;
    const oracle = (text: string): string =>
      text.replaceAll(legacy, (match: string, square: string | undefined, round: string | undefined) =>
        square !== undefined ? `$$${square}$$` : round !== undefined ? `$${round}$` : match
      );
    const alphabet = ['\\', '[', ']', '(', ')', '!', 'a', ' ', '\n', '\r', '\u2028', '$'];
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...alphabet), { maxLength: 24 }).map((chars) => chars.join('')),
        (text) => {
          expect(convertLatexDelimiters(text)).toBe(oracle(text));
        }
      ),
      { numRuns: 5000 }
    );
  });

  test('is linear in the number of unclosed openers (was quadratic)', () => {
    // Every unclosed `\(` rescanned to the end of its line and every
    // unclosed `\[` to the end of the text: 20k bare `\(` took 158 ms, 20k
    // bare `\[` 310 ms, and 40k took 4x that (626 ms and 1346 ms).
    const cases: [string, string, string][] = [
      ['bare \\(', '\\('.repeat(10000), ''],
      ['bare \\[', '\\['.repeat(10000), ''],
      ['\\( lines closed at the end', '\\(\n'.repeat(10000), '\\)'],
      ['\\[ with escaped closers', '\\[ a \\\\] \\['.repeat(5000), ''],
    ];
    for (const [label, body, suffix] of cases) {
      expectLinearGrowth(label, body + suffix, body.repeat(4) + suffix, preprocessLaTeX);
    }
    expect(preprocessLaTeX('\\('.repeat(3))).toBe('\\(\\(\\(');
    expect(preprocessLaTeX('\\['.repeat(3))).toBe('\\[\\[\\[');
  });
});

describe('math nested in a text or chemistry argument', () => {
  const r = String.raw;

  test.each([
    ['inline', r`$\ce{Fe_{$x$}O}$`, r`$$\ce{Fe_{$x$}O}$$`],
    ['inline text', r`so $y=1 \text{ if $x_i > 0$}$ holds`, r`so $$y=1 \text{ if $x_i > 0$}$$ holds`],
    ['bracket delimiters', r`\(\text{if \(x\) is}\)`, r`$$\text{if \(x\) is}$$`],
    ['a display on one line', r`$$\text{if $x$}$$`, r`$$\text{if $x$}$$`],
    ['a table cell', r`| $\text{when $|n|$ is even}$ |`, r`| $$\text{when $\vert{}n\vert{}$ is even}$$ |`],
    ['a pipe in text', r`$\text{P(A|B)} = |x|$`, r`$$\text{P(A\textbar{}B)} = \vert{}x\vert{}$$`],
    ['a pipe on both sides', r`$\text{a|b $|n|$ c|d}$`, r`$$\text{a\textbar{}b $\vert{}n\vert{}$ c\textbar{}d}$$`],
    ['prices', r`$f = \text{between $5 and $10}$ now`, r`$$f = \text{between \$5 and \$10}$$ now`],
    ['prose', r`\textbf{Let $x$ be}`, r`\textbf{Let $$x$$ be}`],
    ['a box', r`$y = \fbox{if $x_1$ ok}$`, r`$$y = \fbox{if $x_1$ ok}$$`],
    ['a reflected text box', r`$\reflectbox{a $x_1$ b}$`, r`$$\reflectbox{a $x_1$ b}$$`],
    ['a reflected math box', r`$\mathreflectbox{x_1}$`, r`$$\mathreflectbox{x_1}$$`],
    ['a colored box', r`$\fcolorbox{black}{red}{if $x$}$`, r`$$\fcolorbox{black}{red}{if $x$}$$`],
    ['a price, then math', r`$\text{costs $5 or $x$}$`, r`$$\text{costs \$5 or $x$}$$`],
    ['math, then a price', r`$\text{if $x$ costs $5}$`, r`$$\text{if $x$ costs \$5}$$`],
    ['prices around it', r`It costs $5; use $\text{if $x$ pay $5}$.`, r`It costs \$5; use $$\text{if $x$ pay \$5}$$.`],
    ['a percentage', r`$p = \text{with probability $50\%$}$`, r`$$p = \text{with probability $50\%$}$$`],
    ['a one-sided limit', r`$\text{loss $5 \to 0^+$}$`, r`$$\text{loss $5 \to 0^+$}$$`],
    ['a formula after a price', r`It costs $5; use $\text{if $x>0$}$.`, r`It costs \$5; use $$\text{if $x>0$}$$.`],
    ['a formula after two', r`Pay $5 or $6 for $y \text{ if $x$}$`, r`Pay \$5 or \$6 for $$y \text{ if $x$}$$`],
    ['a price cell', r`| $5 | $\text{if $x$}$ |`, r`| \$5 | $$\text{if $x$}$$ |`],
    ['a formula that opens on an amount', r`$5 x \text{ if $x$}$`, r`$$5 x \text{ if $x$}$$`],
    ['prose after a price', r`Price: $20. Note \textbf{Let $x$ be}`, r`Price: \$20. Note \textbf{Let $$x$$ be}`],
    ['prose after a rate', r`It costs $5 a day, \textbf{where $x$ is}`, r`It costs \$5 a day, \textbf{where $$x$$ is}`],
    ['prose after a range', r`From $5-$10, \textbf{so $x$ is}`, r`From \$5-\$10, \textbf{so $$x$$ is}`],
    ['prose after a surcharge', r`Fee: $5 + tax, \emph{so $x$ is}`, r`Fee: \$5 + tax, \emph{so $$x$$ is}`],
    ['an absolute value', r`$\text{if $2|x|$}$`, r`$$\text{if $2\vert{}x\vert{}$}$$`],
    ['a price, then brackets', r`$\text{cost $5 and \(x_i\)}$`, r`$$\text{cost \$5 and \(x_i\)}$$`],
    ['a sum before a space', r`$\text{if $2 + 3 $}$`, r`$$\text{if $2 + 3 $}$$`],
    ['prices in Chinese', r`$\text{定价$5元和$10元}$`, r`$$\text{定价\$5元和\$10元}$$`],
    ['text in nested math', r`$\text{if $x + \text{when $y_i$}$}$`, r`$$\text{if $x + \text{when $y_i$}$}$$`],
    ['prose after a price, at the end', r`Now $20 \textbf{when $x$ is}.`, r`Now \$20 \textbf{when $$x$$ is}.`],
    ['prose after a trailing sign', r`Save 5$ and \textbf{Let $z$ be}`, r`Save 5\$ and \textbf{Let $$z$$ be}`],
    ['compact cells', '|a|b|\n|-|-|\n' + r`|$5|$\text{if $x$}$|`, '|a|b|\n|-|-|\n' + r`|\$5|$$\text{if $x$}$$|`],
    ['prose after a literal bracket', 'a \\[ b\n\n' + r`\textbf{Let $x$ be}`, 'a \\[ b\n\n' + r`\textbf{Let $$x$$ be}`],
    ['prose after a quote', '> $$\n> x\n\n' + r`\textbf{Let $x$ be}`, '> $$\n> x\n\n' + r`\textbf{Let $$x$$ be}`],
    ['prose after a list', '- $$\n  x\n\n' + r`\textbf{Let $x$ be}`, '- $$\n  x\n\n' + r`\textbf{Let $$x$$ be}`],
    ['a display opened mid-line', 'So: $$\n' + r`\text{if $x_i$}` + '\n$$', 'So: $$\n' + r`\text{if $x_i$}` + '\n$$'],
    ['a sign that ends a cell', '|a|b|\n|-|-|\n' + r`|5 $|\textbf{$y$}|`, '|a|b|\n|-|-|\n' + r`|5 \$|\textbf{$$y$$}|`],
    ['prose after an escaped price', r`Pay \$5 \texttt{for $x$}.`, r`Pay \$5 \texttt{for $$x$$}.`],
    ['a price two levels down', r`$\text{if $x + \text{at $5}$}$`, r`$$\text{if $x + \text{at \$5}$}$$`],
    ['brackets in text in chemistry', r`$\ce{A ->[\text{if \(x_i\)}] B}$`, r`$$\ce{A ->[\text{if \(x_i\)}] B}$$`],
    ['text on two lines', '$$\n\\text{case\nif $x_i$}\n$$', '$$\n\\text{case\nif $x_i$}\n$$'],
    ['a brace left open above', '\\text{a\n' + r`$\text{if $x$}$`, '\\text{a\n' + r`$$\text{if $x$}$$`],
    ['verbatim text', r`$\text{\verb!a_b|c! d_e|f}$`, r`$$\text{\verb!a_b|c! d\_e\textbar{}f}$$`],
    ['a percentage before it', r`At 95% of $\text{if $x_i$}$`, r`At 95% of $$\text{if $x_i$}$$`],
    [
      'a price beside a formula, then a cell',
      '|a|b|\n|-|-|\n' + r`| $5 \(\times n\) | \emph{for $x_i$} |`,
      '|a|b|\n|-|-|\n' + r`| \$5 $$\times n$$ | \emph{for $$x_i$$} |`,
    ],
    ['prose after an escaped bracket', r`See \[draft] and \emph{use $x$}.`, r`See \[draft] and \emph{use $$x$$}.`],
    ['prose after an escaped parenthesis', r`See \(a) and \emph{use $x$}.`, r`See \(a) and \emph{use $$x$$}.`],
    ['an interval in an open formula', r`\(x \in [0, 1) \text{ if $x$}`, r`\(x \in [0, 1) \text{ if $x$}`],
    ['math right after Chinese', r`$\text{每件$5元，数量为$n$}$`, r`$$\text{每件\$5元，数量为$n$}$$`],
    ['scripts on a bar', r`$\left|x\right|^2 + |y| _i$`, r`$$\left\vert{}x\right\vert^2 + \vert{}y\vert _i$$`],
    ['Unicode scripts on a bar', r`$|x|² + |y|₀$`, r`$$\vert{}x\vert² + \vert{}y\vert₀$$`],
    ['a comment', '$$\n% \\text{unused\n|x|\n$$', '$$\n% \\text{unused\n\\vert{}x\\vert{}\n$$'],
    ['prose after a CJK price', r`价格$20，设 \textbf{Let $x$ be}`, r`价格\$20，设 \textbf{Let $$x$$ be}`],
    ['a price before a hard break', '$5\\\n' + r`$\text{if $x$}$`, '\\$5\\\n' + r`$$\text{if $x$}$$`],
    ['prose after a display', '$$\nx\n$$\n\n' + r`\textbf{Let $x$ be}`, '$$\nx\n$$\n\n' + r`\textbf{Let $$x$$ be}`],
    [
      'prose after a comment',
      '$$\nx % $$\n$$\n\n' + r`\textbf{Let $x$ be}`,
      '$$\nx % $$\n$$\n\n' + r`\textbf{Let $$x$$ be}`,
    ],
  ])('%s', (_, source, expected) => {
    expect(preprocessLaTeX(source)).toBe(expected);
  });

  test.each([
    ['', ''],
    ['> ', '> '],
    ['- ', '  '],
    ['Term\n: ', '  '],
    ['[^n]: ', '    '],
  ])('displays spanning lines, after %j', (lead, rest) => {
    const source = `${lead}$$\n${rest}a & \\text{if $x_i > 0$} \\\\\n${rest}b & \\ce{2$\\ce{A}$ B}\n${rest}$$`;
    expect(preprocessLaTeX(source)).toBe(source);
  });

  test.each([
    ['> $$\n\n    code\n\n' + r`\text{if $x_i$}`],
    ['> $$\n> a\n\nIn ' + r`$$\text{if $x$ then}$$`],
    ['$10 a$ ' + r`\text{if $x$} b` + '\n$$\nx'],
  ])('incremental and full input agree on every prefix of %j', (source) => {
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let i = 1; i <= source.length; i++)
      expect(incremental(source.slice(0, i))).toBe(preprocessLaTeX(source.slice(0, i)));
  });

  test('survives arguments nested without end', () => {
    const source = '$' + r`\text{if $`.repeat(8000) + 'x' + '$}'.repeat(8000) + '$';
    expect(() => preprocessLaTeX(source)).not.toThrow();
  });

  test.each([
    r`\text{x} `,
    r`\text{x `,
    '\\text{x\n',
    r`\$5 \quad `,
    r`\[1], \emph{$x$} `,
    r`\[ [1], \emph{$x$} `,
    r`\[a \emph{$x$} ] `,
    r`\colorbox{red `,
    r`\textbf{$5 x} `,
  ])('takes linear time over %j', (unit) => {
    const line = (size: number) => '$x$ ' + unit.repeat(size);
    expectLinearGrowth(unit, line(2000), line(8000), preprocessLaTeX);
  });

  test('a frozen prefix does not lose the display around it', () => {
    const source = '$$\n' + 'x\n\n'.repeat(20) + r`\text{if $x$}` + '\n$$\n\nafter $y$\n';
    const incremental = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    for (let i = 1; i <= source.length; i++)
      expect(incremental(source.slice(0, i))).toBe(preprocessLaTeX(source.slice(0, i)));
  });
});
