/**
 * Chemistry: `\ce` and `\pu`, the mhchem extension the engine registers.
 *
 * WHY IT IS NOT IN `generated.ts`. That layer enumerates KaTeX's identifiers,
 * and mhchem adds three of those. What it really adds is two small languages
 * inside the arguments: `->`, `^`, `v`, `#`, `*` and a space all mean
 * something else there, and none of them is an identifier.
 *
 * COVERAGE IS DERIVED. `scripts/mhchem-coverage.mjs` reads the installed
 * extension and reports which of its transitions, output types, arrows, bonds
 * and operators these cases reach. The gate requires all of them, less the
 * few in `CHEMISTRY_UNREACHABLE`, which no input can reach.
 *
 * TWO LAYERS, like the rest of the math corpus. `CHEMISTRY_CASES` is written
 * the way an answer writes it. `CHEMISTRY_SYNTAX` packs the spellings the
 * grammar accepts and people rarely type, several to a formula.
 */
import type { MathCase } from './authored.ts';

const r = String.raw;
/** `${` as TeX, which a template literal would read as its own. */
const D = '${';

export const CHEMISTRY_CASES: readonly MathCase[] = [
  // ── species ──
  {
    id: 'chem-formulas',
    probes: 'subscripts, groups, coordination brackets and hydrates — counts that need no underscore',
    formulas: 4,
    src: r`Dissolve $\ce{(NH4)2SO4}$ and $\ce{CuSO4*5H2O}$, then add ammonia to form $\ce{[Cu(NH3)4]^2+}$. The alum $\ce{KCr(SO4)2.12H2O}$ stays behind.`,
  },
  {
    id: 'chem-charges',
    probes: 'a charge with and without braces, a bare sign, and a sign right after a bracket',
    formulas: 6,
    src: r`The ions are $\ce{Na+}$, $\ce{SO4^2-}$, $\ce{Fe^{3+}}$, $\ce{[AgCl2]-}$ and $\ce{Y^99+}$; in general $\ce{M^{n+}}$.`,
  },
  {
    id: 'chem-isotopes',
    probes: 'left-hand scripts, which are laid out around a transparent placeholder',
    formulas: 4,
    src: r`$$
\ce{^{238}_{92}U -> ^{234}_{90}Th + ^4_2He}
$$

Beta decay emits $\ce{^{0}_{-1}e-}$, tritium is $\ce{^3H}$ and $\ce{H{}^3HO}$ is tritiated water.`,
  },
  {
    id: 'chem-oxidation-radicals',
    probes: 'Roman oxidation states, radical dots, Kröger–Vink defects',
    formulas: 3,
    src: r`Magnetite is $\ce{Fe^{II}Fe^{III}2O4}$, the radical anion is $\ce{OCO^{.-}}$, and the defect notation reads $\ce{Li^x_{Li,1-2x}Mg^._{Li,x}V'_{Li,x}Cl^x_{Cl}}$.`,
  },
  {
    id: 'chem-stoichiometry',
    probes: 'amounts: integers, fractions, decimals, a variable and an expression in nested dollars',
    formulas: 8,
    src: r`Balance $\ce{2H2O}$, $\ce{1/2 O2}$, $\ce{(1/2)H2O}$, $\ce{0.5 N2}$, $\ce{$n$ CO2}$ and $\ce{$(n+1)$ H2O}$; the oxide is $\ce{Fe_{$x$}O_{$y$}}$ or simply $\ce{NO_x}$.`,
  },
  {
    id: 'chem-phases',
    probes: 'states of aggregation, inline, as a subscript and with math inside',
    formulas: 2,
    src: r`$$
\ce{NaCl(s) -> Na+(aq) + Cl^-_{(aq)}}
$$

At infinite dilution write $\ce{NaOH(aq,$\infty$)}$.`,
  },
  {
    id: 'chem-organic',
    probes: 'single, double and triple bonds, a repeat unit and a Greek prefix',
    formulas: 6,
    src: r`Ethanol is $\ce{CH3-CH2-OH}$, ethene $\ce{CH2=CH2}$, ethyne $\ce{HC#CH}$, polyethylene $\ce{(CH2-CH2)_n}$ and the sugar $\ce{\alpha-D-glucose}$. The radical source is $\ce{iPr-MgBr}$.`,
  },
  // ── reactions ──
  {
    id: 'chem-reaction',
    probes: 'the commonest display: a balanced equation with an arrow',
    formulas: 1,
    src: r`$$
\ce{CH4 + 2O2 -> CO2 + 2H2O}
$$`,
  },
  {
    id: 'chem-arrows',
    probes: 'every arrow, in ASCII and in the Unicode spellings that mean the same',
    formulas: 10,
    src: r`| Meaning | Notation |
| --- | --- |
| forward | $\ce{A -> B}$, $\ce{A → B}$, $\ce{A ⟶ B}$ |
| backward | $\ce{A <- B}$ |
| resonance | $\ce{A <-> B}$ |
| both ways | $\ce{A <--> B}$ |
| equilibrium | $\ce{A <=> B}$, $\ce{A ⇌ B}$ |
| shifted | $\ce{A <=>> B}$, $\ce{A <<=> B}$ |`,
  },
  {
    id: 'chem-conditions',
    probes: 'text above and below an arrow — a formula, words, math, and a temperature with its own \\pu',
    formulas: 4,
    src: r`$$
\ce{N2 + 3H2 <=>[Fe][\pu{450 °C}, \pu{200 atm}] 2NH3}
$$

$$
\ce{CaCO3 ->[\Delta] CaO + CO2 ^}
$$

The catalysed step is $\ce{A ->[\ce{H2SO4}][{room temp}] B}$ with rate $\ce{B ->[$k_1$][$k_{-1}$] C}$.`,
  },
  {
    id: 'chem-precipitate-gas',
    probes: 'a lone v and ^ are arrows, not letters or scripts',
    formulas: 2,
    src: r`$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$

$$
\ce{Zn + 2HCl -> ZnCl2 + H2 (^)}
$$`,
  },
  {
    id: 'chem-half-reactions',
    probes: 'electrons as species, aligned on the arrow across two rows',
    formulas: 1,
    src: r`$$
\begin{aligned}
\ce{Zn &-> Zn^2+ + 2e-} \\
\ce{Cu^2+ + 2e- &-> Cu}
\end{aligned}
$$`,
  },
  {
    id: 'chem-galvanic-cell',
    probes: 'phase boundaries are bare pipes, inside a table cell where a pipe is structure',
    formulas: 2,
    src: r`| Cell | Notation |
| --- | --- |
| Daniell | $\ce{Zn | Zn^2+ || Cu^2+ | Cu}$ |
| tight | $\ce{Zn|Zn^{2+}||Cu^{2+}|Cu}$ |`,
  },
  {
    id: 'chem-long-equilibrium',
    probes: 'the showcase from the mhchem manual: commands and chemistry nested in dollars in chemistry',
    formulas: 1,
    src: r`$$
\ce{Zn^2+ <=>[+ 2OH-][+ 2H+] $\underset{\text{amphoteric hydroxide}}{\ce{Zn(OH)2 v}}$ <=>[+ 2OH-][+ 2H+] $\underset{\text{hydroxozincate}}{\ce{[Zn(OH)4]^2-}}$}
$$`,
  },
  // ── chemistry inside mathematics ──
  {
    id: 'chem-equilibrium-constant',
    probes: 'adjacent concentration brackets, which look like a Markdown reference link while the formula is open',
    formulas: 4,
    src: r`$$
K_a = \frac{[\ce{H3O+}][\ce{A-}]}{[\ce{HA}]}
$$

Inline, $K_{sp} = [\ce{Ag+}][\ce{Cl-}]$ and $v = k[\ce{H2}][\ce{I2}]$, or in one argument $Q = \frac{\ce{[C][D]}}{\ce{[A][B]}}$.`,
  },
  {
    id: 'chem-thermodynamics',
    probes: 'chemistry, a quantity and ordinary math in one display',
    formulas: 1,
    src: r`$$
\ce{H2(g) + 1/2 O2(g) -> H2O(l)} \qquad \Delta H^\circ = \pu{-285.8 kJ//mol} \tag{1}
$$`,
  },
  {
    id: 'chem-annotated',
    probes: 'stacking, braces, colour and cancellation applied to formulas from inside and outside \\ce',
    formulas: 1,
    src: r`$$
\ce{\overset{+2}{Zn} + \underset{acid}{HCl}} \quad
\underbrace{\ce{[Ru(bpy)3]^2+}}_{\text{chromophore}} \quad
\ce{\underbrace{H2O}_{solvent}} \quad
{\color{blue}\ce{CuSO4}} \quad \ce{\color{red}{Fe}^2+} \quad \cancel{\ce{Na+}}
$$`,
  },
  // ── quantities ──
  {
    id: 'chem-units',
    probes: 'products, quotients, stacked fractions and exponents of units',
    formulas: 4,
    src: r`$R = \pu{8.314 J/(mol K)} = \pu{0.0821 L*atm*mol^-1*K^-1}$, $c = \pu{0.1 mol//L}$, $\rho = \pu{1.0 g/cm3}$ and $g = \pu{9.81 m s-2}$.`,
  },
  {
    id: 'chem-scientific-notation',
    probes: 'exponents written e, E, x10^ and *10^, uncertainties and digit grouping',
    formulas: 6,
    src: r`$N_A = \pu{6.022e23 mol-1} = \pu{6.022*10^23 mol^-1} = \pu{6.022x10^23 mol-1}$, $K_w = \pu{10^-14}$, $m = \pu{1.67E-27 kg}$, $x = \pu{123(4) kJ}$, $y = \pu{1.0 +- 0.1 mol}$ and $z = \pu{1234567.8912345 J}$.`,
  },
  {
    id: 'chem-temperature',
    probes: 'degree signs in all three spellings, a decimal comma and signed values',
    formulas: 5,
    src: r`Heat from $\pu{25 °C}$ to $\pu{100 ^oC}$ ($\pu{212 °F}$, not $\pu{77 ^oF}$); the mixture boils $\pu{-1,5 °C}$ lower.`,
  },
  // ── around it ──
  {
    id: 'chem-delimiters',
    probes: 'one reaction in every delimiter the engine reads',
    formulas: 4,
    src: r`Inline \(\ce{H2O}\) and $$\ce{H2O}$$ too.

\[
\ce{2H2 + O2 -> 2H2O}
\]

~~~math
\ce{2H2 + O2 -> 2H2O}
~~~`,
  },
  {
    id: 'chem-literal',
    probes: 'chemistry in code and outside any delimiter stays as written',
    formulas: 0,
    src: 'Type `$\\ce{H2O}$` for water. Without dollars \\ce{H2O} is prose, and 2 H2O -> 2 H2 + O2 is an arrow in text.',
  },
  {
    id: 'chem-prices',
    probes: 'amounts of money beside amounts of substance',
    formulas: 4,
    src: r`A bottle of $\ce{H2SO4}$ costs $25, while $\pu{5 mol}$ of $\ce{NaOH}$ is $8.50 and $\ce{2H2O}$ is free.`,
  },
  {
    id: 'chem-cjk-answer',
    probes: 'a whole Chinese answer: headings, a list, a table, displays and inline formulas touching Han text',
    formulas: 11,
    src: r`## 铁与硫酸铜的置换反应

将铁片放入 $\ce{CuSO4}$ 溶液，溶液由蓝色变为浅绿色：

$$
\ce{Fe + Cu^2+ -> Fe^2+ + Cu v}
$$

1. **氧化**：$\ce{Fe -> Fe^2+ + 2e-}$，铁失去电子；
2. **还原**：$\ce{Cu^2+ + 2e- -> Cu}$，铜离子得到电子。

| 物质 | 摩尔质量 | 用量 |
| --- | --- | --- |
| $\ce{Fe}$ | $\pu{55.85 g/mol}$ | $\pu{5.6 g}$ |
| $\ce{CuSO4*5H2O}$ | $\pu{249.7 g/mol}$ | $\pu{25 g}$ |

> 反应条件写在箭头上：$\ce{2KClO3 ->[\text{二氧化锰}][\text{加热}] 2KCl + 3O2 ^}$。`,
  },
];

