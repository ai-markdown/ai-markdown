// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest';
import { highlightLifecycleTests } from '../../../../tests/rich/highlightLifecycle';
import { highlightPreviewTests } from '../../../../tests/rich/highlightPreview';
import { act, Activity, useEffect, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
// Imported by package name, like the component itself, so both share one React context.
import { AIMarkdown } from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  MarkdownCodeBlock,
  createMarkdownCodeBlock,
  type CodeRendererInput,
  type MarkdownCodeBlockProps,
} from './code-plain';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

const mount = (pre: ComponentType<MarkdownCodeBlockProps> = MarkdownCodeBlock, streaming = true) => {
  const scope = (container = document.createElement('div'));
  document.body.append(scope);
  root = createRoot(scope);
  const render = (content: string) =>
    act(async () => {
      root!.render(<AIMarkdown content={content} streaming={streaming} customComponents={{ pre }} />);
    });
  /** Feeds the document four characters at a time, so most chunks end in the middle of a line. */
  const stream = async (content: string) => {
    let frames = 0;
    for (let end = 4; end < content.length + 4; end += 4, frames++) {
      await render(content.slice(0, Math.min(end, content.length)));
    }
    return frames;
  };
  return { render, stream, label: () => scope.querySelector('.aimd-toolbar > span')?.textContent };
};

const wait = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

highlightLifecycleTests((options) => {
  const pre = createMarkdownCodeBlock(options);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  return {
    container,
    async render(visible, code) {
      await act(async () => {
        root!.render(
          <Activity mode={visible ? 'visible' : 'hidden'}>
            <AIMarkdown content={'~~~ts\n' + code + '\n~~~'} streaming customComponents={{ pre }} />
          </Activity>
        );
      });
    },
  };
});

describe('a code block that streams in mid-line chunks', () => {
  test('keeps one custom renderer mounted', async () => {
    const seen = { mounts: 0, resetKeys: new Set<string>() };
    function Demo(props: CodeRendererInput) {
      seen.resetKeys.add(props.resetKey);
      useEffect(() => {
        seen.mounts++;
      }, []);
      return <div>{props.code.length}</div>;
    }
    const lines = Array.from({ length: 8 }, (_, i) => `node_${i} --> node_${i + 1} with a label\n`).join('');
    const frames = await mount(createMarkdownCodeBlock({ renderers: { demo: Demo } })).stream(`\`\`\`demo\n${lines}`);
    expect(frames).toBeGreaterThan(50);
    expect(seen.mounts).toBe(1);
    expect(seen.resetKeys.size).toBe(1);
  });

  test('throttles highlight to the configured interval', async () => {
    let calls = 0;
    const Block = createMarkdownCodeBlock({ highlightIntervalMs: 60_000, highlight: (code) => (calls++, code) });
    const lines = Array.from({ length: 20 }, (_, i) => `const value${i} = compute(${i});\n`).join('');
    const frames = await mount(Block).stream(`\`\`\`js\n${lines}`);
    expect(frames).toBeGreaterThan(100);
    // The first frame, plus the frame React renders when the block mounts on the client.
    expect(calls).toBeLessThan(5);
  });
});

