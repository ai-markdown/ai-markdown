type MermaidConfig = {
  theme?: string | undefined;
  look?: string | undefined;
  securityLevel?: string | undefined;
  darkMode?: boolean | undefined;
  suppressErrorRendering?: boolean | undefined;
  maxTextSize?: number | undefined;
  themeVariables?: unknown;
};

/** The part of the mermaid module this file touches. Structural so tests can
 *  pass a stub; `mermaidAPI` is deprecated in mermaid's types but present at
 *  runtime in mermaid 12, and it is the only place `getSiteConfig`,
 *  `getConfig` and `defaultConfig` live (the default export has none of them).
 *  No index signature: mermaid's own config type has none, so adding one would
 *  stop the real module from being assignable here. */
export type MermaidInitTarget = {
  initialize(config: MermaidConfig): void;
  mermaidAPI?:
    | {
        getSiteConfig?: (() => MermaidConfig) | undefined;
        getConfig?: (() => MermaidConfig) | undefined;
        defaultConfig?: object | undefined;
        reset?: (() => void) | undefined;
      }
    | undefined;
};

/** Every theme mermaid 12.4.1 registers, except `'null'`. */
export type MermaidThemeName =
  | 'default'
  | 'base'
  | 'dark'
  | 'forest'
  | 'neutral'
  | 'neo'
  | 'neo-dark'
  | 'redux'
  | 'redux-dark'
  | 'redux-color'
  | 'redux-dark-color';
/** One side of an explicit theme: a name, or a name with the variables that customize it. */
export type MermaidThemeSide =
  MermaidThemeName | { theme: MermaidThemeName; themeVariables?: Record<string, unknown> | undefined };
/** A theme family that follows the color scheme, or an explicit theme per scheme. */
export type MermaidTheme =
  'redux-color' | 'redux' | 'neo' | 'base' | { light: MermaidThemeSide; dark: MermaidThemeSide };
export type MermaidLook = 'classic' | 'handDrawn' | 'neo';

const THEME_NAMES: ReadonlySet<string> = new Set<MermaidThemeName>([
  'default',
  'base',
  'dark',
  'forest',
  'neutral',
  'neo',
  'neo-dark',
  'redux',
  'redux-dark',
  'redux-color',
  'redux-dark-color',
]);
/** Light and dark member of each family. Written out: the dark names do not follow one pattern. */
const FAMILIES: Readonly<Record<string, readonly [MermaidThemeName, MermaidThemeName]>> = {
  'redux-color': ['redux-color', 'redux-dark-color'],
  redux: ['redux', 'redux-dark'],
  neo: ['neo', 'neo-dark'],
  base: ['base', 'dark'],
};
const LOOKS: ReadonlySet<string> = new Set<MermaidLook>(['classic', 'handDrawn', 'neo']);

/**
 * What one render writes for its appearance.
 * - `paired`: no theme option. Mermaid's own per-type defaults stay; dark mode
 *   pairs them (`redux-color` → `redux-dark-color`, everything else → `dark`).
 * - `explicit`: one theme for every diagram type, with its explicit variables.
 * The mode is part of the identity: a paired light render and an explicit
 * `default` can resolve to the same name and still write different configs.
 */
export type MermaidAppearance = {
  theme:
    { mode: 'paired' } | { mode: 'explicit'; name: MermaidThemeName; variables?: Record<string, unknown> | undefined };
  look?: MermaidLook | undefined;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/** JSON with sorted keys, so equal appearances give equal strings whatever the key order. */
const stableStringify = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isPlainObject(value))
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
};

/** The appearance one render writes. Unknown names count as not set. */
export function resolveMermaidAppearance(
  theme: MermaidTheme | undefined,
  look: MermaidLook | undefined,
  dark: boolean
): MermaidAppearance {
  const appearance: MermaidAppearance = { theme: { mode: 'paired' } };
  if (look !== undefined && LOOKS.has(look)) appearance.look = look;
  if (typeof theme === 'string') {
    const family = Object.hasOwn(FAMILIES, theme) ? FAMILIES[theme] : undefined;
    if (family) appearance.theme = { mode: 'explicit', name: family[dark ? 1 : 0] };
  } else if (isPlainObject(theme)) {
    const side: unknown = dark ? theme.dark : theme.light;
    const name = typeof side === 'string' ? side : isPlainObject(side) ? side.theme : undefined;
    if (typeof name === 'string' && THEME_NAMES.has(name)) {
      const variables = isPlainObject(side) && isPlainObject(side.themeVariables) ? side.themeVariables : undefined;
      appearance.theme = {
        mode: 'explicit',
        name: name as MermaidThemeName,
        ...(variables && Object.keys(variables).length ? { variables } : {}),
      };
    }
  }
  return appearance;
}

