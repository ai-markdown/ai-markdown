// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { AIMarkdown } from '../AIMarkdown';
import { AIMarkdownBehaviorsProvider } from '../context';
import { UnsupportedDiagramError } from '@ai-markdown/core/components';
import { createMarkdownCodeBlock, createPeleLoader } from './code';

const mermaidMock = vi.hoisted(() => ({
  renders: [] as string[],
  initialize: vi.fn(),
  /** The rejection message for a source, or null when it parses. */
  rejects: (_code: string): string | null => null,
}));
vi.mock('mermaid', () => {
  const siteConfig = () => ({ securityLevel: 'strict', theme: 'base', darkMode: false, suppressErrorRendering: true });
  return {
    default: {
      initialize: mermaidMock.initialize,
      parse: (code: string) => {
        const reason = mermaidMock.rejects(code);
        return reason === null ? Promise.resolve(true) : Promise.reject(new Error(reason));
      },
      render: (_id: string, code: string) => {
        mermaidMock.renders.push(code);
        return Promise.resolve({
          svg: `<svg data-mock-diagram="${mermaidMock.renders.length}"></svg>`,
          diagramType: 'flowchart',
        });
      },
      mermaidAPI: { getSiteConfig: siteConfig, getConfig: siteConfig },
    },
  };
});

let app: App | undefined;
let container: HTMLElement | undefined;
afterEach(() => {
  app?.unmount();
  container?.remove();
  app = container = undefined;
  mermaidMock.renders.length = 0;
  mermaidMock.initialize.mockClear();
  mermaidMock.rejects = () => null;
});

const Block = createMarkdownCodeBlock({ mermaidIntervalMs: 0 });
const fence = (body: string) => `\`\`\`mermaid\n${body}`;
const settle = async () => {
  for (let i = 0; i < 8; i++) await nextTick().then(() => Promise.resolve());
};
const mount = async (content: string, streaming: boolean, block = Block) => {
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  const props = ref({ content, streaming });
  app = createApp({
    render: () => h(AIMarkdown, { ...props.value, customComponents: { pre: block } }),
  });
  app.mount(scope);
  await settle();
  return {
    render: async (next: string, live: boolean) => {
      props.value = { content: next, streaming: live };
      await settle();
    },
    diagram: () => scope.querySelector('[data-mock-diagram]')?.getAttribute('data-mock-diagram'),
    status: () => scope.querySelector('.aimd-diagram [role="status"]')?.textContent,
    alert: () => scope.querySelector('.aimd-diagram [role="alert"] p')?.textContent,
    retry: () => scope.querySelector('.aimd-diagram [role="alert"] button') as HTMLButtonElement | null,
  };
};

test('a streamed diagram waits quietly, keeps the last diagram, and reports only the final source', async () => {
  mermaidMock.rejects = (code) => (code.includes('A--\n') || code.includes('BROKEN') ? 'Parse error on line 2' : null);
  const view = await mount(fence('graph TD;\nA--'), true);
  expect(view.status()).toBe('Waiting for diagram…');
  expect(view.alert()).toBeUndefined();
  await view.render(fence('graph TD;\nA-->B;'), true);
  expect(view.diagram()).toBe('1');
  await view.render(fence('graph TD;\nA-->B;\nBROKEN'), true);
  expect(view.diagram()).toBe('1');
  expect(view.alert()).toBeUndefined();
  await view.render(fence('graph TD;\nA-->B;\nBROKEN'), false);
  expect(view.diagram()).toBeUndefined();
  expect(view.alert()).toBe('Parse error on line 2');
});

test('a broken static append replaces the preview with a retryable error', async () => {
  const view = await mount(fence('graph TD;\nA-->B;'), false);
  expect(view.diagram()).toBe('1');
  mermaidMock.rejects = () => 'Incomplete edge';
  await view.render(fence('graph TD;\nA-->B;\nB-->'), false);
  expect(view.diagram()).toBeUndefined();
  expect(view.alert()).toBe('Incomplete edge');
  expect(view.retry()).not.toBeNull();
});

