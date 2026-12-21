/**
 * `@ai-markdown/vue/plugins` — the sealed engine plugin catalog.
 *
 * ```ts
 * import { definePipeline } from '@ai-markdown/vue';
 * import { highlight, definitionList, pangu } from '@ai-markdown/vue/plugins';
 *
 * const pipeline = definePipeline({ enginePlugins: [highlight, definitionList, pangu] });
 * // absent  → defaultEnginePlugins (all five)
 * // present → wholesale replacement (array-atomic semantics)
 * ```
 *
 * @module @ai-markdown/vue/plugins
 */

export {
  highlight,
  definitionList,
  smartypants,
  pangu,
  removeComments,
  defaultEnginePlugins,
} from '@ai-markdown/engine/plugins';
export type { AIMarkdownEnginePlugin, AIMarkdownEnginePluginName } from '@ai-markdown/engine/plugins';
