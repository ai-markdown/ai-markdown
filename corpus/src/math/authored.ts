/**
 * The math the generated layer cannot reach.
 *
 * `generated.ts` covers KaTeX's VOCABULARY — every identifier in its tables,
 * exhaustively, as bare TeX fragments. This file covers two things that are
 * not vocabulary:
 *
 *  1. THE SEAMS. Math in this library does not arrive as TeX. It arrives as
 *     markdown, and `preprocessLaTeX` rewrites it on the way in: currency
 *     dollars are escaped, bracket delimiters become dollars, pipes inside a
 *     formula are replaced so GFM does not read them as table cells, single
 *     dollars become double, and an unclosed trailing block is truncated
 *     because a stream can stop mid-formula. Every one of those is a place
 *     where math, markdown and streaming meet, and it is where this engine's
 *     bugs have actually lived. A corpus of bare TeX cannot see any of them.
 *
 *  2. DOCUMENT SHAPE. A packed line of 12 symbols joined by `\quad` proves
 *     coverage and proves nothing about cost: real formulas nest, stack,
 *     align and size their delimiters, and those are the operations that make
 *     KaTeX expensive.
 *
 * EVERY SEAM CASE BELOW WAS RUN THROUGH THE ENGINE BEFORE IT WAS WRITTEN.
 * The `probes` text describes the transform that was actually observed, not
 * the one the source comments promise — several differ in detail (a bare pipe
 * becomes `\vert{}` rather than being backslash-escaped; `\(...\)` becomes
 * `$$...$$` rather than `$...$`).
 *
 * WHAT THIS FILE DOES NOT CONTAIN: expected outputs, apart from how many
 * formulas a case holds — a fact about the document, which every consumer
 * needs. Assertions on the output belong to the consumer that makes them, so
 * there is one place to update when the engine legitimately changes and not two.
 */

export interface MathCase {
  /** Stable id. Used in benchmark scenario ids and test names. */
  readonly id: string;
  /** What this case is here to expose. */
  readonly probes: string;
  /** Formulas a reader sees once the source is complete. Zero for a case that
   *  must stay text. */
  readonly formulas: number;
  /** Markdown source — NOT bare TeX. These exist to be fed to the renderer. */
  readonly src: string;
  /**
   * This case opens a construct it never closes, so everything AFTER it in a
   * document is swallowed by that construct.
   *
   * Marked rather than merely ordered. Ordering is a convention someone has
   * to remember, and it failed the first time it was needed: `code.md` had
   * its unclosed fence placed last with a comment explaining why, and
   * `math.md` was then assembled with an unclosed `$$` twelfth of eighteen,
   * swallowing the 184 lines after it. `documents.ts` pulls these out into
   * documents of their own and the gate checks the result balances.
   */
  readonly terminal?: boolean;
}

/**
 * The `preprocessLaTeX` seams, one case per documented behaviour plus the
 * boundaries that decide whether each fires.
 *
 * Deliberately includes inputs that must NOT be rewritten. A rewrite rule is
 * only as good as the thing it declines to touch, and every one of these
 * negative cases is a shape that a naive version of the rule would have eaten:
 * a markdown image looks like a display-math opener, a markdown link looks
 * like one too, and a table row full of prices looks like six formulas.
 */
