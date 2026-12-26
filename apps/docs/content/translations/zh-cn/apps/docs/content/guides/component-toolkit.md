# 组件开发工具

写给渲染器、组件库和框架适配器的作者。现成的[代码块](code-blocks.md)、[图表](diagrams.md)、[图片](images.md)和[表格](tables.md)都由这些部分组成。如果只是使用那些组件，不需要看本页。

<span id="build-a-renderer-or-an-adapter"></span>
<span id="自己写渲染器或适配器"></span>

## 构建渲染器或适配器

`@ai-markdown/core/components` 包含 React、Vue 和 Mantine 组件共用的逻辑，不含任何框架或 DOM 类型。编写自定义语言渲染器、替换某个自带组件，或者为其他框架编写组件时，都可以使用它。

直接导入 `@ai-markdown/core/components` 时，请安装与框架包同版本的 `@ai-markdown/core` 和必需的对等依赖 `katex`。core 会自动安装语言检测所需的 `@ai-markdown/code-language-detector`。

```bash
pnpm add @ai-markdown/core katex
```

| 用途                       | 导出                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| 读取 `pre` 节点            | `extractCode`、`normalizeRenderers`                                                           |
| 区分追加和替换             | `extendsCode`                                                                                 |
| 编写代码块                 | `createCodeBlockSession`                                                                      |
| 对显示的代码节流           | `nextCodeFrame`、`createCodeFrame`                                                            |
| 检测未标注的语言           | `createCodeLanguageTracker`                                                                   |
| 格式化 JSON                | `createJsonCompletenessScanner`、`jsonLooksComplete`、`prettyPrintJson`                       |
| 渲染 Mermaid 图表          | `createDiagramController`                                                                     |
| 在内置图表之外调用 Mermaid | `mermaidRenderQueue`、`ensureMermaidInitialized`、`getMermaidMaxTextSize`、`openDiagramStage` |
| 比较 Mermaid 外观          | `mermaidAppearanceKey`、`resolveMermaidAppearance`                                            |
| 导出表格                   | `projectTable`、`serializeTable`                                                              |
| 渲染图片状态               | `ImageStatus`、`isGeneratingImage`、`imageStatusIcon`、`imageStatusText`                      |
| 图片分组                   | `getImageGallery`                                                                             |
| 合并调用方的组件映射       | `omitUndefined`                                                                               |
| 预览图片                   | `createImagePreviewController`、`imageTransformStyle`、`lockImagePreviewScroll`               |

