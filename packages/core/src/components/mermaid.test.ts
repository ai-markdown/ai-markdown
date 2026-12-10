// mermaid 12's `initialize` replaces the site config with defaults + the keys
// passed in (`setSiteConfig`). These tests drive `ensureMermaidInitialized`
// against a stub with that replace semantics and a `defaultConfig` shaped like
// 12.4.1's: per-type sections, some of which default to `redux-color`.
// What the written config looks like in a real browser is covered by the
// Storybook tests; here it is the config itself.
import { describe, expect, test, vi } from 'vitest';
import {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidAppearanceKey,
  MERMAID_DEFAULT_MAX_TEXT_SIZE,
  resolveMermaidAppearance,
} from './mermaid';

type Config = Record<string, unknown>;

const isPlain = (value: unknown): value is Config =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
/** mermaid's `assignWithDepth`, enough for these configs: plain objects merge, everything else replaces. */
const merge = (target: Config, source: Config): Config => {
  const out: Config = { ...target };
  for (const [key, value] of Object.entries(source))
    out[key] = isPlain(value) && isPlain(out[key]) ? merge(out[key] as Config, value) : value;
  return out;
};

const defaultConfig = (): Config => ({
  theme: 'default',
  look: 'classic',
  layout: 'elk',
  securityLevel: 'strict',
  darkMode: false,
  startOnLoad: true,
  maxTextSize: 50_000,
  suppressErrorRendering: false,
  fontFamily: '"trebuchet ms", verdana, arial, sans-serif',
  themeVariables: {},
  flowchart: { theme: 'redux-color', look: 'neo', curve: 'basis' },
  sequence: { theme: 'redux-color', look: 'neo' },
  state: { theme: 'redux-color', look: 'neo', layout: 'elk' },
  gantt: { barHeight: 20 },
  sankey: { nodeColors: {} },
  dompurifyConfig: {},
});

function createMermaidStub(host: Config = {}, { withSiteConfig = true } = {}) {
  let site = merge(defaultConfig(), host);
  const initialize = vi.fn((conf: Config) => {
    site = merge(defaultConfig(), conf);
  });
  const copy = () => merge({}, site);
  return {
    initialize,
    mermaidAPI: {
      ...(withSiteConfig ? { getSiteConfig: copy } : {}),
      getConfig: copy,
      defaultConfig: defaultConfig(),
    },
    get site() {
      return site;
    },
    /** The config of the last `initialize` call: what mermaid records as the host's own keys. */
    get written(): Config {
      return initialize.mock.calls.at(-1)![0];
    },
  };
}

describe('resolveMermaidAppearance', () => {
  test('a family follows the color scheme; the dark names are written out, not derived', () => {
    expect(resolveMermaidAppearance('redux-color', undefined, true).theme).toEqual({
      mode: 'explicit',
      name: 'redux-dark-color',
    });
    expect(resolveMermaidAppearance('base', undefined, true).theme).toEqual({ mode: 'explicit', name: 'dark' });
    expect(resolveMermaidAppearance('neo', undefined, false).theme).toEqual({ mode: 'explicit', name: 'neo' });
  });

  test('an explicit side carries its variables; unknown names count as not set', () => {
    const theme = { light: { theme: 'base', themeVariables: { primaryColor: '#123456' } }, dark: 'dark' } as const;
    expect(resolveMermaidAppearance(theme, 'classic', false)).toEqual({
      theme: { mode: 'explicit', name: 'base', variables: { primaryColor: '#123456' } },
      look: 'classic',
    });
    expect(resolveMermaidAppearance('nope' as never, 'sketchy' as never, false)).toEqual({ theme: { mode: 'paired' } });
  });

  test('the key separates paired light from an explicit default, and ignores key order', () => {
    expect(mermaidAppearanceKey(undefined, undefined, false)).not.toBe(
      mermaidAppearanceKey({ light: 'default', dark: 'dark' }, undefined, false)
    );
    const a = { light: { theme: 'base', themeVariables: { a: 1, b: 2 } }, dark: 'dark' } as const;
    const b = { light: { theme: 'base', themeVariables: { b: 2, a: 1 } }, dark: 'dark' } as const;
    expect(mermaidAppearanceKey(a, undefined, false)).toBe(mermaidAppearanceKey(b, undefined, false));
  });
});