export const MATH_SEAM_CASES: readonly MathCase[] = [
  {
    id: 'seam-currency-plain',
    probes: 'a price is not a formula — `$100` and `$1,000.50` are escaped, not opened',
    formulas: 0,
    src: 'The plan costs $100 up front and $1,000.50 a year, or $2.5K over three years.',
  },
  {
    id: 'seam-currency-vs-math',
    probes: 'the parity rule: a `$` before digits is currency only if no unescaped `$` closes it later on the line',
    formulas: 1,
    src: 'Revenue was $8.29 \\text{ B} \\times 4$ last year, against a $500 budget.',
  },
  {
    id: 'seam-currency-table',
    probes: 'a table row of prices — the shape whose per-match rescan was once quadratic',
    formulas: 0,
    src: `| Tier | Monthly | Annual | Overage |
| --- | --- | --- | --- |
| Free | $0 | $0 | $0.10 |
| Pro | $20 | $200 | $0.05 |
| Team | $1,000 | $10,000.50 | $0.01 |`,
  },
  {
    id: 'seam-escaped-dollar',
    probes: 'an author who already escaped it must not be escaped twice',
    formulas: 0,
    src: 'It costs \\$5 exactly, not \\$50.',
  },
  {
    id: 'seam-bracket-delimiters',
    probes: 'TeX bracket delimiters become dollar delimiters',
    formulas: 2,
    src: `A display block:

\\[ \\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt\\pi}{2} \\]

and an inline one, \\( a^2 + b^2 = c^2 \\), in a sentence.`,
  },
  {
    id: 'seam-bracket-vs-image',
    probes: 'a markdown image opens with the same two characters and must survive untouched',
    formulas: 0,
    src: 'Here is a diagram: ![the pipeline](pipeline.png) and some text.',
  },
  {
    id: 'seam-bracket-vs-link',
    probes: 'an escaped-bracket link is not a display block either',
    formulas: 0,
    src: 'See \\[the specification\\](https://example.test/spec) for the full grammar.',
  },
  {
    id: 'seam-pipe-in-math',
    probes: 'a bare pipe inside a formula would split a GFM table cell, so it is rewritten',
    formulas: 2,
    src: `| Rule | Probability |
| --- | --- |
| Bayes | $P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$ |
| Norm | $\\|x\\|_2 = \\sqrt{\\sum x_i^2}$ |`,
  },
  {
    id: 'seam-array-column-spec',
    probes: 'the pipes in an array column spec are structure, not content, and must be left alone',
    formulas: 1,
    src: '$\\begin{array}{c|c|c} a & b & c \\\\ \\hline d & e & f \\end{array}$',
  },
  {
    id: 'seam-text-underscore',
    probes: 'underscores inside \\text{} are prose, not emphasis markers',
    formulas: 2,
    src: 'The field is $\\text{max_depth}$ and the flag is $\\text{no_cache}$.',
  },
  {
    id: 'seam-single-to-double',
    probes: 'single-dollar inline math is normalised to double',
    formulas: 2,
    src: 'Given $x^2 + y^2 = r^2$ and $\\theta = \\arctan(y/x)$, the point is on the circle.',
  },
  {
    id: 'seam-unclosed-tail',
    terminal: true,
    probes: 'a stream that stops mid-formula — the trailing unclosed block is truncated',
    formulas: 0,
    src: `Here is the derivation so far.

$$
\\frac{\\partial}{\\partial x} \\left( `,
  },
  {
    id: 'seam-unclosed-with-pipe',
    probes:
      'an unclosed block containing a pipe — mid-line, so it opens no math flow and the rest of the document must survive',
    formulas: 0,
    src: 'Partial result: $$ P(A | B',
  },
  {
    id: 'seam-fenced-code-protected',
    probes: 'a fenced block is protected — none of the rules above may fire inside it',
    formulas: 0,
    src: `Prices in the config:

\`\`\`json
{ "monthly": "$100", "formula": "\\\\[ x^2 \\\\]" }
\`\`\``,
  },
  {
    id: 'seam-inline-code-protected',
    probes: 'an inline code span is protected too, including the multi-backtick form',
    formulas: 0,
    src: 'Write `$100` for a literal price, or `` `$x$` `` to show the markup itself.',
  },
  {
    id: 'seam-indented-code-limitation',
    probes: 'the four-space code block preserves literal currency and TeX delimiters',
    formulas: 0,
    src: `A four-space block below.

    const price = "$100";
    const tex = "\\\\[ x^2 \\\\]";`,
  },
  {
    id: 'seam-html-protected',
    probes: 'a `$` inside an HTML tag is not a delimiter',
    formulas: 0,
    src: 'Inline HTML: <span data-cost="$100">$</span> and then prose.',
  },
  {
    id: 'seam-mhchem',
    probes: 'the built-in math pipeline preserves mhchem commands and renders chemical subscripts and compound units',
    formulas: 2,
    src: 'Water is $\\ce{H2O}$ and the enthalpy is $\\pu{285.8 kJ//mol}$.',
  },
  {
    id: 'seam-nested-dollars',
    probes: 'a dollar pair inside a text or chemistry argument is math within the formula, not its closing delimiter',
    formulas: 4,
    src: `The indicator is $\\mathbf{1}_A(x) = 1 \\text{ if $x \\in A$}$, the series \\(\\sum_i a_i \\text{ over $i_1 < i_2$ only}\\) and the oxide $\\ce{Fe_{$x$}O}$.

| Case | Value |
| --- | --- |
| even | $0 \\text{ when $|n|$ is even}$ |`,
  },
  {
    id: 'seam-nested-in-display',
    probes:
      'the same inside displays that span lines, where a model writes the conditions of a case with either delimiter',
    formulas: 2,
    src: `$$
|x| = \\begin{cases}
  x & \\text{if $x \\ge 0$} \\\\
  -x & \\text{if $x < 0$}
\\end{cases}
$$

\\[
f(n) = \\begin{cases}
  n/2 & \\text{if \\(n\\) is even} \\\\
  3n+1 & \\text{if \\(n\\) is odd}
\\end{cases}
\\]`,
  },
  {
    id: 'seam-text-command-in-prose',
    probes: 'a text command outside any formula is prose, so the dollars in it open ordinary formulas',
    formulas: 2,
    src: '\\textbf{Theorem.} \\textit{Let $x$ be real. Then $x^2 \\ge 0$.}',
  },
  {
    id: 'seam-nested-prices',
    probes: 'two prices in a text argument are still prices, not a formula between them',
    formulas: 1,
    src: 'The tariff is $f(x) = \\text{between $5 and $10}$ per unit.',
  },
  {
    id: 'seam-nested-beside-price',
    probes: 'a price before the formula opens nothing, and a price in the argument leaves the math beside it alone',
    formulas: 2,
    src: `It costs $5; use $\\text{if $x > 0$ pay $5}$. It ships for $20, and $\\text{it holds with probability $50\\%$}$.`,
  },
  {
    id: 'seam-nested-in-boxes',
    probes: 'boxes, lifted text, overlaps and tags read their argument as text too',
    formulas: 3,
    src: `The result is $\\fbox{if $x_1$ holds}$ or $\\colorbox{yellow}{the case \\(x_2\\)} \\raisebox{0.2em}{up $x_3$}$.

$$
y = \\fcolorbox{black}{white}{for $x_4$} + a \\rlap{over $x_5$} \\underbar{set $x_6$} \\tag{$x_7$}
$$`,
  },
  {
    id: 'seam-adjacent-brackets',
    probes: 'indexing and products of brackets look like a reference link until the formula closes',
    formulas: 2,
    src: `Update $A[i][j] = B[i][j] + 1$ in place, then

$$
K = \\frac{[C][D]}{[A][B]}
$$`,
  },
  {
    id: 'seam-reference-beside-brackets',
    probes: 'a real reference link on the same line as a formula stays a link',
    formulas: 1,
    src: `See [the definition][kc] of $K = [C][D]$.

[kc]: https://example.test/kc`,
  },
];

