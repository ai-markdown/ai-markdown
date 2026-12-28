/**
 * GENERATED FILE — DO NOT EDIT.
 *
 * Re-derive with `pnpm --filter @bench/corpus generate:math`.
 * `pnpm --filter @bench/corpus validate` fails if this file and the
 * installed KaTeX have drifted apart.
 *
 * Derived from KaTeX 0.18.10's own tables and then filtered by
 * rendering every candidate with `throwOnError`. Coverage below is what
 * survived out of the distinct public names; `excluded.json` lists what
 * is left out: private names, and four commands that show nothing. The gate
 * accepts nothing else there.
 *
 *   math symbols    468 of  468
 *   text symbols     68 of   68
 *   characters     2514 of 2514
 *   functions       275 of  275
 *   macros          284 of  284
 *   environments     33 of   33
 */

export const KATEX_VERSION = '0.18.10';

/** Every math-mode symbol KaTeX defines, grouped into inline formulas. */
export const MATH_SYMBOLS: readonly string[] = [
  `{\\equiv} \\quad {\\prec} \\quad {\\succ} \\quad {\\sim} \\quad {\\perp} \\quad {\\preceq} \\quad {\\succeq} \\quad {\\simeq} \\quad {\\mid} \\quad {\\ll} \\quad {\\gg} \\quad {\\asymp}`,
  `{\\parallel} \\quad {\\bowtie} \\quad {\\smile} \\quad {\\sqsubseteq} \\quad {\\sqsupseteq} \\quad {\\doteq} \\quad {\\frown} \\quad {\\ni} \\quad {\\propto} \\quad {\\vdash} \\quad {\\dashv} \\quad {\\owns}`,
  `{\\ldotp} \\quad {\\cdotp} \\quad {\\#} \\quad {\\&} \\quad {\\aleph} \\quad {\\forall} \\quad {\\hbar} \\quad {\\exists} \\quad {\\nabla} \\quad {\\flat} \\quad {\\ell} \\quad {\\natural}`,
  `{\\clubsuit} \\quad {\\wp} \\quad {\\sharp} \\quad {\\diamondsuit} \\quad {\\Re} \\quad {\\heartsuit} \\quad {\\Im} \\quad {\\spadesuit} \\quad {\\S} \\quad {\\P} \\quad {\\dag} \\quad {\\ddag}`,
  `{\\rmoustache} \\quad {\\lmoustache} \\quad {\\rgroup} \\quad {\\lgroup} \\quad {\\mp} \\quad {\\ominus} \\quad {\\uplus} \\quad {\\sqcap} \\quad {\\ast} \\quad {\\sqcup} \\quad {\\bigcirc} \\quad {\\bullet}`,
  `{\\ddagger} \\quad {\\wr} \\quad {\\amalg} \\quad {\\And} \\quad {\\longleftarrow} \\quad {\\Leftarrow} \\quad {\\Longleftarrow} \\quad {\\longrightarrow} \\quad {\\Rightarrow} \\quad {\\Longrightarrow} \\quad {\\leftrightarrow} \\quad {\\longleftrightarrow}`,
  `{\\Leftrightarrow} \\quad {\\Longleftrightarrow} \\quad {\\mapsto} \\quad {\\longmapsto} \\quad {\\nearrow} \\quad {\\hookleftarrow} \\quad {\\hookrightarrow} \\quad {\\searrow} \\quad {\\leftharpoonup} \\quad {\\rightharpoonup} \\quad {\\swarrow} \\quad {\\leftharpoondown}`,
  `{\\rightharpoondown} \\quad {\\nwarrow} \\quad {\\rightleftharpoons} \\quad {\\nless} \\quad {\\lneq} \\quad {\\lneqq} \\quad {\\lnsim} \\quad {\\lnapprox} \\quad {\\nprec} \\quad {\\npreceq} \\quad {\\precnsim} \\quad {\\precnapprox}`,
  `{\\nsim} \\quad {\\nmid} \\quad {\\nvdash} \\quad {\\nvDash} \\quad {\\ntriangleleft} \\quad {\\ntrianglelefteq} \\quad {\\subsetneq} \\quad {\\subsetneqq} \\quad {\\ngtr} \\quad {\\gneq} \\quad {\\gneqq} \\quad {\\gnsim}`,
  `{\\gnapprox} \\quad {\\nsucc} \\quad {\\nsucceq} \\quad {\\succnsim} \\quad {\\succnapprox} \\quad {\\ncong} \\quad {\\nparallel} \\quad {\\nVDash} \\quad {\\ntriangleright} \\quad {\\ntrianglerighteq} \\quad {\\supsetneq} \\quad {\\supsetneqq}`,
  `{\\nVdash} \\quad {\\precneqq} \\quad {\\succneqq} \\quad {\\unlhd} \\quad {\\unrhd} \\quad {\\nleftarrow} \\quad {\\nrightarrow} \\quad {\\nLeftarrow} \\quad {\\nRightarrow} \\quad {\\nleftrightarrow} \\quad {\\nLeftrightarrow} \\quad {\\vartriangle}`,
  `{\\hslash} \\quad {\\triangledown} \\quad {\\lozenge} \\quad {\\circledS} \\quad {\\circledR} \\quad {\\measuredangle} \\quad {\\nexists} \\quad {\\mho} \\quad {\\Finv} \\quad {\\Game} \\quad {\\backprime} \\quad {\\blacktriangle}`,
  `{\\blacktriangledown} \\quad {\\blacksquare} \\quad {\\blacklozenge} \\quad {\\bigstar} \\quad {\\sphericalangle} \\quad {\\complement} \\quad {\\eth} \\quad {\\diagup} \\quad {\\diagdown} \\quad {\\square} \\quad {\\Box} \\quad {\\Diamond}`,
  `{\\yen} \\quad {\\checkmark} \\quad {\\beth} \\quad {\\daleth} \\quad {\\gimel} \\quad {\\digamma} \\quad {\\varkappa} \\quad {\\leqq} \\quad {\\leqslant} \\quad {\\eqslantless} \\quad {\\lesssim} \\quad {\\lessapprox}`,
  `{\\approxeq} \\quad {\\lessdot} \\quad {\\lll} \\quad {\\lessgtr} \\quad {\\lesseqgtr} \\quad {\\lesseqqgtr} \\quad {\\doteqdot} \\quad {\\risingdotseq} \\quad {\\fallingdotseq} \\quad {\\backsim} \\quad {\\backsimeq} \\quad {\\subseteqq}`,
  `{\\Subset} \\quad {\\sqsubset} \\quad {\\preccurlyeq} \\quad {\\curlyeqprec} \\quad {\\precsim} \\quad {\\precapprox} \\quad {\\vartriangleleft} \\quad {\\trianglelefteq} \\quad {\\vDash} \\quad {\\Vvdash} \\quad {\\smallsmile} \\quad {\\smallfrown}`,
  `{\\bumpeq} \\quad {\\Bumpeq} \\quad {\\geqq} \\quad {\\geqslant} \\quad {\\eqslantgtr} \\quad {\\gtrsim} \\quad {\\gtrapprox} \\quad {\\gtrdot} \\quad {\\ggg} \\quad {\\gtrless} \\quad {\\gtreqless} \\quad {\\gtreqqless}`,
  `{\\eqcirc} \\quad {\\circeq} \\quad {\\triangleq} \\quad {\\thicksim} \\quad {\\thickapprox} \\quad {\\supseteqq} \\quad {\\Supset} \\quad {\\sqsupset} \\quad {\\succcurlyeq} \\quad {\\curlyeqsucc} \\quad {\\succsim} \\quad {\\succapprox}`,
  `{\\vartriangleright} \\quad {\\trianglerighteq} \\quad {\\Vdash} \\quad {\\shortmid} \\quad {\\shortparallel} \\quad {\\between} \\quad {\\pitchfork} \\quad {\\varpropto} \\quad {\\blacktriangleleft} \\quad {\\therefore} \\quad {\\backepsilon} \\quad {\\blacktriangleright}`,
  `{\\because} \\quad {\\llless} \\quad {\\gggtr} \\quad {\\lhd} \\quad {\\rhd} \\quad {\\eqsim} \\quad {\\Join} \\quad {\\Doteq} \\quad {\\dotplus} \\quad {\\smallsetminus} \\quad {\\Cap} \\quad {\\Cup}`,
  `{\\doublebarwedge} \\quad {\\boxminus} \\quad {\\boxplus} \\quad {\\divideontimes} \\quad {\\ltimes} \\quad {\\rtimes} \\quad {\\leftthreetimes} \\quad {\\rightthreetimes} \\quad {\\curlywedge} \\quad {\\curlyvee} \\quad {\\circleddash} \\quad {\\circledast}`,
  `{\\centerdot} \\quad {\\intercal} \\quad {\\doublecap} \\quad {\\doublecup} \\quad {\\boxtimes} \\quad {\\dashrightarrow} \\quad {\\dashleftarrow} \\quad {\\leftleftarrows} \\quad {\\leftrightarrows} \\quad {\\Lleftarrow} \\quad {\\twoheadleftarrow} \\quad {\\leftarrowtail}`,
  `{\\looparrowleft} \\quad {\\leftrightharpoons} \\quad {\\curvearrowleft} \\quad {\\circlearrowleft} \\quad {\\Lsh} \\quad {\\upuparrows} \\quad {\\upharpoonleft} \\quad {\\downharpoonleft} \\quad {\\origof} \\quad {\\imageof} \\quad {\\multimap} \\quad {\\leftrightsquigarrow}`,
  `{\\rightrightarrows} \\quad {\\rightleftarrows} \\quad {\\twoheadrightarrow} \\quad {\\rightarrowtail} \\quad {\\looparrowright} \\quad {\\curvearrowright} \\quad {\\circlearrowright} \\quad {\\Rsh} \\quad {\\downdownarrows} \\quad {\\upharpoonright} \\quad {\\downharpoonright} \\quad {\\rightsquigarrow}`,
  `{\\leadsto} \\quad {\\Rrightarrow} \\quad {\\restriction} \\quad {\\$} \\quad {\\%} \\quad {\\_} \\quad {\\angle} \\quad {\\infty} \\quad {\\prime} \\quad {\\triangle} \\quad {\\Gamma} \\quad {\\Delta}`,
  `{\\Theta} \\quad {\\Lambda} \\quad {\\Xi} \\quad {\\Pi} \\quad {\\Sigma} \\quad {\\Upsilon} \\quad {\\Phi} \\quad {\\Psi} \\quad {\\Omega} \\quad {\\neg} \\quad {\\lnot} \\quad {\\top}`,
  `{\\bot} \\quad {\\emptyset} \\quad {\\varnothing} \\quad {\\alpha} \\quad {\\beta} \\quad {\\gamma} \\quad {\\delta} \\quad {\\epsilon} \\quad {\\zeta} \\quad {\\eta} \\quad {\\theta} \\quad {\\iota}`,
  `{\\kappa} \\quad {\\lambda} \\quad {\\mu} \\quad {\\nu} \\quad {\\xi} \\quad {\\omicron} \\quad {\\pi} \\quad {\\rho} \\quad {\\sigma} \\quad {\\tau} \\quad {\\upsilon} \\quad {\\phi}`,
  `{\\chi} \\quad {\\psi} \\quad {\\omega} \\quad {\\varepsilon} \\quad {\\vartheta} \\quad {\\varpi} \\quad {\\varrho} \\quad {\\varsigma} \\quad {\\varphi} \\quad {\\cdot} \\quad {\\circ} \\quad {\\div}`,
  `{\\pm} \\quad {\\times} \\quad {\\cap} \\quad {\\cup} \\quad {\\setminus} \\quad {\\land} \\quad {\\lor} \\quad {\\wedge} \\quad {\\vee} \\quad {\\surd} \\quad {\\langle} \\quad {\\lvert}`,
  `{\\lVert} \\quad {\\rangle} \\quad {\\rvert} \\quad {\\rVert} \\quad {\\approx} \\quad {\\cong} \\quad {\\ge} \\quad {\\geq} \\quad {\\gets} \\quad {\\gt} \\quad {\\in} \\quad {\\subset}`,
  `{\\supset} \\quad {\\subseteq} \\quad {\\supseteq} \\quad {\\nsubseteq} \\quad {\\nsupseteq} \\quad {\\models} \\quad {\\leftarrow} \\quad {\\le} \\quad {\\leq} \\quad {\\lt} \\quad {\\rightarrow} \\quad {\\to}`,
  `{\\ngeq} \\quad {\\nleq} \\quad {\\  x} \\quad {\\space x} \\quad {\\nobreakspace x} \\quad {\\nobreak x} \\quad {\\allowbreak x} \\quad {\\barwedge} \\quad {\\veebar} \\quad {\\odot} \\quad {\\oplus} \\quad {\\otimes}`,
  `{\\partial} \\quad {\\oslash} \\quad {\\circledcirc} \\quad {\\boxdot} \\quad {\\bigtriangleup} \\quad {\\bigtriangledown} \\quad {\\dagger} \\quad {\\diamond} \\quad {\\star} \\quad {\\triangleleft} \\quad {\\triangleright} \\quad {\\{}`,
  `{\\}} \\quad {\\lbrace} \\quad {\\rbrace} \\quad {\\lbrack} \\quad {\\rbrack} \\quad {\\lparen} \\quad {\\rparen} \\quad {\\lfloor} \\quad {\\rfloor} \\quad {\\lceil} \\quad {\\rceil} \\quad {\\backslash}`,
  `{\\vert} \\quad {\\|} \\quad {\\Vert} \\quad {\\uparrow} \\quad {\\Uparrow} \\quad {\\downarrow} \\quad {\\Downarrow} \\quad {\\updownarrow} \\quad {\\Updownarrow} \\quad {\\coprod} \\quad {\\bigvee} \\quad {\\bigwedge}`,
  `{\\biguplus} \\quad {\\bigcap} \\quad {\\bigcup} \\quad {\\int} \\quad {\\intop} \\quad {\\iint} \\quad {\\iiint} \\quad {\\prod} \\quad {\\sum} \\quad {\\bigotimes} \\quad {\\bigoplus} \\quad {\\bigodot}`,
  `{\\oint} \\quad {\\oiint} \\quad {\\oiiint} \\quad {\\bigsqcup} \\quad {\\smallint} \\quad {\\mathellipsis} \\quad {\\ldots} \\quad {\\ddots} \\quad {\\varvdots} \\quad {\\acute{x}} \\quad {\\grave{x}} \\quad {\\ddot{x}}`,
  `{\\tilde{x}} \\quad {\\bar{x}} \\quad {\\breve{x}} \\quad {\\check{x}} \\quad {\\hat{x}} \\quad {\\vec{x}} \\quad {\\dot{x}} \\quad {\\mathring{x}} \\quad {\\degree} \\quad {\\pounds} \\quad {\\mathsterling} \\quad {\\maltese}`,
];