describe('ensureMermaidInitialized', () => {
  test('host keys survive, appearance keys are removed, loose is upgraded', () => {
    const tagNameCheck = /^x-/;
    const mermaid = createMermaidStub({
      securityLevel: 'loose',
      fontFamily: 'Inter, sans-serif',
      startOnLoad: false,
      layout: 'dagre',
      theme: 'forest',
      look: 'handDrawn',
      themeVariables: { primaryColor: '#cde498' },
      flowchart: { theme: 'forest', look: 'handDrawn', curve: 'linear' },
      sankey: { nodeColors: { theme: '#ff0000' } },
      dompurifyConfig: { CUSTOM_ELEMENT_HANDLING: { tagNameCheck } },
    });
    ensureMermaidInitialized(mermaid, { dark: false });
    const written = mermaid.written;
    expect(written).toMatchObject({
      securityLevel: 'strict',
      suppressErrorRendering: true,
      fontFamily: 'Inter, sans-serif',
      startOnLoad: false,
      layout: 'dagre',
      flowchart: { curve: 'linear' },
      // `theme` here is a node id, not an appearance key.
      sankey: { nodeColors: { theme: '#ff0000' } },
    });
    expect((written.dompurifyConfig as Config).CUSTOM_ELEMENT_HANDLING).toEqual({ tagNameCheck });
    expect(((written.dompurifyConfig as Config).CUSTOM_ELEMENT_HANDLING as Config).tagNameCheck).toBe(tagNameCheck);
    for (const key of ['theme', 'look', 'themeVariables']) expect(written).not.toHaveProperty(key);
    expect(written.flowchart).not.toHaveProperty('theme');
    expect(written.flowchart).not.toHaveProperty('look');
  });

  test('sandbox is kept; antiscript and an unset level become strict', () => {
    const sandbox = createMermaidStub({ securityLevel: 'sandbox' });
    ensureMermaidInitialized(sandbox, { dark: false });
    expect(sandbox.site.securityLevel).toBe('sandbox');
    for (const securityLevel of ['antiscript', undefined]) {
      const mermaid = createMermaidStub({ securityLevel });
      ensureMermaidInitialized(mermaid, { dark: true });
      expect(mermaid.site.securityLevel).toBe('strict');
    }
  });

  test('paired light writes no theme anywhere, so per-type defaults apply', () => {
    const mermaid = createMermaidStub();
    ensureMermaidInitialized(mermaid, { dark: true });
    ensureMermaidInitialized(mermaid, { dark: false });
    const written = mermaid.written;
    expect(written).not.toHaveProperty('theme');
    expect(written.darkMode).toBe(false);
    for (const section of ['flowchart', 'sequence', 'state'])
      expect((written[section] as Config | undefined)?.theme).toBeUndefined();
  });

  test('paired dark writes dark globally and redux-dark-color where the default is redux-color', () => {
    const mermaid = createMermaidStub({ flowchart: { curve: 'step' }, gantt: { barHeight: 33 } });
    ensureMermaidInitialized(mermaid, { dark: true });
    expect(mermaid.written).toMatchObject({
      theme: 'dark',
      darkMode: true,
      flowchart: { theme: 'redux-dark-color', curve: 'step' },
      sequence: { theme: 'redux-dark-color' },
      state: { theme: 'redux-dark-color' },
      gantt: { barHeight: 33 },
    });
    expect(mermaid.written.gantt).not.toHaveProperty('theme');
  });

  test('an explicit theme is written once, globally, with only its explicit variables', () => {
    const mermaid = createMermaidStub({ themeVariables: { primaryColor: '#host' } });
    ensureMermaidInitialized(mermaid, {
      dark: true,
      theme: { light: 'default', dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1f2937' } } },
      look: 'classic',
    });
    const written = mermaid.written;
    expect(written).toMatchObject({
      theme: 'base',
      look: 'classic',
      themeVariables: { darkMode: true, primaryColor: '#1f2937' },
    });
    expect(written.flowchart).toBeUndefined();
  });

  test('the look option alone keeps the paired theme', () => {
    const mermaid = createMermaidStub();
    ensureMermaidInitialized(mermaid, { dark: true, look: 'classic' });
    expect(mermaid.written).toMatchObject({ look: 'classic', theme: 'dark', flowchart: { theme: 'redux-dark-color' } });
  });

  test('every call writes, so a host change between renders is always corrected', () => {
    const mermaid = createMermaidStub();
    ensureMermaidInitialized(mermaid, { dark: false });
    ensureMermaidInitialized(mermaid, { dark: false });
    expect(mermaid.initialize).toHaveBeenCalledTimes(2);
    mermaid.initialize({ securityLevel: 'loose', fontFamily: 'Georgia', theme: 'default' });
    ensureMermaidInitialized(mermaid, { dark: false });
    expect(mermaid.site.securityLevel).toBe('strict');
    expect(mermaid.site.fontFamily).toBe('Georgia');
    expect(mermaid.written).not.toHaveProperty('theme');
  });

  test('an initialize that rejects the explicit variables is written again without them, and the error is kept', () => {
    const mermaid = createMermaidStub({ fontFamily: 'Inter' });
    mermaid.initialize.mockImplementationOnce(() => {
      throw new Error('Unsupported color format: "var(--brand)"');
    });
    expect(() =>
      ensureMermaidInitialized(mermaid, {
        dark: false,
        theme: { light: { theme: 'base', themeVariables: { primaryColor: 'var(--brand)' } }, dark: 'dark' },
      })
    ).toThrow('Unsupported color format');
    expect(mermaid.initialize).toHaveBeenCalledTimes(2);
    expect(mermaid.written).toMatchObject({ theme: 'base', fontFamily: 'Inter', securityLevel: 'strict' });
    expect(mermaid.written).not.toHaveProperty('themeVariables');
  });

  test('without getSiteConfig no host keys are carried over, and a mermaid without mermaidAPI still gets a safe config', () => {
    // getConfig holds the last diagram's directives too: writing it back would leak them to the next one.
    const fallback = createMermaidStub({ securityLevel: 'loose', fontFamily: 'Inter' }, { withSiteConfig: false });
    ensureMermaidInitialized(fallback, { dark: false });
    expect(fallback.written).toMatchObject({ securityLevel: 'strict' });
    expect(fallback.written).not.toHaveProperty('fontFamily');
    // Without defaultConfig every default would turn into a host key: none are written.
    const initializeOnly = vi.fn();
    const site = { theme: 'forest', layout: 'elk', fontFamily: 'Inter' };
    ensureMermaidInitialized(
      { initialize: initializeOnly, mermaidAPI: { getSiteConfig: () => site } },
      { dark: false }
    );
    expect(initializeOnly.mock.calls[0][0]).not.toHaveProperty('layout');
    expect(initializeOnly.mock.calls[0][0]).not.toHaveProperty('fontFamily');
    const initialize = vi.fn();
    ensureMermaidInitialized({ initialize }, { dark: true });
    expect(initialize.mock.calls[0][0]).toMatchObject({
      securityLevel: 'strict',
      suppressErrorRendering: true,
      theme: 'dark',
      darkMode: true,
    });
  });
});

describe('ensureMermaidInitialized: sections and patches', () => {
  test('theme and look go from every section, including types this mermaid has no defaults for', () => {
    const mermaid = createMermaidStub({ wardley: { theme: 'forest', look: 'handDrawn', width: 900 } });
    ensureMermaidInitialized(mermaid, { dark: true, theme: 'neo' });
    expect(mermaid.written.wardley).toEqual({ width: 900 });
    expect(mermaid.written.theme).toBe('neo-dark');
  });

  test('without defaultConfig, dark still pairs the redux-color types of mermaid 12', () => {
    const initialize = vi.fn();
    ensureMermaidInitialized({ initialize, mermaidAPI: { getSiteConfig: () => ({}) } }, { dark: true });
    expect(initialize.mock.calls[0][0]).toMatchObject({
      theme: 'dark',
      flowchart: { theme: 'redux-dark-color' },
      venn: { theme: 'redux-dark-color' },
    });
  });

  test('an explicit dark theme gets readable edge labels; explicit variables win, paired dark gets none', () => {
    const mermaid = createMermaidStub();
    ensureMermaidInitialized(mermaid, { dark: true, theme: 'base' });
    expect(mermaid.written.themeVariables).toEqual({ edgeLabelBackground: '#444444' });
    ensureMermaidInitialized(mermaid, {
      dark: true,
      theme: { light: 'base', dark: { theme: 'dark', themeVariables: { edgeLabelBackground: '#000000' } } },
    });
    expect(mermaid.written.themeVariables).toEqual({ edgeLabelBackground: '#000000' });
    ensureMermaidInitialized(mermaid, { dark: true });
    expect(mermaid.written).not.toHaveProperty('themeVariables');
  });

  test("the last diagram's directives are cleared before the write", () => {
    const order: string[] = [];
    const initialize = vi.fn(() => void order.push('initialize'));
    const reset = vi.fn(() => void order.push('reset'));
    ensureMermaidInitialized({ initialize, mermaidAPI: { reset } }, { dark: false });
    expect(order).toEqual(['reset', 'initialize']);
  });

  test('the appearance key changes with the color scheme, also without options', () => {
    expect(mermaidAppearanceKey(undefined, undefined, false)).not.toBe(
      mermaidAppearanceKey(undefined, undefined, true)
    );
  });
});

describe('getMermaidMaxTextSize', () => {
  test('reads the site config value and falls back to mermaid default otherwise', () => {
    expect(getMermaidMaxTextSize(createMermaidStub({ maxTextSize: 1234 }))).toBe(1234);
    expect(getMermaidMaxTextSize(createMermaidStub({ maxTextSize: 0 }))).toBe(0);
    expect(getMermaidMaxTextSize(createMermaidStub({}))).toBe(MERMAID_DEFAULT_MAX_TEXT_SIZE);
    expect(getMermaidMaxTextSize(createMermaidStub({ maxTextSize: -1 }))).toBe(MERMAID_DEFAULT_MAX_TEXT_SIZE);
    expect(getMermaidMaxTextSize(createMermaidStub({ maxTextSize: Number.NaN }))).toBe(MERMAID_DEFAULT_MAX_TEXT_SIZE);
    expect(getMermaidMaxTextSize({ initialize: vi.fn() })).toBe(MERMAID_DEFAULT_MAX_TEXT_SIZE);
  });

  test('survives our own initialize because the host keys are passed through', () => {
    const mermaid = createMermaidStub({ securityLevel: 'loose', maxTextSize: 800 });
    ensureMermaidInitialized(mermaid, { dark: false });
    expect(mermaid.site.securityLevel).toBe('strict');
    expect(getMermaidMaxTextSize(mermaid)).toBe(800);
  });
});
