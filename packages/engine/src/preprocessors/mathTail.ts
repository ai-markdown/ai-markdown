import { createIndentCache } from './indentedCode';
import {
  barExpression,
  dollarAfter,
  wordBetween,
  spacedTerm,
  htmlAttributePattern,
  latexWindow,
  listContentIndent,
  dedentEnds,
  displayOpenerIsFormula,
  preprocessLaTeX,
  mayOpenFormula,
  PROSE_COMMAND_RE,
  nestingArguments,
  splitByProtectedRegions,
  replaceUnescapedPipes,
  selectMask,
  processSlice,
} from './latex';
import type { AIMDContentPreprocessor } from './defs';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';

interface Window {
  normalized: string;
  start: number;
  prefix: string;
  hardEnd?: number;
  tableColumns?: number;
  enginePlugins?: readonly AIMarkdownEnginePlugin[] | undefined;
}

export function readWindow(stage: AIMDContentPreprocessor, source: string): Window | undefined {
  const capture = (stage as { [latexWindow]?: (value: string, canFreeze: typeof settled) => Window })[latexWindow];
  if (capture) return capture(source, settled);
  // Only the built-in stage supplies reliable raw coordinates. A custom
  // replacement may have removed text that must never be projected.
  if (stage === preprocessLaTeX) return { normalized: stage(source), start: 0, prefix: '' };
  return;
}

/** Display-only information. The formal input and incremental parse always
 * use the frame's text. Positions are half-open UTF-16 offsets. */
export interface MathPreviewTail {
  kind: 'inline' | 'display' | 'fence';
  /** Source offsets after stripping document-leading BOMs. */
  start: number;
  end: number;
  source: string;
  /** Original TeX before any synthetic closing tokens. */
  tex: string;
  /** Expected prefix on continuation lines inside quote and list containers. */
  continuation?: string | undefined;
  normalized: string;
  /** Separately protected view of ambiguous dollar pairings. */
  guarded?: string | undefined;
  /** Markdown shadow used only to verify and replace the named marker.
   * The marker is empty for a protection-only frame. */
  marker: string;
  projection: string;
  /** Expected position of the math node in the shadow. */
  at: number;
}