/** Every CHARACTER KaTeX accepts as input, in math and in \text{}. */
export const LITERAL_CHARS: readonly string[] = [
  `{*} \\quad {+} \\quad {-} \\quad {?} \\quad {!} \\quad {=} \\quad {:} \\quad {>} \\quad {<} \\quad {,} \\quad {;} \\quad {[} \\quad {]} \\quad {(} \\quad {)} \\quad {|} \\quad {/} \\quad {@} \\quad {.} \\quad {"} \\quad {\\text{ }} \\quad {\\text{[}} \\quad {\\text{]}} \\quad {\\text{<}}`,
  `{\\text{>}} \\quad {\\text{|}} \\quad {\\text{--}} \\quad {\\text{---}} \\quad {\\text{'}} \\quad {\\text{''}} \\quad {\\text{!}} \\quad {\\text{@}} \\quad {\\text{*}} \\quad {\\text{(}} \\quad {\\text{)}} \\quad {\\text{-}} \\quad {\\text{=}} \\quad {\\text{+}} \\quad {\\text{"}} \\quad {\\text{;}} \\quad {\\text{:}} \\quad {\\text{?}} \\quad {\\text{/}} \\quad {\\text{.}} \\quad {\\text{,}} \\quad {~} \\quad {\\text{~}} \\quad {\\text{$x$}} \\quad {\\text{x̀x}}`,
  `{x + y} \\quad {\`}`,
  `{x + y} \\quad {\\text{\`}}`,
  `{x + y} \\quad {\\text{\`\`}}`,
  `x + 0 + 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + A + B + C + D + E + F + G + H + I + J + K + L + M + N + O + P + Q + R + S + T + U + V`,
  `x + W + X + Y + Z + a + b + c + d + e + f + g + h + i + j + k + l + m + n + o + p + q + r + s + t + u + v + w + x + y + z`,
  `x = ≡≺≻∼⪯⪰≃∣≪≫≍⋈⌣⊑⊒≐⌢∋∝⊢⊣·ℵ∀ℏ∃∇♭ℓ♮♣℘`,
  `x = ♯♢ℜ♡ℑ♠§¶⎱⎰⟯⟮∓⊖⊎⊓⊔◯∙≀⟵⇐⟸⟶⇒⟹↔⟷⇔⟺↦⟼`,
  `x = ↗↩↪↘↼⇀↙↽⇁↖⇌≮⪇≨⋦⪉⊀⋠⋨⪹≁∤⊬⊭⋬⊊⫋≯⪈≩⋧⪊`,
  `x = ⊁⋡⋩⪺≆∦⊯⋭⊋⫌⊮⪵⪶↚↛⇍⇏↮⇎∡Ⅎ⅁∢∁ð¥✓ℶℸℷϝ┌`,
  `x = ┐└┘≦⩽⪕≲⪅≊⋘≶⋚⪋≓≒∽⋍⫅⋐⊏≼⋞≾⪷⊨⊪≏≎≧⩾⪖≳`,
  `x = ⪆⋙≷⋛⪌≖≗≜⫆⋑⊐≽⋟≿⪸⊩≬⋔∴∵≂≑∔⋒⋓⩞⊟⊞⋇⋉⋊⋋`,
  `x = ⋌⋏⋎⊝⊛⊺⊠⇢⇠⇇⇆⇚↞↢↫⇋↶↺↰⇈↿⇃⊶⊷⊸↭⇉⇄↠↣↬↷`,
  `x = ↻↱⇊↾⇂⇝⇛∠∞ΓΔΘΛΞΠΣΥΦΨΩΑΒΕΖΗΙΚΜΝΟΡΤ`,
  `x = Χ¬αβγδϵζηθικλμνξοπρστυϕχψωεϑϖϱςφ`,
  `x = ∗−⋅∘÷±×∩∪∖∧∨⟨⟩≈≅≥∈⊂⊃⊆⊇⊈⊉←≤→≱≰⊼⊻⊙`,
  `x = ⊕⊗∂⊘⊚⊡⌊⌋⌈⌉↑⇑↓⇓↕⇕…⋯⋱ıȷ°£ℂℍℕℙℚℝℤℎ𝐀`,
  `x = 𝐴𝑨𝔄𝕬𝖠𝗔𝘈𝙰𝔸𝒜𝐁𝐵𝑩𝔅𝕭𝖡𝗕𝘉𝙱𝔹𝒝𝐂𝐶𝑪𝔆𝕮𝖢𝗖𝘊𝙲𝔺𝒞`,
  `x = 𝐃𝐷𝑫𝔇𝕯𝖣𝗗𝘋𝙳𝔻𝒟𝐄𝐸𝑬𝔈𝕰𝖤𝗘𝘌𝙴𝔼𝒠𝐅𝐹𝑭𝔉𝕱𝖥𝗙𝘍𝙵𝔽`,
  `x = 𝒡𝐆𝐺𝑮𝔊𝕲𝖦𝗚𝘎𝙶𝔾𝒢𝐇𝐻𝑯𝔋𝕳𝖧𝗛𝘏𝙷𝔿𝒣𝐈𝐼𝑰𝔌𝕴𝖨𝗜𝘐𝙸`,
  `x = 𝕀𝒤𝐉𝐽𝑱𝔍𝕵𝖩𝗝𝘑𝙹𝕁𝒥𝐊𝐾𝑲𝔎𝕶𝖪𝗞𝘒𝙺𝕂𝒦𝐋𝐿𝑳𝔏𝕷𝖫𝗟𝘓`,
  `x = 𝙻𝕃𝒧𝐌𝑀𝑴𝔐𝕸𝖬𝗠𝘔𝙼𝕄𝒨𝐍𝑁𝑵𝔑𝕹𝖭𝗡𝘕𝙽𝕅𝒩𝐎𝑂𝑶𝔒𝕺𝖮𝗢`,
  `x = 𝘖𝙾𝕆𝒪𝐏𝑃𝑷𝔓𝕻𝖯𝗣𝘗𝙿𝕇𝒫𝐐𝑄𝑸𝔔𝕼𝖰𝗤𝘘𝚀𝕈𝒬𝐑𝑅𝑹𝔕𝕽𝖱`,
  `x = 𝗥𝘙𝚁𝕉𝒭𝐒𝑆𝑺𝔖𝕾𝖲𝗦𝘚𝚂𝕊𝒮𝐓𝑇𝑻𝔗𝕿𝖳𝗧𝘛𝚃𝕋𝒯𝐔𝑈𝑼𝔘𝖀`,
  `x = 𝖴𝗨𝘜𝚄𝕌𝒰𝐕𝑉𝑽𝔙𝖁𝖵𝗩𝘝𝚅𝕍𝒱𝐖𝑊𝑾𝔚𝖂𝖶𝗪𝘞𝚆𝕎𝒲𝐗𝑋𝑿𝔛`,
  `x = 𝖃𝖷𝗫𝘟𝚇𝕏𝒳𝐘𝑌𝒀𝔜𝖄𝖸𝗬𝘠𝚈𝕐𝒴𝐙𝑍𝒁𝔝𝖅𝖹𝗭𝘡𝚉𝕑𝒵𝐚𝑎𝒂`,
  `x = 𝔞𝖆𝖺𝗮𝘢𝚊𝐛𝑏𝒃𝔟𝖇𝖻𝗯𝘣𝚋𝐜𝑐𝒄𝔠𝖈𝖼𝗰𝘤𝚌𝐝𝑑𝒅𝔡𝖉𝖽𝗱𝘥`,
  `x = 𝚍𝐞𝑒𝒆𝔢𝖊𝖾𝗲𝘦𝚎𝐟𝑓𝒇𝔣𝖋𝖿𝗳𝘧𝚏𝐠𝑔𝒈𝔤𝖌𝗀𝗴𝘨𝚐𝐡𝑕𝒉𝔥`,
  `x = 𝖍𝗁𝗵𝘩𝚑𝐢𝑖𝒊𝔦𝖎𝗂𝗶𝘪𝚒𝐣𝑗𝒋𝔧𝖏𝗃𝗷𝘫𝚓𝐤𝑘𝒌𝔨𝖐𝗄𝗸𝘬𝚔`,
  `x = 𝐥𝑙𝒍𝔩𝖑𝗅𝗹𝘭𝚕𝐦𝑚𝒎𝔪𝖒𝗆𝗺𝘮𝚖𝐧𝑛𝒏𝔫𝖓𝗇𝗻𝘯𝚗𝐨𝑜𝒐𝔬𝖔`,
  `x = 𝗈𝗼𝘰𝚘𝐩𝑝𝒑𝔭𝖕𝗉𝗽𝘱𝚙𝐪𝑞𝒒𝔮𝖖𝗊𝗾𝘲𝚚𝐫𝑟𝒓𝔯𝖗𝗋𝗿𝘳𝚛𝐬`,
  `x = 𝑠𝒔𝔰𝖘𝗌𝘀𝘴𝚜𝐭𝑡𝒕𝔱𝖙𝗍𝘁𝘵𝚝𝐮𝑢𝒖𝔲𝖚𝗎𝘂𝘶𝚞𝐯𝑣𝒗𝔳𝖛𝗏`,
  `x = 𝘃𝘷𝚟𝐰𝑤𝒘𝔴𝖜𝗐𝘄𝘸𝚠𝐱𝑥𝒙𝔵𝖝𝗑𝘅𝘹𝚡𝐲𝑦𝒚𝔶𝖞𝗒𝘆𝘺𝚢𝐳𝑧`,
  `x = 𝒛𝔷𝖟𝗓𝘇𝘻𝚣𝕜𝟎𝟢𝟬𝟶𝟏𝟣𝟭𝟷𝟐𝟤𝟮𝟸𝟑𝟥𝟯𝟹𝟒𝟦𝟰𝟺𝟓𝟧𝟱𝟻`,
  `x = 𝟔𝟨𝟲𝟼𝟕𝟩𝟳𝟽𝟖𝟪𝟴𝟾𝟗𝟫𝟵𝟿ÐÞþáàäǟãāăắằẵǎâấ`,
  `x = ầẫȧǡåǻḃćčĉċďḋéèëẽēḗḕĕěêếềễėḟǵḡğǧ`,
  `x = ĝġḧȟĥḣíìïḯĩīĭǐîǰĵḱǩĺľḿṁńǹñňṅóòöȫ`,
  `x = õṍṏȭōṓṑŏǒôốồỗȯȱṕṗŕřṙśṥšṧŝṡẗťṫúùü`,
  `x = ǘǜǖǚũṹūṻŭǔûůṽẃẁẅŵẇẘẍẋýỳÿỹȳŷẏẙźžẑ`,
  `x = żÁÀÄǞÃĀĂẮẰẴǍÂẤẦẪȦǠÅǺḂĆČĈĊĎḊÉÈËẼĒ`,
  `x = ḖḔĔĚÊẾỀỄĖḞǴḠĞǦĜĠḦȞĤḢÍÌÏḮĨĪĬǏÎİĴḰ`,
  `x = ǨĹĽḾṀŃǸÑŇṄÓÒÖȪÕṌṎȬŌṒṐŎǑÔỐỒỖȮȰṔṖŔ`,
  `x = ŘṘŚṤŠṦŜṠŤṪÚÙÜǗǛǕǙŨṸŪṺŬǓÛŮṼẂẀẄŴẆẌ`,
  `x = ẊÝỲŸỸȲŶẎŹŽẐŻάὰᾱᾰέὲήὴίὶϊΐῒῑῐόὸύὺϋ`,
  `x = ΰῢῡῠώὼΎῪΫῩῨΏῺℬℰℱℋℐℒℳℛℭℌℨ≠∉≘≙≚≛≝≞`,
  `x = ≟⟂‼∌⌜⌝⌞⌟©®⋮∷∹≔≕⩴⟦⟧↤⦃⦄⦵∏∐∑⋀⋁⋂⋃⨀⨁⨂`,
  `x = ⨄⨆∫∬∭∮∯∰`,
  `\\text{0123456789·ð¥…ıȷßæœøÆŒØ–—‘’“”°£A}`,
  `\\text{BCDEFGHIJKLMNOPQRSTUVWXYZabcdefg}`,
  `\\text{hijklmnopqrstuvwxyzℂℍℕℙℚℝℤℎ𝐀𝐴𝑨𝔄𝕬}`,
  `\\text{𝖠𝗔𝘈𝙰𝔸𝒜𝐁𝐵𝑩𝔅𝕭𝖡𝗕𝘉𝙱𝔹𝒝𝐂𝐶𝑪𝔆𝕮𝖢𝗖𝘊𝙲𝔺𝒞𝐃𝐷𝑫𝔇}`,
  `\\text{𝕯𝖣𝗗𝘋𝙳𝔻𝒟𝐄𝐸𝑬𝔈𝕰𝖤𝗘𝘌𝙴𝔼𝒠𝐅𝐹𝑭𝔉𝕱𝖥𝗙𝘍𝙵𝔽𝒡𝐆𝐺𝑮}`,
  `\\text{𝔊𝕲𝖦𝗚𝘎𝙶𝔾𝒢𝐇𝐻𝑯𝔋𝕳𝖧𝗛𝘏𝙷𝔿𝒣𝐈𝐼𝑰𝔌𝕴𝖨𝗜𝘐𝙸𝕀𝒤𝐉𝐽}`,
  `\\text{𝑱𝔍𝕵𝖩𝗝𝘑𝙹𝕁𝒥𝐊𝐾𝑲𝔎𝕶𝖪𝗞𝘒𝙺𝕂𝒦𝐋𝐿𝑳𝔏𝕷𝖫𝗟𝘓𝙻𝕃𝒧𝐌}`,
  `\\text{𝑀𝑴𝔐𝕸𝖬𝗠𝘔𝙼𝕄𝒨𝐍𝑁𝑵𝔑𝕹𝖭𝗡𝘕𝙽𝕅𝒩𝐎𝑂𝑶𝔒𝕺𝖮𝗢𝘖𝙾𝕆𝒪}`,
  `\\text{𝐏𝑃𝑷𝔓𝕻𝖯𝗣𝘗𝙿𝕇𝒫𝐐𝑄𝑸𝔔𝕼𝖰𝗤𝘘𝚀𝕈𝒬𝐑𝑅𝑹𝔕𝕽𝖱𝗥𝘙𝚁𝕉}`,
  `\\text{𝒭𝐒𝑆𝑺𝔖𝕾𝖲𝗦𝘚𝚂𝕊𝒮𝐓𝑇𝑻𝔗𝕿𝖳𝗧𝘛𝚃𝕋𝒯𝐔𝑈𝑼𝔘𝖀𝖴𝗨𝘜𝚄}`,
  `\\text{𝕌𝒰𝐕𝑉𝑽𝔙𝖁𝖵𝗩𝘝𝚅𝕍𝒱𝐖𝑊𝑾𝔚𝖂𝖶𝗪𝘞𝚆𝕎𝒲𝐗𝑋𝑿𝔛𝖃𝖷𝗫𝘟}`,
  `\\text{𝚇𝕏𝒳𝐘𝑌𝒀𝔜𝖄𝖸𝗬𝘠𝚈𝕐𝒴𝐙𝑍𝒁𝔝𝖅𝖹𝗭𝘡𝚉𝕑𝒵𝐚𝑎𝒂𝔞𝖆𝖺𝗮}`,
  `\\text{𝘢𝚊𝐛𝑏𝒃𝔟𝖇𝖻𝗯𝘣𝚋𝐜𝑐𝒄𝔠𝖈𝖼𝗰𝘤𝚌𝐝𝑑𝒅𝔡𝖉𝖽𝗱𝘥𝚍𝐞𝑒𝒆}`,
  `\\text{𝔢𝖊𝖾𝗲𝘦𝚎𝐟𝑓𝒇𝔣𝖋𝖿𝗳𝘧𝚏𝐠𝑔𝒈𝔤𝖌𝗀𝗴𝘨𝚐𝐡𝑕𝒉𝔥𝖍𝗁𝗵𝘩}`,
  `\\text{𝚑𝐢𝑖𝒊𝔦𝖎𝗂𝗶𝘪𝚒𝐣𝑗𝒋𝔧𝖏𝗃𝗷𝘫𝚓𝐤𝑘𝒌𝔨𝖐𝗄𝗸𝘬𝚔𝐥𝑙𝒍𝔩}`,
  `\\text{𝖑𝗅𝗹𝘭𝚕𝐦𝑚𝒎𝔪𝖒𝗆𝗺𝘮𝚖𝐧𝑛𝒏𝔫𝖓𝗇𝗻𝘯𝚗𝐨𝑜𝒐𝔬𝖔𝗈𝗼𝘰𝚘}`,
  `\\text{𝐩𝑝𝒑𝔭𝖕𝗉𝗽𝘱𝚙𝐪𝑞𝒒𝔮𝖖𝗊𝗾𝘲𝚚𝐫𝑟𝒓𝔯𝖗𝗋𝗿𝘳𝚛𝐬𝑠𝒔𝔰𝖘}`,
  `\\text{𝗌𝘀𝘴𝚜𝐭𝑡𝒕𝔱𝖙𝗍𝘁𝘵𝚝𝐮𝑢𝒖𝔲𝖚𝗎𝘂𝘶𝚞𝐯𝑣𝒗𝔳𝖛𝗏𝘃𝘷𝚟𝐰}`,
  `\\text{𝑤𝒘𝔴𝖜𝗐𝘄𝘸𝚠𝐱𝑥𝒙𝔵𝖝𝗑𝘅𝘹𝚡𝐲𝑦𝒚𝔶𝖞𝗒𝘆𝘺𝚢𝐳𝑧𝒛𝔷𝖟𝗓}`,
  `\\text{𝘇𝘻𝚣𝕜𝟎𝟢𝟬𝟶𝟏𝟣𝟭𝟷𝟐𝟤𝟮𝟸𝟑𝟥𝟯𝟹𝟒𝟦𝟰𝟺𝟓𝟧𝟱𝟻𝟔𝟨𝟲𝟼}`,
  `\\text{𝟕𝟩𝟳𝟽𝟖𝟪𝟴𝟾𝟗𝟫𝟵𝟿ÐÞþáàäǟãāăắằẵǎâấầẫȧǡ}`,
  `\\text{åǻḃćḉčĉċçďḋḑéèëẽēḗḕĕḝěêếềễėȩḟǵḡğ}`,
  `\\text{ǧĝġģḧȟĥḣḩíìïḯĩīĭǐîǰĵḱǩķĺľļḿṁńǹñň}`,
  `\\text{ṅņóòöȫõṍṏȭōṓṑŏǒôốồỗȯȱőṕṗŕřṙŗśṥšṧ}`,
  `\\text{ŝṡşẗťṫţúùüǘǜǖǚũṹūṻŭǔûůűṽẃẁẅŵẇẘẍẋ}`,
  `\\text{ýỳÿỹȳŷẏẙźžẑżÁÀÄǞÃĀĂẮẰẴǍÂẤẦẪȦǠÅǺḂ}`,
  `\\text{ĆḈČĈĊÇĎḊḐÉÈËẼĒḖḔĔḜĚÊẾỀỄĖȨḞǴḠĞǦĜĠ}`,
  `\\text{ĢḦȞĤḢḨÍÌÏḮĨĪĬǏÎİĴḰǨĶĹĽĻḾṀŃǸÑŇṄŅÓ}`,
  `\\text{ÒÖȪÕṌṎȬŌṒṐŎǑÔỐỒỖȮȰŐṔṖŔŘṘŖŚṤŠṦŜṠŞ}`,
  `\\text{ŤṪŢÚÙÜǗǛǕǙŨṸŪṺŬǓÛŮŰṼẂẀẄŴẆẌẊÝỲŸỸȲ}`,
  `\\text{ŶẎŹŽẐŻάὰᾱᾰέὲήὴίὶϊΐῒῑῐόὸύὺϋΰῢῡῠώὼ}`,
  `\\text{ΎῪΫῩῨΏῺ©®⋮ЀԱऄႠ々一Ａ가}`,
  `y = x₊₋₌₍₎₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ`,
  `y = xᵦᵧᵨᵩᵪ`,
  `y = x⁺⁻⁼⁽⁾⁰¹²³⁴⁵⁶⁷⁸⁹ᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁ`,
  `y = xⱽᵂᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᵝᵞᵟᵠᵡ`,
  `y = xᶿ`,
];

