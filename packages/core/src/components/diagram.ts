import { createCodeFrame, nextCodeFrame, type CodeFrame } from './codeFrame';
import { createRenderQueue, enqueueMermaid, mermaidRenderQueue } from './renderQueue';
import {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidAppearanceKey,
  type MermaidInitTarget,
  type MermaidLook,
  type MermaidTheme,
} from './mermaid';
import { openDiagramStage, type DiagramAnchor } from './diagramStage';
import { UnsupportedDiagramError, resolveDiagramInterval } from './diagramPolicy';
import type { DiagramLabels } from './labels';
import type { BivariantCallback } from './bivariantCallback';

/**
 * An engine's `bindFunctions`. A {@link BivariantCallback}, for both of its
 * reasons: mermaid's own is `(element: Element) => void`, narrower than the
 * `object` it is called with here, and an engine that wraps another hands on
 * `bindFunctions: inner.bindFunctions`, which may be `undefined`.
 */
type DiagramBindFunctions<Result> = BivariantCallback<[element: object], Result>;

export interface DiagramEngine extends MermaidInitTarget {
  kind?: 'mermaid' | undefined;
  /** Resolves truthy for a source that parses; rejects, or resolves falsy, for one that does not. */
  parse(code: string): Promise<unknown>;
  /** `container` is where mermaid measures; pass it on to `mermaid.render` as its third argument. */
  render(
    id: string,
    code: string,
    container?: object
  ): Promise<{
    svg: string;
    diagramType?: string | undefined;
    bindFunctions?: DiagramBindFunctions<void> | undefined;
  }>;
}

/** A stateless SVG renderer. Output must be safe to insert into the document. */
export interface SvgDiagramEngine {
  /** Identifies the built-in CSS palette, not a capability registry. */
  palette?: 'pele' | 'ondine' | undefined;
  kind: 'svg';
  maxTextSize?: number | undefined;
  render(
    id: string,
    code: string,
    dark: boolean
  ): Promise<{
    svg: string;
    diagramType?: string | undefined;
    bindFunctions?: DiagramBindFunctions<void | (() => void)> | undefined;
  }>;
}
export type DiagramEngineLoader = () => Promise<DiagramEngine | SvgDiagramEngine>;

/**
 * What the host shows. One value instead of separate flags whose combinations
 * had to be kept coherent by hand:
 * - `source`: nothing has rendered in this generation (warm-up, server render).
 * - `diagram`: the last successful render.
 * - `error`: only a failed corrective pass after a stream, or a static failure
 *   with no diagram up, enters this state.
 */
export type DiagramView =
  | { kind: 'source' }
  | {
      kind: 'diagram';
      svg: string;
      chartType: string;
      palette?: 'pele' | 'ondine' | undefined;
      dark?: boolean;
      onBindError?: (error: unknown) => void;
      bind?: ((element: object) => void | (() => void)) | undefined;
    }
  | DiagramError;

/**
 * Why a diagram did not render, as data: the host owns the words.
 * - `tooLarge`: the source is longer than the engine's `maxTextSize`.
 * - `parse` and `render`: the engine refused the source or failed to draw it.
 *   `message` is the engine's own text, which is diagnostic and not
 *   translated, or empty when it gave none.
 */
export type DiagramError =
  | { kind: 'error'; reason: 'tooLarge'; length: number; limit: number }
  | { kind: 'error'; reason: 'parse' | 'render'; message: string };

/** The text for an error view: the engine's own message when there is one, else the label for the reason. */
export function diagramErrorText(
  error: DiagramError,
  labels: Pick<DiagramLabels, 'tooLarge' | 'renderFailed'>
): string {
  if (error.reason === 'tooLarge') return labels.tooLarge(error.length, error.limit);
  return error.message || labels.renderFailed;
}

export interface DiagramState {
  view: DiagramView;
  /** The engine module could not be loaded and the automatic retries are spent. `retry()` starts over. */
  loadFailed: boolean;
}

