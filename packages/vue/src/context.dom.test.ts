// @vitest-environment jsdom
import { renderToString } from '@vue/server-renderer';
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';
import {
  createApp,
  createSSRApp,
  defineComponent,
  h,
  isReadonly,
  isRef,
  nextTick,
  shallowReactive,
  shallowRef,
  toRef,
  type App,
  type ComputedRef,
} from 'vue';
import { AIMarkdown } from './AIMarkdown';
import {
  AIMarkdownBehaviorsProvider,
  AIMarkdownStateProvider,
  useAIMarkdown,
  useAIMarkdownBehaviors,
  useAIMarkdownDocument,
  useAIMarkdownMetadata,
  useAIMarkdownState,
  useAIMarkdownTheme,
  type AIMarkdownAggregate,
  type AIMarkdownBehaviorGroups,
  type AIMarkdownStateGroups,
} from './context';
import { AIMarkdownDocuments, useDocumentRegistry } from './documents';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.restoreAllMocks();
});

test('aggregate preserves the narrow contexts and nested refs through SSR, hydration and updates', async () => {
  const warn = vi.spyOn(console, 'warn');
  const error = vi.spyOn(console, 'error');
  type Metadata = { id: string };
  const metadata = shallowRef<Metadata | undefined>({ id: 'first' });
  const fontSize = shallowRef(15);
  const id = shallowRef('');
  const streaming = shallowRef(false);
  const instances: AIMarkdownAggregate<Metadata>[] = [];
  const Probe = defineComponent({
    setup() {
      const md = useAIMarkdown<Metadata>();
      instances.push(md);
      expect(Object.keys(md).sort()).toEqual(['behaviors', 'document', 'metadata', 'state', 'theme']);
      expect(md.document).toBe(useAIMarkdownDocument());
      expect(md.metadata).toBe(useAIMarkdownMetadata<Metadata>());
      expect(md.state).toBe(useAIMarkdownState());
      expect(md.theme).toBe(useAIMarkdownTheme());
      expect(md.behaviors).toBe(useAIMarkdownBehaviors());
      expect([md.state, md.theme, md.behaviors, md.metadata].every(isReadonly)).toBe(true);
      expect([md.metadata, ...Object.values(md.document)].every(isRef)).toBe(true);
      expectTypeOf(md.metadata).toEqualTypeOf<ComputedRef<Metadata | undefined>>();
      const { documentId, documentIdExplicit, clobberPrefix } = md.document;
      const { streaming: snapshot } = md.state;
      const live = toRef(md.state, 'streaming');
      return () =>
        h(
          'output',
          {
            'data-doc': documentId.value,
            'data-explicit': String(documentIdExplicit.value),
            'data-prefix': clobberPrefix.value,
          },
          [md.metadata.value?.id, md.theme.fontSize, live.value, snapshot].join('/')
        );
    },
  });
  const customComponents = { strong: Probe };
  const Root = {
    render: () =>
      h(AIMarkdownDocuments, null, () =>
        h(AIMarkdown, {
          content: '**probe**[^x].\n\n[^x]: text',
          customComponents,
          metadata: metadata.value,
          documentId: id.value,
          fontSize: fontSize.value,
          streaming: streaming.value,
        })
      ),
  };
  const host = document.createElement('div');
  host.innerHTML = await renderToString(createSSRApp(Root));
  const output = host.querySelector('output')!;
  const generated = output.dataset.doc!;
  expect(generated).toBeTruthy();
  expect(output.dataset.explicit).toBe('false');
  expect(output.textContent).toBe('first/15px/false/false');
  app = createSSRApp(Root);
  app.mount(host);
  await nextTick();
  const current = instances[1];
  const ownScope = current.document.scope.value;
  expect(current.document.documentId.value).toBe(generated);
  expect(current.metadata.value).toBe(metadata.value);
  expect(current.behaviors).toEqual({
    math: true,
    blockMemo: true,
    incrementalParse: true,
    preserveOrphanReferences: true,
  });
  id.value = 'a/b c';
  metadata.value = { id: 'second' };
  streaming.value = true;
  fontSize.value = 17;
  await nextTick();
  expect(output.dataset.doc).toBe('a/b c');
  expect(output.dataset.explicit).toBe('true');
  expect(output.dataset.prefix).toBe('a%2Fb%20c-user-content-');
  expect(host.querySelector('[data-footnote-ref]')?.id).toBe(output.dataset.prefix + 'fnref-x');
  expect(current.document.scope.value).not.toBe(ownScope);
  expect(current.metadata.value).toBe(metadata.value);
  expect(output.textContent).toBe('second/17px/true/false');
  id.value = '';
  metadata.value = undefined;
  streaming.value = false;
  fontSize.value = 19;
  await nextTick();
  expect(output.dataset.doc).toBe(generated);
  expect(current.document.scope.value).toBe(ownScope);
  expect(current.metadata.value).toBeUndefined();
  expect(output.textContent).toBe('/19px/false/false');
  expect(host.querySelector('output')).toBe(output);
  expect(instances).toHaveLength(2);
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
});