/** Every text-mode symbol, each already wrapped in \text{}. */
export const TEXT_SYMBOLS: readonly string[] = [
  `{\\text{\\#}} \\quad {\\text{\\&}} \\quad {\\text{\\S}} \\quad {\\text{\\P}} \\quad {\\text{\\dag}} \\quad {\\text{\\textdagger}} \\quad {\\text{\\ddag}} \\quad {\\text{\\textdaggerdbl}} \\quad {\\text{\\circledR}} \\quad {\\text{\\yen}} \\quad {\\text{\\checkmark}} \\quad {\\text{\\$}}`,
  `{\\text{\\textdollar}} \\quad {\\text{\\%}} \\quad {\\text{\\_}} \\quad {\\text{\\textunderscore}} \\quad {\\text{\\ } x} \\quad {\\text{\\space} x} \\quad {\\text{\\nobreakspace} x} \\quad {\\text{\\{}} \\quad {\\text{\\textbraceleft}} \\quad {\\text{\\}}} \\quad {\\text{\\textbraceright}} \\quad {\\text{\\lbrack}}`,
  `{\\text{\\rbrack}} \\quad {\\text{\\textless}} \\quad {\\text{\\textgreater}} \\quad {\\text{\\textbar}} \\quad {\\text{\\textbardbl}} \\quad {\\text{\\textasciitilde}} \\quad {\\text{\\textbackslash}} \\quad {\\text{\\textasciicircum}} \\quad {\\text{\\textellipsis}} \\quad {\\text{\\ldots}} \\quad {\\text{\\varvdots}} \\quad {\\text{\\i}}`,
  `{\\text{\\j}} \\quad {\\text{\\ss}} \\quad {\\text{\\ae}} \\quad {\\text{\\oe}} \\quad {\\text{\\o}} \\quad {\\text{\\AE}} \\quad {\\text{\\OE}} \\quad {\\text{\\O}} \\quad {\\text{\\'{x}}} \\quad {\\text{\\\`{x}}} \\quad {\\text{\\^{x}}} \\quad {\\text{\\~{x}}}`,
  `{\\text{\\={x}}} \\quad {\\text{\\u{x}}} \\quad {\\text{\\.{x}}} \\quad {\\text{\\c{x}}} \\quad {\\text{\\r{x}}} \\quad {\\text{\\v{x}}} \\quad {\\text{\\H{x}}} \\quad {\\text{\\textcircled{x}}} \\quad {\\text{\\textendash}} \\quad {\\text{\\textemdash}} \\quad {\\text{\\textquoteleft}} \\quad {\\text{\\textquoteright}}`,
  `{\\text{\\textquotedblleft}} \\quad {\\text{\\textquotedblright}} \\quad {\\text{\\degree}} \\quad {\\text{\\textdegree}} \\quad {\\text{\\pounds}} \\quad {\\text{\\textsterling}} \\quad {\\text{\\maltese}} \\quad {\\text{\\"{x}}}`,
];