/**
 * Formulas shaped like the ones a model actually emits.
 *
 * Chosen for what they make KaTeX DO rather than for which symbols they name:
 * nested fractions recurse, `\left…\right` measures its content before it can
 * size a delimiter, matrices and alignments lay out a grid, and `\substack`
 * and multi-line limits stack boxes. The generated layer has none of that —
 * every fragment there is one identifier applied to a placeholder.
 */
export const MATH_AUTHORED: readonly MathCase[] = [
  {
    id: 'authored-inline-density',
    probes: 'many small inline formulas in flowing prose — the commonest real shape',
    formulas: 7,
    src: `Let $f: \\mathbb{R}^n \\to \\mathbb{R}$ be convex with $\\nabla f$ Lipschitz of constant $L$. For a step size $\\eta \\le 1/L$ the iterate $x_{k+1} = x_k - \\eta \\nabla f(x_k)$ satisfies $f(x_k) - f^\\star \\le \\frac{\\|x_0 - x^\\star\\|^2}{2\\eta k}$, so $O(1/k)$ convergence needs no strong convexity.`,
  },
  {
    id: 'authored-nested-fractions',
    probes: 'recursive layout — a continued fraction four levels deep',
    formulas: 1,
    src: `$$
\\varphi = 1 + \\cfrac{1}{1 + \\cfrac{1}{1 + \\cfrac{1}{1 + \\cfrac{1}{1 + \\ddots}}}}
$$`,
  },
  {
    id: 'authored-sized-delimiters',
    probes: '\\left…\\right must measure its content before it can size the fence',
    formulas: 1,
    src: `$$
\\left[ \\sum_{i=1}^{n} \\left( \\frac{x_i - \\bar{x}}{\\sigma} \\right)^{2} \\right]^{1/2}
\\quad\\text{and}\\quad
\\left\\{ x \\;\\middle|\\; \\left| f(x) \\right| < \\varepsilon \\right\\}
$$`,
  },
  {
    id: 'authored-matrix',
    probes: 'grid layout, and an inverse written the way a textbook writes it',
    formulas: 1,
    src: `$$
\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}^{-1}
= \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}
$$`,
  },
  {
    id: 'authored-aligned-derivation',
    probes: 'multi-line alignment — the shape a model uses for a step-by-step derivation',
    formulas: 1,
    src: `$$
\\begin{aligned}
  \\mathcal{L}(\\theta)
    &= -\\frac{1}{N} \\sum_{i=1}^{N} \\log p_\\theta(y_i \\mid x_i) \\\\
    &= -\\frac{1}{N} \\sum_{i=1}^{N} \\left[ y_i \\log \\hat{y}_i + (1 - y_i) \\log (1 - \\hat{y}_i) \\right] \\\\
  \\frac{\\partial \\mathcal{L}}{\\partial \\theta}
    &= \\frac{1}{N} \\sum_{i=1}^{N} (\\hat{y}_i - y_i) \\, x_i
\\end{aligned}
$$`,
  },
  {
    id: 'authored-cases',
    probes: 'a piecewise definition — braces sized around a two-column body',
    formulas: 1,
    src: `$$
\\operatorname{relu}(x) = \\begin{cases}
  x & \\text{if } x > 0 \\\\
  0 & \\text{otherwise}
\\end{cases}
$$`,
  },
  {
    id: 'authored-substack-limits',
    probes: 'stacked limits under a large operator',
    formulas: 1,
    src: `$$
\\sum_{\\substack{i = 1 \\\\ i \\neq j}}^{n} a_{ij}
\\qquad
\\lim_{\\substack{h \\to 0 \\\\ h > 0}} \\frac{f(x+h) - f(x)}{h}
$$`,
  },
  {
    id: 'authored-array-rules',
    probes:
      'the one context \\hline and \\hdashline are valid in — they are excluded from the generated layer for exactly this reason',
    formulas: 1,
    src: `$$
\\begin{array}{c|c|c}
  n & a_n & b_n \\\\
  \\hline
  1 & 1 & 1 \\\\
  \\hdashline
  2 & 1 & 2 \\\\
  3 & 2 & 3
\\end{array}
$$`,
  },
  {
    id: 'authored-tags-and-labels',
    probes: 'numbered equations — the display-only construct set',
    formulas: 1,
    src: `$$
\\begin{align}
  \\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\tag{1} \\\\
  \\nabla \\cdot \\mathbf{B} &= 0 \\tag{2} \\\\
  \\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t} \\notag \\\\
  \\nabla \\times \\mathbf{B} &= \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t} \\tag{4}
\\end{align}
$$`,
  },
  {
    id: 'authored-cd-diagram',
    probes: 'a commutative diagram — the CD environment, unlike anything else here',
    formulas: 1,
    src: `$$
\\begin{CD}
  A @>f>> B \\\\
  @VgVV @VVhV \\\\
  C @>>k> D
\\end{CD}
$$`,
  },
  {
    id: 'authored-cjk-text',
    probes: 'Han, kana and hangul inside \\\\text and bare — no KaTeX font has their metrics',
    formulas: 2,
    src: `$$
\\text{平均速度} = \\frac{\\text{路程}}{\\text{时间}} \\qquad \\text{速さ} = \\frac{\\text{距離}}{\\text{時間}} \\qquad \\text{속도} = v
$$

也有人直接写 $速度 = 路程 / 时间$。`,
  },
  {
    id: 'authored-local-macros',
    probes: 'a macro defined in a formula and used in the same one',
    formulas: 1,
    src: `$$
\\newcommand{\\vect}[1]{\\mathbf{#1}} \\def\\half{\\tfrac{1}{2}}
E = \\half m \\vect{v} \\cdot \\vect{v}
$$`,
  },
  {
    id: 'authored-numbered-environments',
    probes: 'environments that number their own rows, starred forms, and a boxed result',
    formulas: 2,
    src: `$$
\\begin{equation}
  E = mc^2
\\end{equation}
$$

$$
\\begin{gather*}
  a = b \\\\
  \\boxed{c = d}
\\end{gather*}
$$`,
  },
  {
    id: 'authored-mixed-prose',
    probes: 'display and inline interleaved with headings and a list — a whole answer, not a fragment',
    formulas: 10,
    src: `## Gradient descent

Given a differentiable $f$, the update is

$$
x_{k+1} = x_k - \\eta_k \\nabla f(x_k)
$$

where the step size $\\eta_k$ is chosen by one of:

1. a constant $\\eta_k = \\eta \\le 1/L$;
2. backtracking, until $f(x_k - \\eta d) \\le f(x_k) - c\\,\\eta\\,\\|\\nabla f(x_k)\\|^2$;
3. an exact line search, $\\eta_k = \\arg\\min_\\eta f(x_k - \\eta \\nabla f(x_k))$.

For strongly convex $f$ with modulus $\\mu$, the rate improves to
$\\left(1 - \\frac{\\mu}{L}\\right)^k$ — linear rather than $O(1/k)$.`,
  },
];