/** Formulas only, each `$…$` in one display so a document stays readable. */
const packed = (id: string, probes: string, ...formulas: string[]): MathCase => ({
  id,
  probes,
  formulas: formulas.length,
  src: formulas.map((tex) => `$$\n${tex}\n$$`).join('\n\n'),
});

export const CHEMISTRY_SYNTAX: readonly MathCase[] = [
  packed(
    'chem-syntax-bonds',
    'every \\bond form, by symbol and by number, and an orbital overlap that is a hyphen instead',
    r`\ce{A\bond{-}B\bond{=}C\bond{#}D\bond{1}E\bond{2}F\bond{3}G}`,
    r`\ce{A\bond{~}B\bond{~-}C\bond{~=}D\bond{~--}E\bond{-~-}F}`,
    r`\ce{A\bond{...}B\bond{....}C\bond{->}D\bond{<-}E\bond{<}F\bond{>}G}`,
    r`\ce{O-H...O} \quad \ce{sp^3-1s} \quad \ce{sp-s} \quad \ce{Fe-2}`
  ),
  packed(
    'chem-syntax-operators',
    'the operators mhchem spaces itself, including both spellings of ± and ≈',
    r`\ce{A + B - C = D} \quad \ce{A < B} \quad \ce{A > B} \quad \ce{A << B} \quad \ce{A >> B}`,
    r`\ce{A \pm B} \quad \ce{A +- B} \quad \ce{A \approx B} \quad \ce{A $\approx$ B} \quad \ce{\ca 5 H2O}`,
    r`\ce{A v B (v) C ^ D (^)} \quad \ce{A ... B} \quad \ce{A, B; C} \quad \ce{A,B} \quad \ce{A/B~C}`
  ),
  packed(
    'chem-syntax-arrow-modes',
    'arrow arguments switched to chemistry, math or text with C, M and T',
    r`\ce{A ->C[H2O]T[warm $x$] B ->M[x\,\ce{H2O}{y}\mathbf{x}\frac{1}{2}\alpha] C}`
  ),
  packed(
    'chem-syntax-amounts',
    'what may stand before a formula: fractions of variables, a decimal comma, tight nested math',
    r`\ce{n/2 H2O} \quad \ce{-1/2 A} \quad \ce{1,5 H2O} \quad \ce{$2n-1$ H2O} \quad \ce{x/2}`,
    r`\ce{2 2} \quad \ce{2^{(a)}} \quad \ce{$x$2} \quad \ce{2$\ce{A}$ B} \quad \ce{2$\mathbf{n}$ B} \quad \ce{2$\frac{1}{2}$ B} \quad \ce{2$\,n$ B} \quad \ce{2$\pi$ B} \quad \ce{2${D}n}$ B}`
  ),
  packed(
    'chem-syntax-subscripts',
    'everything a subscript accepts: text, chemistry, colour, commands, enumerations, fractions',
    r`\ce{A_$n$B_\alpha C_\mathbf{n}D_\frac{1}{2}}`,
    r`\ce{A_i} \quad \ce{A_{1,5}} \quad \ce{A_{0.5}} \quad \ce{A_{1/2}} \quad \ce{A_{(+)}} \quad \ce{A_{{text}}} \quad \ce{A_{${D}x}$}}`,
    r`\ce{A_{\ce{H2O}}} \quad \ce{A_{x\,y}} \quad \ce{A_{\infty}} \quad \ce{A_{\mathbf{x}}} \quad \ce{A_{\frac{1}{2}}}`,
    r`\ce{A_{\color{red}{x}}} \quad \ce{A_{\color{red}x}}`
  ),
  packed(
    'chem-syntax-superscripts',
    'the same on the right-hand superscript, where a sign is a charge and x and . have meanings of their own',
    r`\ce{A^$n+$} \quad \ce{A^\alpha} \quad \ce{A^\mathbf{n}} \quad \ce{A^\frac{1}{2}} \quad \ce{A^}`,
    r`\ce{A^{Ab}} \quad \ce{A^{1.5+}} \quad \ce{A^{1,5+}} \quad \ce{A^{$x$}} \quad \ce{A^{${D}x}$}} \quad \ce{A^{{text}}}`,
    r`\ce{A^{\ce{H2O}}} \quad \ce{A^{x\,y}} \quad \ce{A^{\circ}} \quad \ce{A^{\mathbf{x}}} \quad \ce{A^{\frac{1}{2}}}`,
    r`\ce{A^{\color{red}{x}}} \quad \ce{A^{\color{red}x}}`,
    r`\ce{+III} \quad \ce{Fe^{+III}} \quad \ce{Fe^{\pm 0}} \quad \ce{Fe^{$\pm$0}} \quad \ce{^{3} He}`
  ),
  packed(
    'chem-syntax-entities',
    'upright names, escaped braces, braced words, TeX passed through and a character with no meaning',
    r`\ce{pH = pK} \quad \ce{[\{(X2)3\}2]^3+} \quad \ce{{Gluconic Acid} + H2O2} \quad \ce{A\,B} \quad \ce{A"B}`,
    r`\ce{A{b {c d} $x$ \alpha \, \mathbf{x} \frac{1}{2} \cdot}} \quad \ce{A{b ${D}x}$}} \quad \ce{A${D}x}$}`,
    r`\ce{\frac{A}{B}} \quad \ce{\stackrel{a}{b}} \quad \ce{\color{red}Fe}`,
    r`\ce{A$x\,\ce{H2O}{y}\mathbf{x}\frac{1}{2}$}`
  ),
  packed(
    'chem-syntax-units',
    'braced, bracketed and compared quantities, and spaces at either end',
    r`\pu{(1.2 +- 0.3) kJ} \quad \pu{3 > 2} \quad \pu{{mol}} \quad \pu{12 {kg}} \quad \pu{kJ/{mol}} \quad \pu{ 12 kJ }`,
    r`\pu{5 \mu g} \quad \pu{10 \Omega} \quad \pu{95 \%} \quad \pu{J/s} \quad \pu{+1.2 V} \quad \pu{0.123456 g} \quad \pu{kJ 2/3}`
  ),
  packed(
    'chem-syntax-script-order',
    'every spelling of a script after a bare sign, after a count, before the formula and as the second script',
    r`\ce{A+^{(a)}} \quad \ce{A+^$x$} \quad \ce{A+^($x$)} \quad \ce{A+^\frac{1}{2}} \quad \ce{A+^\bar{a}} \quad \ce{A+^\alpha} \quad \ce{A+'}`,
    r`\ce{A+_$x$} \quad \ce{A+_($x$)} \quad \ce{A+_\frac{1}{2}} \quad \ce{A+_\bar{a}} \quad \ce{A+_\alpha}`,
    r`\ce{A2^{(a)}} \quad \ce{A2^$x$} \quad \ce{A2^($x$)} \quad \ce{A2^\frac{1}{2}} \quad \ce{A2^\bar{a}} \quad \ce{A2^\alpha} \quad \ce{A2'}`,
    r`\ce{A2_{2}} \quad \ce{A2_$x$} \quad \ce{A2_($x$)} \quad \ce{A2_\frac{1}{2}} \quad \ce{A2_\bar{a}} \quad \ce{A2_\alpha} \quad \ce{A_,2}`,
    r`\ce{A+2^\frac{1}{2}} \quad \ce{A+2^\bar{a}} \quad \ce{A+2^\alpha} \quad \ce{A+2^a} \quad \ce{A+2'}`,
    r`\ce{^{(a)}A} \quad \ce{^$x$A} \quad \ce{^\frac{1}{2}A} \quad \ce{^\bar{a}A} \quad \ce{^\alpha A} \quad \ce{'A}`,
    r`\ce{_{(a)}A} \quad \ce{_$x$A} \quad \ce{_($x$)A} \quad \ce{_\frac{1}{2}A} \quad \ce{_\bar{a}A} \quad \ce{_\alpha A}`,
    r`\ce{^{a}_$x$A} \quad \ce{^{a}_\frac{1}{2}A} \quad \ce{^{a}_\bar{a}A} \quad \ce{^{a}_\alpha A} \quad \ce{^^-A}`,
    r`\ce{_{a}^{(a)}A} \quad \ce{_{a}^$x$A} \quad \ce{_{a}^($x$)A} \quad \ce{_{a}^\frac{1}{2}A} \quad \ce{_{a}^\bar{a}A} \quad \ce{_{a}^\alpha A} \quad \ce{_{a}'A}`
  ),
  packed(
    'chem-syntax-tight-signs',
    'signs and hyphens with nothing around them: charge, bond, hyphen or operator by what precedes them',
    r`\ce{2-butanol} \quad \ce{2 -A} \quad \ce{A2+} \quad \ce{A+-} \quad \ce{A+2-} \quad \ce{A+2+} \quad \ce{A^{a}-}`,
    r`\ce{A+-sp} \quad \ce{A2++} \quad \ce{_2-A} \quad \ce{--} \quad \ce{-+}`
  ),
  packed(
    'chem-syntax-tight-arrows',
    'arrows with no space around them, and what may touch the head',
    r`\ce{A->B} \quad \ce{2->B} \quad \ce{A->(B)} \quad \ce{A->\alpha} \quad \ce{A->\bar{a}} \quad \ce{A->\binom{1}{2}}`,
    r`\begin{aligned} \ce{A->&B} \end{aligned}`
  ),
  packed('chem-syntax-tripledash', 'the third command mhchem defines, used by the ~ bonds', r`A \tripledash B`),
];

/** Grammar mhchem accepts and translates into TeX that KaTeX rejects: the
 *  colour arrives as `\color{\red}`. Their source must stay visible. */
export const CHEMISTRY_UNSUPPORTED: readonly MathCase[] = [
  packed(
    'chem-unsupported-color',
    'a colour given as a command, in a formula and in both scripts',
    r`\ce{\color\red{Fe}}`,
    r`\ce{A_{\color\red{x}}}`,
    r`\ce{A^{\color\red{x}}}`
  ),
];

/** What no input reaches, with the reason. The gate fails if one is reached
 *  after all, and if the installed version stops defining it. */
export const CHEMISTRY_UNREACHABLE: Readonly<Record<string, string>> = {
  'oxidation ${(...)}$ in *':
    'the oxidation machine only receives text matching `oxidation$` or `d-oxidation$`, and neither admits `${`',
  'ce $...$ in as|o': 'the rule before it matches the same pattern in both states',
  'ce -$ in q': 'the rule before it, for o and q, matches the same pattern',
  'output space': 'no action emits this type; \\pu emits pu-space-1 and pu-space-2',
  'output ^': 'no action emits this type; a lone ^ is an operator',
  'output v': 'no action emits this type; a lone v is an operator',
};