/** Every callable function name, applied to placeholder arguments. */
export const MATH_FUNCTIONS: readonly string[] = [
  `{\\begin{array}{c}x \\\\ \\hline x\\end{array}} \\quad {\\begin{array}{c}x \\\\ \\hdashline x\\end{array}} \\quad {\\acute{x}} \\quad {\\grave{x}} \\quad {\\ddot{x}} \\quad {\\tilde{x}} \\quad {\\bar{x}} \\quad {\\breve{x}}`,
  `{\\check{x}} \\quad {\\hat{x}} \\quad {\\vec{x}} \\quad {\\dot{x}} \\quad {\\mathring{x}} \\quad {\\widecheck{x}} \\quad {\\widehat{x}} \\quad {\\widetilde{x}}`,
  `{\\overrightarrow{x}} \\quad {\\overleftarrow{x}} \\quad {\\Overrightarrow{x}} \\quad {\\overleftrightarrow{x}} \\quad {\\overgroup{x}} \\quad {\\overlinesegment{x}} \\quad {\\overleftharpoon{x}} \\quad {\\overrightharpoon{x}}`,
  `{\\'{x}} \\quad {\\\`{x}} \\quad {\\^{x}} \\quad {\\~{x}} \\quad {\\={x}} \\quad {\\u{x}} \\quad {\\.{x}} \\quad {\\underleftarrow{x}}`,
  `{\\underrightarrow{x}} \\quad {\\underleftrightarrow{x}} \\quad {\\undergroup{x}} \\quad {\\underlinesegment{x}} \\quad {\\utilde{x}} \\quad {\\xleftarrow{x}} \\quad {\\xrightarrow{x}} \\quad {\\xLeftarrow{x}}`,
  `{\\xRightarrow{x}} \\quad {\\xleftrightarrow{x}} \\quad {\\xLeftrightarrow{x}} \\quad {\\xhookleftarrow{x}} \\quad {\\xhookrightarrow{x}} \\quad {\\xmapsto{x}} \\quad {\\xrightharpoondown{x}} \\quad {\\xrightharpoonup{x}}`,
  `{\\xleftharpoondown{x}} \\quad {\\xleftharpoonup{x}} \\quad {\\xrightleftharpoons{x}} \\quad {\\xleftrightharpoons{x}} \\quad {\\xlongequal{x}} \\quad {\\xtwoheadrightarrow{x}} \\quad {\\xtwoheadleftarrow{x}} \\quad {\\xtofrom{x}}`,
  `{\\xrightleftarrows{x}} \\quad {\\xrightequilibrium{x}} \\quad {\\xleftequilibrium{x}} \\quad {\\textcolor{x}{x}} \\quad {\\color{x} x} \\quad {\\\\ x} \\quad {\\global\\def\\defG{x} \\defG} \\quad {\\long\\def\\defH{x} \\defH}`,
  `{\\def\\defA{x} \\defA} \\quad {\\gdef\\defC{x} \\defC} \\quad {\\edef\\defB{\\alpha} \\defB} \\quad {\\xdef\\defD{x} \\defD} \\quad {\\let\\defE=\\alpha \\defE} \\quad {\\futurelet\\defF\\relax x} \\quad {\\bigl(} \\quad {\\Bigl(}`,
  `{\\biggl(} \\quad {\\Biggl(} \\quad {\\bigr(} \\quad {\\Bigr(} \\quad {\\biggr(} \\quad {\\Biggr(} \\quad {\\bigm(} \\quad {\\Bigm(}`,
  `{\\biggm(} \\quad {\\Biggm(} \\quad {\\big(} \\quad {\\Big(} \\quad {\\bigg(} \\quad {\\Bigg(} \\quad {\\left( x \\right)} \\quad {\\left( x \\right)}`,
  `{\\left( x \\middle| x \\right)} \\quad {\\colorbox{x}{x}} \\quad {\\fcolorbox{x}{x}{x}} \\quad {\\fbox{x}} \\quad {\\cancel{x}} \\quad {\\bcancel{x}} \\quad {\\xcancel{x}} \\quad {\\phase{x}}`,
  `{\\sout{x}} \\quad {\\angl{x}} \\quad {\\begin{matrix}x\\end{matrix}} \\quad {\\begin{matrix}x\\end{matrix}} \\quad {\\mathrm{x}} \\quad {\\mathit{x}} \\quad {\\mathbf{x}} \\quad {\\mathnormal{x}}`,
  `{\\mathsfit{x}} \\quad {\\mathbb{x}} \\quad {\\mathcal{x}} \\quad {\\mathfrak{x}} \\quad {\\mathscr{x}} \\quad {\\mathsf{x}} \\quad {\\mathtt{x}} \\quad {\\Bbb{x}}`,
  `{\\bold{x}} \\quad {\\frak{x}} \\quad {\\boldsymbol{x}} \\quad {\\bm{x}} \\quad {\\rm x} \\quad {\\sf x} \\quad {\\tt x} \\quad {\\bf x}`,
  `{\\it x} \\quad {\\cal x} \\quad {\\cfrac{x}{x}} \\quad {\\dfrac{x}{x}} \\quad {\\frac{x}{x}} \\quad {\\tfrac{x}{x}} \\quad {\\dbinom{x}{x}} \\quad {\\binom{x}{x}}`,
  `{\\tbinom{x}{x}} \\quad {x \\over x} \\quad {x \\choose x} \\quad {x \\atop x} \\quad {x \\brace x} \\quad {x \\brack x} \\quad {\\genfrac{(}{)}{0pt}{0}{x}{x}} \\quad {x \\above 1pt x}`,
  `{\\hbox{x}} \\quad {\\overbrace{x}} \\quad {\\underbrace{x}} \\quad {\\overbracket{x}} \\quad {\\underbracket{x}} \\quad {\\href{x}{x}} \\quad {\\url{x}} \\quad {\\htmlClass{x}{x}}`,
  `{\\htmlId{x}{x}} \\quad {\\htmlStyle{x}{x}} \\quad {\\htmlData{a=b}{x}} \\quad {\\includegraphics[height=1em]{x.png}} \\quad {\\kern 1em x} \\quad {\\mkern 1mu x} \\quad {\\hskip 1em x} \\quad {\\mskip 1mu x}`,
  `{\\mathllap{x}} \\quad {\\mathrlap{x}} \\quad {\\mathclap{x}} \\quad {\\text{\\(x\\)}} \\quad {\\text{\\(x\\)}} \\quad {\\mathchoice{x}{x}{x}{x}} \\quad {\\mathord{x}} \\quad {\\mathbin{x}}`,
  `{\\mathrel{x}} \\quad {\\mathopen{x}} \\quad {\\mathclose{x}} \\quad {\\mathpunct{x}} \\quad {\\mathinner{x}} \\quad {\\stackrel{x}{x}} \\quad {\\overset{x}{x}} \\quad {\\underset{x}{x}}`,
  `{\\coprod} \\quad {\\bigvee} \\quad {\\bigwedge} \\quad {\\biguplus} \\quad {\\bigcap} \\quad {\\bigcup} \\quad {\\intop} \\quad {\\prod}`,
  `{\\sum} \\quad {\\bigotimes} \\quad {\\bigoplus} \\quad {\\bigodot} \\quad {\\bigsqcup} \\quad {\\smallint} \\quad {\\mathop{x}} \\quad {\\arcsin}`,
  `{\\arccos} \\quad {\\arctan} \\quad {\\arctg} \\quad {\\arcctg} \\quad {\\arg} \\quad {\\ch} \\quad {\\cos} \\quad {\\cosec}`,
  `{\\cosh} \\quad {\\cot} \\quad {\\cotg} \\quad {\\coth} \\quad {\\csc} \\quad {\\ctg} \\quad {\\cth} \\quad {\\deg}`,
  `{\\dim} \\quad {\\exp} \\quad {\\hom} \\quad {\\ker} \\quad {\\lg} \\quad {\\ln} \\quad {\\log} \\quad {\\sec}`,
  `{\\sin} \\quad {\\sinh} \\quad {\\sh} \\quad {\\tan} \\quad {\\tanh} \\quad {\\tg} \\quad {\\th} \\quad {\\det}`,
  `{\\gcd} \\quad {\\inf} \\quad {\\lim} \\quad {\\max} \\quad {\\min} \\quad {\\Pr} \\quad {\\sup} \\quad {\\int}`,
  `{\\iint} \\quad {\\iiint} \\quad {\\oint} \\quad {\\oiint} \\quad {\\oiiint} \\quad {\\operatornamewithlimits{x}} \\quad {\\overline{x}} \\quad {\\phantom{x} x}`,
  `{\\vphantom{x} x} \\quad {\\pmb{x}} \\quad {\\raisebox{1em}{x}} \\quad {\\reflectbox{x}} \\quad {\\mathreflectbox{x}} \\quad {x \\relax} \\quad {\\rule{1em}{1em} x} \\quad {\\smash{x}}`,
  `{\\sqrt{x}} \\quad {\\displaystyle x} \\quad {\\textstyle x} \\quad {\\scriptstyle x} \\quad {\\scriptscriptstyle x} \\quad {\\text{x}} \\quad {\\textrm{x}} \\quad {\\textsf{x}}`,
  `{\\texttt{x}} \\quad {\\textnormal{x}} \\quad {\\textbf{x}} \\quad {\\textmd{x}} \\quad {\\textit{x}} \\quad {\\textup{x}} \\quad {\\emph{x}} \\quad {\\underline{x}}`,
  `{\\vcenter{x}} \\quad {\\verb|x|} \\quad {\\"{x}} \\quad {\\c{x}} \\quad {\\r{x}} \\quad {\\H{x}} \\quad {\\v{x}} \\quad {\\textcircled{x}}`,
  `{\\tiny x} \\quad {\\sixptsize x} \\quad {\\scriptsize x} \\quad {\\footnotesize x} \\quad {\\small x} \\quad {\\normalsize x} \\quad {\\large x} \\quad {\\Large x}`,
  `{\\LARGE x} \\quad {\\huge x} \\quad {\\Huge x}`,
];