test('a static failure offers a retry, and the same source is not rendered twice', async () => {
  mermaidMock.rejects = () => 'Parse error on line 1';
  const view = await mount(fence('graph TD;\nA-->B;'), false);
  expect(view.alert()).toBe('Parse error on line 1');
  mermaidMock.rejects = () => null;
  view.retry()!.click();
  await settle();
  expect(view.diagram()).toBe('1');
  await view.render(fence('graph TD;\nA-->B;'), false);
  expect(mermaidMock.renders).toHaveLength(1);
});

test('uses an optional engine without rendering through Mermaid', async () => {
  const render = vi.fn(() => ({ svg: '<svg data-mock-diagram="pele"></svg>', type: 'flowchart' }));
  const block = createMarkdownCodeBlock({ mermaidEngine: createPeleLoader(async () => ({ render })) });
  const view = await mount(fence('graph LR; A-->B;'), false, block);
  expect(view.diagram()).toBe('pele');
  expect(render).toHaveBeenCalledOnce();
  expect(mermaidMock.renders).toEqual([]);
});

test('an existing diagram updates its palette when the enclosing scheme changes', async () => {
  const colorScheme = ref('sepia');
  const pre = createMarkdownCodeBlock({
    mermaidEngine: createPeleLoader(async () => ({ render: () => ({ svg: '<svg></svg>', type: 'flowchart' }) })),
  });
  const scope = (container = document.createElement('div'));
  app = createApp({
    render: () =>
      h(AIMarkdown, { content: fence('graph LR; A-->B;'), colorScheme: colorScheme.value, customComponents: { pre } }),
  });
  app.mount(scope);
  await settle();
  const palette = () => scope.querySelector<SVGElement>('.aimd-diagram svg')?.style.colorScheme;
  expect(palette()).toBe('light');
  colorScheme.value = 'dark';
  await settle();
  expect(palette()).toBe('dark');
});

test('false disables the diagram and leaves ordinary source controls', async () => {
  await mount(fence('graph LR; A-->B;'), false, createMarkdownCodeBlock({ mermaidEngine: false }));
  expect(container?.querySelector('.aimd-diagram')).toBeNull();
  expect(container?.querySelector('code')?.textContent).toContain('A-->B');
  expect(mermaidMock.renders).toEqual([]);
});

test('a group can disable fallback and a factory can restore it with the inherited appearance', async () => {
  const mermaidEngine = async () => ({
    kind: 'svg' as const,
    async render() {
      throw new UnsupportedDiagramError('flowchart');
    },
  });
  const group = { mermaidEngine, mermaidFallback: false, mermaidTheme: 'neo', mermaidLook: 'handDrawn' } as const;
  const blocks = [createMarkdownCodeBlock(), createMarkdownCodeBlock({ mermaidFallback: true })];
  const scope = (container = document.createElement('div'));
  app = createApp({
    render: () =>
      h(AIMarkdownBehaviorsProvider, { value: { codeBlock: group } }, () =>
        blocks.map((pre) =>
          h(AIMarkdown, {
            colorScheme: 'dark',
            content: fence('graph LR; A-->B;'),
            customComponents: { pre },
          })
        )
      ),
  });
  app.mount(scope);
  await settle();
  await settle();
  const [disabled, restored] = scope.querySelectorAll('.aimd-code');
  expect(disabled.querySelector('[role="alert"]')).not.toBeNull();
  expect(restored.querySelector('svg')).not.toBeNull();
  expect(mermaidMock.renders).toHaveLength(1);
  expect(mermaidMock.initialize).toHaveBeenCalledWith(
    expect.objectContaining({ theme: 'neo-dark', look: 'handDrawn' })
  );
});

test('false also wins over a renderer registered for the fence', async () => {
  const Preview = defineComponent({ props: ['code'], setup: () => () => h('output', 'custom preview') });
  await mount(
    fence('graph LR; A-->B;'),
    false,
    createMarkdownCodeBlock({ mermaidEngine: false, renderers: { mermaid: Preview } })
  );
  expect(container?.querySelector('output')).toBeNull();
  expect(container?.querySelector('code')?.textContent).toContain('A-->B');
});
