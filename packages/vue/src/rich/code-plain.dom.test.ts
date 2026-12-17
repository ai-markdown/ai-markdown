// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { highlightLifecycleTests } from '../../../../tests/rich/highlightLifecycle';
import { highlightPreviewTests } from '../../../../tests/rich/highlightPreview';
import { createApp, defineComponent, h, KeepAlive, nextTick, onMounted, ref, type App, type Component } from 'vue';
import { AIMarkdown } from '../AIMarkdown';
import { MarkdownCodeBlock, createMarkdownCodeBlock, CodeLanguageFormat } from './code-plain';

let app: App | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  app?.unmount();
  container?.remove();
  app = undefined;
  container = undefined;
});

const mount = (pre: Component = MarkdownCodeBlock, streaming = true) => {
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  const content = ref('');
  app = createApp({
    render: () => h(AIMarkdown, { content: content.value, streaming, customComponents: { pre } }),
  });
  app.mount(scope);
  const render = async (next: string) => {
    content.value = next;
    await nextTick();
  };
  /** Feeds the document four characters at a time, so most chunks end in the middle of a line. */
  const stream = async (next: string) => {
    let frames = 0;
    for (let end = 4; end < next.length + 4; end += 4, frames++)
      await render(next.slice(0, Math.min(end, next.length)));
    return frames;
  };
  return { render, stream, label: () => scope.querySelector('.aimd-toolbar > span')?.textContent };
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)).then(nextTick);

test('highlighting follows the renderer theme while preserving custom scheme names on the block', async () => {
  const scheme = ref('dark');
  const calls: string[] = [];
  const pre = createMarkdownCodeBlock({
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      highlight({ code, colorScheme }) {
        calls.push(colorScheme);
        return { tokens: [{ text: code }] };
      },
    },
  });
  const scope = (container = document.createElement('div'));
  app = createApp({
    render: () => h(AIMarkdown, { content: '```js\nx\n```', colorScheme: scheme.value, customComponents: { pre } }),
  });
  app.mount(scope);
  await nextTick();
  expect(calls.at(-1)).toBe('dark');
  scheme.value = 'solarized';
  await nextTick();
  expect(calls.at(-1)).toBe('light');
  expect(scope.querySelector('.aimd-code')?.getAttribute('data-aimd-color-scheme')).toBe('solarized');
});

test('mermaidEngine: false shows highlighted source even over a registered mermaid renderer', async () => {
  const Preview = defineComponent({ props: ['code'], setup: () => () => h('output', 'custom preview') });
  const pre = createMarkdownCodeBlock({
    mermaidEngine: false,
    renderers: { mermaid: Preview },
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
    },
  });
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  app = createApp({
    render: () => h(AIMarkdown, { content: '```mermaid\ngraph LR; A-->B;\n```', customComponents: { pre } }),
  });
  app.mount(scope);
  await wait(0);
  expect(scope.querySelector('output')).toBeNull();
  const code = scope.querySelector('code');
  expect(code?.textContent).toContain('A-->B');
  // The block is not a preview, so its source is highlighted and offers no source/preview switch.
  expect(code?.getAttribute('data-highlight-status')).toBe('ready');
  expect(scope.querySelector('.aimd-toolbar button[aria-pressed]')).toBeNull();
});

// Fence languages are lowercased, so only all-lowercase members can collide.
test.each(['constructor', '__proto__'])(
  'mermaidEngine: false never resolves an unregistered %s fence to an inherited property',
  async (language) => {
    const pre = createMarkdownCodeBlock({ mermaidEngine: false });
    const scope = (container = document.createElement('div'));
    document.body.append(scope);
    app = createApp({
      render: () => h(AIMarkdown, { content: `~~~${language}\nbody\n~~~`, customComponents: { pre } }),
    });
    app.mount(scope);
    await wait(0);
    expect(scope.querySelector('.aimd-code')).not.toBeNull();
    expect(scope.querySelector('code')?.textContent).toContain('body');
    expect(scope.querySelector('.aimd-toolbar button[aria-pressed]')).toBeNull();
  }
);

