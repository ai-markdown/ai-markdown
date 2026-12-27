# Component toolkit

For authors of renderers, component libraries and framework adapters. These parts are what the supplied [code blocks](code-blocks.md), [diagrams](diagrams.md), [images](images.md) and [tables](tables.md) are built from. If you only want to use those components, you don't need this page.

## Build a renderer or an adapter

`@ai-markdown/core/components` holds the logic the React, Vue and Mantine components share. It has no framework or DOM types. Use it to write a custom language renderer, to replace one of the supplied components, or to write the components for another framework.

If you import from `@ai-markdown/core/components`, install `@ai-markdown/core` at the same version as your framework package and include its required peer `katex`. Core installs `@ai-markdown/code-language-detector` for language detection.

```bash
pnpm add @ai-markdown/core katex
```

| Task                             | Exports                                                                                       |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Read a `pre` node                | `extractCode`, `normalizeRenderers`                                                           |
| Tell an append from a rewrite    | `extendsCode`                                                                                 |
| Build a code block               | `createCodeBlockSession`                                                                      |
| Throttle displayed code          | `nextCodeFrame`, `createCodeFrame`                                                            |
| Detect an unlabelled language    | `createCodeLanguageTracker`                                                                   |
| Format JSON                      | `createJsonCompletenessScanner`, `jsonLooksComplete`, `prettyPrintJson`                       |
| Render a Mermaid diagram         | `createDiagramController`                                                                     |
| Call Mermaid next to our diagram | `mermaidRenderQueue`, `ensureMermaidInitialized`, `getMermaidMaxTextSize`, `openDiagramStage` |
| Compare Mermaid appearances      | `mermaidAppearanceKey`, `resolveMermaidAppearance`                                            |
| Export a table                   | `projectTable`, `serializeTable`                                                              |
| Render image status              | `ImageStatus`, `isGeneratingImage`, `imageStatusIcon`, `imageStatusText`                      |
| Group images                     | `getImageGallery`                                                                             |
| Merge a caller's component map   | `omitUndefined`                                                                               |
| Preview an image                 | `createImagePreviewController`, `imageTransformStyle`, `lockImagePreviewScroll`               |

