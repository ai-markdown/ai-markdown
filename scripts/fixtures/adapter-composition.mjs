// Executed in the tarball consumer, including with development entry points.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const input = [
  '# Title',
  '',
  '    example',
  '',
  '[app](/article)',
  '',
  '![photo](/pic.png)',
  '',
  '| Col |',
  '| :-: |',
  '| One |',
].join('\n');
for (const load of [(name) => import(name), require]) {
  const React = await load('react');
  const { renderToString: renderReact } = await load('react-dom/server');
  const { createSSRApp, defineComponent, h, shallowRef, unref } = await load('vue');
  const { renderToString: renderVue } = await load('@vue/server-renderer');
  const { omitUndefined } = await load('@ai-markdown/core/components');
  const engine = await load('@ai-markdown/engine');
  assert.equal(engine.preprocessLaTeX('example \\(x+1\\)'), 'example $$x+1$$');
  for (const framework of ['react', 'vue']) {
    const name = '@ai-markdown/' + framework;
    const api = await load(name);
    const plugins = await load(name + '/plugins');
    assert.equal('preprocessLaTeX' in api, false);
    for (const key of [
      'defaultEnginePlugins',
      'definitionList',
      'highlight',
      'pangu',
      'removeComments',
      'smartypants',
    ]) {
      assert.equal(key in api, false);
      assert.equal(plugins[key], engine[key]);
    }
    const { MarkdownImage, MarkdownTable } = await load(name + '/components');
    const { createMarkdownCodeBlock } = await load(name + '/components/code/plain');
    const Code = createMarkdownCodeBlock({ labels: { copy: 'Copy snippet' } });
    const react = framework === 'react';
    if (!react) {
      // Exercise the minimum Vue peer, not just the build workspace's Vue.
      const options = shallowRef({ table: { copy: true } });
      const stable = api.useStableValue(options);
      const record = api.useStableRecord(options, { table: api.AIMarkdownStabilityPolicy.DEEP_EQUAL });
      const first = [stable.value, record.value];
      options.value = { table: { copy: true } };
      assert.equal(stable.value, first[0]);
      assert.equal(record.value, first[1]);
      options.value = { table: { copy: false } };
      assert.equal(stable.value.table.copy, false);
      assert.equal(record.value.table.copy, false);
    }
    const element = react ? React.createElement : h;
    let visited = false;
    function assertContext(md, registry) {
      assert.equal(unref(md.document.documentIdExplicit), true);
      assert.deepEqual(unref(registry).chunkOrder, []);
      assert.equal(unref(md.document.documentId), 'consumer');
      assert.equal(unref(md.metadata).id, 42);
      assert.equal(md.state.reader.name, 'app');
      assert.equal(md.theme.fontSize, '19px');
      assert.equal(md.behaviors.blockMemo, true);
      assert.deepEqual(md.behaviors.codeBlock, { defaultExpanded: true });
      assert.equal(md.behaviors.search.enabled, true);
      visited = true;
    }
    const pre = react
      ? function WrappedPre(props) {
          assertContext(api.useAIMarkdown(), api.useDocumentRegistry('consumer'));
          return element('aside', null, element(Code, props));
        }
      : defineComponent({
          props: ['node'],
          inheritAttrs: false,
          setup(props, { slots, attrs }) {
            assertContext(api.useAIMarkdown(), api.useDocumentRegistry('consumer'));
            return () => h('aside', null, [h(Code, { ...attrs, node: props.node }, slots)]);
          },
        });
    const Shell = react
      ? ({ children }) => element('article', null, children)
      : (_, { slots }) => h('article', slots.default());
    const defaults = { pre, img: MarkdownImage, table: MarkdownTable };
    const app = {
      pre: undefined,
      a: react ? ({ children }) => element('mark', null, children) : (_, { slots }) => h('mark', slots.default()),
    };
    const props = {
      ...api.defineTheme({ fontSize: 16, Typography: Shell }),
      ...api.defineBehaviors({ blockMemo: true }),
      ...api.definePipeline({
        enginePlugins: plugins.defaultEnginePlugins,
        customComponents: { ...defaults, ...omitUndefined(app), h1: 'h2', th: 'th', td: 'td' },
      }),
      content: input,
      documentId: 'consumer',
      metadata: { id: 42 },
      fontSize: 19,
    };
    function provide(component, value, child) {
      return element(component, value === undefined ? null : { value }, react ? child() : { default: child });
    }
    const layers = () =>
      provide(api.AIMarkdownStateProvider, { reader: { name: 'app' } }, () =>
        provide(api.AIMarkdownBehaviorsProvider, { codeBlock: { formatJson: true }, search: { enabled: true } }, () =>
          provide(api.AIMarkdownBehaviorsProvider, { codeBlock: { defaultExpanded: true } }, () =>
            element(api.AIMarkdown, props)
          )
        )
      );
    const render = () => provide(api.AIMarkdownDocuments, undefined, layers);
    const html = react ? renderReact(render()) : await renderVue(createSSRApp({ render }));
    assert(visited);
    for (const tag of ['th', 'td']) {
      const cell = html.match(new RegExp('<' + tag + '(?: [^>]*)?>'))?.[0];
      assert.match(cell, /text-align:center/);
      assert.doesNotMatch(cell, / align=/);
    }
    for (const marker of [
      '<article',
      '<h2>Title</h2>',
      '<aside>',
      'Copy snippet',
      '<mark>app</mark>',
      'Copy table',
      'aimd-image',
    ]) {
      assert(html.includes(marker), framework + ' missing ' + marker + ' in ' + html);
    }
  }
}