test('failed preparation shows the source and reports the error', async () => {
  const pre = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      prepare: () => Promise.reject(new Error('engine failed')),
      highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
    },
  });
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  app = createApp({ render: () => h(AIMarkdown, { content: '```ts\nconst x = 1;\n```', customComponents: { pre } }) });
  app.mount(scope);
  await wait(0);
  const code = scope.querySelector('code');
  expect(code?.getAttribute('data-highlight-status')).toBe('error');
  expect(code?.textContent).toContain('const x = 1;');
  expect(code?.querySelector('[style]')).toBeNull();
});

function cachedCode(pre: Component) {
  const visible = ref(true);
  const text = ref('one');
  const Chunk = defineComponent({
    setup: () => () =>
      h(AIMarkdown, {
        content: text.value ? '~~~ts\n' + text.value + '\n~~~' : 'Waiting',
        streaming: true,
        customComponents: { pre },
      }),
  });
  container = document.body.appendChild(document.createElement('div'));
  app = createApp({ render: () => h(KeepAlive, null, () => (visible.value ? h(Chunk) : null)) });
  app.mount(container);
  return { visible, text };
}

highlightLifecycleTests((options) => {
  const { visible, text } = cachedCode(createMarkdownCodeBlock(options));
  return {
    container: container!,
    async render(active, code) {
      visible.value = active;
      text.value = code;
      await nextTick();
    },
  };
});

test('caching cancels a pending frame and hidden appends cannot schedule another', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const { visible, text } = cachedCode(createMarkdownCodeBlock({ highlightIntervalMs: 100 }));
    await nextTick();
    text.value += ' more';
    await nextTick();
    expect(vi.getTimerCount()).toBe(1);
    visible.value = false;
    await nextTick();
    expect(vi.getTimerCount()).toBe(0);
    text.value += ' two';
    await nextTick();
    expect(vi.getTimerCount()).toBe(0);
    visible.value = true;
    await nextTick();
    await vi.advanceTimersByTimeAsync(100);
    expect(container!.querySelector('code')?.textContent?.trim()).toBe('one more two');
  } finally {
    vi.useRealTimers();
  }
});

test.each(['adapter', 'callback'])('cached blocks pause synchronous %s highlighting', async (kind) => {
  const seen: string[] = [];
  const record = (code: string) => {
    seen.push(code.trim());
    return code;
  };
  const pre = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    ...(kind === 'callback'
      ? { highlight: record }
      : {
          highlighter: {
            languageFormat: CodeLanguageFormat.Shiki,
            highlight: ({ code }) => ({ tokens: [{ text: record(code) }] }),
          },
        }),
  });
  const { visible, text } = cachedCode(pre);
  await nextTick();
  expect(seen).toEqual(['one']);
  visible.value = false;
  await nextTick();
  text.value = 'hidden edit';
  await nextTick();
  // A new block can mount inside an already cached page.
  text.value = '';
  await nextTick();
  text.value = 'two';
  await nextTick();
  expect(seen).toEqual(['one']);
  visible.value = true;
  await nextTick();
  expect(seen).toEqual(['one', 'two']);
});

test('late preparation cannot highlight or reload a deactivated block', async () => {
  const old = Promise.withResolvers<void>();
  const prepare = vi.fn().mockReturnValueOnce(old.promise).mockResolvedValue(undefined);
  const highlight = vi.fn(({ code }) => ({ tokens: [{ text: code }] }));
  const pre = createMarkdownCodeBlock({
    highlighter: { languageFormat: CodeLanguageFormat.Shiki, prepare, highlight },
  });
  const { visible, text } = cachedCode(pre);
  await wait(0);
  expect(prepare).toHaveBeenCalledTimes(1);
  visible.value = false;
  await nextTick();
  old.resolve();
  await wait(0);
  text.value = 'new source';
  await nextTick();
  expect(highlight).not.toHaveBeenCalled();
  expect(prepare).toHaveBeenCalledTimes(1);
  visible.value = true;
  await wait(0);
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(highlight).toHaveBeenCalledTimes(1);
  expect(container!.querySelector('code span')?.textContent?.trim()).toBe('new source');
});

