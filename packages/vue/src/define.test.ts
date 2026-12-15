import { expect, it } from 'vitest';
import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import AIMarkdown, { defineBehaviors, defineTheme, definePipeline } from './index';
import { defaultEnginePlugins } from './plugins';

it('keeps the supplied fragments shallow, stable and free of implicit defaults', async () => {
  const theme = { fontSize: 17 };
  const behavior = { blockMemo: false };
  const pipeline = { enginePlugins: [...defaultEnginePlugins], urlTransform: null };
  expect(defineTheme(theme)).toBe(theme);
  expect(defineBehaviors(behavior)).toBe(behavior);
  expect(definePipeline(pipeline)).toBe(pipeline);
  for (const obj of [theme, behavior, pipeline]) expect(Object.isFrozen(obj)).toBe(true);
  expect(Object.isFrozen(pipeline.enginePlugins)).toBe(false);
  expect(Object.keys(theme)).toEqual(['fontSize']);
  expect(Object.keys(behavior)).toEqual(['blockMemo']);
  expect(Object.keys(pipeline)).toEqual(['enginePlugins', 'urlTransform']);
  const props = { ...theme, ...behavior, ...pipeline, fontSize: 20, content: '[link](/example)' };
  const html = await renderToString(createSSRApp({ render: () => h(AIMarkdown, props) }));
  expect(html).toContain('font-size:20px');
  expect(html).toContain('href="/example"');
});
