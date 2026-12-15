import { normalizeHighlightJsLanguage, normalizeShikiLanguage } from '@ai-markdown/code-language-detector';
import type { BivariantCallback } from './bivariantCallback';

/** Engine spellings, independent of the UI package. */
export enum CodeLanguageFormat {
  HighlightJs = 'highlight-js',
  Shiki = 'shiki',
  Pierre = 'pierre',
}
export type CodeLanguageResolver = CodeLanguageFormat | ((language: string) => string);
export function resolveCodeHighlightLanguage(
  language: string,
  format: CodeLanguageResolver = CodeLanguageFormat.HighlightJs
): string {
  if (format === CodeLanguageFormat.Pierre) {
    const name = normalizeShikiLanguage(language);
    return name === 'common-lisp' ? 'lisp' : name;
  }
  return typeof format === 'function'
    ? format(language)
    : format === CodeLanguageFormat.Shiki
      ? normalizeShikiLanguage(language)
      : normalizeHighlightJsLanguage(language);
}
export function resolveCodeHighlightInterval(value: number | undefined, fallback = 50): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}
export interface CodeHighlightToken {
  text: string;
  color?: string | undefined;
  backgroundColor?: string | undefined;
  /** Shiki-compatible bit flags: italic=1, bold=2, underline=4. */
  fontStyle?: number | undefined;
}
/** HTML must come from a trusted highlighter which escapes source text. Never return raw source as HTML. */
export type CodeHighlightResult = { html: string } | { tokens: readonly CodeHighlightToken[] };
export interface CodeHighlightRequest {
  code: string;
  language: string;
  colorScheme: 'light' | 'dark';
  /** Enable incremental work while the document is streaming. */
  streaming?: boolean;
}
/** Mutable engine state owned by one mounted code block, updated only on commit. */
export interface CodeHighlightBackend {
  highlight(request: CodeHighlightRequest): CodeHighlightResult | undefined;
  dispose(): void;
}
/**
 * Inject engines from the application; core imports no highlighting runtime.
 *
 * The optional members are {@link BivariantCallback}s: an adapter that wraps
 * another hands them on as it gets them (`supports: inner.supports`), so they
 * accept `undefined`, and they keep the parameter comparison they had as
 * methods.
 */
export interface CodeHighlightAdapter {
  languageFormat: CodeLanguageResolver;
  /** Optional incremental backend. Never created during rendering or SSR. */
  createSession?: BivariantCallback<[], CodeHighlightBackend> | undefined;
  supports?: BivariantCallback<[language: string], boolean> | undefined;
  /** Current resource availability. Returning false after eviction invalidates the block on its next commit. */
  isReady?: BivariantCallback<[request: CodeHighlightRequest], boolean> | undefined;
  /** Load an engine, theme or language after commit. If isReady is provided, it must be true on completion. */
  prepare?: BivariantCallback<[request: CodeHighlightRequest], void | Promise<void>> | undefined;
  /** Synchronous after preparation. Return undefined to display plain source. */
  highlight(request: CodeHighlightRequest): CodeHighlightResult | undefined;
}
export interface CodeHighlightInput {
  adapter?: CodeHighlightAdapter | undefined;
  code: string;
  /** Unconverted fence language or detector result. */
  language: string;
  colorScheme: 'light' | 'dark';
  /** Enable incremental work while the document is streaming. */
  streaming?: boolean | undefined;
  generation: number;
  active?: boolean | undefined;
}
export interface CodeHighlightSnapshot {
  language: string;
  status: 'plain' | 'loading' | 'ready' | 'error';
  result?: CodeHighlightResult;
  error?: unknown;
}
type Preparation = {
  adapter: CodeHighlightAdapter;
  language: string;
  colorScheme: CodeHighlightRequest['colorScheme'];
} & ({ status: 'pending' | 'ready' } | { status: 'failed'; error: unknown });