describe('unlabelled code block language', () => {
  const block = (body: string) => `\`\`\`\n${body}`;

  // The replacement is longer than the old text by less than minGrowthChars (80), so the detector's
  // own checkpoint does not run and only a new detector can drop the old verdict.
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
  test('Shiki receives TSX without lossy highlight.js conversion; the new adapter wins over legacy', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    const languages: string[] = [];
    const Block = createMarkdownCodeBlock({
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        highlight: ({ code, language }) => {
          languages.push(language);
          return { tokens: [{ text: code, color: '#ff0000' }] };
        },
      },
      highlight: () => {
        throw new Error('legacy must not execute');
      },
    });
    await mount(Block).render('```tsx\nconst view = <Widget />;\n```');
    expect(languages).toContain('tsx');
    expect(container?.querySelector('code span')?.textContent).toContain('<Widget />');
    expect(container?.querySelector('Widget')).toBeNull();
  });
  highlightPreviewTests(async (prepare, markdown) => {
    const Block = createMarkdownCodeBlock({
      renderers: { tsx: () => <output>preview</output> },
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
        await act(async () => action());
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
    expect(container?.querySelector('code')?.getAttribute('data-highlight-status')).toBe('loading');
    await view.render('```tsx\nconst latest = <Latest />;\n```');
    await act(async () => {
      done();
    });
    expect(container?.querySelector('code')?.getAttribute('data-highlight-status')).toBe('ready');
    expect(container?.querySelector('code')?.textContent).toContain('<Latest />');
  });
  test('failed preparation shows the source and reports the error', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    const Block = createMarkdownCodeBlock({
      highlightIntervalMs: 0,
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        prepare: () => Promise.reject(new Error('engine failed')),
        highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
      },
    });
    await mount(Block).render('```ts\nconst x = 1;\n```');
    await wait(0);
    const code = container?.querySelector('code');
    expect(code?.getAttribute('data-highlight-status')).toBe('error');
    expect(code?.textContent).toContain('const x = 1;');
    expect(code?.querySelector('[style]')).toBeNull();
  });

  test('legacy callbacks keep their default names but may explicitly select Shiki', async () => {
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    const names: string[] = [];
    const Block = createMarkdownCodeBlock({
      languageFormat: CodeLanguageFormat.Shiki,
      highlight: (code, language) => {
        names.push(language);
        return code;
      },
    });
    await mount(Block).render('```vue\n<template>Hello</template>\n```');
    expect(names).toContain('vue');
  });
});

test('server rendering never prepares async engines and escapes plaintext fallback', async () => {
  const { renderToString } = await import('react-dom/server');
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
  const html = renderToString(
    <AIMarkdown content={'```tsx\n<script>unsafe</script>\n```'} customComponents={{ pre }} />
  );
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('data-highlight-status="loading"');
  expect(prepared).toBe(0);
});