/** Every macro that renders standalone. */
export const MATH_MACROS: readonly string[] = [
  `{\\nonumber x} \\quad {\\notag x} \\quad {\\operatorname{x}} \\quad {\\hphantom{x} x} \\quad {\\edef\\defJ{\\noexpand\\alpha} \\defJ} \\quad {\\def\\defI{x} \\expandafter\\mathbf\\defI} \\quad {\\TextOrMath{x}{x}} \\quad {\\char"41} \\quad {\\newcommand{\\defK}{x} \\defK} \\quad {\\renewcommand{\\R}{x} \\R}`,
  `{\\providecommand{\\defL}{x} \\defL} \\quad {\\bgroup x \\egroup} \\quad {\\bgroup x \\egroup} \\quad {\\lq} \\quad {\\rq} \\quad {\\aa} \\quad {\\AA} \\quad {\\textcopyright} \\quad {\\copyright} \\quad {\\textregistered}`,
  `{\\Bbbk} \\quad {\\llap{x}} \\quad {\\rlap{x}} \\quad {\\clap{x}} \\quad {\\mathstrut x} \\quad {\\underbar{x}} \\quad {\\not} \\quad {\\neq} \\quad {\\ne} \\quad {\\notin}`,
  `{\\ulcorner} \\quad {\\urcorner} \\quad {\\llcorner} \\quad {\\lrcorner} \\quad {\\vdots} \\quad {\\varGamma} \\quad {\\varDelta} \\quad {\\varTheta} \\quad {\\varLambda} \\quad {\\varXi}`,
  `{\\varPi} \\quad {\\varSigma} \\quad {\\varUpsilon} \\quad {\\varPhi} \\quad {\\varPsi} \\quad {\\varOmega} \\quad {\\substack{x}} \\quad {\\colon} \\quad {\\boxed{x}} \\quad {\\iff}`,
  `{\\implies} \\quad {\\impliedby} \\quad {\\dddot{x}} \\quad {\\ddddot{x}} \\quad {\\dots} \\quad {\\dotso} \\quad {\\dotsc} \\quad {\\cdots} \\quad {\\dotsb} \\quad {\\dotsm}`,
  `{\\dotsi} \\quad {\\dotsx} \\quad {\\DOTSI x} \\quad {\\DOTSB x} \\quad {\\DOTSX x} \\quad {x \\tmspace+{3mu}{.1667em} x} \\quad {\\, x} \\quad {\\thinspace x} \\quad {\\> x} \\quad {\\: x}`,
  `{\\medspace x} \\quad {\\; x} \\quad {\\thickspace x} \\quad {\\! x} \\quad {\\negthinspace x} \\quad {\\negmedspace x} \\quad {\\negthickspace x} \\quad {\\enspace x} \\quad {\\enskip x} \\quad {\\quad x}`,
  `{\\qquad x} \\quad {\\bmod} \\quad {\\pod{x}} \\quad {\\pmod{x}} \\quad {\\mod{x}} \\quad {\\newline x} \\quad {\\TeX} \\quad {\\LaTeX} \\quad {\\KaTeX} \\quad {\\hspace{1em} x}`,
  `{\\ordinarycolon} \\quad {\\vcentcolon} \\quad {\\dblcolon} \\quad {\\coloneqq} \\quad {\\Coloneqq} \\quad {\\coloneq} \\quad {\\Coloneq} \\quad {\\eqqcolon} \\quad {\\Eqqcolon} \\quad {\\eqcolon}`,
  `{\\Eqcolon} \\quad {\\colonapprox} \\quad {\\Colonapprox} \\quad {\\colonsim} \\quad {\\Colonsim} \\quad {\\ratio} \\quad {\\coloncolon} \\quad {\\colonequals} \\quad {\\coloncolonequals} \\quad {\\equalscolon}`,
  `{\\equalscoloncolon} \\quad {\\colonminus} \\quad {\\coloncolonminus} \\quad {\\minuscolon} \\quad {\\minuscoloncolon} \\quad {\\coloncolonapprox} \\quad {\\coloncolonsim} \\quad {\\simcolon} \\quad {\\simcoloncolon} \\quad {\\approxcolon}`,
  `{\\approxcoloncolon} \\quad {\\notni} \\quad {\\limsup} \\quad {\\liminf} \\quad {\\injlim} \\quad {\\projlim} \\quad {\\varlimsup} \\quad {\\varliminf} \\quad {\\varinjlim} \\quad {\\varprojlim}`,
  `{\\gvertneqq} \\quad {\\lvertneqq} \\quad {\\ngeqq} \\quad {\\ngeqslant} \\quad {\\nleqq} \\quad {\\nleqslant} \\quad {\\nshortmid} \\quad {\\nshortparallel} \\quad {\\nsubseteqq} \\quad {\\nsupseteqq}`,
  `{\\varsubsetneq} \\quad {\\varsubsetneqq} \\quad {\\varsupsetneq} \\quad {\\varsupsetneqq} \\quad {\\imath} \\quad {\\jmath} \\quad {\\llbracket} \\quad {\\rrbracket} \\quad {\\lBrace} \\quad {\\rBrace}`,
  `{\\mapsfrom} \\quad {\\minuso} \\quad {\\darr} \\quad {\\dArr} \\quad {\\Darr} \\quad {\\lang} \\quad {\\rang} \\quad {\\uarr} \\quad {\\uArr} \\quad {\\Uarr}`,
  `{\\N} \\quad {\\R} \\quad {\\Z} \\quad {\\alef} \\quad {\\alefsym} \\quad {\\Alpha} \\quad {\\Beta} \\quad {\\bull} \\quad {\\Chi} \\quad {\\clubs}`,
  `{\\cnums} \\quad {\\Complex} \\quad {\\Dagger} \\quad {\\diamonds} \\quad {\\empty} \\quad {\\Epsilon} \\quad {\\Eta} \\quad {\\exist} \\quad {\\harr} \\quad {\\hArr}`,
  `{\\Harr} \\quad {\\hearts} \\quad {\\image} \\quad {\\infin} \\quad {\\Iota} \\quad {\\isin} \\quad {\\Kappa} \\quad {\\larr} \\quad {\\lArr} \\quad {\\Larr}`,
  `{\\lrarr} \\quad {\\lrArr} \\quad {\\Lrarr} \\quad {\\Mu} \\quad {\\natnums} \\quad {\\Nu} \\quad {\\Omicron} \\quad {\\plusmn} \\quad {\\rarr} \\quad {\\rArr}`,
  `{\\Rarr} \\quad {\\real} \\quad {\\reals} \\quad {\\Reals} \\quad {\\Rho} \\quad {\\sdot} \\quad {\\sect} \\quad {\\spades} \\quad {\\sub} \\quad {\\sube}`,
  `{\\supe} \\quad {\\Tau} \\quad {\\thetasym} \\quad {\\weierp} \\quad {\\Zeta} \\quad {\\argmin} \\quad {\\argmax} \\quad {\\plim} \\quad {\\bra{x}} \\quad {\\ket{x}}`,
  `{\\braket{x}} \\quad {\\Bra{x}} \\quad {\\Ket{x}} \\quad {\\Braket{x}} \\quad {\\Set{x}} \\quad {\\set{x}} \\quad {\\angln} \\quad {\\blue{x}} \\quad {\\orange{x}} \\quad {\\pink{x}}`,
  `{\\red{x}} \\quad {\\green{x}} \\quad {\\gray{x}} \\quad {\\purple{x}} \\quad {\\blueA{x}} \\quad {\\blueB{x}} \\quad {\\blueC{x}} \\quad {\\blueD{x}} \\quad {\\blueE{x}} \\quad {\\tealA{x}}`,
  `{\\tealB{x}} \\quad {\\tealC{x}} \\quad {\\tealD{x}} \\quad {\\tealE{x}} \\quad {\\greenA{x}} \\quad {\\greenB{x}} \\quad {\\greenC{x}} \\quad {\\greenD{x}} \\quad {\\greenE{x}} \\quad {\\goldA{x}}`,
  `{\\goldB{x}} \\quad {\\goldC{x}} \\quad {\\goldD{x}} \\quad {\\goldE{x}} \\quad {\\redA{x}} \\quad {\\redB{x}} \\quad {\\redC{x}} \\quad {\\redD{x}} \\quad {\\redE{x}} \\quad {\\maroonA{x}}`,
  `{\\maroonB{x}} \\quad {\\maroonC{x}} \\quad {\\maroonD{x}} \\quad {\\maroonE{x}} \\quad {\\purpleA{x}} \\quad {\\purpleB{x}} \\quad {\\purpleC{x}} \\quad {\\purpleD{x}} \\quad {\\purpleE{x}} \\quad {\\mintA{x}}`,
  `{\\mintB{x}} \\quad {\\mintC{x}} \\quad {\\grayA{x}} \\quad {\\grayB{x}} \\quad {\\grayC{x}} \\quad {\\grayD{x}} \\quad {\\grayE{x}} \\quad {\\grayF{x}} \\quad {\\grayG{x}} \\quad {\\grayH{x}}`,
  `{\\grayI{x}} \\quad {\\kaBlue{x}} \\quad {\\kaGreen{x}}`,
];

