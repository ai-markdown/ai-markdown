# 链接与 HTML 安全

`AIMarkdown` 会清洗内容中的链接、图片和原始 HTML。清洗始终开启，不需要设置。

- **没有脚本**：移除 `<script>`、事件处理属性和内联样式。
- **协议白名单**：链接和图片只接受已知的协议。
- **两道检查**：`sanitizeSchema` 检查标签、属性和协议，`urlTransform` 检查每个地址。
- **不限制 `https:` 域名**：内容可以链接任何网站，也可以加载任何网站的图片。有风险时请[限制图片域名](#restrict-image-hosts)。

<span id="default-rules"></span>
<span id="what-the-default-policy-keeps"></span>
<span id="默认策略会保留什么"></span>

## 默认规则

| 源码                                  | 渲染后的 HTML                                       |
| ------------------------------------- | --------------------------------------------------- |
| `[Docs](https://example.com/docs)`    | `<a href="https://example.com/docs">Docs</a>`       |
| `![Map](https://example.com/map.png)` | `<img src="https://example.com/map.png" alt="Map">` |
| `[Open item](myapp://items/42)`       | `<a>Open item</a>`                                  |
| `<b onclick="alert(1)">Bold</b>`      | `<b>Bold</b>`                                       |
| `<span style="color:red">`            | `<span>`                                            |
| `<script>alert(1)</script>`           | 无                                                  |

<span id="allowed-protocols"></span>
<span id="default-allowlist"></span>
<span id="默认允许的协议"></span>

### 允许的协议

| 属性            | 协议                                             |
| --------------- | ------------------------------------------------ |
| `href`          | `http`、`https`、`mailto`、`irc`、`ircs`、`xmpp` |
| `src` 和 `cite` | `http`、`https`                                  |

- `/docs`、`?page=2`、`#part` 等相对地址始终允许。
- `javascript:`、`data:` 和 `file:` 会被移除。
- 协议必须小写。`HTTPS://example.com` 会丢失地址。

<span id="how-urls-are-checked"></span>
<span id="the-two-gate-model"></span>
<span id="两道关卡模型"></span>

## 检查流程

| 顺序 | 检查             | 范围               | 不通过时             |
| ---- | ---------------- | ------------------ | -------------------- |
| 1    | `sanitizeSchema` | 标签、属性和协议   | 移除标签、属性或地址 |
| 2    | `urlTransform`   | 每个属性的完整地址 | 移除、清空或改写地址 |

新增协议需要同时通过两道检查。

<span id="custom-protocols"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="allowing-only-one-gate"></span>
<span id="key-aware-policies"></span>
<span id="reference-stability--asymmetric-handling"></span>
<span id="放行自定义协议"></span>
<span id="区分属性名的安全策略"></span>
<span id="引用稳定性非对称处理机制"></span>
<span id="仅配置了一道关卡"></span>

## 自定义协议

允许链接使用 `myapp:`，图片仍不允许：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/vue';

defineProps<{ content: string }>();
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);
</script>

<template>
  <AIMarkdown :content="content" :sanitize-schema="schema" :url-transform="urlTransform" />