test('incremental sessions survive StrictMode and release every allocated backend', async () => {
  const { StrictMode } = await import('react');
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  const disposed = new Set<number>();
  let created = 0;
  const Block = createMarkdownCodeBlock({
    highlightIntervalMs: 0,
    highlighter: {
      languageFormat: CodeLanguageFormat.Pierre,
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
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  for (const code of ['const first = 1;', 'const first = 1;\nconst second = 2;']) {
    await act(async () =>
      root!.render(
        <StrictMode>
          <AIMarkdown content={'```ts\n' + code} streaming customComponents={{ pre: Block }} />
        </StrictMode>
      )
    );
    expect(container.querySelector('code')?.textContent).toContain(code);
    expect(container.querySelector('code')?.getAttribute('data-highlight-status')).toBe('ready');
  }
  await act(async () => root!.unmount());
  root = undefined;
  expect(created).toBeGreaterThan(0);
  expect(disposed.size).toBe(created);
});

test('hydrates a preloaded mutable adapter without allocating on the server or resetting for Markdown appends', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  let created = 0;
  const codes: string[] = [],
    recoveries: unknown[] = [];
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
  const view = (body: string, streaming = false) => (
    <AIMarkdown
      content={'```tsx\n' + body}
      streaming={streaming}
      streamingCursor={() => null}
      customComponents={{ pre }}
    />
  );
  container = document.createElement('div');
  container.innerHTML = renderToString(view('a'));
  document.body.append(container);
  expect(created).toBe(0);
  await act(async () => {
    root = hydrateRoot(container!, view('a'), { onRecoverableError: (error) => recoveries.push(error) });
  });
  for (const body of ['ab', 'abc', 'abc\nnext']) await act(async () => root!.render(view(body, true)));
  expect(recoveries).toEqual([]);
  expect(created).toBe(1);
  expect(codes).toContain('ab\n');
  expect(codes).toContain('abc\n');
  expect(container.querySelector('code')?.textContent).toBe('abc\nnext\n');
});

test.each([true, false])(
  'hydrates an asynchronously prepared stateless adapter after preload (supported=%s)',
  async (supported) => {
    const { renderToString } = await import('react-dom/server');
    const { hydrateRoot } = await import('react-dom/client');
    const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
    let ready = false;
    const recoveries: unknown[] = [];
    const pre = createMarkdownCodeBlock({
      highlighter: {
        languageFormat: CodeLanguageFormat.Shiki,
        supports: () => !ready || supported,
        isReady: () => ready,
        prepare: async () => {
          ready = true;
        },
        highlight: ({ code }) => ({ tokens: [{ text: code, color: '#123456' }] }),
      },
    });
    const view = <AIMarkdown content={'```ts\nconst a = 1;\n```'} customComponents={{ pre }} />;
    container = document.createElement('div');
    container.innerHTML = renderToString(view);
    document.body.append(container);
    ready = true;
    await act(async () => {
      root = hydrateRoot(container!, view, { onRecoverableError: (error) => recoveries.push(error) });
    });
    expect(recoveries).toEqual([]);
    expect(container.querySelector('code')?.getAttribute('data-highlight-status')).toBe(supported ? 'ready' : 'plain');
  }
);

test('reprepares an evicted grammar without remounting the code block', async () => {
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  let ready = true;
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
  expect(loads).toBe(1);
});

test.each([true, false])('reloads a static block after eviction on a fold (preloaded=%s)', async (preloaded) => {
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
  const ready = { value: preloaded };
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
    await act(async () => toggle.click());
    await wait(0);
  }
  expect(container!.querySelector('code')).toBe(block);
  expect(block.dataset.highlightStatus).toBe('ready');
  expect(block.querySelector('span')?.textContent).toContain('const value = 1;');
  expect(prepares).toBe(preloaded ? 1 : 2);
});

test('evicted blocks can share a pending grammar and one can unmount during reload', async () => {
  const { CodeLanguageFormat } = await import('@ai-markdown/core/components');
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
    await act(async () => toggle());
    await wait(0);
  }
  expect(prepared.slice().sort()).toEqual(['first', 'second']);
  await view.render(first);
  expect(container!.querySelectorAll('code')).toHaveLength(1);
  ready = true;
  await act(async () => load.resolve());
  await wait(0);
  expect(highlighted).toEqual(['first']);
  expect(container!.querySelector('code')?.dataset.highlightStatus).toBe('ready');
});

test('failed preview retries on changed source and completion, keeping a successful instance', async () => {
  let mounts = 0;
  function Chart({ code, streaming }: CodeRendererInput) {
    useEffect(() => {
      mounts++;
    }, []);
    if (streaming && code.trim() === 'wait') throw new Error('waiting');
    return <output>{code.trim() === 'wait' ? 'done' : JSON.parse(code).join(',')}</output>;
  }
  const pre = createMarkdownCodeBlock({ renderers: { chart: Chart } });
  const scope = (container = document.body.appendChild(document.createElement('div')));
  root = createRoot(scope, { onCaughtError: () => {} });
  const frame = (code: string, streaming = true) =>
    act(async () => {
      root!.render(<AIMarkdown content={'~~~chart\n' + code} streaming={streaming} customComponents={{ pre }} />);
    });
  await frame('[1,');
  expect(scope.querySelector('[role="alert"]')).not.toBeNull();
  await frame('[1,2]');
  expect(scope.querySelector('output')?.textContent).toBe('1,2');
  await frame('[1,2] ');
  expect(mounts).toBe(1);
  await frame('wait');
  expect(scope.querySelector('[role="alert"]')).not.toBeNull();
  await frame('wait', false);
  expect(scope.querySelector('output')?.textContent).toBe('done');
});