test('state and behavior groups replace whole groups, follow additions and removals and isolate siblings', async () => {
  const outer = shallowRef<AIMarkdownBehaviorGroups>({
    codeBlock: { defaultExpanded: false, autoDetectUnknownLanguage: false },
    gallery: { zoom: true },
  });
  const override = { defaultExpanded: true };
  const inner = shallowReactive<AIMarkdownBehaviorGroups>({ codeBlock: override });
  const lifecycle = { pending: true };
  const state = shallowRef<AIMarkdownStateGroups>({ tool: lifecycle });
  const local = shallowReactive<AIMarkdownStateGroups>({ tool: {} });
  const probes: AIMarkdownAggregate[] = [];
  const Probe = defineComponent({
    setup() {
      const md = useAIMarkdown();
      probes.push(md);
      const code = toRef(md.behaviors, 'codeBlock');
      return () => h('output', JSON.stringify([code.value, md.behaviors.gallery, md.state.tool, md.state.extra]));
    },
  });
  const options = { content: 'probe', customComponents: { p: Probe } };
  const host = document.createElement('div');
  app = createApp({
    render: () =>
      h(AIMarkdownBehaviorsProvider, { value: outer.value }, () =>
        h(AIMarkdownStateProvider, { value: state.value }, () => [
          h(AIMarkdownBehaviorsProvider, { value: inner }, () =>
            h(AIMarkdownStateProvider, { value: local }, () => h(AIMarkdown, options))
          ),
          h(AIMarkdown, options),
        ])
      ),
  });
  app.mount(host);
  const [first, second] = probes;
  expect(first.behaviors.codeBlock).toBe(override);
  expect(first.behaviors.gallery).toBe(outer.value.gallery);
  expect(first.state.tool).toBe(local.tool);
  expect(second.behaviors.codeBlock).toBe(outer.value.codeBlock);
  expect(second.state.tool).toBe(lifecycle);
  const outputs = host.querySelectorAll('output');
  expect(JSON.parse(outputs[0].textContent!)).toEqual([override, { zoom: true }, {}, null]);
  delete inner.codeBlock;
  delete local.tool;
  local.extra = { id: 'job' };
  await nextTick();
  expect(first.behaviors.codeBlock).toBe(outer.value.codeBlock);
  expect(first.state.tool).toBe(lifecycle);
  expect(Object.keys(first.state).sort()).toEqual(['extra', 'streaming', 'tool']);
  expect('extra' in second.state).toBe(false);
  expect(JSON.parse(outputs[0].textContent!)).toEqual([outer.value.codeBlock, { zoom: true }, lifecycle, local.extra]);
  outer.value = { codeBlock: { defaultExpanded: true }, diagram: {} };
  state.value = {};
  await nextTick();
  expect(Object.keys(first.behaviors).sort()).toEqual([
    'blockMemo',
    'codeBlock',
    'diagram',
    'incrementalParse',
    'math',
    'preserveOrphanReferences',
  ]);
  expect('tool' in first.state).toBe(false);
  expect(JSON.parse(outputs[0].textContent!)).toEqual([outer.value.codeBlock, null, null, local.extra]);
  inner.codeBlock = {};
  delete local.extra;
  await nextTick();
  expect(JSON.parse(outputs[0].textContent!)).toEqual([{}, null, null, null]);
  expect(JSON.parse(outputs[1].textContent!)).toEqual([outer.value.codeBlock, null, null, null]);
  expect(probes).toHaveLength(2);
});

