import { remarkMark as remarkMarkHighlight } from '@ai-markdown/remark-mark-highlight';
import { remarkDefinitionList } from 'remark-definition-list';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import type { PluggableList } from 'unified';
import type { AIMarkdownEnginePluginName } from '../plugins/defs';
import remarkCjkAutolinkBoundary from './remarkCjkAutolinkBoundary';
import { remarkTaskCheckInItem } from './remarkTaskCheckInItem';

// Preserve the parser's registration order in both the renderer and the
// preprocessor. The latter only needs extensions that affect block parsing.
const EXTRA_SYNTAX_CHAIN: ReadonlyArray<readonly [AIMarkdownEnginePluginName, PluggableList[number]]> = [
  ['highlight', remarkMarkHighlight as PluggableList[number]],
  ['definitionList', remarkDefinitionList as PluggableList[number]],
];

/** Only an explicit `false` leaves math out: `undefined` and an array
 *  index passed by `map` keep it. */
export function buildRemarkSyntax(selected: ReadonlySet<string>, math?: boolean): PluggableList {
  return [
    remarkGfm,
    remarkTaskCheckInItem,
    // Currency is disambiguated by the preprocessor, which expands $...$ to
    // $$...$$. A fresh tuple and options object per call: unified merges a
    // re-`.use()` of the same plugin into the registered options object, so
    // a shared one would carry one processor's reconfiguration into others.
    ...(math === false ? [] : [[remarkMath, { singleDollarTextMath: false }] as PluggableList[number]]),
    // End bare URLs at fullwidth punctuation. First among the transformers:
    // the text it returns to the paragraph is then treated like any other.
    remarkCjkAutolinkBoundary,
    // --- Selectable extra syntax plugins (canonical table order) ---
    ...EXTRA_SYNTAX_CHAIN.filter(([name]) => selected.has(name)).map(([, plugin]) => plugin),
  ];
}