/** Every environment, with a body shaped to fit it. One per entry — these are
 *  display-level constructs and packing them would change what is measured. */
export const MATH_ENVIRONMENTS: readonly string[] = [
  `\\begin{array}{cc}x & x \\\\ x & x\\end{array}`,
  `\\begin{darray}{cc}x & x \\\\ x & x\\end{darray}`,
  `\\begin{matrix}x & x \\\\ x & x\\end{matrix}`,
  `\\begin{pmatrix}x & x \\\\ x & x\\end{pmatrix}`,
  `\\begin{bmatrix}x & x \\\\ x & x\\end{bmatrix}`,
  `\\begin{Bmatrix}x & x \\\\ x & x\\end{Bmatrix}`,
  `\\begin{vmatrix}x & x \\\\ x & x\\end{vmatrix}`,
  `\\begin{Vmatrix}x & x \\\\ x & x\\end{Vmatrix}`,
  `\\begin{matrix*}x & x \\\\ x & x\\end{matrix*}`,
  `\\begin{pmatrix*}x & x \\\\ x & x\\end{pmatrix*}`,
  `\\begin{bmatrix*}x & x \\\\ x & x\\end{bmatrix*}`,
  `\\begin{Bmatrix*}x & x \\\\ x & x\\end{Bmatrix*}`,
  `\\begin{vmatrix*}x & x \\\\ x & x\\end{vmatrix*}`,
  `\\begin{Vmatrix*}x & x \\\\ x & x\\end{Vmatrix*}`,
  `\\begin{smallmatrix}x & x \\\\ x & x\\end{smallmatrix}`,
  `\\begin{subarray}{c}x \\\\ x\\end{subarray}`,
  `\\begin{cases}x & x \\\\ x & x\\end{cases}`,
  `\\begin{dcases}x & x \\\\ x & x\\end{dcases}`,
  `\\begin{rcases}x & x \\\\ x & x\\end{rcases}`,
  `\\begin{drcases}x & x \\\\ x & x\\end{drcases}`,
  `\\begin{aligned}x & x \\\\ x & x\\end{aligned}`,
  `\\begin{gathered}x & x \\\\ x & x\\end{gathered}`,
  `\\begin{alignedat}{2}x & x \\\\ x & x\\end{alignedat}`,
];

