import { setImmediate as tick } from 'node:timers/promises';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  createDiagramController,
  diagramErrorText,
  type DiagramEngine,
  type DiagramRequest,
  type DiagramState,
} from './diagram';
import { defaultDiagramLabels } from './labels';

afterEach(() => vi.useRealTimers());

const request = (code: string, rest: Partial<DiagramRequest> = {}): DiagramRequest => ({
  code,
  dark: false,
  streaming: false,
  active: true,
  interval: 300,
  ...rest,
});
/** An engine that renders the source as its own SVG and rejects the sources `broken` names. */
const fakeEngine = (broken: (code: string) => string | null = () => null, maxTextSize?: number) => {
  const config = () => ({
    securityLevel: 'strict',
    theme: 'base',
    darkMode: false,
    suppressErrorRendering: true,
    maxTextSize,
  });
  const engine = {
    initialize: vi.fn((_config: Record<string, unknown>) => {}),
    parse: vi.fn((code: string) => {
      const reason = broken(code);
      return reason === null ? Promise.resolve(true) : Promise.reject(new Error(reason));
    }),
    render: vi.fn(
      async (_: string, code: string, _container?: object): Promise<{ svg: string; diagramType?: string }> => ({
        svg: code,
        diagramType: 'flowchart',
      })
    ),
    mermaidAPI: { getSiteConfig: config, getConfig: config, reset: vi.fn() },
  };
  return engine satisfies DiagramEngine;
};
const mount = (engine: DiagramEngine | (() => Promise<DiagramEngine>)) => {
  const states: DiagramState[] = [];
  const load = typeof engine === 'function' ? engine : async () => engine;
  const controller = createDiagramController(load, (state) => states.push(state));
  return { controller, states, view: () => states.at(-1)?.view };
};
const rendered = (engine: { render: { mock: { calls: unknown[][] } } }) =>
  engine.render.mock.calls.map((call) => call[1]);

// hast code text ends with a newline, so the sources below do too.
const BASE = 'graph TD;\nA-->B;\n';
const PREFIX = 'graph TD;\nA--\n';
const MORE = 'graph TD;\nA-->B;\nB-->C;\n';