export interface DiagramRequest {
  code: string;
  dark: boolean;
  /** Document streaming state. Its edges mark the start and the end of a generation. */
  streaming: boolean;
  /** False while the host shows something else, such as the source. No attempt runs. */
  active: boolean;
  /** Minimum time between attempts while streaming. Zero attempts every update. */
  interval: number;
  /** Mermaid theme option. Ignored by SVG engines. */
  theme?: MermaidTheme | undefined;
  /** Mermaid look option. Ignored by SVG engines. */
  look?: MermaidLook | undefined;
  /** The element the diagram is shown in, where mermaid measures. Read when an attempt runs. */
  anchor?: (() => DiagramAnchor | null | undefined) | undefined;
}

/** Longest error text published. A parse error is a few lines; anything longer is noise. */
const ERROR_MESSAGE_MAX_CHARS = 500;
/** Bounded automatic retries of a failed engine download, per generation. */
const LOAD_RETRIES = 3;
const LOAD_RETRY_MS = 1500;
/** Bound each asynchronous step, including time waiting for a shared runtime. */
const STEP_TIMEOUT_MS = 30_000;

/** The engine's own failure text, or empty. Hosts render it as a text node, never as HTML. */
function engineMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const text = raw.replace(/\r\n?/g, '\n').trim();
  return text.length > ERROR_MESSAGE_MAX_CHARS ? `${text.slice(0, ERROR_MESSAGE_MAX_CHARS)}…` : text;
}
/** Thrown inside an attempt to carry a finished error view to its handler. */
class DiagramFailure {
  constructor(readonly view: DiagramError) {}
}