function uniqueMarker(text: string) {
  let marker = 'AimdMathPreview';
  // No global ban on a user's own words. Double the suffix on collisions
  // to keep the number of scans bounded even for repeated marker text.
  while (text.includes(marker)) marker += marker;
  return marker;
}
// Text a formula does not end with: a bracket or a quotation mark that opens,
// a separator of either width or a dash ($10 + tip ($, $10 + 运费“$, $10 +
// tip:$, $x_i$，$, $10 + tip—$). A dollar that touches
// one closes nothing. An operator may end a formula whose result follows it
// ($2 + 2 =$ 4).
const joins = /[\p{Ps}\p{Pi},:;\uff0c\uff1a\uff1b\u3001\u2013\u2014]/u;
// An amount, optionally in scientific notation ($1e6) or without the
// leading zero ($.50). The lookahead keeps $2x and $1st away from the
// amount rules.
const numeric = /^((?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)([KkMmBb]?)(?=$|[^a-zA-Z0-9])/i;

// A control sequence after a comparison (0<x \text{ and } y>0) is
// not an attribute. Use the normalizer's grammar, including custom tags.
const markdownTag = new RegExp(String.raw`<\/?[A-Za-z][\w:-]*(?:${htmlAttributePattern(true)})*\s*\/?>`);

// The remainder after an amount has one role. Read it left to right.
//  - TeX syntax (\cmd, scripts, groups) is math. A '_' after "5% " or in
//    "order_id" comes after a decided charge and is part of the prose.
//  - Strong prose marks settle the role for good: '%' (never let it reach
//    the TeX comment rule), '&' (an alignment tab outside an environment,
//    as in S&H), a word of four or more letters after an operand ("20
//    percent") unless it is called like a function (sinh(x)), two words in
//    a row ("for parking", "(tax) and"), a word ending a clause or before a
//    dash ("shipping —"), a parenthesized word of four or more letters
//    "(shipping)" or one that starts a note "(about 10%)", Han text, or a tax term. A shorter group such as (xyz)
//    may be a product.
//  - A short word after an operand ("2 fo", "2 xy") only looks like prose.
//    It hides the preview, and a later TeX mark, call, equation or an
//    operator with a numeric or one-letter operand ($1+2 xy^2, $3 + 2 ab =
//    c, $1 + 2 xy - 3) overturns it. Another word after an operator
//    (2 kg + shipping, 2 fee - discount) does not.
//    A single letter after a space is a factor ($1+2 x), not a word.
//  - Otherwise each letter run keeps the role of its first letter, so "ab"
//    in $2 + ab is judged like the "a" shown one frame earlier.
// The open tail and a closed pair use this one decision.
const texMark = /\\[a-zA-Z]|[\^_{]/;
// What ends a clause after a word, in either width.
const clauseEnd = String.raw`[,.;:!?\u3001\u3002\uff0c\uff01\uff1f\uff1b\uff1a]`;
const strongProse = new RegExp(
  String.raw`(?<!\\)[%％&]|[\dA-Za-z]\s+[A-Za-z]{4,}(?![A-Za-z(^_])|[A-Za-z]{2,}\)?\s+[A-Za-z]{2,}|[A-Za-z]{2,}(?:${clauseEnd}|\s*[\u2013\u2014])|(?<![A-Za-z])\(\s*[A-Za-z]{4,}(?:\s*\)|\s)|\p{Script=Han}`,
  'u'
);
const weakProse = /[\dA-Za-z]\s+[A-Za-z]{2,}/;
// The rules above and below read the shape of words in ASCII letters. A word
// is letters in any script (frais, Gebühr, vectūrā, 배송비는, です), so the
// text they read has every other letter, and every mark that combines with
// one, replaced by a plain letter, in place. Two kinds keep their own
// reading: Greek letters are the variables of a formula in every language,
// and Han text is written without spaces between its words.
const foreign = /(?![\p{Script=Han}\p{Script=Greek}])[\p{L}\p{M}]/gu;
function plain(text: string) {
  if (!/[\u0080-\uffff]/.test(text)) return text;
  return text.replace(foreign, (c) => (c <= '\x7f' ? c : 'n'.repeat(c.length)));
}
// An operand that only algebra has: a number, a group, a command or one
// letter standing alone. A letter still alone at the end may be the first
// letter of a word.
const mathOperand = String.raw`(?:[\d(\\{]|[A-Za-z](?=[^A-Za-z]))`;
// TeX that no emphasis mark can be: an underscore opens and closes emphasis
// and joins the words inside it (*per_unit*).
const unmarked = /\\[a-zA-Z]|[\^{]/;
const relation = new RegExp(String.raw`[=<>]|[-+*/]\s*${mathOperand}`);
const weakToMath = new RegExp(String.raw`^\(|${relation.source}`);
// Han text that reads as a clause: it starts the text or follows punctuation
// (的正方形，面积为), or punctuation ends it (10 + 运费。). After a number, an
// operator, a letter or TeX it is the unit or the name of a term (10米, 10 +
// 运费, x元, 1米=100厘米).
const hanClause = new RegExp(
  String.raw`(?<![\p{L}\p{N}\-+*/=<>|\\^_{}()\u00b7\u00d7\u00f7]\s*)\p{Script=Han}|\p{Script=Han}${clauseEnd}`,
  'u'
);
// A quantity in an equation or in TeX: the unit touches its number, in any
// script, or is one or two letters or Han text after a space (1米=100厘米,
// 1m=100cm, 1 m = 100 cm, 1メートル=100センチメートル), and a number or a group
// follows the equals sign after it, or a command comes later
// (1米=\frac{1}{1000}千米, 1米 + \frac{a}{b} = 2米, 10米\times 2). More
// quantities may be added, taken away or multiplied before the equals sign
// (1米 + 2米 = 3米, 1 m + 2 m = 3 m). That is
// mathematics, whatever the
// unit alone looked like: a magnitude ($1m), a word or the Han text of a
// price ($10元). An equals sign alone is not ($5 off = a deal, $10元=), nor
// is a term without a number ($10元 + 运费 = ).
const unit = String.raw`(?:[\p{L}\p{M}]+|\s+(?:[A-Za-z]{1,2}|\p{Script=Han}+))`;
const quantity = new RegExp(
  String.raw`^${unit}(?:(?:\s*[-+*/\u2212\u00d7\u00f7\u00b7]\s*\d+(?:[.,]\d+)*${unit}?)*\s*=\s*[-−]?[\d({]|[^]*?\\[a-zA-Z])`,
  'u'
);
// The text after an amount's digits, the letter of a magnitude included.
const equated = (body: string, digits: string) => quantity.test(body.slice(digits.length)) && !hanClause.test(body);
type Role = 'math' | 'prose' | 'weak' | undefined;
function role(rest: string): Role {
  rest = plain(rest);
  if (/^\s*[+*-]\s*(?:tax|vat)/i.test(rest)) return 'prose';
  // The arguments of a call (max(ab, cd)) are operands, not a clause.
  rest = rest.replace(/([A-Za-z])\([^()]*\)/g, '$1(x)');
  const math = texMark.exec(rest)?.index ?? Infinity;
  const strong = strongProse.exec(rest)?.index ?? Infinity;
  if (strong < math) return 'prose';
  if (math < Infinity) return 'math';
  const weak = weakProse.exec(rest);
  if (!weak) return;
  return weakToMath.test(rest.slice(weak.index + weak[0].length)) ? 'math' : 'weak';
}
// A coefficient or a lone variable after an operator ($10 - 2x $, $2 + k $),
// a call (- f(x), - 2f(x)), a group that holds algebra, possibly with a
// coefficient ($10 + (xyz) $, - 2(x+1)), or an equation between operands
// ($12 + 8 = 20 $), is a term of a formula, never the name of a charge. The
// letter must be complete: a backslash, '&', an apostrophe or a hyphen
// continues a word (S\&H, e-fee), and a letter before another word is an
// article (+ a fee). A group holds algebra when it starts with x, y, z or
// a command, or with an operand joined by an operator to a number or a
// single letter: (x+1), (1-r), (2) but not (2-day) or (fee).
const algebraGroup = String.raw`\(\s*(?:[xyz\\]|[a-w](?=\s*[-+*/^_=<>(),])|\d+(?:\.\d+)?\s*(?:\)|[-+*/^=<>,]\s*(?:\d|[A-Za-z](?![A-Za-z]))|[A-Za-z](?![A-Za-z])))`;
const algebraTerm = new RegExp(
  String.raw`[-+*/=]\s*(?:\d*[A-Za-z](?![A-Za-z\\&'’-])(?![ \t]+[A-Za-z]{2})(?=[\s)=<>^_+*/,(]|$)|\d*\s*${algebraGroup})|[\w)]\s*=\s*[-−]?[\w(\\]`
);
// Arithmetic that is complete as it stands: numbers and factors of one or two
// letters, with or without a coefficient (2xy, 2 xy, xy), joined by operators
// from its first term to its last, and nothing else. It is the formula it
// reads as when it equates terms (6 = 3 + 3), multiplies, divides or holds
// such a factor anywhere (1 + 2xy - 3, 2 xy + 1): none of that names a charge. A
// sum of plain numbers ($10 + 2 $) may still be a price and its surcharge,
// and so may any text that goes on after the arithmetic ($3 * 4 = $12,
// $3 * 4, then $, $3 * 4 for $): a word, a clause or an operator left open
// belongs to the prose around two prices. A unit of two letters (2 mo, 2 kg)
// has the shape of a factor. Nothing here tells them apart, and no list of
// words is kept to try.
const factor = String.raw`(?:\d+(?:[.,]\d+)*(?:\s?[A-Za-z]{1,2})?|[A-Za-z]{1,2})`;
const arithmeticBody = new RegExp(String.raw`^\s*${factor}(?:\s*[-+*/=\u2212\u00d7\u00f7\u00b7]\s*${factor})+\s*$`);
const arithmeticMark = /\d\s?[A-Za-z]|[A-Za-z]{2}|[=*/\u00d7\u00f7\u00b7]/;
const arithmetic = (body: string) => arithmeticBody.test(body) && arithmeticMark.test(body);
const firstLetters = (rest: string) => rest.replace(/([A-Za-z])[A-Za-z]+/g, '$1');
// An added or deducted term made only of words, numbers and parentheses,
// possibly joined (S&H, e-fee, delivery/handling), may be a surcharge or a
// discount: "Total $5 + (shipping)", "USD $10 - discount". After "Only",
// "Total", a stated price (USD, Price:) or a price floor ($100+ orders) it
// is one already while the tail is open.
// A variable x, y or z, or any equation or script, is algebra.
const priceContext =
  /(?:\b(?:usd|cad|hkd|eur|prices?|costs?|bills?|fee|pay)(?:\s+(?:is|are|was|were|of))?|价格?|套餐|费用|售价|金额)[\s:：]*$/i;
const chargeLine = /(?:\b(?:only|(?:sub)?total)(?:\s+(?:is|are|was|were))?|总计|合计|只要|只需)[\s:：]*$/i;
// Both contexts end the text before a dollar, so only its last two words,
// after trailing space and colons, and the character before them can match.
// Read just those: a long line with many amounts is otherwise scanned again
// for each of them.
function lastWords(line: string) {
  let at = line.length;
  while (at && /[\s:：]/.test(line[at - 1])) at--;
  for (let word = 0; word < 2; word++) {
    while (at && /\S/.test(line[at - 1])) at--;
    if (!word) while (at && /\s/.test(line[at - 1])) at--;
  }
  return line.slice(Math.max(0, at - 1));
}
const stated = (line: string) => {
  const end = lastWords(line);
  return chargeLine.test(end) || priceContext.test(end);
};
function pendingCharge(rest: string, line: string, closer?: Next) {
  const term = firstLetters(rest);
  if (!/^\s*[+-]\s*(?:[a-w(]|\d)[A-Za-z\d.()\s&/+\u2013\u2014-]*$/i.test(term)) return false;
  if (/^[+-]\s/.test(rest) || stated(line)) return closer !== 'no';
  // Without a context only a formula starting right after the dollar
  // ($10 + fees $x) decides it, and only for plain words: a group or a call
  // ($1+(xyz) $, $2 + sin (x) $) is algebra.
  return closer === 'yes' && /[A-Za-z]/.test(rest) && !rest.includes('(');
}
// A parenthesized operand counts only with algebra inside: (x, (2, (\alpha,
// (a+b. A lone word in parentheses may still be a charge.
const operand = String.raw`(?:[\da-zA-Z{\\]|\(\s*(?:[\dxyz\\(]|[a-w]\s*[-+*/^_=<>(]))`;
const algebraAfterAmount = new RegExp(
  String.raw`^\s*(?:[\\^_]|\(\s*(?:[\dxyz\\(]|[a-w]\s*[-+*/^_=<>(])|[+*=<>]\s*${operand}|-\s*(?!\d)${operand})|\d\s*=\s*[-−]?\d`,
  'i'
);
const ordinal = /^\d+(?:st|nd|rd|th)\b/i;

// What the character after a dollar says about it opening something new:
// 'end' when it has not arrived, 'no' for a space, punctuation, Han text or
// a joiner before a word ($1:2$-scale, $5 km$/h, $3, 4, 5$(right), '|' of a
// table cell), 'yes' for what starts a formula or a price ($10, $x, $|x|,
// $-2, $.50). The text a dollar can open ends at `end`.
type Next = 'end' | 'yes' | 'no';
function nextRole(active: string, at: number, end?: number): Next {
  const next = active[at + 1];
  if (next === undefined || (end !== undefined && at + 1 >= end)) return 'end';
  if (/[\dA-Za-z\\{]/.test(next)) return 'yes';
  if (!/[-+.(|]/.test(next)) return 'no';
  const after = active[at + 2];
  // A backslash alone at the end is half a token: of a command, or of the
  // opener of an explicit formula ($(\alpha, $(\(x_i).
  if (
    after === undefined ||
    (end !== undefined && at + 2 >= end) ||
    (after === '\\' && at + 3 === (end ?? active.length))
  )
    return 'end';
  return (next === '.' ? /\d/ : /[\dA-Za-z\\{.(-]/).test(after) ? 'yes' : 'no';
}

// Markup that the amount closes before the dollar: **$5**, "$5", [$5],
// <b>$10</b>, __$5 + shipping__, or the text of a link [price $5](/buy).
// Inline math cannot span the end of a structure that opened before it, so
// the amount's dollar is literal whatever follows. Both ends need evidence:
//  - after the amount, the first closer that the amount's own text does not
//    balance: $2(x+1)$ and $2[x+1](x-1)$ close nothing, and a closer must
//    touch the text before it (**$10 + shipping**), never a subscript
//    (x_{i+1}) or a script after it;
//  - before the dollar, an opener of the same kind that is still open on the
//    line. A delimiter run counts only when it can open (left-flanking:
//    "**$", "(see "), so closed markup (**Step 1:**), a word's apostrophe
//    (It's), a subscript of an earlier formula (x_i) or the text of code and
//    link destinations never does.
const closers: Record<string, string> = { '\u201d': '\u201c', '\u2019': '\u2018', ']': '[', ')': '(' };
const flanked = /(\*+|_+|~~|["'\u201d\u2019]+)(?![A-Za-z\d{^(])/y;
// `closed`: the body ends at a real closing dollar. A mark touching that
// dollar ($5'$, "cut $5"$) is a prime or a quote inside the formula, not the
// end of markup outside it.
function closesMarkup(rest: string, raw: string, line: string, closed = false): boolean {
  // Read the line only once a closer is found: most amounts have none.
  const before = () => line.replace(/(\x60+)[^\x60]*?\1/g, ' ').replace(/\]\([^)\s]*\)/g, ']');
  const tag = /<\/([A-Za-z][\w:-]*)/.exec(raw);
  if (tag) {
    const name = tag[1].toLowerCase();
    const tags = [...before().matchAll(/<(\/?)([A-Za-z][\w:-]*)/g)].filter((t) => t[2].toLowerCase() === name);
    if (tags.filter((t) => !t[1]).length > tags.filter((t) => t[1]).length) return true;
  }
  let depth = 0;
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') {
      if (depth) {
        depth--;
        continue;
      }
      if (!/\S/.test(rest[i - 1] ?? 'x')) return false;
      const text = before();
      return text.split(closers[c]).length > text.split(c).length;
    } else if (!depth && /[*_~"'\u201d\u2019]/.test(c) && /\S/.test(rest[i - 1] ?? 'x')) {
      flanked.lastIndex = i;
      const close = flanked.exec(rest);
      if (!close) continue;
      // The argument of a script (2^*, f_*), a product (2* x) or a mark
      // touching the closing dollar belongs to the formula.
      if (/[\^_]/.test(rest[i - 1] ?? '')) continue;
      if (close[1] === '*' && /^\s*(?:\d|[A-Za-z](?![A-Za-z])|[(\\])/.test(rest.slice(i + 1))) continue;
      if (closed && i + close[1].length === rest.length) continue;
      return opens(before(), close[1]);
    }
  }
  return false;
}
function opens(line: string, token: string): boolean {
  const opener = closers[token];
  if (opener) return line.split(opener).length > line.split(token).length;
  const ch = token[0];
  const at = line.lastIndexOf(ch);
  if (at < 0) return false;
  let start = at;
  while (start && line[start - 1] === ch) start--;
  // The run must open: something follows it, and it does not continue a
  // word (my_val, It's) or follow a closed run.
  const next = line[at + 1];
  return (next === undefined || /\S/.test(next)) && (!start || /[\s([{>-]/.test(line[start - 1]));
}

// Is the second dollar a *new* opener after a price, rather than the closer
// of the pair the formal parser sees? Three separate questions, each with
// its own evidence:
//  - Is the left side a settled price? Markup it closes, '%', Han text,
//    prose or a stated charge keep its dollar literal, and the second
//    dollar may open a formula however that one starts ($1+5% $|x|$,
//    Total $5 + 5% tax. Use $ x_i $, **$5**, so $x$).
//  - Is the left side a complete formula? A closer right after a number,
//    a word or a bracket ($3, 4, 5$, $10 cm$, $1:2$, $2(x)$), or after a
//    term only algebra has ($10 - 2x $, $2 + k $, $1 + 2 sinh(x) $), is
//    the real closer, whatever joins the prose after it ($1:2$-scale).
//  - Neither: a closer after a separator ($5, $ or $5 and $) waits for the
//    character after it: a price or formula there ($5, $10, $5 and $-2$)
//    makes it an opener. A closer after a space with no evidence either way
//    ($10 + tip $) only leans.
// Only a settled price ('release') is acted on while scanning. A lean is
// consulted by `settle` alone, for the last dollar of the line and only
// while nothing after that dollar decides it. Whether the open tail may be
// previewed is decided later and never changes this pairing.
type Verdict = 'release' | 'close' | 'lean-release' | 'lean-close';
function priceBeforeDollar(
  body: string,
  line: string,
  next: Next = 'end',
  listed = false,
  raw = body,
  closed = false
): Verdict {
  const m = numeric.exec(body);
  if (!m) return ordinal.test(body) && /\s$/.test(body) && next !== 'no' ? 'release' : 'close';
  const rest = plain(body.slice(m[0].length));
  if (closesMarkup(rest, raw, line, closed)) return 'release';
  // A charge followed by prose releases the next delimiter too. A product
  // such as $2+ab+1 $ has no prose and keeps its real closer.
  const decided = role(rest);
  // A stated price, or an amount already confirmed on this line ($5, $10,
  // and $), settles a word or a separator before the dollar as prose.
  const priced = listed || stated(line);
  if (decided === 'prose') {
    // A settled price: an unescaped percent sign would comment out the
    // rest as TeX, and Han text or a space before the dollar ends the
    // amount's sentence, and so does a separator that touches the dollar
    // ($10 + tip:$). Without them a closer stays unless what follows it can
    // open a formula ($20 + 10% tip and **$5).
    // A unit or a name in Han text ($10米$, $10 + 运费$) is a word like any
    // other; a clause of it ($10，运费为$5) ends the amount's sentence.
    if (/\s$|(?<!\\)[%％]/.test(rest) || hanClause.test(body) || joins.test(rest.at(-1)!)) return 'release';
    // Han text is written without spaces, so a dollar that touches it shows
    // less than one after a Latin word: 满$100减$20 is two prices. A pair set
    // off by a space on its left (边长为 $10米$) is closed like any other;
    // one that touches the text before it leans, and what follows decides.
    // A quantity in an equation (已知：$1米=100厘米$) is closed wherever it
    // stands.
    if (next !== 'yes' && /\p{Script=Han}/u.test(rest) && /\S/.test(line.at(-1) ?? ' '))
      return equated(body, m[1]) ? 'close' : 'lean-release';
    return next === 'yes' ? 'release' : 'close';
  }
  // The article after a stated price ($10 + a $) may start a charge: the
  // next pair decides. Any other lone letter is a variable ($2 + p $).
  if (decided !== 'math' && priced && /^\s*[-+]\s*a\s+$/.test(rest)) return 'lean-release';
  if (decided === 'math' || algebraTerm.test(rest)) return 'close';
  const spaced = /\s$/.test(rest);
  // One word of three or more letters added to an amount before a spaced
  // closer ($10 + tip $, $10 + (fee) $) names a charge as often as a
  // product: the next pair or the prose after it decides, and the charge
  // stays prose meanwhile. A shorter run ($2 + xy $) is a product.
  if (!decided && /^\s*[+-]\s*\(?[A-Za-z]{3,}\)?\s+$/.test(rest)) return 'lean-release';
  if (spaced) {
    // A charge or a short word after a stated price (Pay $5 and $, USD $10 +
    // fees $) is settled like the prose above. Elsewhere only the character
    // after the dollar tells it from a product ($1 + 2 xy $ and).
    // Both only lean: prose after the dollar (" and ", " when ") shows the
    // pair was closed after all, a formula there shows it was an opener.
    if (decided === 'weak' && (priced || next !== 'no')) return 'lean-release';
    if (!decided && pendingCharge(rest, line, priced ? 'end' : next)) return 'lean-release';
  }
  // Do not take a complete quotient such as $24/7$ away from the normal parser.
  if (/^\s*(?:\/\s*[a-z]{2,}\s+|[-/]\s*\d+\s+(?:[a-z]{2,}\b|\p{Script=Han}))/iu.test(rest))
    return next !== 'no' ? 'release' : 'close';
  if (!rest || /\\[a-zA-Z{]|[\^_]/.test(rest)) return 'close';
  // A closer that touches text which ends no formula is as loose as one
  // after a space ($10 + tip ($): it may be half of the next opener.
  const loose =
    !spaced && !joins.test(rest.at(-1)!) ? 'close' : priced || next === 'yes' ? 'lean-release' : 'lean-close';
  if (/[+\-*/=]\s*[A-Za-z0-9]/.test(rest)) return loose;
  if (!/[\s.。|+\-*/=\u2013\u2014\p{Script=Han}]$/u.test(rest) && !joins.test(rest.at(-1)!)) return 'close';
  return (next !== 'no' || (priced && spaced)) &&
    (!!m[2] ||
      /^(?:[+\-*/|=\u2013\u2014(]?$|[,.:;，。；：)\u2013\u2014]|[A-Za-z]{2,}\b|\p{Script=Han})/u.test(rest.trim()))
    ? 'release'
    : loose;
}

// A single dollar alone can be prose, money or a shell variable. These
// checks apply only while the delimiter is ambiguous; an actual closer
// hands control straight back to the formal parser.
function hasEvidence(body: string, line: string): boolean {
  if (!body || /^[\s_.]|^\{[A-Za-z_]\w*\}|^\([A-Za-z_]\w*\)|^[A-Za-z]{3,}(?:\W|$)/.test(body)) return false;
  if (/^\{\\[^\s]/.test(body)) return true;
  if (/^\d/.test(body)) {
    // A currency context still applies when a letter directly touches a
    // number. An ordinal or exponent can arrive one character at a time.
    if (priceContext.test(lastWords(line)) || ordinal.test(body) || /^\d*(?:1s|2n|3r|[04-9]t)$|^\d+e[+-]?$/i.test(body))
      return false;
  }
  const amount = numeric.exec(body);
  if (amount) {
    const rest = plain(body.slice(amount[0].length));
    // An amount that closed its markup (*$1* a) is prose, as for a closer.
    if (closesMarkup(rest, body, line)) return false;
    // The unit of a quantity in an equation or in TeX ($1米=100厘米, $1m=100cm,
    // $1 m = 100 cm, $1米 + \frac{a}{b}) is neither the Han text of a price, a
    // magnitude nor a word. Prose after it is read as anywhere else.
    const measure = equated(body, amount[1]);
    const decided = role(measure ? rest.replace(/\p{Script=Han}/gu, 'n') : rest);
    // So is one that markup opened right before (**$5 + s), until TeX shows.
    if (decided !== 'math' && /(?:\*+|_+|~~|["'\u201c\u2018[]|<[A-Za-z][^<>]*>)$/.test(line)) return false;
    if (decided === 'prose' || (!measure && (amount[2] || decided === 'weak'))) return false;
    if (measure) return true;
    // A mark after a space that a word follows or may still follow ($4.99
    // *only, $5 _only, $5 _) may start emphasis, until what follows it is
    // mathematics ($2 *x + 3, $2 *x^2, $2 *x + \frac): a factor alone
    // ($2 *x, $2 *x_i) shows nothing yet. A product with a space on both sides of its
    // star ($2 * x) is not held back.
    const mark = /^\s+([*_])\1*(?=[A-Za-z]|$)/.exec(rest);
    const marked = mark ? rest.slice(mark[0].length) : '';
    if (mark && !unmarked.test(marked) && !relation.test(marked)) return false;
    // A range or rate (10-20, 24/7, 99/month) is ambiguous without an
    // operand after an operator, an equation or TeX syntax.
    if (!decided && (pendingCharge(rest, line) || !algebraAfterAmount.test(firstLetters(rest)))) return false;
  }
  return /\\[a-zA-Z]|[a-zA-Z0-9}\])]\s*[\^_+=*/|<>-]|[0-9][A-Za-z(]|\}\s*\\/.test(body);
}

interface Opener {
  at: number;
  token: string;
  fence?: string;
}

// A container ending implicitly is also a real end of the formula.
// Re-enter the delimiter scanner at the first line outside it, so another
// formula there can preview without swallowing a sibling link or list.
function outsideContainer(
  active: string,
  preceding: string,
  open: Opener,
  nl: number,
  next: number,
  containers: Parameters<typeof listContentIndent>[4]
) {
  if (next === active.length) return false;
  // Stop at the first preceding newline. Two lastIndexOf calls would
  // scan the whole prefix per opener when line endings are uniform.
  let start = open.at;
  while (start && active[start - 1] !== '\n' && active[start - 1] !== '\r') start--;
  const line = active.slice(start, open.at);
  const continuation = continuationPrefix(line);
  if (continuation === undefined) return true;
  if (continuation.includes('>')) return quoteEnd(active, next, continuation) < 0;
  if (!continuation) return false;
  const indent =
    line === continuation && line.length <= 3
      ? listContentIndent(active, start, [preceding], line.length, containers)
      : continuation.length;
  return indent > 0 && dedentEnds(active, nl, indent);
}

function lineBefore(active: string, at: number) {
  let start = at;
  while (start && active[start - 1] !== '\n' && active[start - 1] !== '\r') start--;
  return active.slice(start, at);
}

function scan(body: string, active: string, preceding: string) {
  const offset = active.length - body.length;
  let open: Opener | undefined;
  const prices: number[] = [];
  const inner: number[] = [];
  // The formulas this scan closes, for the backticks they hold.
  const closed: (readonly [number, number])[] = [];
  // Reuse the normalizer's per-scan list cache so every item is walked once.
  const containers: Parameters<typeof listContentIndent>[4] = new Map();
  // The text of its line before an opener. Openers come in order, so the
  // start of each line is found once: on one long line every dollar would
  // otherwise walk back to it.
  let known = 0;
  let lineStart = 0;
  const lineTo = (at: number) => {
    if (at < known) return lineBefore(active, at);
    for (let i = known; i < at; i++) {
      const c = active.charCodeAt(i);
      if (c === 10 || c === 13) lineStart = i + 1;
    }
    known = at;
    return active.slice(lineStart, at);
  };
  const hits = [...body.matchAll(/\\[^\r\n]|\$+|\r\n?|\n/g)];
  for (const hit of hits) {
    const token = hit[0];
    const at = hit.index + offset;
    if (/^[\r\n]/.test(token)) {
      if (
        open &&
        (open.token === '$' ||
          open.token === '\\(' ||
          outsideContainer(active, preceding, open, at, at + token.length, containers))
      )
        open = undefined;
      prices.length = 0;
      inner.length = 0;
      continue;
    }
    if (open) {
      const closer = open.token === '\\(' ? '\\)' : open.token === '\\[' ? '\\]' : open.token;
      if (token !== closer) {
        // A price cannot consume a following explicit delimiter.
        if (
          open.token === '$' &&
          (token === '$$' || token === '\\(' || token === '\\[') &&
          priceBeforeDollar(body.slice(open.at + 1 - offset, hit.index), lineTo(open.at)) === 'release'
        ) {
          open = { token, at };
        }
        continue;
      }
      // A literal price can be an operand *inside* a formula. When
      // the dollar has arrived but the digits have not, prevent the
      // formal pass from consuming it as an early closing delimiter.
      if (
        token === '$' &&
        !numeric.test(body.slice(open.at + 1 - offset, hit.index)) &&
        (/\d/.test(active[at + 1]) || (prices.at(-1) ?? -1) > open.at ? /[={+(−-]\s*$/ : /\{\s*$/).test(
          body.slice(open.at + 1 - offset, hit.index)
        )
      ) {
        prices.push(at);
        inner.push(at);
        continue;
      }
      // Only an amount settled by its own text is released here. Every
      // other pairing of single dollars is the formal pass's; the last one
      // on the line is weighed against its alternative in `settle`.
      if (
        token === '$' &&
        priceBeforeDollar(
          body.slice(open.at + 1 - offset, hit.index),
          lineTo(open.at),
          nextRole(active, at),
          prices.length > 0,
          active.slice(open.at + 1, at),
          true
        ) === 'release'
      ) {
        prices.push(open.at);
        open = { token, at };
      } else {
        closed.push([open.at, at]);
        open = undefined;
      }
    } else if (token === '$' || token === '$$' || token === '\\(' || (token === '\\[' && body[hit.index - 1] !== '!')) {
      open = { token, at };
    }
  }
  return { open, prices, inner, closed };
}

function fenceOpener(code: string, at: number): Opener | undefined {
  const match = /^(\x60{3,}|~{3,})[ \t]*math(?:[ \t]+[^\r\n]*)?(?:\r\n?|\n|$)/.exec(code);
  if (!match) return;
  const last = code
    .slice(Math.max(code.lastIndexOf('\n'), code.lastIndexOf('\r')) + 1)
    .replace(/^[ \t>]*/, '')
    .trimEnd();
  if (last.length >= match[1].length && [...last].every((c) => c === match[1][0])) return;
  return { token: match[0], at, fence: match[1] };
}

// Keep the lexical protection of the existing preprocessor. In particular
// do not infer delimiters from normalized text: '$2^n' becomes '\$2^n',
// which is indistinguishable there from an author's literal escaped dollar.
// The normalizer is allowed to settle a malformed or inline delimiter
// earlier than the display grammar. Only advance *both* windows together
// when this optional side channel also has no outstanding opener. An opener
// that only the text before it keeps from being previewed (a tag or a code
// span still open in its paragraph) is outstanding too: frozen with that
// text, it would be forgotten, and its closer would read as a new opener.
function settled(active: string, preceding: string, plugins: Window['enginePlugins']) {
  if (active.lastIndexOf('<!--') > active.lastIndexOf('-->')) return false;
  if (!/\$\$|\\\[|(?:\x60{3,}|~{3,})[ \t]*math/.test(active)) return true;
  return !analyze(active, preceding, plugins)?.pending;
}

function analyze(active: string, preceding: string, plugins: Window['enginePlugins']) {
  const parts = splitByProtectedRegions(active, preceding, createIndentCache(plugins));
  const last = parts.at(-1);
  if (!last) return;
  if (last.kind === 'code') {
    const open = fenceOpener(last.text, active.length - last.text.length);
    return {
      open,
      pending: open,
      prices: [],
      inner: [],
      closed: [],
      line: undefined,
      nested: undefined,
      blocked: () => true,
    };
  }
  const start = parts.findLastIndex((p) => p.kind !== 'text' && p.kind !== 'verb' && p.kind !== 'tag') + 1;
  const body = parts
    .slice(start)
    // Match the freeze seam. A literal '>' in a protected region can
    // settle an earlier incomplete tag even though its dollars are inert.
    .map((p) => (p.kind === 'text' ? p.text : p.text.replace(/[^>]/g, ' ')))
    .join('');
  if (!body) return;
  // Math in a text argument never pairs with the dollars around it. But the
  // argument may stand in prose and hold the formula being typed itself: when
  // nothing is open around it, or only what reads as a price. Arguments from
  // `prose` on keep their signs.
  const offset = active.length - body.length;
  const args = nestingArguments(body, true);
  let prose = Infinity;
  let result = scan(blankArguments(body), active, preceding);
  const { open } = result;
  if (!open) {
    if (args.length && !args.at(-1)!.closed) prose = offset + args.at(-1)!.start;
  } else if (open.token === '$' && args.some(({ start }) => offset + start > open.at)) {
    // What stands between a price and a command of prose reads like what
    // stands between a price and the next dollar ($5; see \textbf{).
    const command = args.find(({ start }) => offset + start > open.at)!.start;
    PROSE_COMMAND_RE.lastIndex = command;
    const price =
      PROSE_COMMAND_RE.test(body) &&
      priceBeforeDollar(body.slice(open.at + 1 - offset, command), lineBefore(active, open.at)) === 'release';
    const bare = scan(blankArguments(body, hiddenArguments(body, open.at - offset)), active, preceding);
    const stands = bare.open?.at === open.at || bare.closed.some(([at]) => at === open.at);
    if (price || !stands || !mayOpenFormula(active, open.at)) prose = open.at;
  }
  if (prose < Infinity) result = scan(blankArguments(body, hiddenArguments(body, prose - offset)), active, preceding);
  // Matched spans and protected HTML literals were segmented above.
  // A remaining backtick run can still acquire a closer on the next
  // line. Attribute text and comments must never become visible TeX. A
  // backtick that a closed formula holds as TeX, in a group or after a
  // backslash (\text{\x60\x60}, {\\\x60{x}}), opens no code span. The last
  // line's formulas are the chosen reading's when there is one; those of
  // the lines before it, and of explicit delimiters, are the scan's.
  const lastLine = Math.max(active.lastIndexOf('\n'), active.lastIndexOf('\r')) + 1;
  const blocked = (at: number, chosen?: readonly (readonly [number, number])[]) => {
    const closed = chosen
      ? [
          ...result.closed.filter(([open]) => open < lastLine || active[open] !== '$' || active[open + 1] === '$'),
          ...chosen,
        ]
      : result.closed;
    const before = body.slice(0, at - offset);
    const paragraph = before.split(/\r?\n[ \t]*\r?\n/).at(-1)!;
    const from = offset + before.length - paragraph.length;
    for (const tick of paragraph.matchAll(/\x60/g)) {
      const t = from + tick.index;
      const span = closed.find(([open, close]) => open < t && t < close);
      if (!span || (active[t - 1] !== '\\' && !groupDepth(active.slice(span[0] + 1, t)))) return true;
    }
    return /<\/?[A-Za-z][\w:-]*\s[^>]*$/.test(paragraph) || before.lastIndexOf('<!--') > before.lastIndexOf('-->');
  };
  // The opener the scan left open, previewed or not.
  const pending = result.open;
  if (result.open && blocked(result.open.at)) result.open = undefined;
  // The last line with every protected region blanked, for `settle`.
  const from = Math.max(active.lastIndexOf('\n'), active.lastIndexOf('\r')) + 1;
  let at = 0;
  let line = '';
  for (const part of parts) {
    const end = at + part.text.length;
    if (end > from) {
      const text = part.text.slice(Math.max(0, from - at));
      line += part.kind === 'text' ? text : ' '.repeat(text.length);
    }
    at = end;
  }
  const lineStart = active.length - line.length;
  const hidden = hiddenArguments(line, prose - lineStart);
  const signs = nestingArguments(line, true).flatMap(({ start, end }, i) =>
    hidden[i]
      ? [...line.slice(start, end).matchAll(/\\[^]|\$/g)]
          .filter((m) => /^(?:\$|\\[()])$/.test(m[0]))
          .map((m) => start + m.index)
      : []
  );
  return {
    ...result,
    pending,
    line: blankArguments(line, hidden),
    nested: {
      hidden,
      /** The signs in those arguments. */
      signs: signs.map((at) => lineStart + at),
    },
    blocked,
  };
}

/** For each text or chemistry argument, whether it stands before `prose` and
 *  the math signs in it pair up among themselves. */
const hiddenArguments = (text: string, prose = Infinity) =>
  nestingArguments(text, true).map(({ start, spans }) => start < prose && spans !== undefined);

/** `text` without the math signs of the `hidden` arguments. */
function blankArguments(text: string, hidden: readonly boolean[] = hiddenArguments(text)) {
  let out = '';
  let from = 0;
  nestingArguments(text, true).forEach(({ start, end }, i) => {
    if (!hidden[i]) return;
    out += text.slice(from, start) + text.slice(start, end).replace(/\\[$()]|\$/g, (sign) => ' '.repeat(sign.length));
    from = end;
  });
  return out + text.slice(from);
}

// Return a coordinate-preserving transform for a small, verifiable set
// of edits. A matching suffix alone is not proof of a common container:
// wrapping the input in a code fence would otherwise revive hidden text.
function mapping(normalized: string, text: string) {
  if (normalized === text) return (s: string) => s;
  if (!normalized || !text) return;
  if (normalized.trimEnd() === text) return (s: string) => s.trimEnd();
  const lf = (s: string) => s.replaceAll('\r\n', '\n');
  if (lf(normalized) === text) return lf;
  if (text.endsWith(normalized) && text.indexOf(normalized) === text.length - normalized.length) {
    const prefix = text.slice(0, -normalized.length);
    if (/^[\p{L}\p{N} ,.!?，。！？]+\r?\n\r?\n$/u.test(prefix)) return (s: string) => prefix + s;
  }
  return;
}

function protect(active: string, prices: readonly number[]) {
  if (!prices.length) return active;
  const pieces: string[] = [];
  let previous = 0;
  for (const at of prices) {
    pieces.push(active.slice(previous, at), '\\');
    previous = at;
  }
  return pieces.join('') + active.slice(previous);
}

function continuationPrefix(line: string) {
  if (!/^(?:[ \t]|>|(?:[-+*]|\d{1,9}[.)])[ \t])*$/.test(line)) return;
  return line.replace(/[-+*]|\d+[.)]/g, (s) => ' '.repeat(s.length));
}

// The space following each blockquote marker is optional. A partial
// prefix at EOF has no formula content yet; a missing marker on a
// confirmed line terminates the quote.
function quoteEnd(value: string, offset: number, continuation: string) {
  let pos = offset;
  for (let i = 0; i < continuation.length && pos < value.length; i++) {
    if (continuation[i] === '>') {
      let spaces = 0;
      while (value[pos] === ' ' && spaces++ < 3) pos++;
      if (pos === value.length) return pos;
      if (value[pos] !== '>') return -1;
      pos++;
      if (value[pos] === ' ' || value[pos] === '\t') pos++;
      if (continuation[i + 1] === ' ') i++;
    } else if (value[pos] === ' ' || value[pos] === '\t') pos++;
    else return -1;
  }
  return pos;
}

function stripContinuation(tex: string, continuation: string, fence?: string) {
  const lines = tex.split(/\r\n?|\n/);
  const last = lines.at(-1)!;
  const trimmed = last.replace(/^[ \t>]*/, '').trimEnd();
  if (fence ? trimmed.length < fence.length && fence.startsWith(trimmed) : trimmed === '$')
    lines[lines.length - 1] = '';
  return lines
    .map((line) => {
      if (continuation.includes('>')) {
        const end = quoteEnd(line, 0, continuation);
        if (end >= 0) return line.slice(end);
      }
      if (line.startsWith(continuation)) return line.slice(continuation.length);
      if (continuation.startsWith(line)) return '';
      return line;
    })
    .join('\n');
}

// The last line's single dollars are paired by the formal pass. While the
// stream is open its last dollar may still be the opener of a formula that
// has not closed, and that one dollar flips the pass's amount parity for the
// whole line. So the display weighs exactly two formal readings of the line:
// A, the frame's own text, and B, the same text with only that last dollar
// held as literal. It compares the formulas the two readings actually
// differ in, and leaves A only for a reason it can point at in each of them:
// structure or prose a formula would swallow, or a price the amount rule
// reads before its closer. A closed formula is never given up for a number
// elsewhere on the line. Independently, an amount that a formal reading
// pairs into a formula is kept literal on the amount rule's own evidence or
// for structure that formula would swallow.
interface Dollar {
  at: number;
  bare: boolean;
  /** A closed explicit formula, \(…\), \[…\] or $$…$$, on the line. It is
   * its own region: the single dollars around it are paired without it. */
  explicit?: true;
  /** Where the explicit formula's closer starts. */
  end?: number;
}
/** An explicit delimiter the line leaves open: the formula being typed. */
interface Tail {
  at: number;
  token: string;
  /** The line ends with the first dollar of the tail's own $$ closer. */
  half: boolean;
}
interface Reading {
  escapes: number[];
  out: string;
  /** Per dollar: literal, opener, closer, or a single dollar left pending. */
  roles: ('lit' | 'open' | 'close' | 'pend')[];
}

// The dollars of the last line outside protected text. A closed explicit
// formula is one item, so the single dollars before, between and after such
// formulas are still weighed. So are the ones before an explicit delimiter
// the line leaves open: that formula is the tail being typed, and no single
// dollar before it can pair across its opener. The first dollar of a $$
// closer on the opener's own line ($$x_i$) is half of that closer, not a
// dollar of its own. Any other single dollar inside the open tail leaves the
// line to the formal pass's own state, and so do two dollars that touch the
// text of a single-dollar formula still open before them: they may be its
// closer and the next formula's opener ($2(x)$$y$).
function lineDollars(line: string, active: string) {
  const start = active.length - line.length;
  const dollars: Dollar[] = [];
  let explicit: { at: number; token: string; closer: string } | undefined;
  let inside: number[] = [];
  for (const m of line.matchAll(/\\[\s\S]|\$\$|\$/g)) {
    const token = m[0];
    const at = start + m.index;
    if (explicit) {
      if (token === explicit.closer) {
        dollars.push({ at: explicit.at, bare: false, explicit: true, end: at });
        explicit = undefined;
      } else if (token === '$') inside.push(at);
    } else if (token === '$$' || token === '\\(' || token === '\\[') {
      explicit = { at, token, closer: token === '$$' ? '$$' : token === '\\(' ? '\\)' : '\\]' };
      inside = [];
    } else if (token === '$' || token === '\\$') dollars.push({ at: at + token.length - 1, bare: token === '$' });
  }
  if (!explicit) return { start, dollars, tail: undefined };
  const end = active.length - 1;
  const half = explicit.token === '$$' && inside[0] === end && end > explicit.at + 2 && !/[$\\]/.test(active[end - 1]);
  if (inside.length && !half) return;
  // Two dollars are a closer and an opener only where one can close: after
  // text that ends a formula, when the single dollar before them can open
  // one ($a$$b, $2(x)$$y). After a bracket that opens, a colon or a comma, or
  // when that dollar closed a formula of its own ($x_i$ ($$y_i, $x_i$:$$y_i),
  // they open the explicit formula the formal pass reads there too.
  const single = dollars.findLast((d) => d.bare);
  if (
    explicit.token === '$$' &&
    single &&
    /\S/.test(active[explicit.at - 1] ?? ' ') &&
    !joins.test(active[explicit.at - 1]) &&
    nextRole(active, single.at) !== 'no'
  )
    return;
  const tail: Tail = { at: explicit.at, token: explicit.token, half };
  return { start, dollars, tail };
}

function roles(
  out: string,
  dollars: readonly Dollar[],
  hidden: readonly boolean[],
  tail?: Tail
): Reading['roles'] | undefined {
  // Code spans and text arguments keep their dollars to themselves. Those
  // were blanked in the source line too.
  const line = blankArguments(
    out.slice(Math.max(out.lastIndexOf('\n'), out.lastIndexOf('\r')) + 1).replace(/(\x60+)[^\x60]*?\1/g, ' '),
    hidden
  );
  const tokens = [...line.matchAll(/\\[\\$]|\$\$|\$/g)].map((m) => m[0]).filter((t) => t !== '\\\\');
  const result: Reading['roles'] = [];
  let open = -1;
  let t = 0;
  for (const [i, dollar] of dollars.entries()) {
    const token = tokens[t++];
    if (token === undefined) return;
    if (dollar.explicit) {
      // The formal pass writes an explicit formula as $$…$$. Skip to its end.
      if (token !== '$$') return;
      while (t < tokens.length && tokens[t] !== '$$') t++;
      if (t++ === tokens.length) return;
      result.push('lit');
    } else if (!dollar.bare) {
      if (token !== '\\$') return;
      result.push('lit');
    } else if (token === '\\$') result.push('lit');
    else if (token === '$') result.push('pend');
    else if (open < 0) {
      open = i;
      result.push('open');
    } else {
      open = -1;
      result.push('close');
    }
  }
  // The formal pass leaves an open tail as it stands: only its opener is
  // checked, what the tail holds is its own.
  if (tail ? tail.token === '$$' && tokens[t] !== '$$' : t !== tokens.length) return;
  if (open >= 0) result[open] = 'pend';
  return result;
}

// An emphasis span: a run that opens before a word and one that closes after
// one (*only*, **now**, _a b_). A product is written 2*x*y or 2 * x * y.
// The outermost mark that closes is the one that opened (**_or_**): the star
// of a product and the underscore of a subscript (a *x_i + b_j) are two
// marks, not a span. TeX around the span or in it (x^2 + 2 *xy* z, 2 *x^2 +
// 3*x) makes its marks operators: the shape of emphasis alone does not
// outweigh mathematics that has been read. An operator after a span of words
// ($5 *off* = a deal, $10 *now* - 5 days) is not that.
//
// Stars around factors and no word, after an operand (2 *xy* z + 3 = 5,
// 3 *pq* r, 5 *x_i* + 1), are read by the expression they stand in. They
// multiply when a factor carries a subscript, when an equation between
// operands was read before them (a = 2 *xy* z), or when a factor follows
// them and ends the formula or meets an operator. While the formula is open
// that operator needs its operand, or is a relation: $5 *or* more and
// $2 *xy* z show nothing yet. The factor may stand in parentheses, alone or
// after a plain one (2 *xy* (z + 3) = 5, (a+b)(c+d), z(1 + (z-3))), unless
// the parentheses hold words ($5 *or* (more)). With no factor after them the
// stars still multiply in arithmetic that goes on from an operator to the
// end of a closed formula (2 *xy* + 3 = 5, 2 *xy* = 10); while the formula
// is open that takes an equation between operands.
const emphasisSpan = /(?:^|\s)([*_~])[*_~]*[A-Za-z\d][^]*?[A-Za-z\d.!?)][*_~]*\1(?=\s|$|[,.;:!?])/;
// Text that reads as words: three letters, or two words in a row.
const words = (s = '') => /[A-Za-z]{3}|[A-Za-z]{2}\s+[A-Za-z]{2}/.test(s.replace(/\\[A-Za-z]+/g, ' '));
const subscript = /(?<![A-Za-z\d])[A-Za-z]{1,2}_[A-Za-z\d](?![A-Za-z\d])/;
// A factor in parentheses, nested twice at most.
const group = String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
const factors = new RegExp(String.raw`^\s*(?:${factor}(?:\s*${group})*|${group}(?:\s*${group})*)\s*`);
const factorEnds = /^(?:$|[-+*/=<>\u2212\u00d7\u00f7\u00b7])/;
const factorGoesOn = new RegExp(String.raw`^(?:${relation.source})`);
const term = String.raw`\s*(?:${factor}|${group})\s*`;
const sumEnds = new RegExp(String.raw`^\s*(?:[-+/=<>\u2212\u00d7\u00f7\u00b7]${term})+$`);
const sumGoesOn = new RegExp(
  String.raw`^\s*(?:[-+/\u2212\u00d7\u00f7\u00b7]${term})*[=<>]\s*[-−]?(?:[\d(\\{]|[A-Za-z](?![A-Za-z]))`
);
function multiplies(after: string, closed: boolean) {
  const found = factors.exec(after);
  if (!found) return (closed ? sumEnds : sumGoesOn).test(after) && !words(after);
  if (found[0].includes('(') && words(found[0])) return false;
  return (closed ? factorEnds : factorGoesOn).test(after.slice(found[0].length));
}
function emphasized(outer: string, closed: boolean) {
  const span = emphasisSpan.exec(outer);
  if (!span) return false;
  const before = outer.slice(0, span.index);
  const after = outer.slice(span.index + span[0].length);
  if (texMark.test(before) || texMark.test(after) || unmarked.test(span[0])) return false;
  if (span[1] !== '*' || words(span[0]) || !/[A-Za-z\d)\]}]$/.test(before)) return true;
  if (subscript.test(span[0]) || (!numeric.test(before.trimStart()) && relation.test(before))) return false;
  return !multiplies(after, closed);
}
// A word of prose: two or more letters, possibly joined (and/or, my_var,
// non-zero), that is not a command name, a script or a call.
const proseWord = /(?<![\\A-Za-z\d^_{])[A-Za-z]{2,}(?:[-/'\u2019_][A-Za-z\d]+)*(?![A-Za-z\d{^(])/g;
const termNeighbour = /[-+*/=<>|\\^_{}\d\u00b7\u00d7\u00f7]/;

// The text of a formula outside its TeX groups. What a group holds
// (\text{米}, {\x60}, \ce{A ->[a][b] B}) is the formula's own and says
// nothing about the Markdown around it.
function outsideGroups(body: string) {
  let out = '';
  let depth = 0;
  for (const m of body.matchAll(/\\[\s\S]|[{}]|[^\\{}]+/g)) {
    const token = m[0];
    if (token === '{') depth++;
    else if (token === '}') depth = Math.max(0, depth - 1);
    else if (!depth) out += token;
  }
  return out;
}
// How many TeX groups are open at the end of a formula's text.
function groupDepth(body: string) {
  let depth = 0;
  for (const m of body.matchAll(/\\[\s\S]|[{}]/g))
    if (m[0] === '{') depth++;
    else if (m[0] === '}') depth = Math.max(0, depth - 1);
  return depth;
}
// What can end an operand of a formula and what can start one, in any
// script. An operator, a separator or an opening bracket ends none.
const operandEnd = /[\p{L}\p{N}\p{M})\]}.'!\u2032-\u2034\u221e]/u;
const operandStart = /[\p{L}\p{N}\\({[|.-]|(?![=<>~])\p{Sm}/u;
// \left, \right and the sized delimiters (\bigl, \Biggr).
const sized = /^(?:left|right|[bB]igg?[lr])$/;
// The bars of a formula outside its brackets and groups, read the way TeX
// pairs them. A bar after an operand closes the absolute value or norm that
// is open; any other bar before an operand opens one, whatever stands before
// it: an operator, a coefficient, a command or another bar (|x|, 2|x|,
// 2\cdot |x|, \left|x\right|, |1 - |x||, ||x||, |x||y|). A bar left open
// between two operands is a relation (2 | 6, a | b, \langle x | y \rangle).
// What stands on either side is read as TeX reads it, not from a list of
// spellings: an operand ends with a letter or digit of any script, a closing
// bracket, a prime or the argument of a script, whatever that is (x^*, f^+,
// x_i^-, α), and starts with one, a command, a bracket or a sign (|α|, |−x|).
// \left and \right say which side they are on. Two spellings can be read
// both ways: a command before a bar may be an operand or an operator
// (|\alpha|, |a \cdot |b||) and a sign after a script may be its argument or
// the sign of what follows (|x^-|, |e^-|x||). The reading that pairs every
// bar is the formula's.
//  - `cell`: a bar nothing pairs stands at an edge of the formula, with only
//    space between it and a delimiter ($5 | $, $ | see $, |$1+2 $|x=$). The
//    formula swallows a boundary of the table row.
//  - `count`: how many bars the formula holds. Paired bars read the same as
//    the cells of a row ($2 | x | $ is a formula in | $2 | x | $ | $y_i$ |
//    and a price, a cell and an opener in | $2 | x | $y_i$ |): their shape
//    decides nothing, the row does.
//  - `first`: where the first bar stands.
// A bar inside P(A | B) or \{x | x > 0\} is never a cell boundary.
interface Bar {
  at: number;
  before: number;
  left: boolean | undefined;
  right: boolean;
}
// Is there a role for each bar, the same rules applied bar by bar, that pairs
// them all? The roles are followed together by how many absolute values are
// open and whether the bar before closed one: one pass over the bars, however
// many of them read both ways. Nesting deeper than `deepest` is not followed.
const deepest = 8;
function pairs(bars: readonly Bar[]) {
  // States are depth * 2 + (the previous bar closed).
  let states = new Set<number>([0]);
  let previous = -2;
  for (const bar of bars) {
    const next = new Set<number>();
    for (const state of states) {
      const depth = state >> 1;
      const adjacent = bar.before === previous && bar.before >= 0;
      const operand = adjacent && state & 1 ? true : bar.left;
      if (operand !== false && depth) next.add(((depth - 1) << 1) | 1);
      // An operand before a bar closes what is open; it opens (2|x|) only
      // when nothing is.
      if (bar.right && depth < deepest && (operand === true ? !depth : true)) next.add((depth + 1) << 1);
    }
    if (!next.size) return false;
    states = next;
    previous = bar.at;
  }
  return states.has(0) || states.has(1);
}
function formulaBars(body: string) {
  const bars: Bar[] = [];
  let depth = 0;
  for (const m of body.matchAll(/\\[\s\S]|[([{)\]}|]/g)) {
    const token = m[0];
    if (/^(?:[([{]|\\\{)$/.test(token)) depth++;
    else if (/^(?:[)\]}]|\\\})$/.test(token)) depth = Math.max(0, depth - 1);
    else if (token === '|' && !depth) {
      let l = m.index - 1;
      while (l >= 0 && /\s/.test(body[l])) l--;
      let r = m.index + 1;
      while (r < body.length && /\s/.test(body[r])) r++;
      const command = l >= 0 && /[A-Za-z]/.test(body[l]) ? /\\([A-Za-z]+)$/.exec(body.slice(0, l + 1))?.[1] : undefined;
      // undefined: the spelling reads both ways.
      const left =
        l < 0
          ? false
          : command
            ? sized.test(command)
              ? command.endsWith('r') || command === 'right'
              : undefined
            : operandEnd.test(body[l]) || (/[\^_]/.test(body[l - 1] ?? '') ? undefined : false);
      bars.push({ at: m.index, before: l, left, right: r < body.length && operandStart.test(body[r]) });
    }
  }
  const unpaired = (lenient: boolean) => {
    const open: { at: number; operand: boolean }[] = [];
    const free: number[] = [];
    let closed = -1;
    for (const bar of bars) {
      const operand = bar.before === closed ? bar.before >= 0 : (bar.left ?? lenient);
      if (open.length && operand) {
        open.pop();
        closed = bar.at;
      } else if (bar.right) open.push({ at: bar.at, operand });
      else free.push(bar.at);
    }
    for (const bar of open) if (!bar.operand) free.push(bar.at);
    return free;
  };
  let free = unpaired(true);
  if (free.length && bars.some((bar) => bar.left === undefined)) {
    // Each bar that reads both ways has its own role: \alpha and \cdot stand
    // in one formula (|\alpha| + |a \cdot |b||), and so do a command and a
    // script (|a \cdot |x^*||).
    if (pairs(bars)) free = [];
    else {
      const strict = unpaired(false);
      if (strict.length < free.length) free = strict;
    }
  }
  const cell =
    free.length > 0 && (!/\S/.test(body.slice(0, Math.min(...free))) || !/\S/.test(body.slice(Math.max(...free) + 1)));
  return { cell, count: bars.length, first: bars[0]?.at ?? -1 };
}
// A link or a reference the pairing would swallow: bracketed text that
// starts a phrase (not an index such as A[i]) and reads as words, a label
// of words, or a destination that points to a location (/buy, #fn1,
// ./a.md, https:, docs.html). A TeX command is not a word, two letters
// alone are a product of variables ([xy](x-1), [pq][ab]) unless another
// word follows ([go to](x)), and a quotient,
// a decimal or a ratio (x/2, 0.5, 1:2) is not a location: [\frac{a}{b}](x+1)
// and [x+1][x-1] are algebra. Brackets that open the formula after a space
// ($ [a](b) $) are a phrase of their own, whatever they hold.
const swallowedLink = /(?:^|[\s(])\[([^\]]*)\](?:\(([^)\s]*)[^)]*\)|\[([^\]]*)\])/g;
const location = /^(?:[#/]|\.\.?\/|[A-Za-z][\w+.-]+:|www\.)|\.[A-Za-z]{2,}(?:[/#?]|$)/;
function hasLink(outer: string) {
  for (const m of outer.matchAll(swallowedLink)) {
    const [, text, target, label] = m;
    if (words(text) || location.test(target ?? '') || words(label) || /^\s+$/.test(outer.slice(0, m.index + 1)))
      return true;
  }
  return false;
}
// Evidence that a formula of a formal reading is not mathematics, at two
// strengths:
//  - 'structure': text that breaks TeX (% comments out the rest), a clause
//    of Han text,
//    Markdown or HTML the pairing would swallow outside the formula's own
//    groups (a tag, a link or reference, a footnote, code, a URL, an
//    emphasis span, a table cell boundary (`cell`)), or markup an amount
//    closes;
//  - 'prose': only the shape of the text, nothing but punctuation, or a
//    clause, two words, or a word standing between spaces as the seam of two
//    formulas. A word next to an operator, a number or a script is a term
//    (10 + tip, 2 xy, t=rn), and one word alone ($rate$) is a variable.
// Only structure, or the amount rule's own evidence, may keep an amount
// literal; the shape of prose may only end a formula that nothing confirms.
type Damage = 'structure' | 'prose' | undefined;
function damaged(body: string, cell: boolean, closes: boolean): Damage {
  if (closes || /(?<!\\)[%％]/.test(body)) return 'structure';
  const outer = plain(outsideGroups(body));
  if (
    /\x60|(?:https?|ftp):\/\/|\bwww\.|\[\^/.test(outer) ||
    hanClause.test(outer) ||
    markdownTag.test(outer) ||
    hasLink(outer) ||
    emphasized(outer, true) ||
    cell
  )
    return 'structure';
  // Nothing a formula can hold, or what only ends one: punctuation, a
  // closing bracket or an emphasis run first ($60 km$/h, i.e. $, **$2$** and $).
  if (!/[\dA-Za-z\\{]/.test(body) || /^\s*(?:[/,;:!?)\]]|\.(?!\d)|[*_~]+(?=\s|$))/.test(body)) return 'prose';
  // The arguments of a call (max(ab, cd)) are operands, not a clause, and
  // the words of a group (\text{mass in kg}, \ce{CO2 (gas)}) are its own.
  const text = outer.replace(/([A-Za-z])\([^()]*\)/g, '$1(x)').replace(/\\[a-zA-Z]+/g, ' \\ ');
  let words = 0;
  let strong = 0;
  let previous: RegExpExecArray | undefined;
  for (const m of text.matchAll(proseWord)) {
    const lead = text.slice(0, m.index);
    const left = lead.trimEnd().at(-1) ?? '';
    const right = text.slice(m.index + m[0].length).trimStart()[0] ?? '';
    // A hyphen opening a compound after a dollar ($1 + 2 $-dimensional)
    // is not a minus sign.
    const compound = /(?:^|\s)-$/.test(lead) && m[0].length >= 3;
    if (termNeighbour.test(left) && !compound) continue;
    // A word called with a space (sin (x)) is a function too.
    if (termNeighbour.test(right) || right === '(') continue;
    words++;
    // Two words in a row (term is, is slow), not a product (dx dy).
    const pair =
      previous &&
      !/\S/.test(text.slice(previous.index + previous[0].length, m.index)) &&
      Math.max(previous[0].length, m[0].length) >= 3;
    if (compound || pair || /[,.;:!?]/.test(right)) strong += 2;
    else if (m[0].length >= 3) strong++;
    previous = m;
  }
  if (strong >= 2 || (words > 0 && /^\s/.test(body) && /\s$/.test(body))) return 'prose';
  // Nothing but prose and punctuation (’ and, ” today). A word alone with
  // nothing around it ($rate$, $xyz$) is a variable.
  const left = text.replace(proseWord, '');
  return ((strong > 0 && /[^\s\w]/.test(left)) || /^\s|\s$/.test(body)) && !/[\dA-Za-z\\^_{}=<>+*/|-]/.test(left)
    ? 'prose'
    : undefined;
}

// What has arrived after a dollar that closes a formula of A. Prose or
// structure there shows that it did close; a formula there shows that it
// opened. A lone letter or a word still being typed shows nothing yet.
// Punctuation of either width, or text of a script no TeX is written in.
const afterProse = new RegExp(
  String.raw`^\s*(?:[,;:!?)\]]|\.(?![\d]|$)|[\u3001\u3002\uff0c\uff01\uff1f\uff1b\uff1a\uff09]|(?![A-Za-z\p{Script=Greek}])\p{L}|\[|\x60|[\u2013\u2014])|^-[A-Za-z]{2,}|^\s+[_*]+[A-Za-z]`,
  'u'
);
function tailRole(t: string, table: boolean): 'prose' | 'formula' | undefined {
  if (!t) return;
  if (table && /^\s*\|/.test(t)) return 'prose';
  if (afterProse.test(t)) return 'prose';
  t = plain(t);
  if (new RegExp(String.raw`^\s*${markdownTag.source}`).test(t)) return 'prose';
  // A count or a word before emphasis or a tag (10 times, is *odd*, is <em>).
  // A note in parentheses that starts with a number ((2-day), (10% off)) is
  // read once it closes, below.
  if (/^\s+(?:\d+(?:\.\d+)?\s+[A-Za-z]{2,}|[A-Za-z]{2,}\s+(?:[_*]+[A-Za-z]|<\/?[A-Za-z]))/.test(t)) return 'prose';
  // TeX, a digit, an absolute value, a relation (a '<' only once it cannot
  // start a tag), an operator between operands or a call. A word joined by '/' or '-' (and/or, non-zero) is
  // still a word, and a '_' after a space may open emphasis.
  if (
    /^\s*(?:\\[a-zA-Z{]|[\^{\d|])|^_|^\s*[A-Za-z](?:\\|[\^_{])|^[A-Za-z][(<>=|+\-*/]|^\s*\w+\s*(?:[=>]|<(?![A-Za-z/!]|$))|^\s*(?:\w+\s+|\b[A-Za-z\d]\s*)[-+*/]\s*[\w(\\]|^\s*[A-Za-z]+\(/.test(
      t
    )
  )
    return 'formula';
  if (
    /^\s+(?:[A-Za-z]{2,}(?:[-/'\u2019][A-Za-z]+)*(?:[,.;:!?]|\s+[^\s(+\-*/=<>^_|])|[A-Za-z]{4,}|[A-Za-z]\s+[A-Za-z]{2,}|\(\s*(?:[A-Za-z]{3,}[\s)]|[A-Za-z]{2,}\s+[A-Za-z]{2,}|\d[^()]*?(?:(?<![\\A-Za-z])[A-Za-z]{3,}|%)[^()]*\)))/.test(
      t
    )
  )
    return 'prose';
  return;
}

// The table a line is a row of: its number of columns, 0 when that is not
// known, or undefined outside a table. A delimiter row above the line in the
// same paragraph decides, with or without outer bars. The text is the whole
// source: a paragraph that reaches back past the window (`floor`) is a table
// exactly when its delimiter row was frozen. That row is read where it
// stands, so a frozen header counts the same columns as a live one, but only
// when the count is asked for (`deep`): most frames need none. The window
// does not say whether a row inside a container continues a frozen table:
// there a row that starts with a bar is taken as one, and any other row
// that holds a bar reads its own paragraph where it stands.
// A table inside a block quote or a list item has the container's prefix on
// each row (> | a | b |). A row is read without it, and a line of another
// quote depth is not a row of this table.
const delimiterRow = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const rowPrefix = /^[ \t>]*/;
const quoteDepth = (prefix: string) => prefix.split('>').length - 1;
function tableColumns(raw: string, at: number, floor: number, inherited: boolean, deep: boolean, quotes: number) {
  for (let end = at; end > 0;) {
    if (end <= floor && !deep) return inherited ? 0 : undefined;
    let stop = end - 1;
    if (raw[stop] === '\n' && raw[stop - 1] === '\r') stop--;
    const line = lineBefore(raw, stop);
    const prefix = rowPrefix.exec(line)![0];
    const row = line.slice(prefix.length);
    if (!row || quoteDepth(prefix) !== quotes) return inherited && end <= floor ? 0 : undefined;
    if (row.includes('|') && delimiterRow.test(row)) return row.match(/-+/g)!.length;
    end = stop - line.length;
  }
  return inherited ? 0 : undefined;
}

function settle(
  active: string,
  masked: string | undefined,
  nested: { hidden: readonly boolean[]; signs: readonly number[] } | undefined,
  text: string,
  inner: readonly number[],
  normalize: (s: string) => string,
  raw: string,
  inTable: boolean
) {
  const found = masked === undefined ? undefined : lineDollars(masked, active);
  if (!found) return;
  const { start, dollars, tail: opened } = found;
  // What follows a single dollar ends where the next explicit formula
  // opens, closed or not: that formula is its own, never the start of one
  // the dollar opens ($(\(x_i\)).
  const explicits = dollars.flatMap((d) => (d.explicit ? [d.at] : []));
  if (opened) explicits.push(opened.at);
  const following = (at: number) =>
    nextRole(
      active,
      at,
      explicits.find((e) => e > at)
    );
  const floor = raw.length - active.length;
  const lead = rowPrefix.exec(masked!)![0];
  const quotes = quoteDepth(lead);
  const outer = masked![lead.length] === '|';
  const contained = lead.length > 0 && !inTable;
  const near = tableColumns(
    raw,
    floor + start,
    floor,
    inTable || (contained && outer),
    contained && !outer && masked!.includes('|'),
    quotes
  );
  let far: number | undefined;
  const columns = () =>
    near || (far ??= (near === 0 && tableColumns(raw, floor + start, floor, true, true, quotes)) || 0);
  const table = outer || near !== undefined;
  const read = (escapes: number[]): Reading | undefined => {
    // An opener held as literal leaves the signs in the text it holds without
    // a formula around them. They are literal with it.
    const held =
      nested?.signs.filter((at) => at > (dollars.at(-1)?.at ?? at) && escapes.includes(dollars.at(-1)!.at)) ?? [];
    const out = escapes.length
      ? normalize(
          protect(
            active,
            [...escapes, ...held].sort((x, y) => x - y)
          )
        )
      : text;
    const r = roles(out, dollars, nested?.hidden ?? [], opened);
    return r && { escapes, out, roles: r };
  };
  // The bars of the row that a reading leaves between its formulas.
  const between = new WeakMap<Reading['roles'], number[]>();
  const rowBars = (found: Reading['roles']) => {
    let bars = between.get(found);
    if (!bars) {
      const spans = found.flatMap((kind, i) =>
        kind === 'open'
          ? [[dollars[i].at, dollars[found.indexOf('close', i)].at]]
          : dollars[i].explicit
            ? [[dollars[i].at, dollars[i].end!]]
            : []
      );
      bars = [...masked!.matchAll(/\\[\s\S]|\|/g)]
        .filter((m) => m[0] === '|')
        .map((m) => start + m.index)
        .filter((at) => !spans.some(([open, close]) => open < at && at < close));
      between.set(found, bars);
    }
    return bars;
  };
  // Does a formula swallow a boundary of the table row? A bar nothing pairs
  // at its edge is one. Paired bars are the formula's own unless the row
  // reads as well without the formula: a price before the first bar ($5 | 3
  // | $, never $2 + | x | $ or $2\cdot |x|$) or a dollar that ends its
  // cell's text (Bill: $10 + tip $ | x | $, never a cell of one dollar as in
  // | $ | x | $), cells between the bars, and a closing dollar that opens the
  // next cell's formula. That takes a dollar which can still open something,
  // after a space or a bar, and a table with room for those cells (| $2 | x |
  // $ is a formula in a table of two columns, where the third cell would be
  // lost). A bar that touches the closing dollar ends the cell when the
  // formula's own last bar touches that dollar too (|$2|x|$|b|c|d|). After a
  // space it opens an absolute value, and what follows is that formula's own
  // (| $5 | 3 | $|x|$ |).
  const swallowsCell = (found: Reading['roles'], open: number, close: number, content: string, amount: number) => {
    if (!table) return false;
    const bars = formulaBars(content);
    if (bars.cell) return true;
    if (!bars.count || !/[\s|]$/.test(content)) return false;
    const head = content.slice(amount, bars.first);
    if (amount ? /[-+*/=<>^_\\({[]/.test(head) : /\S/.test(head)) return false;
    const at = dollars[open].at - start;
    if (!amount && !/\S/.test(masked!.slice(masked!.lastIndexOf('|', at) + 1, at))) return false;
    const end = dollars[close].at;
    const touching = active[end + 1] === '|';
    if (following(end) === 'no' || (touching && content.endsWith('|'))) return false;
    const room = columns();
    if (!room) return true;
    const row = touching ? rowBars(found).filter((bar) => bar < end) : rowBars(found);
    const after = row.at(-1) ?? -1;
    const cells =
      row.length - (outer ? 1 : 0) + bars.count + (after < end || /\S/.test(active.slice(after + 1)) ? 1 : 0);
    return cells <= room;
  };
  interface Formula {
    open: number;
    close: number;
    content: string;
    amount: boolean;
    /** The amount rule's own evidence: a price, never a formula. */
    settled: boolean;
    bad: Damage;
  }
  const same = (f: Formula, g: Formula) => f.open === g.open && f.close === g.close;
  const seen = new WeakMap<Reading, Formula[]>();
  const formulas = (r: Reading) => {
    let found = seen.get(r);
    if (!found) seen.set(r, (found = list(r)));
    return found;
  };
  const list = (r: Reading): Formula[] =>
    r.roles.flatMap((kind, i) => {
      if (kind !== 'open') return [];
      const close = r.roles.indexOf('close', i);
      const at = dollars[i].at;
      const content = active.slice(at + 1, dollars[close].at);
      const amount = numeric.exec(content);
      // An amount whose own words settle it before a space, a percent sign
      // or Han text (10 plus , 5% tax) or that ends markup opened before it
      // is prose, by the amount rule's evidence.
      const rest = amount ? content.slice(amount[0].length) : '';
      const settled =
        !!amount &&
        ((role(content) === 'prose' && (/\s$|(?<!\\)[%％]/.test(content) || hanClause.test(content))) ||
          (/[)\]*_~"'\u201d\u2019<]/.test(rest) && closesMarkup(rest, content, active.slice(start, at), true)));
      // A formula around an amount this reading keeps literal swallows it:
      // Rent $900 + utilities (~$100), so $.
      // So does a formula around a closed explicit one ($ with \(x_i\) and $):
      // the explicit formula is its own region.
      const swallows =
        r.escapes.some((e) => e > at && e < dollars[close].at && !inner.includes(e)) ||
        dollars.slice(i + 1, close).some((d) => d.explicit);
      const cell = swallowsCell(r.roles, i, close, content, amount?.[0].length ?? 0);
      return [{ open: i, close, content, amount: !!amount, settled, bad: damaged(content, cell, settled || swallows) }];
    });
  // An amount paired into a formula is kept literal only on evidence: the
  // amount rule's own, or structure the formula would swallow ($.50 per
  // item. and $k_i$, $5 [see](/buy) and $). A formula that merely starts
  // with a number ($3\,\text{米}$, $2 [x+1](x-1)$) is left to the pairing.
  const repair = (r: Reading | undefined) => {
    const from = r;
    for (let n = 0; r && n < 3; n++) {
      const bad = formulas(r).find((f) => f.amount && (f.settled || f.bad === 'structure'));
      if (!bad) break;
      if (r.escapes.includes(dollars[bad.open].at)) break;
      r = read([...r.escapes, dollars[bad.open].at].sort((x, y) => x - y)) ?? r;
    }
    // The dollars after a literal amount pair anew. A reading that pairs the
    // prose between two formulas into one (，而公式 in $10 + 运费 $，而公式
    // $x_i^2 = 4$) is worse than the formula it took apart: the amount stays
    // in the pair the formal pass gave it.
    if (r && r !== from) {
      const before = formulas(from!);
      if (formulas(r).some((g) => !g.amount && g.bad && !before.some((f) => same(f, g)))) return from;
    }
    return r;
  };
  // An amount the reading keeps literal earlier in the same clause makes
  // this one part of a list (Tiers $1: basic, $1: pro $). A sentence
  // boundary ends the list, and so does the bar between two cells of a row.
  const listed = (r: Reading, i: number) => {
    const j = i > 0 ? r.roles.lastIndexOf('lit', i - 1) : -1;
    return (
      j >= 0 &&
      dollars[j].bare &&
      !(table ? /[.!?。！？]\s|(?<!\\)\|/ : /[.!?。！？]\s/).test(active.slice(dollars[j].at, dollars[i].at))
    );
  };
  // Whether the amount rule reads a formula of a reading as a price before
  // its closer: the closer may then open a formula instead.
  // The text before an opener, read once per dollar: a long line has many.
  // Every dollar here stands on the last line, which starts at `start`.
  const befores = new Map<number, string>();
  const lineOf = (f: Formula) => {
    let line = befores.get(f.open);
    if (line === undefined) befores.set(f.open, (line = active.slice(start, dollars[f.open].at)));
    return line;
  };
  // Read with the text before the opener (line) or without it (''), once
  // per formula and following character.
  const verdicts = new WeakMap<Formula, Map<string, Verdict>>();
  const verdict = (r: Reading, f: Formula, line: string, next: Next) => {
    let seen = verdicts.get(f);
    if (!seen) verdicts.set(f, (seen = new Map()));
    const key = (line ? 'line ' : 'bare ') + next;
    let v = seen.get(key);
    if (!v) seen.set(key, (v = priceBeforeDollar(f.content, line, next, listed(r, f.open), f.content, true)));
    return v;
  };
  const priced = (r: Reading, f: Formula) => {
    if (f.settled) return true;
    if (!f.amount && !ordinal.test(f.content)) return false;
    const v = verdict(r, f, lineOf(f), following(dollars[f.close].at));
    return v === 'release' || v === 'lean-release';
  };
  // The amount's own evidence: 'firm' for a price the rule settles (Price:
  // $10 $); 'lean', whatever follows its closer, for a charge in its own
  // words ($10 + tip $, $10 + a fee $, $20 (tax) $) or a word the rule
  // releases before a loose closer ($10 on $, $5 and $, but also $6 xy $; a
  // closer that touches $99 + VAT$ is real). A stated price on the line
  // (Price: $10 + 2 $) alone is neither.
  // Each formula belongs to one reading, so its evidence is read once.
  const owns = new WeakMap<Formula, 'firm' | 'lean' | undefined>();
  const own = (r: Reading, f: Formula) => {
    if (!owns.has(f)) owns.set(f, ownOf(r, f));
    return owns.get(f);
  };
  const ownOf = (r: Reading, f: Formula): 'firm' | 'lean' | undefined => {
    if (f.settled) return 'firm';
    if (!f.amount && !ordinal.test(f.content)) return;
    const line = lineOf(f);
    if (verdict(r, f, line, following(dollars[f.close].at)) === 'release') return 'firm';
    const bare = verdict(r, f, '', 'no');
    if (bare === 'release') return 'firm';
    if (bare === 'lean-release') return 'lean';
    if (!/\s$/.test(f.content) || !/[A-Za-z]{2}/.test(f.content)) return;
    const open = verdict(r, f, line, 'yes');
    return open === 'release' || open === 'lean-release' ? 'lean' : undefined;
  };
  // A quoted charge: a charge in its own words after a stated price
  // (Price: $10 + tip $, Total $10 + fee $, It costs $5 if $). Only a formula
  // that the dollar after it opens shows that it closed. Without the stated
  // price the same words ($1 + abc $) lean towards algebra. The words must
  // name the charge: complete arithmetic (The total is
  // $1 + 2xy - 3 $, $2 xy + 1 $, Price: $1+2 xy $, Bill: $12 / 4 $) names
  // nothing, and a stated price is no reason to keep it from being read as it
  // stands.
  const quoted = (r: Reading, f: Formula) => !!own(r, f) && !arithmetic(f.content) && stated(lineOf(f));
  const spans = (r: Reading) => formulas(r).map((f) => [dollars[f.open].at, dollars[f.close].at] as const);
  // The half of the tail's closer has not arrived for any reading.
  const a = repair(read(opened?.half ? [...inner, active.length - 1] : [...inner]));
  if (!a) return;
  const k = dollars.findLastIndex((d) => d.bare);
  if (k < 0) return { reading: a, pending: undefined, closed: spans(a), tail: opened };
  const p = dollars[k].at;
  // The pending opener: the last dollar left open, or the last dollar
  // itself when the reading keeps it literal ($2^n may still be a formula;
  // the preview's own evidence decides).
  // A dollar before a closed explicit formula opens nothing: no formula of
  // its own reaches across that one (Total $10 + (fee) \(x_i\) then).
  const pendingOf = (r: Reading, held: boolean) => {
    const open = r.roles.lastIndexOf('pend');
    const i = held || open < 0 ? (r.roles[k] === 'close' ? -1 : k) : open;
    return i < 0 || dollars.slice(i + 1).some((d) => d.explicit) ? undefined : dollars[i].at;
  };
  // The chosen reading, its pending opener and the formulas it closes.
  // Before an open explicit tail no single dollar stays pending: it cannot
  // pair across the tail's opener, so it is literal and the tail is the
  // formula being typed.
  const shown = (r: Reading, held: boolean) => {
    for (let n = 0; opened && n < 2; n++) {
      const left = dollars.filter((d, i) => d.bare && r.roles[i] === 'pend' && !r.escapes.includes(d.at));
      if (!left.length) break;
      r = repair(read([...r.escapes, ...left.map((d) => d.at)].sort((x, y) => x - y))) ?? r;
    }
    return { reading: r, pending: opened ? undefined : pendingOf(r, held), closed: spans(r), tail: opened };
  };
  // A dollar after a number and a space is a trailing amount or an opener
  // by the pair it would open (10 $ pour $x$, 10 $ pour $ x + y $, Soit 2
  // $ xy $ et): one word before a dollar that closes is a formula, before
  // one that opens it is prose. Until the text after that dollar says
  // which (nothing yet, or letters that may be a word or the start of a
  // formula), the formal pass reads it as a closer; the display keeps both
  // dollars as text and shows the word as a formula once it knows.
  if (!opened && a.roles[k] === 'close') {
    const i = a.roles.lastIndexOf('open', k);
    const o = dollars[i].at;
    // In '2 $ xy $ et $', a price reading leaves the middle dollar
    // open. Hold the unresolved word between the last two dollars too,
    // until the last dollar can be read as the next formula's opener.
    const prev = dollars[i - 1];
    const priorTerm =
      a.roles[i - 1] === 'lit' &&
      prev.bare &&
      /\d $/.test(active.slice(Math.max(start, prev.at - 2), prev.at)) &&
      spacedTerm(active.slice(prev.at + 1, o));
    const afterNumber = /\d[ \u00a0\u202f]$/.test(active.slice(Math.max(start, o - 2), o));
    // Two single terms also tie. A term after a price word still wins
    // outright (10 $ et $ x $).
    // A word after the last sign may still acquire an operator (xy + z).
    const next = dollarAfter(active, p);
    if (
      (afterNumber || priorTerm) &&
      (!next || (priorTerm && next === 'closes' && wordBetween(active, p, active.length))) &&
      (wordBetween(active, o, p) || (priorTerm === 'term' && spacedTerm(active.slice(o + 1, p))))
    ) {
      const b = repair(read([...a.escapes, p].sort((x, y) => x - y)));
      if (b?.roles[i] === 'lit' || (priorTerm && b?.roles[i] === 'pend')) return shown(b, true);
    }
  }
  // Only an amount (or a number) before the last dollar can change its
  // pairing: without one, the formal pass pairs dollars in order.
  const disputed = dollars.some(
    (d, i) => i < k && d.bare && (a.roles[i] === 'lit' || /^\.?\d/.test(active.slice(d.at + 1, d.at + 3)))
  );
  if (!disputed || a.escapes.includes(p)) return shown(a, false);
  // B holds the last dollar literal. It may differ from A in more than that
  // dollar: the formal pass may pair the whole line anew. Weigh exactly the
  // formulas the switch takes away and the ones it adds.
  //  - The formula the last dollar closes in A ends only for a reason: it
  //    swallows structure, it is a price the amount rule reads before that
  //    dollar and nothing after the dollar shows that it closed ($10 + tip $,
  //    Price: $10 + 2 $ $x$), or it reads as prose and B pairs its opener as
  //    the closer of an earlier formula ($1+2 $ and $). A formula with TeX in
  //    it, or one the amount rule does not read as a price ($1+2$ 3 times,
  //    $2$ is *even*, $2 + x sin (x)$), stands whatever follows.
  //  - Every other formula B takes away must be one too: not mathematics or
  //    a price. A closed formula is never retracted for a number elsewhere.
  //  - B adds no formula that is not mathematics or that is a price.
  const last = formulas(a).find((x) => x.close === k);
  const after = active.slice(p + 1, opened?.at);
  // A dollar followed by a space or punctuation (the second one in $2^n$
  // in 3 steps: $, or $10 + x $ in) cannot open a formula of its own. A
  // formula of A that opens there may pair the text between two formulas:
  // the last dollar flipped the parity of the line.
  // A leading bar that swallows no cell was paired inside the
  // expression. Its opener still opens, even with a space on each side.
  const turned = (f: Formula) =>
    following(dollars[f.open].at) === 'no' && !(table && !f.bad && barExpression(f.content));
  // `paired`: B pairs the opener of the formula as the closer of an earlier
  // one, so prose there, or a dollar that only closes, is a seam.
  const ends = (f: Formula, paired: boolean) => {
    if (f.bad === 'structure' || (f.bad && (paired || f !== last))) return true;
    if (texMark.test(f.content)) return false;
    if (paired && turned(f)) return true;
    if (!priced(a, f))
      // An amount closed after a space, right before what can only start a
      // formula: the dollar opens it ($10 + a $p\%$, $20 (tax) $|x|$). After
      // a space only TeX does ($10 + a $ x_i), not a unit ($2 + x $ m/s).
      return (
        f === last &&
        f.amount &&
        /\s$/.test(f.content) &&
        (/^\S/.test(after) || /^\s*(?:\\[a-zA-Z{]|\w*[\^_{])/.test(after)) &&
        tailRole(after, table) === 'formula'
      );
    // An earlier charge in its own words that prose follows did close: the
    // spaced word after it ($1 + abc $ and $ xy $) does not reopen it. Only
    // the start of what follows it is read.
    if (f !== last)
      return (
        tailRole(active.slice(dollars[f.close].at + 1, dollars[f.close].at + 257), table) !== 'prose' ||
        own(a, f) !== 'lean' ||
        quoted(a, f)
      );
    // The bar that ends its cell closed it: nothing later in the row pairs
    // its dollars anew (| Bill: $10 + tip $ total |).
    if (table && rowBars(a.roles).some((bar) => bar > p)) return false;
    const tail = tailRole(after, table);
    // Words after a quoted charge are its prose either way: they leave
    // it literal until a dollar decides.
    if (tail === 'prose' && quoted(a, f) && /^\s*[A-Za-z]/.test(after)) return true;
    // Until what follows decides, a price waits. An equation or product (The
    // total is $1+2 xy $.) is the formula it reads as.
    return tail ? tail === 'formula' : !arithmetic(f.content);
  };
  // Read B only when the formula the last dollar closes may end.
  if (last && !last.bad && (!turned(last) || texMark.test(last.content)) && !ends(last, false)) return shown(a, false);
  const b = repair(read([...a.escapes, p].sort((x, y) => x - y)));
  if (!b || b.out === a.out) return shown(a, false);
  const removed = formulas(a).filter((f) => !formulas(b).some((g) => same(f, g)));
  const added = formulas(b).filter((g) => !formulas(a).some((f) => same(f, g)));
  // A formula B adds was closed before the last dollar arrived. It stands
  // for B only on its own: no evidence against it, no price in its own
  // words, and not the text after a formula of A that stands ($10 + x$ in 3
  // steps: $ x_i $).
  const seam = (g: Formula) => turned(g) && removed.some((f) => f.close === g.open && !ends(f, false) && !own(a, f));
  const clean = (g: Formula) => !g.bad && !own(b, g) && !seam(g);
  const closedAt = (f: Formula) => added.some((g) => g.close === f.open);
  const ended = removed.every((f) => ends(f, closedAt(f)));
  // Weaker formulas B adds need every formula of A to end on its own
  // evidence. One word set off by spaces ($ xy $, $ rate $) only looks like
  // prose. A charge in its own words leans. It stands when the last dollar
  // opens a formula ($ and $z, $ and $ x_i). Otherwise it stands against
  // prose A pairs in its place ($1 + abc $ and $, $2 + xy $ or $ rate):
  // a space or a word after a dollar says nothing about its role. After a
  // stated price it is a charge instead, and A's pairing stays (Price: $10 +
  // tip $ rate $, Bill: $10 + tip $ xy $). The bar that ends its cell closes
  // it whatever its words, also after more text of that cell (| Bill: $10 +
  // tip $ | see $, | Bill: $10 + tip $ total | see $): the last dollar stands
  // in another cell, and no formula reaches it from this one.
  const word = (f: Formula) => f.bad === 'prose' && /^\s*[A-Za-z]+\s*$/.test(f.content);
  const loose = (g: Formula) => word(g) && !own(b, g) && !seam(g);
  const next = following(p);
  const tail = tailRole(after, table);
  const leans = (g: Formula) =>
    !g.bad &&
    own(b, g) === 'lean' &&
    !seam(g) &&
    (next === 'yes' ||
      tail === 'formula' ||
      (table && rowBars(b.roles).some((bar) => bar > dollars[g.close].at && bar < p)) ||
      (!quoted(b, g) && removed.every((f) => f.bad)));
  const stands = (g: Formula) => clean(g) || loose(g) || leans(g);
  if ((added.every(clean) && (added.length || ended)) || (ended && added.every(stands))) return shown(b, true);
  // Neither reading stands when B only adds charges in their own words, and
  // a formula of A that ends is no formula on evidence stronger than one
  // loose word: structure it swallows or a clause (| Bill: $10 + tip $ | see
  // $, Price: $10 + tip $ and see $). The charges stay literal, both dollars
  // of each, with the last dollar until what follows decides.
  const charges = added.filter((g) => !stands(g));
  if (
    ended &&
    removed.some((f) => f.bad === 'structure' || (f.bad === 'prose' && !word(f))) &&
    charges.every((g) => g.amount && !g.bad && own(b, g) === 'lean' && !seam(g))
  ) {
    const held = charges.flatMap((g) => [dollars[g.open].at, dollars[g.close].at]);
    const w = repair(read([...new Set([...b.escapes, ...held])].sort((x, y) => x - y)));
    if (w && formulas(w).every((h) => formulas(b).some((g) => same(g, h) && !charges.includes(g))))
      return shown(w, true);
  }
  return shown(a, false);
}

export function mathTail(raw: string, window: Window, text: string): MathPreviewTail | undefined {
  const { normalized, start, prefix, enginePlugins } = window;
  const active = raw.slice(start);
  if (!/[$]|\\[([]|(?:\x60{3,}|~{3,})[ \t]*math/.test(active)) return;
  const map = mapping(normalized, text);
  if (!map) return;
  const scan = analyze(active, raw.slice(0, start), enginePlugins);
  if (!scan) return;
  let { open, prices } = scan;
  // The first dollar of a $$ closer on the opener's own line ($$x_i$) is
  // half of that closer, not a dollar of its own: read the frame as if it
  // had not arrived yet, so the formulas before it keep their pairing.
  const inline = !!open && !open.fence && open.token !== '$' && !/[\r\n]/.test(active.slice(open.at));
  let half = inline && open!.token === '$$' && /[^$\\]\$$/.test(active) && open!.at + 3 < active.length;
  if (half) prices = [...prices, active.length - 1];
  const normalize = (s: string) => {
    if (!start) return map(preprocessLaTeX(s, { enginePlugins }));
    const mask = selectMask(s);
    const context = {
      probe: false,
      tableColumns: window.tableColumns ?? 0,
      precedingText: raw.slice(0, start),
      indentCache: createIndentCache(enginePlugins),
    };
    const slice = processSlice(s, mask === null ? { ...context, legacy: true } : { ...context, mask });
    const head = slice.truncatedAtSeamStart
      ? prefix.slice(0, Math.max(window.hardEnd ?? 0, prefix.trimEnd().length))
      : prefix;
    return map(head + slice.out);
  };
  let safe: string | undefined;
  // The single dollars of the last line are settled together, also the ones
  // before an explicit formula still open on that line: a price or a formula
  // before it keeps its role while the tail is typed and while half of its
  // closer has arrived.
  if (!open || open.token === '$' || inline) {
    const settled = settle(
      active,
      scan.line,
      scan.nested,
      text,
      scan.inner,
      normalize,
      raw,
      !!start && !!window.tableColumns
    );
    const tail = settled?.tail;
    if (settled && (inline ? tail?.at === open!.at : true)) {
      prices = settled.reading.escapes;
      safe = settled.reading.out;
      half = !!tail?.half;
      const at = tail?.at ?? settled.pending;
      open = at === undefined || scan.blocked(at, settled.closed) ? undefined : { token: tail?.token ?? '$', at };
    }
  }
  const shield = protect(active, prices);
  safe ??= prices.length ? normalize(shield) : text;
  const guarded = safe === text ? undefined : safe;
  const guardOnly = (): MathPreviewTail | undefined =>
    guarded
      ? {
          kind: 'inline',
          start: start + Math.min(...prices),
          end: raw.length,
          source: active.slice(Math.min(...prices)),
          tex: '',
          normalized,
          guarded,
          marker: '',
          projection: guarded,
          at: -1,
        }
      : undefined;
  if (!open) return guardOnly();
  const { at: i, token, fence } = open;
  const source = active.slice(i);
  const head = shield.slice(0, i + prices.filter((at) => at < i).length);
  const line = head.slice(Math.max(head.lastIndexOf('\n'), head.lastIndexOf('\r')) + 1);
  const continuation = continuationPrefix(line);
  const block = !!fence || (continuation !== undefined && /[\r\n]/.test(source));
  const kind = fence ? 'fence' : block ? 'display' : 'inline';
  let tex = source.slice(token.length, half ? -1 : undefined);
  if (block) tex = stripContinuation(tex, continuation ?? '', fence);
  if (block && token === '$$') {
    // Text on the opener's own line is remark-math metadata unless it reads
    // as part of the formula, which the formal input then moves into the
    // body. Never typeset metadata as a formula.
    const nl = /\r\n?|\n/.exec(tex);
    const first = nl ? tex.slice(0, nl.index) : '';
    if (nl && first.trim() && !displayOpenerIsFormula(first)) tex = tex.slice(nl.index + nl[0].length);
  }
  if (!fence) {
    // With incomplete inline delimiters, HTML and references are still
    // governed by Markdown. Do not put stripped contents back into TeX.
    // Adjacent brackets (A[i][j], [H+][OH-]) look like a reference, and only
    // the definitions of the document tell: Core checks the parsed nodes.
    // Preserve the corpus's literal, attribute-free TeX spellings of
    // line breaks and bold markers. No scripted or hidden content.
    const syntax = tex.replaceAll(/<br>|<\/?b>/gi, '');
    // A closing tag still being typed (</span) is markup, not a comparison,
    // unless it may still close the literal bold marker kept above.
    const closing = /<\/([A-Za-z][\w:-]*)?$/.exec(tex);
    const typing = !!closing && !(/^b?$/i.test(closing[1] ?? '') && /<b>/i.test(tex));
    if (typing || markdownTag.test(syntax) || /<[!?]|(?:https?|ftp):\/\/|\bwww\.|\[\^/.test(syntax)) return guardOnly();
    // Nor does an amount multiply the emphasis that follows it ($4.99 *only*).
    if (token === '$' && (!hasEvidence(tex, line) || emphasized(outsideGroups(tex), false))) return guardOnly();
    const args = nestingArguments(tex, true);
    const prices = new Set(args.flatMap((argument) => argument.prices));
    const nested = args.flatMap(({ spans }) => spans ?? []);
    let span = 0;
    tex = tex.replace(/(?<!\\)\$(?=\d)/g, (dollar, at: number) => {
      while (span < nested.length && nested[span][1] <= at) span++;
      return !prices.has(at) && span < nested.length && nested[span][0] <= at ? dollar : '\\$';
    });
    if (!block && (/\]\(|\*\*|__|(?<![\\{\x60])\x60/.test(tex) || /(?:!\[[^\]\n]*|\]\([^)\n]*)$/.test(line)))
      return guardOnly();
    tex = replaceUnescapedPipes(tex);
  }
  const marker = uniqueMarker(safe);
  const delimiter = fence ?? '$$';
  const lead = block ? delimiter + (fence ? 'math' : '') + '\n' + (continuation ?? '') : delimiter;
  const body = lead + marker + (block ? '\n' + (continuation ?? '') : '') + delimiter;
  const projection = normalize(head + body);
  if (!projection.endsWith(body)) return guardOnly();
  const at = projection.length - body.length;
  const before = projection.slice(0, at);
  if (!safe.startsWith(before) && safe !== before.trimEnd()) return guardOnly();
  return {
    kind,
    start: start + i,
    end: raw.length,
    source,
    tex,
    normalized,
    guarded,
    marker,
    projection,
    at,
    continuation,
  };
}