/** A string that changes exactly when the written appearance or the color scheme changes. Usable alone as a memo key. */
export const mermaidAppearanceKey = (theme: MermaidTheme | undefined, look: MermaidLook | undefined, dark: boolean) =>
  stableStringify({ ...resolveMermaidAppearance(theme, look, dark), dark });

/** The types whose mermaid 12.4.1 section defaults to `redux-color`, for a target without `defaultConfig`. */
const REDUX_COLOR_TYPES = [
  'flowchart',
  'swimlane',
  'agentflow',
  'sequence',
  'class',
  'state',
  'er',
  'requirement',
  'usecase',
  'venn',
] as const;
/** Mermaid's `dark` edge labels are #ccc on #585858 (4.43:1); this background gives them enough contrast. */
const DARK_EDGE_LABEL_BACKGROUND = '#444444';

/**
 * `securityLevel` values under which mermaid still sanitizes what it emits.
 * `sandbox` is stricter than `strict` (the diagram renders inside a sandboxed
 * iframe), so a host that chose it must not be downgraded. `loose` and
 * `antiscript` skip DOMPurify and are upgraded to `strict`; so is an unset
 * value.
 */
const SAFE_SECURITY_LEVELS: ReadonlySet<string | undefined> = new Set(['strict', 'sandbox']);

/**
 * Read the config `mermaid.initialize` would replace. `getSiteConfig` is the
 * site config (what the host passed to `initialize`, merged over mermaid's
 * defaults); `getConfig` is the per-render config with `%%{init}%%`
 * directives merged in and is only a fallback for builds without the former.
 */
const readSiteConfig = (mermaid: MermaidInitTarget): Record<string, unknown> => {
  const api = mermaid.mermaidAPI;
  const site: unknown = api?.getSiteConfig?.() ?? api?.getConfig?.();
  return isPlainObject(site) ? site : {};
};
/**
 * The host's keys, or none when they cannot be told apart: without both the
 * site config and mermaid's defaults, writing back what can be read would
 * either carry a diagram's directives (`getConfig`) or turn every default into
 * a host key that outranks the per-type defaults.
 */
const readHostKeys = (mermaid: MermaidInitTarget): Record<string, unknown> => {
  const api = mermaid.mermaidAPI;
  const site: unknown = api?.getSiteConfig?.();
  const defaults: unknown = api?.defaultConfig;
  return isPlainObject(site) && isPlainObject(defaults) ? hostDelta(site, defaults) : {};
};
const readDefaultConfig = (mermaid: MermaidInitTarget): Record<string, unknown> => {
  const defaults: unknown = mermaid.mermaidAPI?.defaultConfig;
  return isPlainObject(defaults) ? defaults : {};
};

/** mermaid's own default for `maxTextSize` (`MAX_TEXTLENGTH` in mermaidAPI). */
export const MERMAID_DEFAULT_MAX_TEXT_SIZE = 50_000;

/**
 * The effective `maxTextSize`. `mermaid.render` does not reject oversized
 * input: it swaps in a placeholder diagram ("Maximum text size in diagram
 * exceeded") and resolves normally, and `mermaid.parse` has no size gate at
 * all, so the whole text is parsed first. The renderer checks this before
 * parsing and reports the size as an error instead. The key is in mermaid's
 * `secure` list, so a `%%{init}%%` directive cannot raise it and the site
 * config is the value that applies.
 */
export const getMermaidMaxTextSize = (mermaid: MermaidInitTarget): number => {
  const configured = readSiteConfig(mermaid).maxTextSize;
  return typeof configured === 'number' && Number.isFinite(configured) && configured >= 0
    ? configured
    : MERMAID_DEFAULT_MAX_TEXT_SIZE;
};

/**
 * The keys the host set: the site config minus mermaid's defaults, recursing
 * into plain objects only. A value equal to its default is dropped, which has
 * the same effect for every key except a per-type `layout` set back to the
 * default under a non-default global one. Other values (a RegExp in
 * `dompurifyConfig`, a font calculator function) pass through by identity.
 */
const hostDelta = (site: Record<string, unknown>, defaults: Record<string, unknown>) => {
  const delta: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(site)) {
    const fallback = defaults[key];
    if (isPlainObject(value)) {
      const inner = hostDelta(value, isPlainObject(fallback) ? fallback : {});
      if (Object.keys(inner).length) delta[key] = inner;
    } else if (
      !Object.is(value, fallback) &&
      !(Array.isArray(value) && stableStringify(value) === stableStringify(fallback))
    ) {
      delta[key] = value;
    }
  }
  return delta;
};