describe('attempts', () => {
  test.each(['load', 'parse', 'render', 'svg'])('a stalled %s does not block an independent engine', async (phase) => {
    const gate = Promise.withResolvers<void>();
    const blocked = fakeEngine();
    if (phase === 'parse')
      blocked.parse.mockImplementationOnce(async () => {
        await gate.promise;
        return true;
      });
    if (phase === 'render')
      blocked.render.mockImplementationOnce(async () => {
        await gate.promise;
        return { svg: 'late' };
      });
    const stuck = createDiagramController(
      async () => {
        if (phase === 'load') await gate.promise;
        if (phase === 'svg')
          return {
            kind: 'svg',
            render: async () => {
              await gate.promise;
              return { svg: 'late' };
            },
          };
        return blocked;
      },
      () => {}
    );
    const healthy = mount(fakeEngine());
    try {
      stuck.update(request(BASE));
      await tick();
      healthy.controller.update(request(MORE));
      await tick();
      expect(healthy.view()).toMatchObject({ kind: 'diagram', svg: MORE });
    } finally {
      stuck.dispose();
      healthy.controller.dispose();
      gate.resolve();
      await tick();
    }
  });

  test('a late parse cannot start drawing after its timeout, and a shared runtime stays serialized', async () => {
    vi.useFakeTimers();
    const gate = Promise.withResolvers<boolean>();
    const engine = fakeEngine();
    engine.parse.mockReturnValueOnce(gate.promise);
    const first = mount(engine);
    // Two wrappers around the same Mermaid share its mutable configuration.
    const second = mount({ ...engine, initialize: vi.fn() });
    first.controller.update(request(BASE));
    await tick();
    second.controller.update(request(MORE));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(first.view()).toMatchObject({ kind: 'error', reason: 'parse', message: /timed out/ });
    expect(second.view()).toMatchObject({ kind: 'error', reason: 'render', message: /timed out/ });
    expect(engine.parse).toHaveBeenCalledTimes(1);
    second.controller.retry();
    await tick();
    expect(engine.parse).toHaveBeenCalledTimes(1);
    gate.resolve(true);
    await tick();
    expect(rendered(engine)).toEqual([MORE]);
    expect(second.view()).toMatchObject({ kind: 'diagram', svg: MORE });
    expect(first.states).toHaveLength(1);
    first.controller.dispose();
    second.controller.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('a stalled loader uses bounded retries and ignores a late download', async () => {
    vi.useFakeTimers();
    const gate = Promise.withResolvers<DiagramEngine>();
    const load = vi.fn(() => gate.promise);
    const { controller, states } = mount(load);
    controller.update(request(BASE));
    await vi.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(4);
    expect(states).toMatchObject([{ loadFailed: true }]);
    gate.resolve(fakeEngine());
    await tick();
    expect(states).toHaveLength(1);
    controller.dispose();
  });

  test('a static source renders at once and publishes the diagram with its chart type', async () => {
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE, chartType: 'flowchart' });
    controller.dispose();
  });

  test('a superseded render publishes nothing, and diagrams take turns with the engine', async () => {
    let release!: (value: { svg: string }) => void;
    const engine = fakeEngine();
    engine.render
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve as typeof release)))
      .mockImplementation(async (_: string, code: string) => ({ svg: code, diagramType: 'flowchart' }));
    const first = mount(engine),
      second = mount(engine);
    first.controller.update(request(BASE));
    await tick();
    first.controller.update(request(MORE));
    second.controller.update(request('graph LR;\nX-->Y;\n', { dark: true }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(1);
    release({ svg: 'obsolete' });
    await tick();
    expect(first.states.some((state) => state.view.kind === 'diagram' && state.view.svg === 'obsolete')).toBe(false);
    expect(first.view()).toMatchObject({ kind: 'diagram', svg: MORE });
    expect(second.view()).toMatchObject({ kind: 'diagram', svg: 'graph LR;\nX-->Y;\n' });
    first.controller.dispose();
    second.controller.dispose();
  });

  test('the same source and theme are not rendered again; a theme change is', async () => {
    const engine = fakeEngine();
    const { controller } = mount(engine);
    controller.update(request(BASE));
    await tick();
    // The host shows something else and comes back.
    controller.update(request(BASE, { active: false }));
    controller.update(request(BASE));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(1);
    controller.update(request(BASE, { dark: true }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(2);
    controller.dispose();
  });

  test('nothing is attempted while inactive, and nothing is published after dispose', async () => {
    const engine = fakeEngine();
    const { controller, states } = mount(engine);
    controller.update(request(BASE, { active: false }));
    await tick();
    expect(engine.parse).not.toHaveBeenCalled();
    controller.update(request(BASE));
    controller.dispose();
    await tick();
    expect(states).toEqual([]);
    // Cancellation is reversible, as a replayed effect needs.
    controller.update(request(BASE));
    await tick();
    expect(states.at(-1)?.view.kind).toBe('diagram');
    controller.dispose();
  });
});

describe('streaming', () => {
  test('mid-line appends share one deadline and render the latest source', async () => {
    vi.useFakeTimers();
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request('graph TD;\n', { streaming: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(rendered(engine)).toEqual(['graph TD;\n']);
    controller.update(request('graph TD;\nA--\n', { streaming: true }));
    await vi.advanceTimersByTimeAsync(200);
    controller.update(request('graph TD;\nA-->B;\n', { streaming: true }));
    await vi.advanceTimersByTimeAsync(99);
    expect(rendered(engine)).toEqual(['graph TD;\n']);
    await vi.advanceTimersByTimeAsync(1);
    // The first deadline stood, and it rendered the text that had arrived by then.
    expect(rendered(engine)).toEqual(['graph TD;\n', 'graph TD;\nA-->B;\n']);
    expect(view()).toMatchObject({ kind: 'diagram', svg: 'graph TD;\nA-->B;\n' });
    controller.dispose();
  });

  test('a zero interval attempts every update, and a non-streaming update needs no timer', async () => {
    vi.useFakeTimers();
    const engine = fakeEngine();
    const { controller } = mount(engine);
    controller.update(request(PREFIX, { streaming: true, interval: 0 }));
    await vi.advanceTimersByTimeAsync(0);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await vi.advanceTimersByTimeAsync(0);
    expect(rendered(engine)).toEqual([PREFIX, BASE]);
    controller.update(request(MORE));
    await vi.advanceTimersByTimeAsync(0);
    expect(rendered(engine)).toEqual([PREFIX, BASE, MORE]);
    expect(vi.getTimerCount()).toBe(0);
    controller.dispose();
  });

  test('a prefix that fails keeps the view: source before the first diagram, the last diagram after', async () => {
    const engine = fakeEngine((code) => (code === PREFIX ? 'Parse error on line 2' : null));
    const { controller, states, view } = mount(engine);
    controller.update(request(PREFIX, { streaming: true, interval: 0 }));
    await tick();
    expect(states).toEqual([]);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    const published = states.length;
    // A rewrite to the failing prefix: still streaming, so the diagram stays.
    controller.update(request(PREFIX, { streaming: true, interval: 0 }));
    await tick();
    expect(states.length).toBe(published);
    controller.dispose();
  });

  test('a new stream on the same instance drops the previous diagram and shows the source', async () => {
    const engine = fakeEngine((code) => (code === PREFIX ? 'Parse error on line 2' : null));
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(view()?.kind).toBe('diagram');
    controller.update(request(PREFIX, { streaming: true }));
    await tick();
    expect(view()).toEqual({ kind: 'source' });
    expect(engine.parse.mock.calls.map((call) => call[0])).toEqual([BASE, PREFIX]);
    controller.dispose();
  });

  test('the end of a stream renders the final source once, and not at all if it is already on screen', async () => {
    const engine = fakeEngine();
    const { controller } = mount(engine);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await tick();
    controller.update(request(BASE));
    await tick();
    expect(rendered(engine)).toEqual([BASE]);
    controller.dispose();

    const late = fakeEngine();
    const other = mount(late);
    vi.useFakeTimers();
    other.controller.update(request(PREFIX, { streaming: true }));
    await vi.advanceTimersByTimeAsync(0);
    other.controller.update(request(BASE, { streaming: true }));
    // The stream ends before the interval: the final source passes through at once.
    other.controller.update(request(BASE));
    await vi.advanceTimersByTimeAsync(0);
    expect(rendered(late)).toEqual([PREFIX, BASE]);
    expect(vi.getTimerCount()).toBe(0);
    other.controller.dispose();
  });

  test('a final source that no longer parses replaces the mid-stream diagram with the error, once', async () => {
    const engine = fakeEngine((code) => (code === MORE ? 'Parse error on line 3' : null));
    const { controller, states, view } = mount(engine);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await tick();
    expect(view()?.kind).toBe('diagram');
    controller.update(request(MORE));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'parse', message: 'Parse error on line 3' });
    // The same error after a theme change is published only once.
    const published = states.length;
    controller.update(request(MORE, { dark: true }));
    await tick();
    expect(states.length).toBe(published);
    controller.dispose();
  });
});

describe('static failures', () => {
  test('a failure is published while nothing has rendered, with a capped plain message', async () => {
    const engine = fakeEngine(() => `Parse error\r\n${'x'.repeat(600)}`);
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    const shown = view();
    expect(shown?.kind).toBe('error');
    if (shown?.kind !== 'error' || shown.reason !== 'parse') throw new Error('expected a parse error');
    expect(shown.message.startsWith('Parse error\nxxx')).toBe(true);
    expect(shown.message.length).toBe(501);
    controller.dispose();
  });

  test.each([PREFIX, MORE])('a failed static update to %j replaces the earlier diagram', async (code) => {
    const engine = fakeEngine((input) => (input === code ? 'invalid source' : null));
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.update(request(code));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'parse', message: 'invalid source' });
    controller.update(request(BASE));
    await tick();
    expect(rendered(engine)).toEqual([BASE, BASE]);
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.dispose();
  });

  test('a failed redraw keeps the preview only while the source matches', async () => {
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    engine.render.mockRejectedValue(new Error('draw failed'));
    controller.update(request(BASE, { dark: true }));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.update(request(MORE, { dark: true }));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'render', message: 'draw failed' });
    controller.dispose();
  });

  test('a failed binding restores the matching preview and its original appearance key', async () => {
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    controller.update(request(BASE, { dark: true }));
    await tick();
    const dark = view();
    if (dark?.kind !== 'diagram') throw new Error('expected a dark diagram');
    dark.onBindError?.(new Error('bind failed'));
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.update(request(BASE));
    await tick();
    expect(rendered(engine)).toEqual([BASE, BASE]);
    controller.dispose();
  });

  test.each([false, true])(
    'a binding failure respects the current streaming state (started streaming: %s)',
    async (streaming) => {
      const { controller, view } = mount(fakeEngine());
      controller.update(request(BASE, { streaming, interval: 0 }));
      await tick();
      controller.update(request(MORE, { streaming, interval: 0 }));
      await tick();
      const final = view();
      if (final?.kind !== 'diagram') throw new Error('expected a new diagram');
      // The host can bind after the final frame has been reused at the end of a stream.
      controller.update(request(MORE));
      final.onBindError?.(new Error('bind failed'));
      expect(view()).toEqual({ kind: 'error', reason: 'render', message: 'bind failed' });
      controller.dispose();
    }
  );

  test('a static append over the size limit removes the earlier diagram before parsing', async () => {
    const engine = fakeEngine(() => null, BASE.length);
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    controller.update(request(MORE));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'tooLarge', length: MORE.length, limit: BASE.length });
    expect(engine.parse).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  test('a source above maxTextSize is not parsed; it is quiet while streaming and reported when the stream ends', async () => {
    const engine = fakeEngine(() => null, 12);
    const { controller, states, view } = mount(engine);
    controller.update(request(MORE, { streaming: true, interval: 0 }));
    await tick();
    expect(states).toEqual([]);
    controller.update(request(MORE));
    await tick();
    expect(engine.parse).not.toHaveBeenCalled();
    // The reason is data; the host's labels turn it into words.
    const shown = view();
    expect(shown).toEqual({ kind: 'error', reason: 'tooLarge', length: MORE.length, limit: 12 });
    expect(shown?.kind === 'error' && diagramErrorText(shown, defaultDiagramLabels)).toBe(
      `Diagram source is ${MORE.length} characters, above mermaid's maxTextSize of 12.`
    );
    controller.dispose();
  });

  test('only a failure of the parse itself is a parse error', async () => {
    const engine = fakeEngine();
    engine.mermaidAPI.getSiteConfig = () => {
      throw new Error('config is broken');
    };
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'render', message: 'config is broken' });
    expect(engine.parse).not.toHaveBeenCalled();
    controller.dispose();
  });

  test('a failure with no text from the engine carries none: the label supplies it', async () => {
    const engine = fakeEngine();
    engine.parse.mockResolvedValue(false);
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'parse', message: '' });
    engine.parse.mockResolvedValue(true);
    engine.render.mockRejectedValue(new Error('  '));
    controller.retry();
    await tick();
    const shown = view();
    expect(shown).toEqual({ kind: 'error', reason: 'render', message: '' });
    expect(shown?.kind === 'error' && diagramErrorText(shown, defaultDiagramLabels)).toBe(
      'Mermaid could not render this diagram.'
    );
    expect(
      shown?.kind === 'error' && diagramErrorText(shown, { ...defaultDiagramLabels, renderFailed: '无法渲染' })
    ).toBe('无法渲染');
    controller.dispose();
  });
});