An image adapter calls `isGeneratingImage(attrs)` before rendering a thumbnail. When it returns true, read the message’s `streaming` state. While streaming, render the generating chip. Once streaming ends, render the adapter’s failed-image state, just as for a load error. Put `data-aimd-cursor="deny"` (`CURSOR_ENTRY_ATTRIBUTE`) on either so that the [streaming cursor](streaming-cursor.md#cursor-entry-for-your-own-elements-370) does not sit after its label. Start image loading when the destination arrives. Give the chip the class `aimd-image-generating` and include `@ai-markdown/styles/image-generating.css` in the adapter's stylesheet to get the supplied look. `@ai-markdown/styles/markdown.css`, `@ai-markdown/styles/components/image.css` (and so `components.css`) and Mantine's `styles.css` already contain it.

<span id="append-or-rewrite"></span>

### Append and replace

A nonempty Markdown fence normally adds a trailing newline to the HAST text a renderer receives. A mid-line append turns `ab\n` into `abc\n`, which fails a plain prefix test. `extendsCode` ignores one trailing newline in the previous text.

```ts
import { extendsCode } from '@ai-markdown/core/components';

extendsCode('abc\n', 'ab\n'); // true: appended
'abc\n'.startsWith('ab\n'); // false
extendsCode('ax\n', 'ab\n'); // false: rewritten
```

Use it whenever a renderer keeps work between updates, such as an incremental parser or a timer. The supplied code block already uses it to decide `resetKey`, so a renderer that only needs to know when to start over can watch `resetKey`.

<span id="a-code-block-of-your-own"></span>

### Code block renderer

`createCodeBlockSession` is what the supplied code blocks are built on. One session per block turns the block's source into what to show: the text for the highlighter, the language, and a generation that changes when the block is rewritten.

```ts
import { createCodeBlockSession } from '@ai-markdown/core/components';

const session = createCodeBlockSession(() => rerender());

// During render, server rendering included:
const input = {
  code, // from extractCode(node)
  language, // the fence language, '' when there is none
  streaming,
  autoDetect: true,
  formatJson: false,
  expandNestedJson: false,
  highlightIntervalMs: 50,
};
const { text, language: shownLanguage, generation } = session.read(input);

// Once that render is on screen:
session.commit(input);

// On unmount:
session.dispose();
```

- `text` is the current source, with two exceptions. While the document streams, appends inside `highlightIntervalMs` share one frame, so `text` can be an earlier prefix; a rewrite, a language change and the end of the stream show the current source at once. A JSON block is pretty-printed when `formatJson` is set and the block is complete.
- `language` is the fence language, or the detected one when the fence has none and `autoDetect` is set. A short block is labelled once its text has been still for 300 ms.
- `generation` grows by one when the source is rewritten, when the fence language changes, or when the optional `identity` field changes. An append keeps it. Reset per-block state such as a "copied" message when it changes.
- `read` gives an equal answer for equal input and does not record anything, so a render that is thrown away has no effect. `commit` records the source, lets the language detector look at it and starts the timers; the callback passed to `createCodeBlockSession` runs when a commit or a timer changes the answer. A host that never commits always reads the current source.
- Copy the raw `code`, not `text`.

Import `useCodeBlock` from `@ai-markdown/react/components/code/plain` or `@ai-markdown/vue/components/code/plain`. The Vue composable accepts a plain object, ref or getter. It commits after mounting and disposes the session on unmount. Destructure `const { text, language, generation } = useCodeBlock(input)` and read `text.value` in script. Each field is a readonly computed ref. The parts the session is made of are exported too, for a host that needs only one of them: `nextCodeFrame` and `createCodeFrame` (the display throttle), `createCodeLanguageTracker` (detection and the settle timer), and `createJsonCompletenessScanner` with `prettyPrintJson`.

When Vue deactivates a `KeepAlive` view or React hides an `Activity`, code blocks stop timers, release incremental highlighters and ignore late preparation results. On return they process the current input with the usual throttling. Vue also skips synchronous highlighting while cached. React can still call synchronous highlighters during background renders. Keep those functions pure and load resources in `prepare`.

<span id="a-diagram-renderer"></span>

### Diagram renderer

Create one controller per diagram with `createDiagramController` and call `update` whenever its inputs change. During [streaming](diagrams.md#behavior-while-streaming), the controller hides parse and render errors, but sets `loadFailed` if engine downloads exhaust their retries. When streaming ends, it checks the final source immediately and reuses a matching preview.

```bash
pnpm add mermaid@^12.4.1
```

```ts
import { createDiagramController, defaultDiagramLabels, diagramErrorText } from '@ai-markdown/core/components';

let unbind: void | (() => void);
const release = () => {
  unbind?.();
  unbind = undefined;
};
const controller = createDiagramController(
  () => import('mermaid').then((module) => module.default),
  ({ view, loadFailed }) => {
    release();
    if (view.kind === 'diagram') {
      host.innerHTML = view.svg;
      unbind = view.bind?.(host);
    } else if (view.kind === 'error') {
      showError(diagramErrorText(view, defaultDiagramLabels)); // plain text
    } else {
      showSource(); // nothing has rendered yet
    }
    showRetry(loadFailed || view.kind === 'error');
  }
);

controller.update({ code, dark, streaming, active, interval: 300, anchor: () => wrapper });
controller.retry(); // from a Retry button
controller.dispose(); // on unmount
release();
```

The built-in `DiagramViewport` runs the cleanup returned by `view.bind` on replacement, unmount, `KeepAlive` deactivation or `Activity` hiding. When the view returns, it binds only the current diagram and reuses the SVG if the inputs are unchanged.

`view.svg` is mermaid's output under the `strict` or `sandbox` security level and is meant to be inserted as HTML. An error view carries a `reason` and no sentence of the library's own: `tooLarge` has the `length` and the `limit`, while `parse` and `render` have mermaid's `message`, which can be empty. `diagramErrorText(view, labels)` turns it into text with your labels; insert the result as a text node. `active: false` pauses attempts while the host shows something else. `loadFailed` is true once the download retries are spent, and `retry()` starts over with a new budget.

`anchor` returns the element the diagram is shown in, one that stays laid out while the diagram is hidden or has failed (here `wrapper`, around `host`); Mermaid measures inside it when an attempt runs, and without it measures at the top of the page body, where a Gantt chart's width and the label fonts may not match. `theme` and `look` take the values of `mermaidTheme` and `mermaidLook`.

<span id="an-image-preview"></span>

### Image preview

`createImagePreviewController` tracks the current image, gestures and transitions. Call `attachPreview` once per loaded thumbnail with its own preview element `img` and one shared `scope` object per gallery. The host's `draw` sets its `src` and `alt` from `state.item` on opening and image changes.

```ts
import {
  createImagePreviewController,
  getImageGallery,
  observeImageOrder,
  type ImagePreviewState,
} from '@ai-markdown/core/components';

export function attachPreview(
  scope: object,
  thumbnail: HTMLImageElement,
  img: HTMLImageElement,
  draw: (state: ImagePreviewState) => void
) {
  const gallery = getImageGallery(scope);
  gallery.set({
    id: thumbnail,
    src: thumbnail.currentSrc || thumbnail.src,
    alt: thumbnail.alt,
    precedes: (other) => Boolean(thumbnail.compareDocumentPosition(other as Node) & Node.DOCUMENT_POSITION_FOLLOWING),
  });
  const controller = createImagePreviewController(
    {
      geometry: () => ({
        width: img.width,
        height: img.height,
        left: img.offsetLeft,
        top: img.offsetTop,
        viewportWidth: document.documentElement.clientWidth,
        viewportHeight: document.documentElement.clientHeight,
      }),
      observeOrder: observeImageOrder,
      frame: (callback) => {
        const id = requestAnimationFrame(callback);
        return () => cancelAnimationFrame(id);
      },
    },
    draw,
    { closeDuration: () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300) }
  );

  const events = new AbortController();
  const options = { signal: events.signal };
  img.addEventListener('load', () => controller.loaded(), options);
  img.addEventListener('error', () => controller.failed(), options);
  img.addEventListener(
    'pointerdown',
    (event) => {
      if (controller.pointerDown({ id: event.pointerId, x: event.clientX, y: event.clientY, button: event.button })) {
        event.preventDefault();
        img.setPointerCapture(event.pointerId);
      }
    },
    options
  );
  img.addEventListener(
    'pointermove',
    (event) => controller.pointerMove({ id: event.pointerId, x: event.clientX, y: event.clientY }),
    options
  );
  const end = (event: PointerEvent) => controller.pointerUp(event.pointerId);
  img.addEventListener('pointerup', end, options);
  img.addEventListener('pointercancel', end, options);
  img.addEventListener('lostpointercapture', end, options);

  return {
    controller,
    open: () => controller.open(gallery, thumbnail),
    close: controller.close,
    dispose() {
      events.abort();
      controller.dispose();
      gallery.remove(thumbnail);
    },
  };
}
```

Call `open()` and `close()` from the preview controls. `open()` returns `false` for an unregistered thumbnail. Call `dispose()` on unmount to remove listeners, stop the controller and unregister the thumbnail.

- `state.phase` is `closed`, `opening`, `open` or `closing`. Render while it is not `closed`; `opening` and `closing` are the states to style a transition from and to. `closeDuration` is how long `closing` lasts. An optional `anchor(id)` on the host returns the centre of an image's thumbnail as a viewport point; the controller asks for it when the preview opens and again when it closes, and publishes it as `state.origin`, for a `transform-origin` on the element that scales.
- For thumbnail DOM nodes registered as image IDs, `observeImageOrder` watches moves while a gallery of two or more images is open. Other hosts can supply their own `observeOrder(items, moved)` and return a cleanup function. Without an observer the controller checks the order when it opens or navigates.
- `state.items`, `state.current` and `state.item` follow the gallery while the preview is open. Removing the current image closes the preview. Disposing the controller stops it immediately without close callbacks.
- `state.transform` goes through `imageTransformStyle`; `state.moving` is true during a drag or a pinch, when the image should follow without a transition; `state.status` is the load state you report with `loaded()` and `failed()`.
- `pointerDown`, `wheel` and `key` return true when they used the event: prevent its default action then. Listen to the wheel with `{ passive: false }`.
- `action(name)` runs a toolbar action; `canPrevious`, `canNext`, `canZoomIn` and `canZoomOut` say which buttons to disable.
- `lockImagePreviewScroll(document.body, window.innerWidth - document.documentElement.clientWidth)` stops the body from scrolling and pads it by the scrollbar it loses. Lock `document.documentElement` too, without a width, since either can be the page's scroller. Call the functions they return when the preview has closed.
- The third argument of `createImagePreviewController` also takes `scaleStep`, `minScale`, `maxScale`, `movable`, `wheel` and the `onOpenChange`, `afterOpenChange`, `onChange` and `onTransform` callbacks described under [image icons and galleries](images.md#options).

The supplied React and Vue previews are this controller in a native modal `<dialog>`. `zoomImage`, `reboundImage`, `imagePinchCenter` and `imageWheelRatio` are the calculations it applies, exported for a host that needs one of them alone.

<span id="calling-mermaid-yourself"></span>

### Call Mermaid directly

Mermaid keeps one global configuration and one global renderer. Use the same queue for Mermaid calls outside the supplied components so another diagram cannot change the theme between initialization and rendering.

The example uses the host's `onUnmount` hook to register cleanup. `cancel(owner)` removes only pending tasks. If rendering has already started, the `disposed` flag prevents retries and drawing after unmount.

```ts
import mermaid from 'mermaid';
import {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidRenderQueue,
  openDiagramStage,
} from '@ai-markdown/core/components';

const owner = {}; // one per diagram instance
let disposed = false;
onUnmount(() => {
  disposed = true;
  mermaidRenderQueue.cancel(owner);
});

await mermaidRenderQueue.enqueue(owner, async () => {
  ensureMermaidInitialized(mermaid, { dark });
  if (code.length > getMermaidMaxTextSize(mermaid)) throw new Error('Diagram source is too large.');
  const render = async (anchor: Element | null) => {
    const stage = openDiagramStage(anchor);
    let result: { svg: string } | { error: unknown };
    try {
      result = await mermaid.render(id, code, stage?.element as Element | undefined);
    } catch (error) {
      result = { error };
    }
    if (stage?.close() || disposed) return undefined;
    if ('error' in result) throw result.error;
    return result.svg;
  };
  // `wrapper` is the element the diagram is shown in; the one retry measures in the body.
  let svg = await render(wrapper);
  if (svg === undefined && !disposed) svg = await render(null);
  if (!disposed && svg !== undefined) draw(svg);
});
```

- Host tasks submitted through `mermaidRenderQueue` run exclusively. Each owner has at most one pending task. Enqueueing again replaces it and resolves the previous call without running it. Components serialize work per Mermaid runtime. Wrappers around the same runtime should keep the same `mermaidAPI` object or, when absent, the same `initialize` function.
- Components wait up to 30 seconds for each load and each draw. The draw deadline includes queue time and parsing. On timeout the component removes its measurement layer and ignores late results. A running Mermaid call must still settle before that runtime can be safely reused. Loaders and stateless SVG renderers run outside the Mermaid queue.
- `ensureMermaidInitialized(mermaid, { dark, theme, look })` writes Mermaid's configuration on every call, after clearing the directives the previous diagram left behind, so call it inside the queue, right before `mermaid.render`. It keeps the keys the application passed to `mermaid.initialize` except the appearance keys (`theme`, `look`, `darkMode`, `themeVariables`, and `theme` or `look` inside a diagram section), raises `loose`, `antiscript` or an unset `securityLevel` to `strict`, and leaves `sandbox` alone. The theme and look come from its `theme` and `look` options, which take the same values as `mermaidTheme` and `mermaidLook`; when they are omitted, the rules under [Mermaid theme and look](diagrams.md#theme-and-look) apply.
- `openDiagramStage(anchor)` opens a hidden, zero-height layer inside `anchor` for Mermaid to measure in. Pass its `element` as the third argument of `mermaid.render`: without a container, Mermaid measures in a block it appends to the end of `document.body`, which can make the page overflow and shift. When the anchor is missing, detached, hidden, zero-width, or inside a shadow root or another document, the layer opens at the top of the global document's body instead; without a DOM the function returns `undefined`. `close()` removes the layer. It returns true when a layer inside the anchor left the page or was hidden during the render: the measured sizes are then zero and the render should run again. A layer in the body is already the fallback and never returns true.
- `mermaidAppearanceKey(theme, look, dark)` returns a string that changes exactly when the written appearance or the color scheme changes, so it works alone as a memo key when the options are recreated on every render. `resolveMermaidAppearance` returns the appearance itself.
- `getMermaidMaxTextSize` returns the effective `maxTextSize`. Check it before rendering: above the limit `mermaid.render` resolves with a placeholder diagram and does not reject.
- The queue belongs to one copy of `@ai-markdown/core`. It serializes work only when the bundler resolves the components and the application to the same copy.

## Custom UI and lifecycle

The `components/diagram` entry exports `useDiagram` and `DiagramViewport` for [custom language renderers](code-blocks.md#custom-rendering-for-a-language) without importing an engine. The viewport only displays the SVG. The renderer supplies the engine, loading state and retry button.

<!-- framework-tabs -->

**React**

```bash
pnpm add pele
```

```tsx
import { useRef } from 'react';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';
import { createPeleLoader, DiagramViewport, useDiagram } from '@ai-markdown/react/components/diagram';

const load = createPeleLoader(() => import('pele'));

function Diagram({ code, colorScheme, streaming, active, resetKey }: CodeRendererInput) {
  const wrapper = useRef<HTMLDivElement>(null);
  const { state, retry } = useDiagram({
    code,
    colorScheme,
    streaming,
    active,
    resetKey,
    load,
    anchor: () => wrapper.current,
  });
  const failed = state.loadFailed || state.view.kind === 'error';
  return (
    <div ref={wrapper}>
      <DiagramViewport view={state.view} />
      {!failed && state.view.kind === 'source' && <p role="status">Waiting for diagram…</p>}
      {failed && (
        <div role="alert">
          <p>{state.loadFailed ? 'Diagram engine could not load.' : 'Could not render diagram.'}</p>
          <button type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: Diagram } });
```

**Vue**

`useDiagram` takes a getter, a ref or a plain object and returns a computed `state`.

```bash
pnpm add pele
```

```vue
<!-- AppDiagram.vue -->
<script lang="ts">
import { createPeleLoader } from '@ai-markdown/vue/components/diagram';

const load = createPeleLoader(() => import('pele'));
</script>

<script setup lang="ts">
import { ref } from 'vue';
import { DiagramViewport, useDiagram } from '@ai-markdown/vue/components/diagram';

const props = defineProps<{
  code: string;
  language: string;
  colorScheme: 'light' | 'dark';
  streaming: boolean;
  active: boolean;
  resetKey: string;
}>();
const wrapper = ref<HTMLElement | null>(null);
const { state, retry } = useDiagram(() => ({
  code: props.code,
  colorScheme: props.colorScheme,
  streaming: props.streaming,
  active: props.active,
  resetKey: props.resetKey,
  load,
  anchor: () => wrapper.value,
}));
</script>

<template>
  <div ref="wrapper">
    <DiagramViewport :view="state.view" />
    <div v-if="state.loadFailed || state.view.kind === 'error'" role="alert">
      <p>{{ state.loadFailed ? 'Diagram engine could not load.' : 'Could not render diagram.' }}</p>
      <button type="button" @click="retry">Retry</button>
    </div>
    <p v-else-if="state.view.kind === 'source'" role="status">Waiting for diagram…</p>
  </div>
</template>
```

```ts
// markdown-code.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';
import AppDiagram from './AppDiagram.vue';

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: AppDiagram } });
```

<!-- /framework-tabs -->

Register `AppCodeBlock` as the `pre` component in `customComponents`.

`anchor` returns the element that wraps the viewport and stays laid out while the diagram
is hidden; Mermaid measures inside it. Without it, Mermaid measures at the top of the page
body, where a Gantt chart's width and the label fonts may not match. `theme` and `look`
take the values of `mermaidTheme` and `mermaidLook`.

A changed `resetKey`, loader or fallback identity creates a fresh session. Its first state
is source, so an old document does not flash. Appends, theme changes and source-view toggles
update the current session. SSR does not load an engine. React abandoned renders do no work;
StrictMode cleanup can resume. Unmount releases a session, not a shared engine.

The viewport owns its child SVG; applications own the outer container. Replacing/unmounting
runs a binding's returned cleanup if present, then removes its content. Existing void
bindings remain valid. A binding exception clears partial markup and reports a diagram
failure through the controller, preserving streaming failure policy.

## Preparation and lifecycle

This is the contract of the `highlighter` object that code blocks accept. Return HTML only from a highlighter that escapes the source, or return `{ tokens: [{ text, color?, backgroundColor?, fontStyle? }] }`. `fontStyle` uses the flags of Shiki (italic 1, bold 2, underline 4). Tokens must contain the complete source, including line breaks.

| Adapter member       | Contract                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `languageFormat`     | `CodeLanguageFormat.HighlightJs`, `.Shiki`, `.Pierre`, or a custom name resolver          |
| `supports(language)` | Optional; return false for unsupported languages, not merely unloaded ones                |
| `isReady(request)`   | Optional synchronous readiness check, including language and theme                        |
| `prepare(request)`   | Optional async initialization/language/theme loading, started after commit                |
| `createSession()`    | Optional per-block mutable backend with `highlight` and `dispose`; used only after commit |
| `highlight(request)` | Synchronous, pure highlighting after readiness; return undefined for plaintext            |

SSR runs no preparation or timers. Only ready synchronous adapters with neither `prepare` nor `createSession` can highlight on the server. With either method, the server and first hydration render show plain source until the block commits, even if another block has preloaded the shared runtime.

A resolved `highlighter` takes precedence over the legacy `highlight` callback, including when inherited from the document behavior group.

If the adapter implements `isReady`, its current result takes precedence over a previous successful load. After eviction, the next commit that observes a missing resource drops the cached result and disposes the block backend. The session starts one `prepare` for that target and uses the latest code when it finishes. If `isReady` still returns false when `prepare` resolves, preparation fails until retry or a target change. Without `prepare`, the application must make the resource available and trigger an update. The renderer does not poll for changes.

Keep adapter identity stable. Replace the adapter when changing its engine or theme configuration; do not mutate cached configuration in place. Preparation is keyed by adapter, target language and color scheme, and must not depend on the code text. Share/deduplicate expensive engine initialization inside the adapter when several blocks use it. The application owns shared engine initialization and any shared engine disposal. Each code-block session owns the backend returned by `createSession()` and calls its `dispose()` on invalidation, suspension, retry or unmount. Backends must not share mutable lexer state across blocks, and `dispose()` must release their resources synchronously. Cleanup errors are contained so a faulty backend cannot interrupt replacement or framework unmount.

Pending and failed preparation display escaped source. Errors are contained; failed preparation is not retried on every render. Exceptions during commit-time language resolution or readiness checks also invalidate pending work, release the old backend and publish an error snapshot. The same failed input does not trigger a render loop; explicit retry or a new input can recover. Custom integrations can use `useCodeHighlight` from `components/code/plain` (React hook / Vue composable) and its `retry` method; replacing the adapter also retries. Late preparation never publishes an older text result. Theme changes and block generations invalidate highlight output. `active: false` suspends the headless highlighter while a custom preview is visible.

In Vue, destructure `const { language, status, result, error, retry } = useCodeHighlight(input)`. The first four fields are readonly computed refs. Read the highlighted output from `result.value` and call `retry()` after a failure.

Frameworks submit complete display frames. An incremental backend derives edits from those frames. Backends are created and mutated only on commit, including React layout effects, so abandoned renders allocate no WASM instances.

### Pierre adapter

The adapter deduplicates initialization across blocks, supports retry after a failed import, selects the supplied light/dark theme and checks the runtime's language support. Unsupported languages render plain source. Tokens use UTF-16 offsets to preserve original newlines and Unicode text, and render as escaped text nodes. Initialization starts after mounting, so SSR displays source without initializing WASM. While `streaming` is true, the adapter uses Pierre's native `LiveTokenizer`: it updates only the appended suffix, retains lexer state and caches unchanged lines' themed tokens. Markdown's synthetic trailing newline is replaced as part of that suffix edit, so mid-line frames such as `ab\n → abc\n` keep the same native instance. The last incomplete line is highlighted immediately. Source replacement, language/theme changes and document generations reset the instance. Completion, switching from source to a custom preview, and unmounting release its WASM state. Static blocks use full-frame tokenization without allocating a live instance. `streaming` is the document streaming flag: even a closed fence can retain its live instance until the document finishes or the block is suspended/unmounted. Set the flag to false when generation finishes. The shared display throttle still applies.

For Mantine, pass the same adapter as `<MantineAIMarkdown codeBlock={{ highlighter }} ... />` or `createMarkdownCodeBlock({ highlighter })`. It uses the React highlighting hook for per-block ownership and paints the result with Mantine controls. Language mapping follows the injected adapter automatically. Existing Mantine Provider integrations remain supported when no neutral adapter is supplied.

Streaming is currently document-wide: each mounted code block can retain its own live WASM instance until the document finishes or that block is released. For documents with many code blocks, use full-frame mode to avoid retaining those instances.

Set `incremental: false` in `createPierreHighlightAdapter` to use full-frame highlighting. Loaders that omit `LiveTokenizer` also fall back to full-frame highlighting. Custom headless consumers must pass `streaming: true` in `CodeHighlightInput` to activate incremental updates and set it to false on completion.

The reproducible benchmark `node scripts/bench-pierre-highlight.mjs` compares repeated 40-character appends after building core, including the synthetic newline present in real Markdown code frames. It asserts that each incremental run creates exactly one native instance. It includes lexer and token conversion costs, excluding framework/DOM work. Total rendering still traverses the displayed tokens; an append to one very long line must re-tokenize that line.

### Compatibility and Mantine

The `highlight(code, language)` callback from earlier versions remains supported. It returns React nodes or Vue VNodes:

```tsx
const HighlightedCode = createMarkdownCodeBlock({
  highlight(code, language) {
    if (!hljs.getLanguage(language)) return code;
    const html = hljs.highlight(code, { language }).value;
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  },
});
```

In Vue, return `h('span', { innerHTML: html })`. Only pass HTML produced by the trusted highlighter, never the raw Markdown source. The callback receives highlight.js names by default. Set `languageFormat: CodeLanguageFormat.Shiki` to receive Shiki names, or pass a custom resolver. A configured `highlighter` takes precedence. If the callback throws or returns undefined, the block shows its source.

Mantine keeps `CodeHighlightAdapterProvider` as the owner of engine and grammar loading. Set `codeBlock.languageFormat` to match its adapter: `MantineLanguageFormat` is an alias of the shared `CodeLanguageFormat`, and a custom resolver also works. An explicit `highlighter` takes precedence over the Provider, in ordinary blocks and in the source view of a custom language renderer.

## Mermaid configuration

These rules complete [theme and look](diagrams.md#theme-and-look).

The `base` theme reads only `themeVariables.darkMode` when it derives its colors, so a
dark side built on `base` needs `darkMode: true`; without it node text is `#333`, which is
hard to read on a dark background. When `mermaidTheme` resolves to `dark`, edge labels get a `#444444` background:
on Mermaid's own `#585858` their text falls short of 4.5:1 contrast. Set
`edgeLabelBackground` in `themeVariables` to choose another. An unknown theme name counts as unset.

- Without `mermaidTheme`, light diagrams keep Mermaid 12's per-type defaults: flowchart,
  sequence, class, state, ER, requirement, usecase, venn, swimlane and agentflow diagrams
  use `redux-color`, the others `default`. In dark mode `redux-color` is paired with
  `redux-dark-color` and every other type uses `dark`.
- With `mermaidTheme`, its theme applies to every diagram type. `mermaidLook` likewise sets
  one look for every type; without it each type keeps Mermaid's default look.
- The two options resolve separately. With only `mermaidLook: 'classic'`, a dark flowchart
  still uses `redux-dark-color`.
- Precedence, highest first: the diagram's own frontmatter or `%%{init}%%` directive, then
  `mermaidTheme` / `mermaidLook`, then Mermaid's per-type defaults. Keys locked by Mermaid's
  `secure` list cannot be set from a diagram.
- Changing either option or the color scheme renders the diagram again. A new object with
  the same content does not.

`theme`, `look`, `darkMode` and `themeVariables` set through `mermaid.initialize`,
including per-type keys such as `flowchart.theme`, do not apply to Markdown diagrams. Use
`mermaidTheme` and `mermaidLook`, or a diagram's frontmatter for a single diagram. Put the
font in the top-level `fontFamily`; `themeVariables.fontFamily` is not kept. Other
configuration still comes from `mermaid.initialize`: `fontFamily`, `flowchart.curve`,
`layout`, `maxTextSize`, `securityLevel: 'sandbox'` and so on. A setting equal to
Mermaid's default is dropped, so a per-type `layout` set back to the default under a
non-default global `layout` has no effect; put it in that diagram's frontmatter
`config.layout` instead. Likewise, a `fontFamily` equal to Mermaid's default font does not
replace the font of a type's default theme.

The components share the `mermaid` module with the application when the bundler resolves
both to the same copy. Before each render they write Mermaid's theme, look and security
settings. An application that chose its own theme with `mermaid.initialize`, such as
`forest`, therefore sees the diagrams it renders elsewhere switch to the components' theme.
To keep its own appearance, the application calls `initialize` right before each of its
renders and runs them through `mermaidRenderQueue`; see
[Calling Mermaid yourself](#calling-mermaid-yourself).