/** A timestamp and a random suffix: unique across diagrams and across copies of this module. */
const diagramId = () => `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * The render state machine for one diagram. The host passes every change of
 * its inputs to `update` and draws what `publish` receives.
 *
 * ## While `streaming` is true
 *
 * The source is usually a truncated prefix, so a parse failure is expected:
 * - Before the first success the view stays `source`, never `error`.
 * - After a success the last diagram stays up; each attempt replaces it only
 *   when it succeeds.
 * - Attempts are throttled by `interval` with the same trailing throttle as
 *   code display: appends inside an interval replace one pending frame without
 *   moving its deadline. A rewrite, a non-streaming update and the end of the
 *   stream pass through at once.
 * - When streaming ends, one corrective pass runs on the final source. Its
 *   failure is published even over a diagram, because that diagram no longer
 *   matches the source. Only that one pass may do so.
 * - When streaming starts, a new generation begins on the same instance (a
 *   regenerated answer keeps its block position). Everything from the previous
 *   generation is dropped and the view returns to `source`.
 *
 * ## While `streaming` stays false
 *
 * A failure is published only while no diagram is up. Once one is, a later
 * failure (a theme change, an incomplete source from a host that does not pass
 * `streaming`) keeps it.
 *
 * ## Always
 *
 * - An attempt whose source, color scheme and appearance (theme and look
 *   options) match the diagram on screen is skipped. Only a diagram on screen
 *   counts: after a corrective failure, returning to the earlier source renders.
 * - Mermaid measures in a stage inside `anchor`, read when the attempt runs
 *   (see `openDiagramStage`). If the stage left the page or was hidden while
 *   mermaid measured, the result is dropped and the attempt runs once more.
 * - A source above the engine's `maxTextSize` is an error, not a render.
 * - A failed engine download is not a diagram error. It keeps the view, keeps a
 *   pending corrective pass, and is retried a bounded number of times.
 * - A loader or SVG renderer holds only its own diagram. Mermaid work
 *   shares a lock with wrappers of the same runtime and with host jobs.
 *   Each load and each draw (including queue time) has a 30 second deadline.
 *   A timed-out Mermaid call retains the lock until its real reset.
 * - An attempt that has been superseded publishes nothing.
 */
export function createDiagramController(
  load: DiagramEngineLoader,
  publish: (state: DiagramState) => void,
  fallback?: DiagramEngineLoader
) {
  const owner = {};
  // Coalesce this block's frames even while its loader or stateless renderer is busy.
  const attempts = createRenderQueue();
  let stopWaiting: (() => void) | undefined;
  let request: DiagramRequest | undefined;
  /** The latest source and its lineage, and the throttled frame attempts read. */
  let current: CodeFrame | undefined;
  let shown: CodeFrame | undefined;
  let frames: ReturnType<typeof createCodeFrame> | undefined;
  let updating = false;

  let view: DiagramView = { kind: 'source' };
  let loadFailed = false;
  let previousStreaming = false;
  /** Armed when streaming ends; consumed by the next attempt that completes. */
  let needsCorrective = false;
  /** Inputs of the diagram on screen. */
  let lastSuccess: { code: string; dark: boolean; appearance: string } | undefined;
  /** Set when a measurement was lost and the attempt ran again; cleared by new inputs in `run` or a success. */
  let stageRetried = false;
  let loadFailures = 0;
  /** Bumped to run again on unchanged inputs: a load retry, or `retry()`. */
  let nonce = 0;
  /** Inputs of the last run. A run with the same inputs does nothing. */
  let ran:
    { code: string; dark: boolean; appearance: string; active: boolean; streaming: boolean; nonce: number } | undefined;
  let epoch = 0;
  let disposed = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const sameError = (a: DiagramError, b: DiagramError) =>
    a.reason === 'tooLarge'
      ? b.reason === 'tooLarge' && a.length === b.length && a.limit === b.limit
      : b.reason === a.reason && a.message === b.message;
  const emit = () => publish({ view, loadFailed });
  /** Drops a view that repeats the one on screen. A diagram is always new: the host has to draw it. */
  const show = (next: DiagramView) => {
    if (next.kind === 'source' && view.kind === 'source') return;
    if (next.kind === 'error' && view.kind === 'error' && sameError(next, view)) return;
    view = next;
    emit();
  };
  const cancel = () => {
    epoch++;
    attempts.cancel(owner);
    mermaidRenderQueue.cancel(owner);
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
  };

  const attempt = async (
    code: string,
    dark: boolean,
    appearance: { key: string; theme: MermaidTheme | undefined; look: MermaidLook | undefined },
    streaming: boolean,
    generation: number
  ) => {
    const stale = () => generation !== epoch;
    let expired = false;
    let stage: ReturnType<typeof openDiagramStage>;
    // Only stop waiting. A third-party promise cannot be interrupted, and
    // releasing a running Mermaid job here could mix themes and directives.
    const wait = <T>(operation: Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        const stop = () => {
          clearTimeout(timer);
          stopWaiting = undefined;
          expired = true;
          mermaidRenderQueue.cancel(owner);
          stage?.close();
          stage = undefined;
          reject(new Error('Diagram operation timed out'));
        };
        const timer = setTimeout(stop, STEP_TIMEOUT_MS);
        stopWaiting = stop;
        Promise.resolve(operation)
          .then(resolve, reject)
          .finally(() => {
            clearTimeout(timer);
            if (stopWaiting === stop) stopWaiting = undefined;
          });
      });
    /** The stage of the last mermaid render left the page or was hidden: its sizes are zeros. */
    let stageLost = false;
    const retryLostStage = () => {
      if (stageRetried) return;
      stageRetried = true;
      nonce++;
      run();
    };
    const loadFailedAttempt = () => {
      if (stale()) return;
      if (loadFailures < LOAD_RETRIES) {
        loadFailures++;
        retryTimer = setTimeout(() => {
          retryTimer = undefined;
          nonce++;
          run();
        }, LOAD_RETRY_MS);
      } else if (!loadFailed) {
        loadFailed = true;
        emit();
      }
    };
    let engine: DiagramEngine | SvgDiagramEngine;
    try {
      engine = await wait(load());
    } catch {
      loadFailedAttempt();
      return;
    }
    // Which step an exception came from. Everything but the parse itself counts as rendering.
    let reason: 'parse' | 'render' = 'render';
    try {
      if (stale()) return;
      const render = async (target: DiagramEngine | SvgDiagramEngine) => {
        stageLost = false;
        if (target.kind === 'svg') {
          const maxTextSize = target.maxTextSize ?? 50_000;
          if (code.length > maxTextSize)
            throw new DiagramFailure({ kind: 'error', reason: 'tooLarge', length: code.length, limit: maxTextSize });
          if (stale()) return undefined;
          return wait(target.render(diagramId(), code, dark));
        }
        let result: Awaited<ReturnType<DiagramEngine['render']>> | undefined;
        const runtime = target.mermaidAPI ?? target.initialize;
        const draw = async () => {
          if (stale() || expired) return;
          const write = () =>
            ensureMermaidInitialized(target, { dark, theme: appearance.theme, look: appearance.look });
          // The directives this diagram's frontmatter leaves in mermaid are cleared before the
          // queue moves on, so the next task (ours or the host's) writes and parses without them.
          const reset = target.mermaidAPI?.reset;
          try {
            // `parse` already derives theme variables: written before it too, so the previous
            // diagram's colors cannot fail this one, and before the size check, which reads the
            // limit this write puts in effect. Only with `reset`: without it, a leftover invalid
            // directive would fail this write on every diagram, and `parse` clears it at its start.
            if (reset) write();
            const maxTextSize = getMermaidMaxTextSize(target);
            if (code.length > maxTextSize)
              throw new DiagramFailure({
                kind: 'error',
                reason: 'tooLarge',
                length: code.length,
                limit: maxTextSize,
              });
            reason = 'parse';
            if (!(await target.parse(code))) throw new DiagramFailure({ kind: 'error', reason: 'parse', message: '' });
            reason = 'render';
            if (stale() || expired) return;
            // Written right before `render`: mermaid reads its config synchronously when
            // its own queue is idle, so nothing can be written in between.
            write();
            // The one retry after a lost measurement goes to the body, which is never lost.
            stage = openDiagramStage(stageRetried ? null : request?.anchor?.());
            try {
              result = await target.render(diagramId(), code, stage?.element);
            } finally {
              if (stage?.close()) stageLost = true;
              stage = undefined;
            }
          } finally {
            reset?.call(target.mermaidAPI);
          }
        };
        await wait(enqueueMermaid(owner, draw, runtime));
        return result;
      };
      let result;
      try {
        result = await render(engine);
      } catch (error) {
        // Only adapters can classify a known, unavailable diagram type. No error-message guessing.
        if (!(error instanceof UnsupportedDiagramError) || !fallback || stale()) throw error;
        try {
          engine = await wait(fallback());
        } catch {
          loadFailedAttempt();
          return;
        }
        if (stale()) return;
        result = await render(engine); // One fallback, never a chain.
      }
      if (!result) return;
      const { svg, bindFunctions, diagramType } = result;
      if (stale()) return;
      if (stageLost) return retryLostStage();
      loadFailures = 0;
      stageRetried = false;
      // Keep only one rollback SVG, never a chain of closures retaining the entire stream.
      const previousView: DiagramView = view.kind === 'diagram' ? { ...view } : view;
      if (previousView.kind === 'diagram') {
        previousView.onBindError = (error) => {
          if (disposed || view !== previousView) return;
          lastSuccess = undefined;
          show({ kind: 'error', reason: 'render', message: engineMessage(error) });
        };
      }
      const corrective = needsCorrective;
      needsCorrective = false;
      lastSuccess = { code, dark, appearance: appearance.key };
      loadFailed = false;
      const nextView: Extract<DiagramView, { kind: 'diagram' }> = {
        kind: 'diagram',
        svg,
        chartType: diagramType ?? '',
        bind: bindFunctions,
        ...(engine.kind === 'svg' ? { palette: engine.palette, dark } : {}),
        onBindError(error) {
          if (disposed || view !== nextView) return;
          lastSuccess = undefined;
          if (streaming || (!corrective && previousView.kind === 'diagram')) show(previousView);
          else show({ kind: 'error', reason: 'render', message: engineMessage(error) });
        },
      };
      show(nextView);
    } catch (error) {
      if (stale()) return;
      if (stageLost) return retryLostStage();
      // Expected while the source is still arriving. The corrective pass reports real errors.
      if (streaming) return;
      const failure: DiagramError =
        error instanceof DiagramFailure ? error.view : { kind: 'error', reason, message: engineMessage(error) };
      if (needsCorrective) {
        needsCorrective = false;
        show(failure);
        return;
      }
      if (view.kind === 'diagram') return;
      show(failure);
    }
  };

  function run() {
    if (!request || !current || !shown) return;
    const { dark, active, streaming, interval, theme, look } = request;
    const code = !streaming || interval === 0 || current.generation !== shown.generation ? request.code : shown.code;
    const appearance = mermaidAppearanceKey(theme, look, dark);
    if (
      ran &&
      ran.code === code &&
      ran.dark === dark &&
      ran.appearance === appearance &&
      ran.active === active &&
      ran.streaming === streaming &&
      ran.nonce === nonce
    )
      return;
    // New input, not a forced rerun: a lost measurement may be retried once more.
    if (!ran || ran.nonce === nonce) stageRetried = false;
    ran = { code, dark, appearance, active, streaming, nonce };
    cancel();
    // Edges come before any early return: the first chunk of a new stream can arrive with an empty source.
    if (streaming && !previousStreaming) {
      needsCorrective = false;
      lastSuccess = undefined;
      loadFailures = 0;
      if (view.kind !== 'source' || loadFailed) {
        loadFailed = false;
        view = { kind: 'source' };
        emit();
      }
    } else if (!streaming && previousStreaming) {
      needsCorrective = true;
    }
    previousStreaming = streaming;
    if (!code) {
      // An empty final source has no diagram. Clear both the SVG and the
      // successful-input cache so restoring the source renders it again.
      lastSuccess = undefined;
      needsCorrective = false;
      if (view.kind !== 'source' || loadFailed) {
        view = { kind: 'source' };
        loadFailed = false;
        emit();
      }
      return;
    }
    if (!active) return;
    // The diagram on screen came from exactly these inputs. That render is also the
    // verdict a pending corrective pass was waiting for. After a corrective failure
    // the error is on screen and `lastSuccess` still names the earlier diagram, so
    // the view has to be a diagram too.
    if (
      view.kind === 'diagram' &&
      lastSuccess?.code === code &&
      lastSuccess.dark === dark &&
      lastSuccess.appearance === appearance
    ) {
      needsCorrective = false;
      return;
    }
    const generation = epoch;
    const inputs = { key: appearance, theme, look };
    void attempts.enqueue(owner, () => attempt(code, dark, inputs, streaming, generation));
  }

  return {
    update(next: DiagramRequest) {
      disposed = false;
      request = { ...next, interval: resolveDiagramInterval(next.interval) };
      updating = true;
      try {
        if (!frames || !current) {
          current = shown = nextCodeFrame(undefined, next.code, '');
          frames = createCodeFrame(current, (frame) => {
            shown = frame;
            if (!updating) run();
          });
        } else {
          current = nextCodeFrame(current, next.code, '');
        }
        frames.update(current, next.streaming, request.interval);
      } finally {
        updating = false;
      }
      run();
    },
    /** Attempts again on unchanged inputs, with a fresh download budget. */
    retry() {
      if (disposed) return;
      loadFailures = 0;
      if (loadFailed) {
        loadFailed = false;
        emit();
      }
      lastSuccess = undefined;
      nonce++;
      run();
    },
    // Cancellation is reversible: the next update runs again, even on unchanged inputs.
    dispose() {
      disposed = true;
      cancel();
      stopWaiting?.();
      frames?.dispose();
      ran = undefined;
    },
  };
}