/**
 * Commands models write that KaTeX does not define.
 *
 * The reader must still see the source of such a formula, in place, with the
 * rest of the document intact. The gate asserts it in both directions: a
 * case KaTeX starts to typeset is one to move into `MATH_AUTHORED`.
 */
export const MATH_UNSUPPORTED: readonly MathCase[] = [
  {
    id: 'unsupported-labels',
    probes: '\\label and \\eqref: cross-references, which KaTeX leaves to the host',
    formulas: 2,
    src: `$$
E = mc^2 \\label{eq:energy}
$$

By $\\eqref{eq:energy}$, mass is energy.`,
  },
  {
    id: 'unsupported-siunitx',
    probes: 'siunitx quantities, the usual alternative to \\pu',
    formulas: 2,
    src: 'A distance of $\\SI{5}{\\kilo\\meter}$ or $\\qty{5}{\\kilo\\meter}$.',
  },
  {
    id: 'unsupported-mbox',
    probes: '\\mbox, plain LaTeX for what KaTeX only spells \\text and \\hbox',
    formulas: 1,
    src: 'Let $x \\mbox{ be real}$.',
  },
  {
    id: 'unsupported-packages',
    probes: 'a package request and a drawing environment',
    formulas: 2,
    src: `$$
\\require{mhchem} \\ce{H2O}
$$

$$
\\begin{tikzpicture} \\draw (0,0) -- (1,1); \\end{tikzpicture}
$$`,
  },
];