</template>
```

**React + Mantine**

```tsx
import { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <MantineAIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />;
}
```

<!-- /framework-tabs -->

`[Open item](myapp://items/42)` 渲染为 `<a href="myapp://items/42">Open item</a>`。

- 这里只检查协议。请在打开地址的代码中验证其余部分。
- 两个值都要在渲染之外创建。内联的 `urlTransform` 会让[所有已完成的块重新渲染](rendering-and-performance.md#keep-options-stable)。

<span id="allow-several-protocols"></span>
<span id="regex-escaping-for-scheme-names"></span>
<span id="协议名称中的正则表达式字符转义"></span>

### 允许多个协议

直接比较名称，不要用正则表达式，因为 `web+share` 中的 `+` 有特殊含义：

```ts
const SCHEMES = new Set(['myapp', 'web+share']);

const urlTransform: UrlTransform = (url, key, node) => {
  const scheme = url.slice(0, Math.max(0, url.indexOf(':')));
  return key === 'href' && SCHEMES.has(scheme) ? url : defaultUrlTransform(url, key, node);
};
```

`draft.protocols!.href!` 中也要加入相同的名称。

<span id="restrict-image-hosts"></span>

## 限制图片域名

图片一出现就会加载，它的地址可能把对话内容带出去。只允许自己的服务器：

<!-- framework-tabs -->

**React**

```ts
import { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

const IMAGES = 'https://images.example.com/';

export const schema = extendSanitizeSchema((draft) => {
  // `srcset` never reaches `urlTransform`, so remove the element that carries it.
  draft.tagNames = draft.tagNames!.filter((tag) => tag !== 'source');
});
export const urlTransform: UrlTransform = (url, key, node) =>
  key === 'src' && !url.startsWith(IMAGES) ? null : defaultUrlTransform(url, key, node);
```

**Vue**

```ts
import { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/vue';

const IMAGES = 'https://images.example.com/';

export const schema = extendSanitizeSchema((draft) => {
  // `srcset` never reaches `urlTransform`, so remove the element that carries it.
  draft.tagNames = draft.tagNames!.filter((tag) => tag !== 'source');
});
export const urlTransform: UrlTransform = (url, key, node) =>
  key === 'src' && !url.startsWith(IMAGES) ? null : defaultUrlTransform(url, key, node);
```

**React + Mantine**

使用 React 的示例，把两个值都传给 `MantineAIMarkdown`。

<!-- /framework-tabs -->

把两个值分别传给 `sanitizeSchema` 和 `urlTransform`。

- `/logo.png` 等相对图片地址也会被拦截。
- 使用 `MarkdownImage` 时，被拦截的图片会一直显示加载中，请改为显示[替代文字](images.md#blocked-images)。
- 保留地址末尾的斜杠，否则 `https://images.example.com.evil.test` 也能通过。
- 只允许某个目录时，请比较解析后的地址。直接使用 `startsWith`，`https://images.example.com/public/../private.png` 也能通过。`URL.canParse(url) && new URL(url).href.startsWith(IMAGES)` 会先解析 `..`。
- 建议再用[内容安全策略](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP)的 `img-src` 加一道限制。

<span id="custom-protocol-and-image-limit-together"></span>

### 同时设置自定义协议和图片域名

每个组件只接受一个 `sanitizeSchema` 和一个 `urlTransform`，所有规则都写在其中：

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
  draft.tagNames = draft.tagNames!.filter((tag) => tag !== 'source');
});
const urlTransform: UrlTransform = (url, key, node) => {
  if (key === 'href' && url.startsWith('myapp:')) return url;
  if (key === 'src' && !url.startsWith(IMAGES)) return null;
  return defaultUrlTransform(url, key, node);
};
```

<span id="extend-the-html-allowlist"></span>
<span id="sanitizeschema-gate-1-via-extendsanitizeschema"></span>
<span id="why-use-the-helper-instead-of-building-a-schema-from-scratch"></span>
<span id="why-isnt-the-default-schema-exported-as-a-value"></span>
<span id="why-use-the-helper-instead-of-importing-the-default-schema"></span>
<span id="reassigning-the-local-schema-parameter-inside-extendsanitizeschema"></span>
<span id="keep-the-policy-boundary-explicit"></span>
<span id="sanitizeschema第一道关卡借助-extendsanitizeschema"></span>
<span id="为什么要使用辅助函数而不是从零手写-schema"></span>
<span id="为什么推荐辅助函数而不是直接导入默认-schema"></span>
<span id="在-extendsanitizeschema-内部重新赋值局部形参"></span>
<span id="安全策略的边界"></span>

## 扩展 HTML 白名单

`extendSanitizeSchema` 把默认规则的副本传给你的函数。允许某个标签使用指定的类名：

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.span = [['className', 'badge', 'badge-new']];
});
```

允许新的标签：

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.tagNames!.push('video');
  draft.attributes!.video = ['src', 'controls'];
});
```

| 要允许的内容 | 修改位置                                                           |
| ------------ | ------------------------------------------------------------------ |
| 标签         | `draft.tagNames`                                                   |
| 属性         | `draft.attributes.<tag>`：属性名，或用 `[name, value, …]` 限定取值 |
| 协议         | `draft.protocols.href`、`.src` 或 `.cite`，以及 `urlTransform`     |

- 不要为模型输出放行 `script`、`iframe`、`style`、`object`、`form` 或 `base`。
- 直接修改 draft。`draft = { … }` 不起作用，返回一个对象则会替换全部规则，不会合并。
- 不要以 `rehype-sanitize` 的默认规则为起点，其中缺少 `==标记==`、公式、图片占位和共享引用所需的条目。

<span id="default-sanitize-schema"></span>
<span id="inspecting-the-default-schema"></span>
<span id="throwing-inside-the-extendsanitizeschema-modifier"></span>
<span id="assuming-every-schema-field-is-present"></span>
<span id="检查官方默认-schema-的内部结构"></span>
<span id="在-extendsanitizeschema-回调函数中抛出未捕获异常"></span>
<span id="假定-schema-的每个字段都存在"></span>

### 默认清洗规则

输出默认规则：

```ts
extendSanitizeSchema((draft) => console.log(draft));
```

draft 中始终有 `tagNames`、`attributes` 和 `protocols`，可以放心使用 `!`。函数中抛出的错误不会被捕获。

<span id="urltransform-gate-2"></span>
<span id="urltransform第二道关卡"></span>

## `urlTransform`

从 `@ai-markdown/react` 或 `@ai-markdown/vue` 导入 `UrlTransform` 类型，写法见[自定义协议](#custom-protocols)。回调的返回类型为 `string | null | undefined`。

| 参数   | 类型                | 说明                                             |
| ------ | ------------------- | ------------------------------------------------ |
| `url`  | `string`            | 通过第一道检查后的地址                           |
| `key`  | `string`            | 属性名，如 `href`、`src` 或 `cite`               |
| `node` | `Readonly<Element>` | `Element` 来自 `hast`。只读取标签名和非 URL 属性 |

| 返回值                | 结果                                         |
| --------------------- | -------------------------------------------- |
| 地址                  | 直接使用                                     |
| `null` 或 `undefined` | 不输出该属性                                 |
| 空字符串              | 输出空属性 `href=""`。React 不输出空的 `src` |

<span id="reuse-the-default-transform"></span>
<span id="composing-with-defaulturltransform"></span>
<span id="setting-urltransformnull"></span>
<span id="与-defaulturltransform-组合使用"></span>
<span id="设置-urltransformnull"></span>

### 复用默认规则

你的函数会替换默认函数。自行处理之外的地址，都交给 `defaultUrlTransform(url, key, node)`。`urlTransform={null}` 会恢复默认，这道检查无法关闭。

<span id="urls-in-custom-components"></span>
<span id="what-custom-components-must-check"></span>
<span id="自定义组件需要检查什么"></span>

## 自定义组件中的 URL

[自定义组件](custom-components.md)收到的地址已经通过两道检查。被拦截的地址不存在或为空。下面的组件让外部链接先经过确认页，并把被拦截的链接显示为文字：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

const components = {
  a: ({ node, href, children, ...props }) => {
    if (!href) return <span>{children}</span>;
    const target = /^https?:\/\//i.test(href) ? `/leave?to=${encodeURIComponent(href)}` : href;
    return (
      <a {...props} href={target}>
        {children}
      </a>
    );
  },
} satisfies AIMarkdownCustomComponents;

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

**Vue**

```vue
<!-- LeaveLink.vue, registered as { a: LeaveLink } -->
<script setup lang="ts">
import { computed } from 'vue';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ href?: string }>();
const target = computed(() => {
  const href = props.href ?? '';
  return /^https?:\/\//i.test(href) ? `/leave?to=${encodeURIComponent(href)}` : href;
});
</script>