/** Fragments that KaTeX accepts ONLY in display mode — `align`, `gather`,
 *  `equation`, `split`, `alignat`, `CD` and anything else the generator
 *  found to behave that way. Consumers must wrap these in `$$`; putting one
 *  between single dollars throws, which is why they are a separate export
 *  rather than mixed into the lists above. */
export const DISPLAY_ONLY: readonly string[] = [
  `\\tag{x}`,
  `\\begin{align}x & x \\\\ x & x\\end{align}`,
  `\\begin{align*}x & x \\\\ x & x\\end{align*}`,
  `\\begin{split}x & x \\\\ x & x\\end{split}`,
  `\\begin{gather}x & x \\\\ x & x\\end{gather}`,
  `\\begin{gather*}x & x \\\\ x & x\\end{gather*}`,
  `\\begin{alignat}{2}x & x \\\\ x & x\\end{alignat}`,
  `\\begin{alignat*}{2}x & x \\\\ x & x\\end{alignat*}`,
  `\\begin{equation}x \\\\ x\\end{equation}`,
  `\\begin{equation*}x \\\\ x\\end{equation*}`,
  `\\begin{CD}x & x \\\\ x & x\\end{CD}`,
];

/** Total distinct KaTeX identifiers exercised by the lists above. */
export const GENERATED_IDENTIFIER_COUNT = 1128;

/** Total characters in LITERAL_CHARS, math and text counted apart. */
export const GENERATED_CHARACTER_COUNT = 2514;
