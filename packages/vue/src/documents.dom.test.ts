// @vitest-environment jsdom
import { renderToString } from '@vue/server-renderer';
import { expect, expectTypeOf, test, vi } from 'vitest';
import { createApp, defineComponent, h, isProxy, nextTick, ref, watch, type ComputedRef } from 'vue';
import type { Registry } from '@ai-markdown/engine';
import { AIMarkdown } from './AIMarkdown';
import { AIMarkdownDocuments, useDocumentRegistry, useDocumentScope } from './documents';

test('a direct registry read is scoped, explicit by default, and empty during SSR', async () => {
  const seen: Registry[] = [];
  const Probe = defineComponent({
    setup() {
      const direct = useDocumentRegistry('doc');
      expectTypeOf(direct).toEqualTypeOf<ComputedRef<Registry | null>>();
      expectTypeOf<Registry>().not.toHaveProperty('registerChunk');
      expect(useDocumentRegistry('doc', false).value).toBeNull();
      expect(useDocumentRegistry('').value).toBeNull();
      expect(useDocumentRegistry(undefined).value).toBeNull();
      const scope = useDocumentScope();
      if (scope) {
        expect(direct.value).toBe(scope.acquire('doc'));
        expect(direct.value?.chunkOrder).toEqual([]);
        expect(isProxy(direct.value)).toBe(false);
        seen.push(direct.value!);
      } else expect(direct.value).toBeNull();
      return () => null;
    },
  });
  await renderToString(
    h('main', [
      h(Probe),
      h(AIMarkdownDocuments, null, () => [h(AIMarkdown, { documentId: 'doc', content: 'body' }), h(Probe), h(Probe)]),
      h(AIMarkdownDocuments, null, () => h(Probe)),
    ])
  );
  expect(seen).toHaveLength(3);
  expect(seen[0]).toBe(seen[1]);
  expect(seen[0]).not.toBe(seen[2]);
});

test('registry readers follow both inputs, subscription cleanup, and last-chunk eviction', async () => {
  const id = ref('first');
  const enabled = ref(true);
  const visible = ref(true);
  const destination = ref('/one');
  let read!: ComputedRef<Registry | null>;
  const notify = vi.fn();
  const cleanup = vi.fn();
  const Probe = {
    setup() {
      read = useDocumentRegistry(() => id.value, enabled);
      watch(
        read,
        (registry, _, onCleanup) => {
          if (!registry) return;
          const unsubscribe = registry.subscribe(notify);
          onCleanup(() => {
            unsubscribe();
            cleanup(registry);
          });
        },
        { immediate: true }
      );
      return () => null;
    },
  };
  const app = createApp({
    render: () =>
      h(AIMarkdownDocuments, null, () => [
        h(Probe),
        visible.value && h(AIMarkdown, { documentId: id.value, content: '[ref]: ' + destination.value }),
      ]),
  });
  let last: Registry | null;
  const settle = async () => {
    await nextTick();
    await new Promise<void>((resolve) => queueMicrotask(resolve));
    await nextTick();
  };
  app.mount(document.createElement('div'));
  try {
    await settle();
    const first = read.value!;
    expect(first.resolveLinkDef('REF')?.url).toBe('/one');
    expect(notify).toHaveBeenCalled();
    enabled.value = false;
    await settle();
    expect(read.value).toBeNull();
    expect(cleanup).toHaveBeenCalledWith(first);
    notify.mockClear();
    destination.value = '/two';
    await settle();
    expect(first.resolveLinkDef('REF')?.url).toBe('/two');
    expect(notify).not.toHaveBeenCalled();
    enabled.value = true;
    await settle();
    expect(read.value).toBe(first);
    id.value = 'second';
    await settle();
    const second = read.value!;
    expect(second).not.toBe(first);
    expect(first.chunkOrder).toEqual([]);
    expect(second.resolveLinkDef('REF')?.url).toBe('/two');
    visible.value = false;
    await settle();
    expect(second.chunkOrder).toEqual([]);
    visible.value = true;
    await settle();
    expect(read.value).not.toBe(second);
    expect(read.value?.chunkOrder).toHaveLength(1);
    expect(read.value?.resolveLinkDef('REF')?.url).toBe('/two');
    last = read.value;
  } finally {
    app.unmount();
  }
  expect(cleanup).toHaveBeenLastCalledWith(last);
  expect(read.value).toBeNull();
});

test('separately evaluated entries share document and provider injection keys', async () => {
  const otherContext = await import('./context');
  vi.resetModules();
  const { AIMarkdownStateProvider, AIMarkdownBehaviorsProvider } = await import('./context');
  const otherDocuments = await import('./documents');
  const { AIMarkdown: OtherMarkdown } = await import('./AIMarkdown');
  const Probe = {
    setup() {
      const md = otherContext.useAIMarkdown();
      expect(md.state.tool).toEqual({ active: true });
      expect(md.behaviors.gallery).toEqual({ zoom: false });
      const registry = useDocumentRegistry(md.document.documentId, md.document.documentIdExplicit);
      expect(registry.value).toBe(otherDocuments.useDocumentRegistry('shared').value);
      expect(registry.value).not.toBeNull();
      return () => null;
    },
  };
  await renderToString(
    h(AIMarkdownDocuments, null, () =>
      h(AIMarkdownStateProvider, { value: { tool: { active: true } } }, () =>
        h(AIMarkdownBehaviorsProvider, { value: { gallery: { zoom: false } } }, () =>
          h(OtherMarkdown, { content: 'body', documentId: 'shared', customComponents: { p: Probe } })
        )
      )
    )
  );
});
