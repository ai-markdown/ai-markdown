# Vue 自定义渲染与样式定制

使用 `customComponents` 注册可复用的元素渲染器，用具名插槽覆盖单个标签。

转发到原生元素时，组件用 `$attrs`，作用域插槽用 `properties`。其中 `style` 已解析为对象，表格的 `align` 转为 `style.textAlign`。需要查看转换前的属性时读取 `node.properties`。插槽收到的 `children` 始终是数组。详见 [Vue 迁移指南](framework-transition.md#vue-adapter-migration)。

<span id="start-with-the-wrapper"></span>

## 从包装器开始

导入 `@ai-markdown/styles/markdown.css` 即可使用[共享设计变量](design-tokens.md)与默认元素样式。在 `AIMarkdown` 上设置 `font-size`、`variant` 或 `color-scheme`。

默认的 `DefaultTypography` 渲染 `div.aimd-typography-root`。自定义排版组件只有把 `fontSize`、`variant`、`colorScheme` 声明为 prop，才会收到它们；没有 `props` 选项的函数式组件会收到全部三项。行内 `--aimd-font-size-root`、`class` 和 `style` 自动透传到单根排版组件。多根组件或设置 `inheritAttrs: false` 的组件可将 `$attrs` 绑定到指定元素。将渲染块和光标保留在同一个默认插槽中，光标自带定位容器。

在后代组件的 setup 中调用 `useAIMarkdownTheme()` 和 `useAIMarkdownState()`，即可从返回的只读对象读取 `theme.fontSize`、`theme.variant`、`theme.colorScheme` 和 `state.streaming`。`useAIMarkdownMetadata<T>()` 返回当前 metadata prop 的只读计算属性 ref，未传入时值为 `undefined`。脚本中使用 `metadata.value`。这三个组合式函数在 `AIMarkdown` 实例外调用时都会抛出异常。

<span id="map-an-element-to-a-vue-component"></span>

## 将 HTML 元素映射到 Vue 组件

以下完整的渲染函数示例演示了如何替换链接元素，同时保留转换后的子节点：

```ts
import { defineComponent, h } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

const AppLink = defineComponent({
  inheritAttrs: false,
  props: ['node', 'streaming', 'metadata'],
  setup(_props, { attrs, slots }) {
    return () => h('a', { ...attrs, class: 'answer-link' }, slots.default?.());
  },
});

const customComponents = { a: AppLink };

export default defineComponent({
  setup() {
    return () => h(AIMarkdown, { content: '[Read more](https://example.com)', customComponents });
  },
});
```

设为 `undefined` 的条目（例如 `{ a: enabled ? AppLink : undefined }`）不构成覆盖：该元素保持默认渲染。

被映射的组件会接收清洗后的属性。上下文值 `node`、`streaming` 和 `metadata` 需要主动选用：渲染器只会把其中每一项传给将它声明为 prop 的组件，因此未声明的上下文值不会作为属性透传到 DOM 上。默认插槽（default slot）包含了已完成转换的 Vue 子节点；请谨慎且有目的地透传相关属性。

如果映射的组件把正文渲染在光标不认作正文容器的标签里，当它位于尾部时流式光标会隐藏。请在该元素上声明 `data-aimd-cursor="allow"`；对于文本并非出自模型的元素，则声明 `"deny"`。参见[光标行为](../reference/vue.md#cursor-behavior)。

原生标签映射（如 `{ h1: "h2" }`）只改变标签。映射到 Vue 的 `Fragment` 可仅保留子内容。扩展 UI 包时，先复制已有映射并保存要包装的实现，再覆盖选中的标签。显式指定 `undefined` 会使用渲染器默认实现。展开自己的覆盖项时，省略该键即可继承封装层对应的组件。行为分组和工厂选项见[共享配置](../reference/vue.md#application-state-and-shared-configuration)。

<span id="override-an-element-with-a-scoped-slot"></span>

## 使用作用域插槽覆盖元素

对于包含任意 VNode 子节点的情况，使用渲染函数插槽可以避免将子 VNode 误当作模板字符串拼接：

```ts
import { defineComponent, h } from 'vue';
import AIMarkdown, { type MarkdownElementContext } from '@ai-markdown/vue';

export default defineComponent({
  setup() {
    return () =>
      h(
        AIMarkdown,
        { content: '**Hello**', metadata: { title: 'Answer preview' } },
        {
          strong: ({ children, metadata }: MarkdownElementContext) =>
            h('strong', { title: String(metadata?.title ?? '') }, children),
        }
      );
  },
});
```

同名的元素插槽优先级高于 `customComponents` 映射配置中的对应条目。`metadata` 是由应用程序掌控并直接透传给映射组件和元素插槽的数据；它不是从 Markdown 文本内容中解析出来的。

<span id="keep-output-policy-explicit"></span>

## 保持明确的输出策略

Markdown 文本不会被当作 Vue 模板进行二次解析编译。即使开发者放宽了 HTML 清洗规则，适配器也会主动拒绝事件属性和底层 DOM 插入属性。自定义组件和插槽均被视为受信任的应用程序代码，因此其自身的渲染输出安全性完全由组件实现方负责。

关于共享清洗器与最终 URL 校验策略的详细说明，请参阅 [URL 清洗规范](url-sanitization.md)；关于 Vue 全部配置项接口，请参阅 [Vue props 参考](../reference/vue.md#component-props)。在使用过程中请保持清洗规则 schema 与配置映射对象不可变（immutable）；当配置含义发生变更时，应通过替换整个新对象来进行更新。