test('unmounting releases every incremental session it allocated', async () => {
  let created = 0;
  const disposed = new Set<number>();
  const pre = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    highlighter: {
      languageFormat: CodeLanguageFormat.Pierre,
      isReady: () => true,
      highlight: () => {
        throw new Error('stateless path must not run');
      },
      createSession: () => {
        const id = ++created;
        return {
          highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
          dispose: () => {
            disposed.add(id);
          },
        };
      },
    },
  });
  const body = ref('const first = 1;');
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  app = createApp({
    render: () => h(AIMarkdown, { content: '```ts\n' + body.value, streaming: true, customComponents: { pre } }),
  });
  app.mount(scope);
  await wait(0);
  body.value = 'const first = 1;\nconst second = 2;';
  await wait(0);
  expect(scope.querySelector('code')?.getAttribute('data-highlight-status')).toBe('ready');
  app.unmount();
  app = undefined;
  expect(created).toBeGreaterThan(0);
  expect(disposed.size).toBe(created);
});

describe('a code block that streams in mid-line chunks', () => {
  test('keeps one custom renderer mounted', async () => {
    let mounts = 0;
    const resetKeys = new Set<string>();
    const Demo = defineComponent({
      props: {
        code: String,
        language: String,
        streaming: Boolean,
        colorScheme: String,
        active: Boolean,
        resetKey: { type: String, required: true },
      },
      setup(props) {
        onMounted(() => mounts++);
        return () => (resetKeys.add(props.resetKey), h('div', String(props.code?.length)));
      },
    });
    const lines = Array.from({ length: 8 }, (_, i) => `node_${i} --> node_${i + 1} with a label\n`).join('');
    const frames = await mount(createMarkdownCodeBlock({ renderers: { demo: Demo } })).stream(`\`\`\`demo\n${lines}`);
    expect(frames).toBeGreaterThan(50);
    expect(mounts).toBe(1);
    expect(resetKeys.size).toBe(1);
  });

  test('separate documents give independent blocks at offset zero distinct reset keys', async () => {
    const Demo = defineComponent({
      props: ['resetKey'],
      setup: (props) => () => h('output', props.resetKey),
    });
    const pre = createMarkdownCodeBlock({ renderers: { demo: Demo } });
    const scope = (container = document.createElement('div'));
    app = createApp({
      render: () =>
        ['first', 'second'].map((documentId) =>
          h(AIMarkdown, { documentId, content: '```demo\nexample\n```', customComponents: { pre } })
        ),
    });
    app.mount(scope);
    await nextTick();
    const keys = Array.from(scope.querySelectorAll('output'), (node) => node.textContent);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test('another document at the same position is another block, even when its text continues', async () => {
    let mounts = 0;
    const Demo = defineComponent({
      props: { code: String, resetKey: String },
      setup(props) {
        onMounted(() => mounts++);
        return () => h('div', props.code);
      },
    });
    const pre = createMarkdownCodeBlock({ renderers: { demo: Demo } });
    const scope = (container = document.createElement('div'));
    document.body.append(scope);
    const state = ref({ documentId: 'first', content: '```demo\nimport a\n```' });
    app = createApp({
      render: () => h(AIMarkdown, { ...state.value, customComponents: { pre } }),
    });
    app.mount(scope);
    await nextTick();
    expect(mounts).toBe(1);
    // The same document growing: one renderer.
    state.value = { documentId: 'first', content: '```demo\nimport a\nimport b\n```' };
    await nextTick();
    expect(mounts).toBe(1);
    // Another message whose block starts with the same text.
    state.value = { documentId: 'second', content: '```demo\nimport a\nimport b\nimport c\n```' };
    await nextTick();
    await nextTick();
    expect(mounts).toBe(2);
  });

  test('throttles highlight to the configured interval', async () => {
    let calls = 0;
    const Block = createMarkdownCodeBlock({ highlightIntervalMs: 60_000, highlight: (code) => (calls++, code) });
    const lines = Array.from({ length: 20 }, (_, i) => `const value${i} = compute(${i});\n`).join('');
    const frames = await mount(Block).stream(`\`\`\`js\n${lines}`);
    expect(frames).toBeGreaterThan(100);
    expect(calls).toBeLessThan(5);
  });
});

describe('unlabelled code block language', () => {
  const block = (body: string) => `\`\`\`\n${body}`;

  // The replacement is longer than the old text by less than minGrowthChars (80), so the detector's
  // own checkpoint does not run and only the reset can drop the old verdict.
  test('a replaced block shows the language of its new text, not the old verdict', async () => {
    const typescript = Array.from({ length: 4 }, (_, i) => `export const value${i}: number = ${i} as number;`).join(
      '\n'
    );
    const python = Array.from(
      { length: 4 },
      (_, i) => `def handler_${i}(request):\n    import os\n    return None`
    ).join('\n');
    const view = mount();
    await view.render(block(typescript));
    expect(view.label()).toBe('typescript');
    await view.render(block(python));
    expect(view.label()).toBe('python');
  });

  // The streaming detector looks again only after 80 more characters, and the document-level
  // streaming flag does not say that this fence has closed. A block that has stopped changing
  // is judged as complete instead.
  test('a short block is labelled once its text settles, while the document still streams', async () => {
    const view = mount();
    await view.stream('Run this:\n\n```\ndef add(a, b):\n    return a + b\n\nprint(add(1, 2))\n```\n\nMore prose.');
    await wait(100); // the pending 50 ms frame
    await wait(400); // the 300 ms settle
    expect(view.label()).toBe('python');
  });
});

describe('shared highlighting adapters', () => {
  test('Shiki receives TSX without lossy conversion; adapter wins over legacy', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    const names: string[] = [];
    const Block = createMarkdownCodeBlock({
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        highlight: ({ code, language }) => {
          names.push(language);
          return { tokens: [{ text: code, color: '#ff0000' }] };
        },
      },
      highlight: () => {
        throw new Error('legacy must not execute');
      },
    });
    await mount(Block).render('```tsx\nconst view = <Widget />;\n```');
    expect(names).toContain('tsx');
    expect(container?.querySelector('code span')?.textContent).toContain('<Widget />');
    expect(container?.querySelector('Widget')).toBeNull();
  });
  highlightPreviewTests(async (prepare, markdown) => {
    const Block = createMarkdownCodeBlock({
      renderers: { tsx: () => h('output', 'preview') },
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        prepare,
        highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
      },
    });
    await mount(Block, false).render(markdown);
    return {
      container: container!,
      async flush(action) {
        action();
        await wait(0);
      },
    };
  });

  test('async preparation renders latest source', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    let done!: () => void;
    const Block = createMarkdownCodeBlock({
      highlightIntervalMs: 0,
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        prepare: () =>
          new Promise<void>((resolve) => {
            done = resolve;
          }),
        highlight: ({ code }) => ({ tokens: [{ text: code }] }),
      },
    });
    const view = mount(Block);
    await view.render('```tsx\nconst old = <Old />;\n```');
    await wait(0);
    expect(container?.querySelector('code')?.getAttribute('data-highlight-status')).toBe('loading');
    await view.render('```tsx\nconst latest = <Latest />;\n```');
    done();
    await wait(0);
    expect(container?.querySelector('code')?.getAttribute('data-highlight-status')).toBe('ready');
    expect(container?.querySelector('code')?.textContent).toContain('<Latest />');
  });
  test('legacy callbacks can explicitly select Shiki names', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    const names: string[] = [];
    await mount(
      createMarkdownCodeBlock({
        languageFormat: CodeLanguageFormat.Shiki,
        highlight: (code, language) => {
          names.push(language);
          return code;
        },
      })
    ).render('```vue\n<template>Hello</template>\n```');
    expect(names).toContain('vue');
  });
});

