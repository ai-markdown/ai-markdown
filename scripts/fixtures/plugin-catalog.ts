import { buildCoreRemarkPlugins, isEnginePlugin } from '@ai-markdown/engine';
import { defaultEnginePlugins, type AIMarkdownEnginePlugin } from '@ai-markdown/engine/plugins';
import { highlight, type AIMarkdownEnginePluginName } from '@ai-markdown/react/plugins';
import { pangu, type AIMarkdownEnginePlugin as VuePlugin } from '@ai-markdown/vue/plugins';

const names: AIMarkdownEnginePluginName[] = defaultEnginePlugins.map((plugin) => plugin.name);
const plugins: readonly AIMarkdownEnginePlugin[] = [highlight, pangu];
const verified: boolean = plugins.every(isEnginePlugin);
const vuePlugins: readonly VuePlugin[] = defaultEnginePlugins;
// @ts-expect-error the descriptor must carry the engine seal
const unsealed: AIMarkdownEnginePlugin = { name: 'highlight' };
// The original unary builder still works as a map callback; the switch stays boolean.
const profiles: (readonly AIMarkdownEnginePlugin[])[] = [[], defaultEnginePlugins];
const chains: ReturnType<typeof buildCoreRemarkPlugins>[] = profiles.map(buildCoreRemarkPlugins);
const withoutMath = buildCoreRemarkPlugins(plugins, false);
// @ts-expect-error the math switch is a boolean
buildCoreRemarkPlugins(plugins, 'off');
void [names, verified, vuePlugins, unsealed, chains, withoutMath];