/** Per-block cache and async preparation. A late preparation never publishes an old code result. */
export function createCodeHighlightSession(onChange: () => void) {
  let committed = false;
  let preparation: Preparation | undefined;
  // A sibling can reload a shared resource after this block rendered its loading
  // snapshot. Remember the observation, but leave disposal and loading to commit.
  let waitingFrame: CodeHighlightInput | undefined;
  let cached: { input: CodeHighlightInput; snapshot: CodeHighlightSnapshot } | undefined;
  let fault: { input: CodeHighlightInput; error: unknown } | undefined;
  let backend:
    | {
        adapter: CodeHighlightAdapter;
        language: string;
        colorScheme: string;
        generation: number;
        value: CodeHighlightBackend;
      }
    | undefined;
  const release = () => {
    const previous = backend;
    backend = undefined;
    try {
      previous?.value.dispose();
    } catch {
      // Third-party cleanup must not block invalidation, a replacement backend or framework unmount.
    }
  };
  const sameInput = (a: CodeHighlightInput | undefined, b: CodeHighlightInput) =>
    a?.adapter === b.adapter &&
    a?.code === b.code &&
    a?.language === b.language &&
    a?.colorScheme === b.colorScheme &&
    a?.generation === b.generation &&
    (a?.streaming ?? false) === (b.streaming ?? false);
  const commitHighlight = (input: CodeHighlightInput, request: CodeHighlightRequest) => {
    const adapter = input.adapter!;
    if (!adapter.createSession || sameInput(cached?.input, input)) return;
    let snapshot: CodeHighlightSnapshot;
    try {
      backend ??= {
        adapter,
        language: request.language,
        colorScheme: request.colorScheme,
        generation: input.generation,
        value: adapter.createSession(),
      };
      const result = backend.value.highlight(request);
      snapshot = result
        ? { language: request.language, status: 'ready', result }
        : { language: request.language, status: 'plain' };
    } catch (error) {
      release();
      snapshot = { language: request.language, status: 'error', error };
    }
    cached = { input: { ...input }, snapshot };
    onChange();
  };
  const reset = () => {
    waitingFrame = undefined;
    preparation = undefined;
    cached = undefined;
    fault = undefined;
    release();
  };
  // Resource lifetime is keyed independently of the code frame and backend generation.
  // A completed load is evidence of readiness only for adapters without a live probe.
  const readiness = (adapter: CodeHighlightAdapter, request: CodeHighlightRequest): Preparation | undefined => {
    const current =
      preparation?.adapter === adapter &&
      preparation.language === request.language &&
      preparation.colorScheme === request.colorScheme
        ? preparation
        : undefined;
    if (current?.status === 'failed') return current;
    const ready = adapter.isReady?.(request) ?? (!adapter.prepare || current?.status === 'ready');
    if (current?.status === 'pending') return current;
    if (!ready) return undefined;
    return current ?? { adapter, language: request.language, colorScheme: request.colorScheme, status: 'ready' };
  };
  const load = async (adapter: CodeHighlightAdapter, request: CodeHighlightRequest) => {
    // Object identity distinguishes even two loads of the same key after retry or suspension.
    const task: Preparation = {
      adapter,
      language: request.language,
      colorScheme: request.colorScheme,
      status: 'pending',
    };
    preparation = task;
    try {
      // Allow synchronous teardown (including StrictMode) to cancel before calling user code.
      await Promise.resolve();
      if (preparation !== task) return;
      await adapter.prepare!(request);
      if (preparation !== task) return;
      if (adapter.isReady?.(request) === false)
        throw new Error('Code highlighter preparation completed without making the requested resources ready');
      preparation = { ...task, status: 'ready' };
    } catch (error) {
      if (preparation !== task) return;
      preparation = { ...task, status: 'failed', error };
    }
    onChange();
  };
  const requestOf = (input: CodeHighlightInput): CodeHighlightRequest => ({
    code: input.code,
    language: input.adapter
      ? resolveCodeHighlightLanguage(input.language, input.adapter.languageFormat)
      : input.language,
    colorScheme: input.colorScheme,
    // Not passing `streaming` means not streaming: adapters always receive a boolean.
    streaming: input.streaming ?? false,
  });
  return {
    read(input: CodeHighlightInput): CodeHighlightSnapshot {
      const adapter = input.adapter;
      if (!adapter || input.active === false) return { language: input.language, status: 'plain' };
      // Shared adapters may finish loading between SSR and hydration. The
      // first render must be independent of that shared mutable readiness.
      if (adapter.prepare && !committed) return { language: input.language, status: 'loading' };
      if (fault && sameInput(fault.input, input))
        return { language: input.language, status: 'error', error: fault.error };
      let request: CodeHighlightRequest;
      try {
        request = requestOf(input);
        if (adapter.supports?.(request.language) === false) return { language: request.language, status: 'plain' };
        const state = readiness(adapter, request);
        if (!state) waitingFrame = { ...input };
        if (state?.status === 'failed') return { language: request.language, status: 'error', error: state.error };
        if (state?.status !== 'ready') return { language: request.language, status: 'loading' };
        if (sameInput(cached?.input, input)) return cached!.snapshot;
        if (adapter.createSession) return { language: request.language, status: 'loading' };
        const result = adapter.highlight(request);
        const snapshot: CodeHighlightSnapshot = result
          ? { language: request.language, status: 'ready', result }
          : { language: request.language, status: 'plain' };
        cached = { input: { ...input }, snapshot };
        return snapshot;
      } catch (error) {
        return { language: input.language, status: 'error', error };
      }
    },
    commit(input: CodeHighlightInput) {
      const firstCommit = !committed;
      committed = true;
      if (input.adapter && input.active !== false && fault && sameInput(fault.input, input)) return;
      fault = undefined;
      const adapter = input.adapter;
      if (!adapter || input.active === false) {
        reset();
        return;
      }
      let request: CodeHighlightRequest;
      try {
        request = requestOf(input);
        if (
          backend &&
          (backend.adapter !== adapter ||
            backend.language !== request.language ||
            backend.colorScheme !== request.colorScheme ||
            backend.generation !== input.generation)
        ) {
          release();
          cached = undefined;
        }
        if (adapter.supports?.(request.language) === false) {
          reset();
          if (firstCommit && adapter.prepare) onChange();
          return;
        }
        const state = readiness(adapter, request);
        if (!state) {
          reset();
          if (adapter.prepare) void load(adapter, request);
          return;
        }
        if (state.status !== 'ready') return;
        const reloaded = waitingFrame && sameInput(waitingFrame, input);
        if (reloaded) reset();
        waitingFrame = undefined;
        // Switching to an already loaded target also supersedes any outstanding work.
        preparation = state;
        if ((reloaded || (firstCommit && adapter.prepare)) && !adapter.createSession) onChange();
        commitHighlight(input, request);
      } catch (error) {
        reset();
        fault = { input: { ...input }, error };
        onChange();
      }
    },
    retry() {
      reset();
      onChange();
    },
    dispose() {
      committed = false;
      reset();
    },
  };
}