test('server rendering never prepares async engines and escapes plaintext fallback', async () => {
  const { createSSRApp } = await import('vue');
  const { renderToString } = await import('@vue/server-renderer');
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  let prepared = 0;
  const pre = createMarkdownCodeBlock({
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      prepare: async () => {
        prepared++;
      },
      highlight: ({ code }) => ({ tokens: [{ text: code }] }),
    },
  });
  const html = await renderToString(
    createSSRApp({
      render: () => h(AIMarkdown, { content: '```tsx\n<script>unsafe</script>\n```', customComponents: { pre } }),
    })
  );
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('data-highlight-status="loading"');
  expect(prepared).toBe(0);
});

test('hydrates a preloaded mutable adapter and preserves its session across Markdown appends', async () => {
  const { createSSRApp } = await import('vue');
  const { renderToString } = await import('@vue/server-renderer');
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  let created = 0;
  const warnings: string[] = [],
    codes: string[] = [];
  const pre = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    highlighter: {
      languageFormat: CodeLanguageFormat.Pierre,
      isReady: () => true,
      highlight: () => {
        throw new Error('render must not mutate the engine');
      },
      createSession: () => {
        created++;
        return {
          highlight: ({ code }) => {
            codes.push(code);
            return { tokens: [{ text: code, color: '#123456' }] };
          },
          dispose() {},
        };
      },
    },
  });
  const body = ref('a'),
    streaming = ref(false);
  const host = {
    render: () =>
      h(AIMarkdown, {
        content: '```tsx\n' + body.value,
        streaming: streaming.value,
        customComponents: { pre },
      }),
  };
  container = document.createElement('div');
  container.innerHTML = await renderToString(createSSRApp(host));
  document.body.append(container);
  expect(created).toBe(0);
  app = createSSRApp(host);
  app.config.warnHandler = (message) => warnings.push(message);
  app.mount(container);
  await nextTick();
  streaming.value = true;
  for (const next of ['ab', 'abc', 'abc\nnext']) {
    body.value = next;
    await nextTick();
  }
  expect(warnings.filter((message) => /hydration/i.test(message))).toEqual([]);
  expect(created).toBe(1);
  expect(codes).toContain('ab\n');
  expect(codes).toContain('abc\n');
  expect(container.querySelector('code')?.textContent).toBe('abc\nnext\n');
});