describe('engine download', () => {
  test('a superseded download cannot spend the last retry of the replacement diagram', async () => {
    vi.useFakeTimers();
    const engine = fakeEngine();
    const old = Promise.withResolvers<typeof engine>();
    // Only the third retry of the current source can succeed.
    let failures = 3;
    const load = vi
      .fn(() => (failures-- > 0 ? Promise.reject(new Error('offline')) : Promise.resolve(engine)))
      .mockReturnValueOnce(old.promise);
    const { controller, states } = mount(load);
    controller.update(request(BASE));
    controller.update(request(MORE));
    expect(load).toHaveBeenCalledTimes(1);
    old.reject(new Error('obsolete'));
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(2);
    expect(states).toEqual([]);
    await vi.runAllTimersAsync();
    expect(states).toMatchObject([{ loadFailed: false, view: { kind: 'diagram', svg: MORE } }]);
    controller.dispose();
  });

  test('exhausted retries remove a mismatched final preview and keep the download error separate', async () => {
    vi.useFakeTimers();
    const engine = fakeEngine();
    const load = vi.fn().mockResolvedValueOnce(engine).mockRejectedValue(new Error('offline'));
    const { controller, states, view } = mount(load);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await vi.advanceTimersByTimeAsync(0);
    controller.update(request(MORE));
    await vi.advanceTimersByTimeAsync(0);
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    await vi.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(5);
    expect(states.at(-1)).toEqual({ view: { kind: 'source' }, loadFailed: true });
    load.mockResolvedValueOnce(engine);
    controller.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(states.at(-1)).toMatchObject({ view: { kind: 'diagram', svg: MORE }, loadFailed: false });
    controller.dispose();
  });

  test('a failed download keeps the view, retries three times, then reports; retry() starts over', async () => {
    vi.useFakeTimers();
    const engine = fakeEngine();
    let failures = 4;
    const load = vi.fn(() => (failures-- > 0 ? Promise.reject(new Error('offline')) : Promise.resolve(engine)));
    const { controller, states, view } = mount(load);
    controller.update(request(BASE));
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(1);
    expect(states).toEqual([]);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1499);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3000);
    // The original attempt and three retries have failed.
    expect(load).toHaveBeenCalledTimes(4);
    expect(states.at(-1)).toEqual({ view: { kind: 'source' }, loadFailed: true });
    expect(vi.getTimerCount()).toBe(0);
    controller.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(5);
    expect(states.at(-1)).toEqual({ view: view(), loadFailed: false });
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.dispose();
  });
});