/**
 * Write mermaid's config for one render. Called inside the render queue on
 * every render: before `parse` and again right before `render`. It first calls
 * `mermaidAPI.reset()`, which clears the directives the previous diagram left.
 *
 * mermaid's config is a module-level singleton shared with the host when the
 * bundler dedupes the package. Its `initialize` replaces the site config with
 * defaults + the keys passed in, and remembers those keys as the host's own:
 * in mermaid 12 they outrank the per-type defaults (the ten diagram types whose
 * `defaultConfig` section sets `redux-color` and `neo`). `getSiteConfig()`
 * cannot tell an unset key from one set to its default value, so a "skip when
 * the read-back matches" cache misses real changes; one `initialize` costs well
 * under a millisecond, so every render writes.
 *
 * What is written:
 * - the host's keys (site config minus defaults; none unless `mermaidAPI` has
 *   both `getSiteConfig` and `defaultConfig`), with the appearance removed:
 *   top-level `theme`, `look`, `darkMode`, `themeVariables`, and `theme`/`look`
 *   directly under each diagram section. Theme and look come from the options
 *   only; `fontFamily`, `flowchart.curve`, `layout`, `maxTextSize` and the rest
 *   stay the host's.
 * - `securityLevel`: `strict` or `sandbox` kept, anything else becomes `strict`.
 *   Under `loose` mermaid skips DOMPurify and its output goes into our
 *   `innerHTML` verbatim: an LLM-authored diagram could run script.
 * - `suppressErrorRendering: true`: without it a draw-phase throw leaves
 *   mermaid's temp element orphaned, and we render our own error view anyway.
 * - the appearance (see {@link MermaidAppearance}). A light paired render
 *   writes no theme at all: an explicit `default` would outrank the per-type
 *   defaults. Only explicit `themeVariables` are written; a computed set would
 *   be reapplied to whatever theme a section or frontmatter selects.
 *
 * If `initialize` throws (an invalid explicit color), mermaid has already
 * stored the bad options and every later parse would fail the same way, so the
 * config is written again without the explicit variables before rethrowing.
 */
export const ensureMermaidInitialized = (
  mermaid: MermaidInitTarget,
  options: { dark: boolean; theme?: MermaidTheme | undefined; look?: MermaidLook | undefined }
) => {
  const site = readSiteConfig(mermaid);
  const defaults = readDefaultConfig(mermaid);
  const next = readHostKeys(mermaid);
  delete next.theme;
  delete next.look;
  delete next.darkMode;
  delete next.themeVariables;
  // Directly under every top-level section, known to this mermaid or not; deeper keys
  // named `theme` (`sankey.nodeColors.theme` is a node id) are data, not appearance.
  for (const [key, section] of Object.entries(next)) {
    if (!isPlainObject(section)) continue;
    const { theme: _theme, look: _look, ...rest } = section;
    next[key] = rest;
  }

  next.securityLevel = SAFE_SECURITY_LEVELS.has(site.securityLevel as string | undefined)
    ? site.securityLevel
    : 'strict';
  next.suppressErrorRendering = true;
  next.darkMode = options.dark;

  const appearance = resolveMermaidAppearance(options.theme, options.look, options.dark);
  if (appearance.look) next.look = appearance.look;
  if (appearance.theme.mode === 'explicit') {
    next.theme = appearance.theme.name;
    // Only for an explicit `dark`: written globally, the background would also reach
    // per-type themes (`redux-dark-color` has enough contrast of its own).
    const patch = appearance.theme.name === 'dark' ? { edgeLabelBackground: DARK_EDGE_LABEL_BACKGROUND } : undefined;
    if (patch || appearance.theme.variables) next.themeVariables = { ...patch, ...appearance.theme.variables };
  } else if (options.dark) {
    next.theme = 'dark';
    const paired = Object.keys(defaults).length
      ? Object.entries(defaults)
          .filter(([, section]) => isPlainObject(section) && section.theme === 'redux-color')
          .map(([key]) => key)
      : REDUX_COLOR_TYPES;
    for (const key of paired) {
      next[key] = { ...(isPlainObject(next[key]) ? next[key] : {}), theme: 'redux-dark-color' };
    }
  }

  // `parse` and `render` clear the last diagram's directives only when they start, and
  // `initialize` recomputes with them: a frontmatter color from the last diagram would
  // otherwise fail this write, or fail every later diagram if it was invalid itself.
  mermaid.mermaidAPI?.reset?.();
  try {
    mermaid.initialize(next as MermaidConfig);
  } catch (error) {
    if (next.themeVariables !== undefined) {
      delete next.themeVariables;
      mermaid.initialize(next as MermaidConfig);
    }
    throw error;
  }
};