test('reprepares an evicted grammar without remounting the code block', async () => {
  let ready = false;
  let loads = 0;
  const pre = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      isReady: () => ready,
      prepare: async () => {
        loads++;
        ready = true;
      },
      highlight: ({ code }) => {
        if (!ready) throw new Error('grammar missing');
        return { tokens: [{ text: code }] };
      },
    },
  });
  const { render } = mount(pre);
  await render('```ts\nfirst\n```');
  await wait(0);
  const block = container?.querySelector('code');
  expect(block?.getAttribute('data-highlight-status')).toBe('ready');
  ready = false;
  await render('```ts\nfirst + second\n```');
  await wait(0);
  expect(container?.querySelector('code')).toBe(block);
  expect(block?.getAttribute('data-highlight-status')).toBe('ready');
  expect(block?.textContent).toContain('first + second');
  expect(loads).toBe(2);
});

test.each([
  { preloaded: true, reactive: false },
  { preloaded: false, reactive: true },
  { preloaded: false, reactive: false },
])('reloads a static block after eviction on a fold (%o)', async ({ preloaded, reactive }) => {
  const ready = reactive ? ref(preloaded) : { value: preloaded };
  let prepares = 0;
  const pre = createMarkdownCodeBlock({
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      isReady: () => ready.value,
      prepare() {
        prepares++;
        ready.value = true;
      },
      highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
    },
  });
  await mount(pre, false).render('~~~ts\nconst value = 1;\n~~~');
  await wait(0);
  const block = container!.querySelector('code')!;
  const toggle = container!.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
  expect(block.dataset.highlightStatus).toBe('ready');
  expect(prepares).toBe(preloaded ? 0 : 1);
  ready.value = false;
  for (let i = 0; i < 2; i++) {
    toggle.click();
    await wait(0);
  }
  expect(container!.querySelector('code')).toBe(block);
  expect(block.dataset.highlightStatus).toBe('ready');
  expect(block.querySelector('span')?.textContent).toContain('const value = 1;');
  expect(prepares).toBe(preloaded ? 1 : 2);
});