test('the renderer resolves core keys last and provider warnings are rate limited', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const enabled = shallowRef(true);
  const Probe = {
    setup() {
      const { state, behaviors } = useAIMarkdown();
      return () => h('output', JSON.stringify([state.streaming, { ...behaviors }]));
    },
  };
  const customComponents = { p: Probe };
  const host = document.createElement('div');
  app = createApp({
    render: () =>
      h(AIMarkdownStateProvider, { value: { streaming: !enabled.value } as never }, () =>
        h(AIMarkdownBehaviorsProvider, { value: { blockMemo: !enabled.value } as never }, () =>
          h(AIMarkdown, {
            content: 'probe',
            customComponents,
            streaming: enabled.value,
            math: enabled.value,
            blockMemo: enabled.value,
            incrementalParse: enabled.value ? 'conservative' : false,
            preserveOrphanReferences: !enabled.value,
          })
        )
      ),
  });
  app.mount(host);
  for (const value of [true, false, true, false]) {
    enabled.value = value;
    await nextTick();
    expect(JSON.parse(host.textContent!)).toEqual([
      value,
      {
        math: value,
        blockMemo: value,
        incrementalParse: value ? 'conservative' : false,
        preserveOrphanReferences: !value,
      },
    ]);
  }
  expect(warn).toHaveBeenCalledTimes(4);
  for (const part of [
    'core key `streaming`',
    'core key `blockMemo`',
    'AIMarkdownStateProvider value',
    'AIMarkdownBehaviorsProvider value',
  ])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(part));
});

function expectOutsideRenderer() {
  for (const hook of [
    useAIMarkdown,
    useAIMarkdownState,
    useAIMarkdownBehaviors,
    useAIMarkdownDocument,
    useAIMarkdownMetadata,
    useAIMarkdownTheme,
  ])
    expect(() => hook()).toThrow('inside <AIMarkdown>');
  expect(useDocumentRegistry('doc').value).toBeNull();
}

test('context reads outside setup report the renderer guard without a Vue injection warning', () => {
  const warn = vi.spyOn(console, 'warn');
  expectOutsideRenderer();
  expect(warn).not.toHaveBeenCalled();
});

test('providers alone do not supply a renderer context', async () => {
  const Probe = {
    setup() {
      expectOutsideRenderer();
      return () => null;
    },
  };
  await renderToString(
    h(AIMarkdownStateProvider, { value: { app: {} } }, () =>
      h(AIMarkdownBehaviorsProvider, { value: { codeBlock: {} } }, () => h(Probe))
    )
  );
  type BehaviorProps = InstanceType<typeof AIMarkdownBehaviorsProvider>['$props'];
  type StateProps = InstanceType<typeof AIMarkdownStateProvider>['$props'];
  expectTypeOf<BehaviorProps['value']>().toEqualTypeOf<AIMarkdownBehaviorGroups>();
  expectTypeOf<StateProps['value']>().toEqualTypeOf<AIMarkdownStateGroups>();
  expectTypeOf<{ incrementalParse: object }>().not.toExtend<AIMarkdownBehaviorGroups>();
  expectTypeOf<{ streaming: object }>().not.toExtend<AIMarkdownStateGroups>();
});

test('nested template bindings read the current id and metadata without implicit ref unwrapping', async () => {
  const Capture = defineComponent({
    props: { doc: String, mid: String },
    setup: (props) => () => h('output', [props.doc, props.mid].join('/')),
  });
  const Template = defineComponent({
    components: { Capture },
    setup: () => ({ md: useAIMarkdown<{ id: string }>() }),
    template: '<Capture :doc="md.document.documentId.value" :mid="md.metadata.value?.id" />',
  });
  const id = shallowRef('first');
  const customComponents = { p: Template };
  const Root = {
    render: () =>
      h(AIMarkdown, { content: 'body', customComponents, documentId: id.value, metadata: { id: id.value } }),
  };
  const host = document.createElement('div');
  host.innerHTML = await renderToString(createSSRApp(Root));
  expect(host.textContent).toBe('first/first');
  app = createSSRApp(Root);
  app.mount(host);
  for (const value of ['second', 'third']) {
    id.value = value;
    await nextTick();
    expect(host.textContent).toBe(value + '/' + value);
  }
});
