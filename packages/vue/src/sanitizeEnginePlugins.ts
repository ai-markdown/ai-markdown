import { isEnginePlugin, type AIMarkdownEnginePlugin } from '@ai-markdown/engine';

export function sanitizeEnginePlugins(plugins: readonly AIMarkdownEnginePlugin[]): readonly AIMarkdownEnginePlugin[] {
  const seen = new Set<string>();
  const kept = plugins.filter((plugin) => {
    if (!isEnginePlugin(plugin as unknown)) {
      if (process.env.NODE_ENV !== 'production') {
        const name = plugin && typeof plugin === 'object' && 'name' in plugin ? ` (name: ${String(plugin.name)})` : '';
        console.warn(
          `[AIMarkdown] \`enginePlugins\` received an object that is not a sealed engine plugin${name}. ` +
            "Only the core-exported plugins from '@ai-markdown/vue/plugins' are accepted; the entry was ignored. " +
            'Third-party content extension goes through `contentPreprocessors` and `customComponents`.'
        );
      }
      return false;
    }
    if (seen.has(plugin.name)) {
      if (process.env.NODE_ENV !== 'production')
        console.warn(
          `[AIMarkdown] \`enginePlugins\` contains duplicate entries for "${plugin.name}"; duplicates are ignored.`
        );
      return false;
    }
    seen.add(plugin.name);
    return true;
  });
  return kept.length === plugins.length ? plugins : kept;
}