test('evicted blocks can share a pending grammar and one can unmount during reload', async () => {
  const load = Promise.withResolvers<void>();
  let ready = true;
  const prepared: string[] = [];
  const highlighted: string[] = [];
  const pre = createMarkdownCodeBlock({
    highlighter: {
      languageFormat: CodeLanguageFormat.Shiki,
      isReady: () => ready,
      prepare: ({ code }) => {
        prepared.push(code.trim());
        return load.promise;
      },
      highlight: ({ code }) => {
        highlighted.push(code.trim());
        return { tokens: [{ text: code }] };
      },
    },
  });
  const view = mount(pre, false);
  const first = '~~~ts\nfirst\n~~~';
  await view.render(first + '\n\n~~~ts\nsecond\n~~~');
  await wait(0);
  expect(highlighted.slice().sort()).toEqual(['first', 'second']);
  highlighted.length = 0;
  ready = false;
  const toggle = () =>
    container!.querySelectorAll<HTMLButtonElement>('button[aria-expanded]').forEach((b) => b.click());
  for (let i = 0; i < 2; i++) {
    toggle();
    await wait(0);
  }
  expect(prepared.slice().sort()).toEqual(['first', 'second']);
  await view.render(first);
  expect(container!.querySelectorAll('code')).toHaveLength(1);
  ready = true;
  load.resolve();
  await wait(0);
  expect(highlighted).toEqual(['first']);
  expect(container!.querySelector('code')?.dataset.highlightStatus).toBe('ready');
});

test('failed preview retries on changed source and completion, keeping a successful instance', async () => {
  let mounts = 0;
  const chart = defineComponent({
    props: { code: { type: String, required: true }, streaming: Boolean },
    setup(props) {
      onMounted(() => {
        mounts++;
      });
      return () => {
        if (props.streaming && props.code.trim() === 'wait') throw new Error('waiting');
        return h('output', props.code.trim() === 'wait' ? 'done' : JSON.parse(props.code).join(','));
      };
    },
  });
  const pre = createMarkdownCodeBlock({ renderers: { chart } });
  const scope = (container = document.body.appendChild(document.createElement('div')));
  const code = ref('[1,'),
    streaming = ref(true);
  app = createApp({
    render: () =>
      h(AIMarkdown, { content: '~~~chart\n' + code.value, streaming: streaming.value, customComponents: { pre } }),
  });
  app.mount(scope);
  await nextTick();
  expect(scope.querySelector('[role="alert"]')).not.toBeNull();
  code.value = '[1,2]';
  await nextTick();
  expect(scope.querySelector('output')?.textContent).toBe('1,2');
  code.value += ' ';
  await nextTick();
  expect(mounts).toBe(1);
  code.value = 'wait';
  await nextTick();
  expect(scope.querySelector('[role="alert"]')).not.toBeNull();
  streaming.value = false;
  await nextTick();
  expect(scope.querySelector('output')?.textContent).toBe('done');
});