图片适配器在渲染缩略图前调用 `isGeneratingImage(attrs)`。返回 true 时，读取消息的 `streaming` 状态。流式期间渲染生成中的胶囊，消息结束后渲染适配器用于加载失败的图片状态。两种情况都加上 `data-aimd-cursor="deny"`（`CURSOR_ENTRY_ATTRIBUTE`），让[流式光标](streaming-cursor.md#cursor-entry-for-your-own-elements-370)不会停在其文案之后。地址到达后开始加载图片。给胶囊加上 `aimd-image-generating` 类，并在适配器的样式表中引入 `@ai-markdown/styles/image-generating.css`，即可得到自带的外观。`@ai-markdown/styles/markdown.css`、`@ai-markdown/styles/components/image.css`（因而也包括 `components.css`） 和 Mantine 的 `styles.css` 已经包含它。

<span id="append-or-rewrite"></span>
<span id="append-and-replace"></span>
<span id="追加还是替换"></span>

### 追加与替换

非空代码围栏转换为 HAST 时，代码末尾通常会多一个换行符。在行中间追加片段时，`ab\n` 变成 `abc\n`，直接比较前缀会误判为替换。`extendsCode` 会忽略上一段代码末尾的一个换行符。

```ts
import { extendsCode } from '@ai-markdown/core/components';

extendsCode('abc\n', 'ab\n'); // true: appended
'abc\n'.startsWith('ab\n'); // false
extendsCode('ax\n', 'ab\n'); // false: rewritten
```

渲染器在两次更新之间保留了工作成果（例如增量解析器或定时器）时，都应该用它来判断。自带的代码块已经用它决定 `resetKey`，只需要知道何时重新开始的渲染器观察 `resetKey` 即可。

<span id="a-code-block-of-your-own"></span>
<span id="code-block-renderer"></span>
<span id="自己写代码块"></span>

### 代码块渲染器

自带的代码块都建立在 `createCodeBlockSession` 之上。每个代码块一个会话，它把代码块的源码变成要显示的内容：交给高亮器的文本、语言，以及代码块被替换时会变化的代次。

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

- `text` 是当前源码，有两种例外。文档流式输出期间，`highlightIntervalMs` 之内的多次追加共用一帧，所以 `text` 可能是较早的前缀；替换、语言变化和流式结束会立即显示当前源码。设置了 `formatJson` 且代码块完整时，JSON 会被格式化。
- `language` 是围栏语言；围栏没有语言且设置了 `autoDetect` 时是检测到的语言。较短的代码块在文本连续 300 毫秒没有变化后得到语言。
- 源码被替换、围栏语言变化，或可选的 `identity` 字段变化时，`generation` 加一；追加不改变它。它变化时应重置代码块自己的状态，例如“已复制”提示。
- 相同的输入 `read` 给出相同的结果，并且不记录任何东西，所以被丢弃的渲染没有影响。`commit` 记录源码，让语言检测器查看它，并启动计时器；提交或计时器改变结果时，传给 `createCodeBlockSession` 的回调会执行。从不调用 `commit` 的宿主总是读到当前源码。
- 复制时请使用原始的 `code`，不要用 `text`。

React 应用从 `@ai-markdown/react/components/code/plain` 引入 `useCodeBlock(input)`。Vue 应用从 `@ai-markdown/vue/components/code/plain` 引入同名函数，传入普通对象、ref 或 getter。Vue 在挂载后提交，在卸载时释放会话。可直接解构 `const { text, language, generation } = useCodeBlock(input)`，在脚本中通过 `text.value` 等读取最新值。组成会话的零件也单独导出，供只需要其中一项的宿主使用：`nextCodeFrame` 和 `createCodeFrame`（显示节流）、`createCodeLanguageTracker`（检测和静止计时）、`createJsonCompletenessScanner` 和 `prettyPrintJson`。

Vue 的 `KeepAlive` 停用视图或 React 的 `Activity` 隐藏视图时，代码块会停止计时、释放增量高亮会话，并忽略旧的异步准备结果。恢复后按原有节流设置处理当前输入。Vue 缓存期间还会跳过同步高亮。React 仍可能在后台渲染时调用同步高亮函数，请保持函数纯净，把资源加载放进 `prepare`。

<span id="a-diagram-renderer"></span>
<span id="diagram-renderer"></span>

### 图表渲染器

用 `createDiagramController` 为每张图创建一个控制器，输入变化时调用 `update`。[流式输出时](diagrams.md#behavior-while-streaming)，控制器暂不显示解析和绘制错误，但引擎下载重试用尽后仍会将 `loadFailed` 设为 `true`。流式输出结束时立即检查最终源码，已有预览与源码和外观一致就直接复用。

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

内置 `DiagramViewport` 会在替换视图、卸载、`KeepAlive` 停用或 `Activity` 隐藏时调用 `view.bind` 返回的清理函数。恢复时只绑定当前视图。图表输入未变时会复用已有 SVG。

`view.svg` 是 Mermaid 在 `strict` 或 `sandbox` 安全级别下的输出，应作为 HTML 插入。错误状态带有 `reason`，不带库自己写的句子：`tooLarge` 带 `length` 和 `limit`，`parse` 和 `render` 带 Mermaid 的 `message`（可能为空）。`diagramErrorText(view, labels)` 用你的文案把它变成文字，结果应作为文本节点插入。`active: false` 表示宿主正在显示别的内容，期间不进行渲染尝试。下载重试用尽后 `loadFailed` 为 true，`retry()` 会以新的重试次数重新开始。

`anchor` 返回显示图表的元素，这个元素在图表隐藏或失败时也保持布局（这里是包住 `host` 的 `wrapper`）；每次渲染尝试时 Mermaid 在其中量算尺寸，不传时则在页面 body 顶部量算，甘特图的宽度和标签字体可能对不上。`theme` 和 `look` 的取值与 `mermaidTheme`、`mermaidLook` 相同。

<span id="an-image-preview"></span>
<span id="图片预览-1"></span>
<span id="image-preview"></span>

### 图片预览

`createImagePreviewController` 管理当前图片、手势和过渡状态。每张缩略图加载完成后调用一次 `attachPreview`，传入各自的预览图元素 `img` 和同组共用的 `scope` 对象。打开预览或切换图片时，宿主的 `draw` 根据 `state.item` 设置预览图的 `src` 和 `alt`。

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

打开和关闭按钮分别调用 `open()` 和 `close()`。缩略图未注册时，`open()` 返回 `false`。卸载时调用 `dispose()`，移除事件监听、停止控制器并注销缩略图。

- `state.phase` 为 `closed`、`opening`、`open` 或 `closing`。不是 `closed` 时渲染；`opening` 和 `closing` 是过渡动画的起点和终点状态。`closeDuration` 决定 `closing` 持续多久。宿主可以提供可选的 `anchor(id)`，返回某张图片缩略图的中心（视口坐标）；控制器在预览打开时和关闭时各问一次，并把结果作为 `state.origin` 发布，用作缩放元素的 `transform-origin`。
- 用缩略图的 DOM 节点作为图片 ID 时，`observeImageOrder` 只在打开多图预览期间监听节点移动。其他宿主可以提供自己的 `observeOrder(items, moved)` 并返回清理函数。省略监听器时，控制器仍会在打开和切换图片时检查顺序。
- 预览打开期间，`state.items`、`state.current` 和 `state.item` 跟随图片组变化。当前图片离开图片组时，预览正常关闭。调用 `dispose()` 会立即停止预览，不触发关闭回调。
- `state.transform` 交给 `imageTransformStyle`；拖拽或捏合期间 `state.moving` 为 true，此时图片应当不带过渡地跟随指针；`state.status` 是加载状态，由你通过 `loaded()` 和 `failed()` 报告。
- `pointerDown`、`wheel` 和 `key` 在使用了事件时返回 true，此时应阻止事件的默认行为。监听滚轮时要传 `{ passive: false }`。
- `action(name)` 执行一个工具栏动作；`canPrevious`、`canNext`、`canZoomIn` 和 `canZoomOut` 表示哪些按钮应当禁用。
- `lockImagePreviewScroll(document.body, window.innerWidth - document.documentElement.clientWidth)` 阻止 body 滚动，并按消失的滚动条宽度给它加内边距。`document.documentElement` 也要锁定（不需要传宽度），因为两者都可能是页面的滚动容器。预览关闭后调用它们返回的函数。
- `createImagePreviewController` 的第三个参数还接受 `scaleStep`、`minScale`、`maxScale`、`movable`、`wheel`，以及[图片图标与分组预览](images.md#options)一节介绍的 `onOpenChange`、`afterOpenChange`、`onChange` 和 `onTransform` 回调。

自带的 React 和 Vue 预览就是把这个控制器放在原生模态 `<dialog>` 里。`zoomImage`、`reboundImage`、`imagePinchCenter` 和 `imageWheelRatio` 是它使用的计算函数，单独导出，供只需要其中一项的宿主使用。

<span id="calling-mermaid-yourself"></span>
<span id="call-mermaid-directly"></span>
<span id="自己调用-mermaid"></span>

### 直接调用 Mermaid

Mermaid 只有一份全局配置和一个全局渲染器。页面在内置组件之外调用 Mermaid 时，也要使用同一个队列，以免另一张图在初始化和渲染之间改掉主题。

示例用宿主提供的 `onUnmount` 注册卸载回调。`cancel(owner)` 只能取消等待中的任务。渲染已经开始时，`disposed` 标记可防止卸载后重试或绘制。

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

- 通过 `mermaidRenderQueue` 提交的宿主任务独占队列。每个 owner 最多保留一个等待任务，再次入队会替换它，原调用直接完成。组件按 Mermaid 实例串行执行。包装同一实例的适配器应保留同一个 `mermaidAPI` 对象，缺少该对象时应保留同一个 `initialize` 函数。
- 组件每次加载和绘制各最多等待 30 秒，绘制时间包含排队和解析。超时后组件会清理测量节点并丢弃迟到的结果。正在执行的 Mermaid 调用仍要等到真正结束后才能安全重用该实例。加载器和无状态 SVG 渲染器不会占用 Mermaid 队列。
- `ensureMermaidInitialized(mermaid, { dark, theme, look })` 每次调用都会先清掉上一张图留下的 directive，再写入 Mermaid 配置，所以请在队列中、紧挨着 `mermaid.render` 之前调用。它保留应用传给 `mermaid.initialize` 的配置项，外观相关的除外（`theme`、`look`、`darkMode`、`themeVariables`，以及各图表分节下的 `theme` 或 `look`）；把 `loose`、`antiscript` 或未设置的 `securityLevel` 提升为 `strict`，不改动 `sandbox`。主题和画法取自它的 `theme` 和 `look` 选项，取值与 `mermaidTheme`、`mermaidLook` 相同；省略时按 [Mermaid 主题与画法](diagrams.md#theme-and-look) 中的规则处理。
- `openDiagramStage(anchor)` 在 `anchor` 内打开一个隐藏、高度为零的图层，供 Mermaid 量算尺寸。把它的 `element` 作为 `mermaid.render` 的第三个参数传入：不传容器时，Mermaid 会在 `document.body` 末尾追加一个块来量算，可能让页面溢出、内容左右移动。锚点缺失、已脱离文档、被隐藏、宽度为零，或位于 shadow root 或另一个文档中时，图层改为开在全局文档的 body 顶部；没有 DOM 时函数返回 `undefined`。`close()` 移除图层。锚点内的图层如果在渲染期间离开了页面或被隐藏，`close()` 返回 true，此时量出的尺寸都是零，应当重新渲染一次。开在 body 上的图层本身就是兜底，永远不会返回 true。
- `mermaidAppearanceKey(theme, look, dark)` 返回一个字符串，只在实际写入的外观或明暗变化时才变化，因此选项每次渲染都重新创建时，可以单独用它作为 memo 的键。`resolveMermaidAppearance` 返回外观本身。
- `getMermaidMaxTextSize` 返回实际生效的 `maxTextSize`。渲染前请先检查：超过上限时 `mermaid.render` 会返回一张占位图，不会抛出错误。
- 队列属于一份 `@ai-markdown/core`。只有打包器把组件和应用解析到同一份 core 时，它才能让两边的工作串行执行。

<span id="custom-ui-and-lifecycle"></span>

## 自定义 UI 与生命周期

[自定义某种语言的渲染](code-blocks.md#custom-rendering-for-a-language)时，可以使用 `components/diagram` 导出的 `useDiagram` 和 `DiagramViewport`，这个入口不导入引擎。视口只显示 SVG。渲染器负责提供引擎、加载状态和重试按钮。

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

`useDiagram` 接受 getter、ref 或普通对象，返回只读计算属性 `state`。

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

把 `AppCodeBlock` 注册到 `customComponents.pre`。

`anchor` 返回包住视口、在图表隐藏时也保持布局的元素，Mermaid 在其中量算尺寸。不传时 Mermaid 在页面 body 顶部量算，甘特图的宽度和标签字体可能对不上。`theme` 和 `look` 的取值与 `mermaidTheme`、`mermaidLook` 相同。

`resetKey`、加载器或回退加载器的引用变化时会创建新的会话。新会话的第一个状态是源码，所以旧文档不会闪现。追加、主题变化和源码视图的切换只更新当前会话。SSR 不加载引擎。React 中被丢弃的渲染不做任何工作；StrictMode 的清理之后可以恢复。卸载释放的是会话，不是共享的引擎。

视口拥有它的子 SVG，外层容器归应用所有。替换或卸载时，如果绑定返回了清理函数，会先运行它，再移除内容。原有的无返回值绑定仍然有效。绑定抛出异常时，会清除不完整的标记，并通过控制器报告图表失败，流式期间的失败策略保持不变。

<span id="preparation-and-lifecycle"></span>

## 准备与生命周期

这是代码块所接受的 `highlighter` 对象的约定。只有会转义源码的高亮器才能返回 HTML，也可以返回 `{ tokens: [{ text, color?, backgroundColor?, fontStyle? }] }`。`fontStyle` 使用 Shiki 的标志（斜体 1、粗体 2、下划线 4）。所有 token 合起来必须是完整的源码，包括换行。

| 适配器成员           | 约定                                                                            |
| -------------------- | ------------------------------------------------------------------------------- |
| `languageFormat`     | `CodeLanguageFormat.HighlightJs`、`.Shiki`、`.Pierre`，或自定义的名称解析函数   |
| `supports(language)` | 可选；对不支持的语言返回 false，仅仅是尚未加载的语言不算                        |
| `isReady(request)`   | 可选的同步就绪检查，包括语言和主题                                              |
| `prepare(request)`   | 可选的异步初始化、语言和主题加载，在提交之后开始                                |
| `createSession()`    | 可选的、每个代码块一个的可变后端，带 `highlight` 和 `dispose`；只在提交之后使用 |
| `highlight(request)` | 就绪之后同步、无副作用的高亮；返回 undefined 表示按纯文本显示                   |

SSR 不执行 `prepare`，也不启动定时器。只有已就绪且未提供 `prepare` 和 `createSession` 的同步适配器才能在服务端高亮。提供其中任一方法时，即使共享运行时已经预加载，服务端和首次水合渲染也只显示源码，代码块提交后才开始高亮。

解析得到的 `highlighter` 优先于旧的 `highlight` 回调，从文档的 behavior group 继承来的也一样。

如果适配器实现了 `isReady`，以当前检查结果为准。资源被回收后，下一次检测到资源缺失的提交会丢弃缓存结果并释放代码块后端。会话只为该目标启动一次 `prepare`，完成后使用最新代码。如果 `prepare` 完成时 `isReady` 仍返回 false，本次准备按失败处理，等待显式重试或切换目标。未提供 `prepare` 时，应用需要自行准备资源并触发更新。渲染器不会轮询资源状态。

请保持适配器的引用稳定。更改引擎或主题配置时应替换适配器，不要原地修改已缓存的配置。准备过程以适配器、目标语言和明暗配色为键，不能依赖代码文本。多个代码块使用同一个适配器时，请在适配器内部共享昂贵的引擎初始化并去重。共享引擎的初始化和销毁由应用负责。每个代码块会话拥有 `createSession()` 返回的后端，并在失效、挂起、重试或卸载时调用它的 `dispose()`。后端不能在代码块之间共享可变的词法分析器状态，`dispose()` 必须同步释放资源。清理时的错误会被隔离，有问题的后端不会打断替换或框架的卸载。

准备尚未完成或失败时显示转义后的源码。错误会被隔离；失败的准备不会在每次渲染时重试。提交阶段的语言解析或就绪检查抛出异常时，同样会使未完成的工作失效，释放旧的后端，并发布一个错误快照。同一个失败的输入不会引发渲染循环；显式重试或新的输入可以恢复。自定义集成可以使用 `components/code/plain` 导出的 `useCodeHighlight`（React Hook / Vue 组合式函数）及其 `retry` 方法；替换适配器也会触发重试。迟到的准备结果绝不会发布更旧文本的结果。主题变化和代码块代次变化会使高亮输出失效。自定义预览可见期间，`active: false` 会挂起 headless 高亮器。

Vue 可解构 `const { language, status, result, error, retry } = useCodeHighlight(input)`。前四项都是只读计算属性。通过 `result.value` 读取高亮结果，失败时调用 `retry()`。

框架提交完整的显示帧，增量后端从中推导出编辑。后端只在提交时创建和修改（包括 React 的 layout effect），所以被丢弃的渲染不会分配 WASM 实例。

<span id="pierre-adapter"></span>

### Pierre 适配器

适配器会让多个代码块共用一次初始化，导入失败后可以重试，按明暗配色选用所提供的主题，并检查运行时是否支持该语言。不支持的语言显示纯源码。token 使用 UTF-16 偏移量，以保留原有的换行和 Unicode 文本，并渲染成转义后的文本节点。初始化在挂载后开始，所以 SSR 显示源码，不会初始化 WASM。`streaming` 为 true 时，适配器使用 Pierre 原生的 `LiveTokenizer`：它只更新追加的后缀，保留词法分析器状态，并缓存未变化行的带主题 token。Markdown 合成的末尾换行会作为这次后缀编辑的一部分被替换，所以 `ab\n → abc\n` 这样落在行中间的帧仍使用同一个原生实例。最后一行即使不完整也会立即高亮。源码替换、语言或主题变化以及文档代次变化都会重置实例。流式完成、从源码切换到自定义预览以及卸载会释放它的 WASM 状态。静态代码块使用整帧分词，不分配实时实例。`streaming` 是文档级的流式标志：即使围栏已经闭合，代码块也可能一直保留它的实时实例，直到文档结束，或者该代码块被挂起/卸载。生成结束时请把这个标志设为 false。共享的显示节流仍然生效。

在 Mantine 中，以 `<MantineAIMarkdown codeBlock={{ highlighter }} ... />` 或 `createMarkdownCodeBlock({ highlighter })` 传入同一个适配器。它用 React 的高亮 Hook 让每个代码块各自持有高亮状态，并用 Mantine 的控件绘制结果。语言映射自动跟随注入的适配器。没有提供中性适配器时，原有的 Mantine Provider 集成仍然受支持。

流式状态目前是文档级的：每个已挂载的代码块都可能保留自己的实时 WASM 实例，直到文档结束或该代码块被释放。代码块很多的文档请使用整帧模式，避免保留这些实例。

在 `createPierreHighlightAdapter` 中设置 `incremental: false` 即使用整帧高亮。加载器没有提供 `LiveTokenizer` 时也会回退到整帧高亮。自定义的 headless 使用方必须在 `CodeHighlightInput` 中传入 `streaming: true` 才能启用增量更新，并在完成时把它设为 false。

可复现的基准测试 `node scripts/bench-pierre-highlight.mjs` 在构建 core 之后比较反复追加 40 个字符的情形，其中包含真实 Markdown 代码帧里的合成换行。它断言每次增量运行恰好创建一个原生实例。它计入词法分析和 token 转换的开销，不含框架和 DOM 的工作。整体渲染仍要遍历所显示的 token；向一个很长的行追加内容时，这一行必须重新分词。

<span id="compatibility-and-mantine"></span>

### 兼容性与 Mantine

早期版本的 `highlight(code, language)` 回调仍然受支持，它返回 React 节点或 Vue VNode：

```tsx
const HighlightedCode = createMarkdownCodeBlock({
  highlight(code, language) {
    if (!hljs.getLanguage(language)) return code;
    const html = hljs.highlight(code, { language }).value;
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  },
});
```

Vue 可返回 `h('span', { innerHTML: html })`。这里只能传可信高亮器的输出，不能传原始 Markdown。回调默认收到 highlight.js 的语言名称。设置 `languageFormat: CodeLanguageFormat.Shiki` 可以收到 Shiki 的名称，也可以传入自定义解析函数。同时配置 `highlighter` 时以它为准。回调抛出异常或返回 undefined 时，代码块显示源码。

Mantine 仍由 `CodeHighlightAdapterProvider` 负责引擎和语法的加载。请把 `codeBlock.languageFormat` 设为与它的适配器一致：`MantineLanguageFormat` 是共享的 `CodeLanguageFormat` 的别名，也可以传自定义解析函数。显式提供的 `highlighter` 优先于 Provider，普通代码块和自定义语言渲染器的源码视图都是如此。

<span id="mermaid-configuration"></span>

## Mermaid 配置

这些规则是对[主题与画法](diagrams.md#theme-and-look)的补充。

`base` 主题计算派生色时只读 `themeVariables.darkMode`，所以基于 `base` 的暗色一边需要写 `darkMode: true`，否则节点文字是 `#333`，在暗底上很难看清。`mermaidTheme` 解析为 `dark` 时，边标签背景改用 `#444444`：在 Mermaid 自带的 `#585858` 上，标签文字的对比度不到 4.5:1。想用别的颜色，在 `themeVariables` 里设 `edgeLabelBackground`。不认识的主题名按未设置处理。

- 不设置 `mermaidTheme` 时，亮色下保留 Mermaid 12 按图表类型的默认值：flowchart、sequence、class、state、ER、requirement、usecase、venn、swimlane 和 agentflow 图使用 `redux-color`，其余使用 `default`。暗色下 `redux-color` 配对为 `redux-dark-color`，其余类型使用 `dark`。
- 设置了 `mermaidTheme` 时，它的主题作用于所有图表类型。`mermaidLook` 同样为所有类型设置同一种画法；不设置时，各类型保留 Mermaid 的默认画法。
- 两个选项分开结算。只设置 `mermaidLook: 'classic'` 时，暗色下的流程图仍使用 `redux-dark-color`。
- 优先级从高到低：图表自身的 frontmatter 或 `%%{init}%%` 指令，然后是 `mermaidTheme` / `mermaidLook`，最后是 Mermaid 按图表类型的默认值。被 Mermaid `secure` 列表锁定的配置项不能在图表里设置。
- 修改任一选项或配色都会重新渲染图表。内容相同的新对象不会。

通过 `mermaid.initialize` 设置的 `theme`、`look`、`darkMode` 和 `themeVariables`，包括 `flowchart.theme` 这样按类型设置的键，不作用于 Markdown 中的图表。请改用 `mermaidTheme` 和 `mermaidLook`，只想调整某一张图时写在那张图的 frontmatter 里。字体请写在顶层 `fontFamily`，`themeVariables.fontFamily` 不会保留。其他配置仍来自 `mermaid.initialize`：`fontFamily`、`flowchart.curve`、`layout`、`maxTextSize`、`securityLevel: 'sandbox'` 等。值等于 Mermaid 默认值的设置会被丢掉，所以在非默认的全局 `layout` 下，把某类图的 `layout` 单独设回默认值不会生效；请改写在那张图 frontmatter 的 `config.layout` 里。同样，`fontFamily` 设为 Mermaid 的默认字体时，不会替换某类图默认主题自带的字体。

打包器把组件和应用解析到同一份 `mermaid` 时，两者共用这个模块。组件在每次渲染前写入 Mermaid 的主题、画法和安全设置。因此，应用如果用 `mermaid.initialize` 选了自己的主题（如 `forest`），它在别处渲染的图表也会换成组件的主题。要保留自己的外观，应用需要在自己的每次渲染之前调用 `initialize`，并通过 `mermaidRenderQueue` 排队，见 [自己调用 Mermaid](#calling-mermaid-yourself)。