<template>
  <a v-if="target" v-bind="$attrs" :href="target"><slot /></a>
  <span v-else><slot /></span>
</template>
```

<!-- /framework-tabs -->

- 相对链接和 `#part` 等脚注地址保持不变。其他属性也要传递，脚注需要它们。
- 组件自己拼接的地址，或从[元数据](metadata-context.md)读取的地址不会经过检查，请先验证。
- `/leave` 页面也要检查 `to`。

<span id="split-rendering"></span>
<span id="cross-chunk-symmetry"></span>
<span id="跨-chunk-引用的过滤规则"></span>

## 分段渲染

使用[分段渲染](documents-and-references.md)时，由显示链接的分段应用自己的规则，与定义地址的分段使用什么规则无关。

<span id="urls-in-the-document-registry"></span>
<span id="trusting-defurl-from-usedocumentregistry-without-sanitizing"></span>
<span id="盲目信任并直接使用来自-usedocumentregistry-的-defurl"></span>

### 文档注册表中的 URL

`resolveLinkDef(label)` 返回链接定义或 `null`。找到定义后，用 `defaultUrlTransform(def.url, 'href', link)` 处理原始地址。完整示例见[链接来源列表](api/document-registry.md#link-source-list)。

<span id="debug-a-missing-url"></span>
<span id="find-where-a-url-was-lost"></span>
<span id="footguns"></span>
<span id="查找-url-在哪一步丢失"></span>
<span id="避坑指南"></span>

## 排查地址丢失

在浏览器中检查元素：

| 元素                                      | 原因                                             | 需要修改                              |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| `<a>` 没有 `href`，`<img>` 没有 `src`     | 被 schema 移除，或函数返回了 `null`              | 先改 `protocols`，再改 `urlTransform` |
| `<a href="">`，或 Vue 中的 `<img src="">` | `urlTransform` 返回空字符串，或源码是 `[text]()` | `urlTransform`                        |
| 只有文字，没有标签                        | 标签不在白名单中                                 | `tagNames`                            |
| 地址存在                                  | 两道检查都已通过                                 | 网络、CSP 或点击处理函数              |

`[Open item](myapp://items/42)` 只设置其中一项时：

| 设置                          | 渲染后的 HTML                              |
| ----------------------------- | ------------------------------------------ |
| 都没有，或只有 `urlTransform` | `<a>Open item</a>`                         |
| 只有 `sanitizeSchema`         | `<a href="">Open item</a>`                 |
| 两项都有                      | `<a href="myapp://items/42">Open item</a>` |

<span id="security-checklist"></span>
<span id="check-the-policy-before-release"></span>
<span id="上线前检查策略"></span>

## 安全检查清单

用以下内容测试自己的规则：

- `https:` 链接和图片
- 相对地址、`?time=10:30` 和 `#part`
- 自己的协议
- `javascript:alert(1)` 和空链接 `[text]()`
- 使用分段渲染时，由其他分段定义的链接

<span id="implementation"></span>
<span id="final-element-policy-for-cross-chunk-references"></span>
<span id="跨-chunk-引用的最终元素安全策略"></span>

## 实现原理

- 第一道检查是 [`rehype-sanitize`](https://github.com/rehypejs/rehype-sanitize)，在转换过程中执行。第二道在渲染元素时执行。
- KaTeX 和自定义组件的输出在第一道检查之后加入。公式的标记由 KaTeX 生成，不是从内容中复制的。
- 由其他分段定义的链接，会以完整元素的形式再经过两道检查。
- 内容中出现的库内部占位标签会被忽略。

源码：[`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts)、[`sanitizeSchema.ts`](../../../../packages/engine/src/components/sanitizeSchema.ts)、[`resolveCrossChunkReference.ts`](../../../../packages/engine/src/components/resolveCrossChunkReference.ts) 和 [`markdown/transform.ts`](../../../../packages/engine/src/components/markdown/transform.ts)。