describe('appearance', () => {
  test('the look alone, or an explicit default instead of the paired theme, renders again', async () => {
    const engine = fakeEngine();
    const { controller } = mount(engine);
    controller.update(request(BASE));
    await tick();
    controller.update(request(BASE, { look: 'classic' }));
    await tick();
    controller.update(request(BASE, { look: 'classic', theme: { light: 'default', dark: 'dark' } }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(3);
    // A new object with the same content is the same appearance.
    controller.update(request(BASE, { look: 'classic', theme: { light: 'default', dark: 'dark' } }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(3);
    controller.dispose();
  });

  test('mermaid is configured with the appearance before parse and again right before render', async () => {
    const order: string[] = [];
    const engine = fakeEngine();
    engine.parse.mockImplementation(async () => (order.push('parse'), true));
    engine.initialize.mockImplementation((config) => void order.push(`initialize ${String(config.theme)}`));
    engine.render.mockImplementation(async (_: string, code: string) => (order.push('render'), { svg: code }));
    engine.mermaidAPI.reset.mockImplementation(() => void order.push('reset'));
    const { controller } = mount(engine);
    controller.update(request(BASE, { dark: true, theme: 'neo' }));
    await tick();
    // ensureMermaidInitialized resets before each write; the last reset hands the queue on clean.
    expect(order).toEqual(['reset', 'initialize neo-dark', 'parse', 'reset', 'initialize neo-dark', 'render', 'reset']);
    controller.dispose();
  });

  test("a failed parse still clears the diagram's directives before the queue moves on", async () => {
    const engine = fakeEngine(() => 'Parse error on line 1');
    const { controller } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(engine.mermaidAPI.reset).toHaveBeenCalledTimes(2);
    expect(engine.initialize).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  test('without reset, mermaid is written only before render: parse clears what the last diagram left', async () => {
    const order: string[] = [];
    const engine = fakeEngine();
    const { reset: _reset, ...api } = engine.mermaidAPI;
    const bare = { ...engine, mermaidAPI: api };
    engine.parse.mockImplementation(async () => (order.push('parse'), true));
    engine.initialize.mockImplementation(() => void order.push('initialize'));
    const { controller } = mount(bare);
    controller.update(request(BASE));
    await tick();
    expect(order).toEqual(['parse', 'initialize']);
    controller.dispose();
  });

  test('the size check reads the limit the write puts in effect', async () => {
    let limit = 100;
    const engine = fakeEngine();
    engine.mermaidAPI.getSiteConfig = () => ({ securityLevel: 'strict', maxTextSize: limit }) as never;
    engine.initialize.mockImplementation(() => void (limit = 12));
    const { controller, view } = mount(engine);
    controller.update(request(MORE));
    await tick();
    expect(view()).toEqual({ kind: 'error', reason: 'tooLarge', length: MORE.length, limit: 12 });
    expect(engine.parse).not.toHaveBeenCalled();
    controller.dispose();
  });

  test('after a corrective failure, returning to the earlier source renders it again', async () => {
    const engine = fakeEngine((code) => (code === MORE ? 'Parse error on line 3' : null));
    const { controller, view } = mount(engine);
    controller.update(request(BASE, { streaming: true, interval: 0 }));
    await tick();
    controller.update(request(MORE));
    await tick();
    expect(view()?.kind).toBe('error');
    controller.dispose();
    controller.update(request(BASE));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.dispose();
  });
});

describe('measurement stage', () => {
  /** Just enough of a DOM for `openDiagramStage`: a body, and layers whose layout the test controls. */
  const installDocument = () => {
    const layers: { isConnected: boolean; rects: number; cssText: string }[] = [];
    const createElement = () => {
      const layer = { isConnected: false, rects: 0, cssText: '' };
      layers.push(layer);
      return {
        get isConnected() {
          return layer.isConnected;
        },
        style: {
          get cssText() {
            return layer.cssText;
          },
          set cssText(value: string) {
            layer.cssText = value;
          },
        },
        setAttribute() {},
        getClientRects: () => ({ length: layer.rects }),
        remove: () => void (layer.isConnected = false),
        layer,
      };
    };
    const attach = (node: { layer: { isConnected: boolean; rects: number } }) => {
      node.layer.isConnected = true;
      node.layer.rects = 1;
    };
    const doc = { createElement, body: { appendChild: attach }, documentElement: { clientWidth: 1024 } };
    (globalThis as { document?: unknown }).document = doc;
    /** A laid-out element in the page, 600px wide. */
    const anchor = {
      isConnected: true,
      clientWidth: 600,
      getClientRects: () => ({ length: 1 }),
      getRootNode: () => doc,
      appendChild: attach,
    };
    return { layers, anchor: () => anchor };
  };
  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  test('render gets a dedicated layer, removed afterwards', async () => {
    const { layers } = installDocument();
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(engine.render.mock.calls[0][2]).toBeDefined();
    expect(layers).toHaveLength(1);
    expect(layers[0].cssText).toContain('position:fixed');
    expect(layers[0].cssText).toContain('width:1024px');
    expect(layers[0].isConnected).toBe(false);
    expect(view()?.kind).toBe('diagram');
    controller.dispose();
  });

  test('a layer in the anchor is used at its width', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    const { controller } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    expect(layers[0].cssText).toContain('position:absolute');
    expect(layers[0].cssText).toContain('width:600px');
    controller.dispose();
  });

  test('a layer in the body never counts as lost: it is already the fallback', async () => {
    const { layers } = installDocument();
    const engine = fakeEngine();
    engine.render.mockImplementationOnce(async (_: string, code: string) => {
      layers[0].rects = 0;
      return { svg: code };
    });
    const { controller, view } = mount(engine);
    controller.update(request(BASE));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(1);
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.dispose();
  });

  test('a layer hidden while mermaid measured drops the result and runs once more', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    // The first render's layer is hidden mid-measurement, as `display:none` on an ancestor would.
    engine.render.mockImplementationOnce(async (_: string, code: string) => {
      layers[0].rects = 0;
      return { svg: `lost ${code}`, diagramType: 'flowchart' };
    });
    const { controller, states, view } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(2);
    expect(states.some((state) => state.view.kind === 'diagram' && state.view.svg.startsWith('lost'))).toBe(false);
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    controller.dispose();
  });

  test('the retry measures in the body, so a layer lost again cannot strand the diagram', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    // Every layer is hidden mid-measurement; only one in the anchor can count as lost.
    engine.render.mockImplementation(async (_: string, code: string) => {
      layers.at(-1)!.rects = 0;
      return { svg: code };
    });
    const { controller, view } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(2);
    expect(layers[1].cssText).toContain('position:fixed');
    expect(view()).toMatchObject({ kind: 'diagram', svg: BASE });
    // A success re-arms the anchor: the next input measures there again.
    controller.update(request(MORE, { anchor }));
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(4);
    expect(layers[2].cssText).toContain('position:absolute');
    expect(view()).toMatchObject({ kind: 'diagram', svg: MORE });
    controller.dispose();
  });

  test('a lost measurement during the corrective pass is retried and still settles it', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine((code) => (code === MORE ? 'Parse error on line 3' : null));
    const { controller, view } = mount(engine);
    controller.update(request(BASE, { streaming: true, interval: 0, anchor }));
    await tick();
    expect(view()?.kind).toBe('diagram');
    // The final source renders, but its layer is hidden: dropped, retried in the body.
    engine.render.mockImplementationOnce(async (_: string, code: string) => {
      layers.at(-1)!.rects = 0;
      return { svg: code };
    });
    const FINAL = 'graph TD;\nA-->B;\nB-->D;\n';
    controller.update(request(FINAL, { anchor }));
    await tick();
    expect(view()).toMatchObject({ kind: 'diagram', svg: FINAL });
    // The recovered diagram is subject to the same static source checks.
    controller.update(request(MORE, { anchor }));
    await tick();
    expect(view()).toMatchObject({ kind: 'error', reason: 'parse' });
    controller.dispose();
  });

  test('a corrective pass that is lost and then fails in the body still shows the error', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    const { controller, view } = mount(engine);
    controller.update(request(BASE, { streaming: true, interval: 0, anchor }));
    await tick();
    expect(view()?.kind).toBe('diagram');
    engine.render
      .mockImplementationOnce(async (_: string, code: string) => {
        layers.at(-1)!.rects = 0;
        return { svg: code };
      })
      .mockRejectedValueOnce(new Error('draw failed'));
    controller.update(request(MORE, { anchor }));
    await tick();
    // The retry decides whether the final source can be shown.
    expect(view()).toEqual({ kind: 'error', reason: 'render', message: 'draw failed' });
    controller.dispose();
  });

  test('the anchor is read when the attempt runs, not when it is queued', async () => {
    const { layers, anchor } = installDocument();
    let release!: () => void;
    const engine = fakeEngine();
    engine.render.mockImplementationOnce(
      (_: string, code: string) => new Promise((resolve) => (release = () => resolve({ svg: code })))
    );
    const first = mount(engine);
    const second = mount(engine);
    first.controller.update(request(BASE));
    await tick();
    let current: typeof anchor | (() => null) = () => null;
    second.controller.update(request(MORE, { anchor: () => current() }));
    current = anchor;
    release();
    await tick();
    expect(layers.at(-1)!.cssText).toContain('position:absolute');
    first.controller.dispose();
    second.controller.dispose();
  });

  test.each(['timeout', 'dispose'])('a stalled draw removes its measurement stage on %s', async (cause) => {
    vi.useFakeTimers();
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    const gate = Promise.withResolvers<{ svg: string }>();
    engine.render.mockReturnValueOnce(gate.promise);
    const { controller, states, view } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    expect(layers[0].isConnected).toBe(true);
    if (cause === 'dispose') controller.dispose();
    else {
      await vi.advanceTimersByTimeAsync(30_000);
      expect(view()).toMatchObject({ kind: 'error', reason: 'render', message: /timed out/ });
    }
    expect(layers[0].isConnected).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    gate.resolve({ svg: 'late' });
    await tick();
    expect(states).toHaveLength(cause === 'dispose' ? 0 : 1);
    controller.dispose();
  });

  test('a layer lost after dispose starts nothing', async () => {
    const { layers, anchor } = installDocument();
    let release!: () => void;
    const engine = fakeEngine();
    engine.render.mockImplementationOnce(
      (_: string, code: string) =>
        new Promise((resolve) => {
          release = () => {
            layers.at(-1)!.rects = 0;
            resolve({ svg: code });
          };
        })
    );
    const { controller, states } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    controller.dispose();
    release();
    await tick();
    expect(engine.render).toHaveBeenCalledTimes(1);
    expect(states).toEqual([]);
  });

  test('a draw-phase throw removes the layer and reports the error', async () => {
    const { layers, anchor } = installDocument();
    const engine = fakeEngine();
    engine.render.mockRejectedValueOnce(new Error('draw failed'));
    const { controller, view } = mount(engine);
    controller.update(request(BASE, { anchor }));
    await tick();
    expect(layers[0].isConnected).toBe(false);
    expect(view()).toEqual({ kind: 'error', reason: 'render', message: 'draw failed' });
    controller.dispose();
  });
});
