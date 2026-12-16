import { remarkMark as remarkMarkHighlight } from '@ai-markdown/remark-mark-highlight';
import { remarkDefinitionList } from 'remark-definition-list';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import type { PluggableList } from 'unified';
import type { AIMarkdownEnginePluginName } from '../plugins/defs';
import remarkCjkAutolinkBoundary from './remarkCjkAutolinkBoundary';

// Preserve the parser's registration order in both the renderer and the
// preprocessor. The latter only needs extensions that affect block parsing.
const EXTRA_SYNTAX_CHAIN: ReadonlyArray<readonly [AIMarkdownEnginePluginName, PluggableList[number]]> = [
  ['highlight', remarkMarkHighlight as PluggableList[number]],
  ['definitionList', remarkDefinitionList as PluggableList[number]],
];

export function buildRemarkSyntax(selected: ReadonlySet<string>): PluggableList {
  return [
    // --- Core plugins (always active) ---
    remarkGfm,
    [
      remarkMath,
      {
        // Disable single-dollar inline math to avoid conflicts with currency
        // signs and other dollar usages; the preprocessor converts $...$ to $$...$$.
        singleDollarTextMath: false,
      },
    ],
    // End bare URLs at fullwidth punctuation. First among the transformers:
    // the text it returns to the paragraph is then treated like any other.
    remarkCjkAutolinkBoundary,
    // --- Selectable extra syntax plugins (canonical table order) ---
    ...EXTRA_SYNTAX_CHAIN.filter(([name]) => selected.has(name)).map(([, plugin]) => plugin),
  ];
}
