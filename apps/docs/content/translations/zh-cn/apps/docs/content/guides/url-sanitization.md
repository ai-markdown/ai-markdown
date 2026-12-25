# 链接与 HTML 安全

模型输出的内容不可信，里面可能有链接、图片和原始 HTML。Markdown 组件不需要任何设置，就会去掉脚本、事件处理属性和危险的地址。本页说明默认保留什么，以及怎样放宽或收紧。

<span id="what-is-kept-by-default"></span>
<span id="what-the-default-policy-keeps"></span>
<span id="默认策略会保留什么"></span>

## 默认保留什么

```md
[Docs](https://example.com/docs)

![Map](https://example.com/map.png)

[Open item](myapp://items/42)

<b onclick="alert(1)">Bold</b> <span style="color:red">styled</span><script>alert(1)</script>
```

| 原文                                  | 页面中的 HTML                                       | 原因                             |
| ------------------------------------- | --------------------------------------------------- | -------------------------------- |
| `[Docs](https://example.com/docs)`    | `<a href="https://example.com/docs">Docs</a>`       | 链接允许 `https:`                |
| `![Map](https://example.com/map.png)` | `<img src="https://example.com/map.png" alt="Map">` | 图片允许 `https:`                |
| `[Open item](myapp://items/42)`       | `<a>Open item</a>`                                  | `myapp:` 不在允许的协议中        |
| `<b onclick="alert(1)">Bold</b>`      | `<b>Bold</b>`                                       | 允许这个标签，不允许事件处理属性 |
| `<span style="color:red">`            | `<span>`                                            | 内联样式会被去掉                 |
| `<script>alert(1)</script>`           | 无                                                  | 连同内容一起去掉                 |

<span id="allowed-addresses"></span>
<span id="default-allowlist"></span>
<span id="默认允许的协议"></span>

### 允许的地址

| 位置                   | 协议                                             |
| ---------------------- | ------------------------------------------------ |
| 链接（`href`）         | `http`、`https`、`mailto`、`irc`、`ircs`、`xmpp` |
| 图片（`src`）和 `cite` | `http`、`https`                                  |

`/docs`、`?page=2`、`#part` 这样的相对地址在哪里都允许。`javascript:`、`data:` 和 `file:` 不允许。协议名必须小写，`HTTPS://example.com` 会失去地址。

所有 `https:` 网站都是允许的，所以回答可以链接到任何网站，也可以从那里加载图片。要改变这一点，请[只允许自己服务器上的图片](#limit-images-to-your-own-server)。

<span id="two-checks"></span>
<span id="the-two-gate-model"></span>
<span id="两道关卡模型"></span>

## 两道检查

每个地址依次经过两道检查。要放行新的内容，两处都要改：

| 顺序 | 检查             | 看什么                                       | 不通过时               |
| ---- | ---------------- | -------------------------------------------- | ---------------------- |
| 1    | `sanitizeSchema` | 标签、属性和协议                             | 去掉标签、属性或地址   |
| 2    | `urlTransform`   | 每个属性中的完整地址。它也可以返回另一个地址 | 去掉地址，或留下空地址 |

<span id="allow-links-into-your-app"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="allowing-only-one-gate"></span>
<span id="key-aware-policies"></span>
<span id="reference-stability--asymmetric-handling"></span>
<span id="放行自定义协议"></span>
<span id="区分属性名的安全策略"></span>
<span id="引用稳定性非对称处理机制"></span>
<span id="仅配置了一道关卡"></span>

## 允许打开应用的链接

下面的例子允许链接使用 `myapp:` 地址，图片仍然不允许：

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

`[Open item](myapp://items/42)` 现在会变成 `<a href="myapp://items/42">Open item</a>`。这个例子只检查协议，地址的其余部分请在打开它的代码里检查。

这两个值都要在渲染之外创建一次。内联写的 `urlTransform` 每次渲染都是新函数，会让[所有已完成的块重新渲染](rendering-and-performance.md#keep-options-stable)。如果规则取决于某项设置，请在设置变化时重新创建。

<span id="several-protocols"></span>
<span id="regex-escaping-for-scheme-names"></span>
<span id="协议名称中的正则表达式字符转义"></span>

### 多个协议

请直接比较名称，不要写正则表达式。在 `/^web+share:/` 中，`+` 的意思是“一个或多个 b”：

```ts
const SCHEMES = new Set(['myapp', 'web+share']);

const urlTransform: UrlTransform = (url, key, node) => {
  const scheme = url.slice(0, Math.max(0, url.indexOf(':')));
  return key === 'href' && SCHEMES.has(scheme) ? url : defaultUrlTransform(url, key, node);
};
```

同样的名称也要加入 `draft.protocols!.href!`。

<span id="limit-images-to-your-own-server"></span>

## 只允许自己服务器上的图片

图片一出现就会加载。回答可以借图片地址得知自己被阅读，或者把对话中的文字发送出去。下面只允许自己的服务器：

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

把两个值分别作为 `sanitizeSchema` 和 `urlTransform` 传入。`/logo.png` 这样的相对图片地址也会被拦下。地址末尾的斜杠要保留，否则 `https://images.example.com.evil.test` 也能通过。再加上带 `img-src` 的[内容安全策略（CSP）](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP)，就多了一层保障。

<span id="allow-more-html"></span>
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

## 允许更多 HTML

`extendSanitizeSchema` 会给你一份默认规则的副本，供你修改。下面的例子让 `<span class="badge">New</span>` 保留 class：

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.span = [['className', 'badge', 'badge-new']];
});
```

| 要放行         | 修改                                                                     |
| -------------- | ------------------------------------------------------------------------ |
| 标签           | `draft.tagNames`                                                         |
| 某个标签的属性 | `draft.attributes.<标签>`：写属性名，或用 `[属性名, 值, …]` 只允许某些值 |
| 协议           | `draft.protocols.href`、`.src` 或 `.cite`，以及 `urlTransform`           |

- **放行得越少越好。** 加入 `tagNames` 的标签会带着它的全部能力通过。对模型输出，不要加入 `script`、`iframe`、`style`、`object`、`form` 或 `base`。
- **要修改 `draft` 本身。** 给参数重新赋值（`draft = { … }`）不起作用。如果返回一个对象，它会完全取代原有规则，不会合并。例如返回的 `protocols: { href: ['myapp'] }` 会让 `src` 失去限制。
- **从这个函数开始改**，不要用 `rehype-sanitize` 的默认规则。`==标记==`、公式、图片占位和共享引用所需的内容，只有库的规则里才有。

<span id="see-the-default-rules"></span>
<span id="inspecting-the-default-schema"></span>
<span id="throwing-inside-the-extendsanitizeschema-modifier"></span>
<span id="assuming-every-schema-field-is-present"></span>
<span id="检查官方默认-schema-的内部结构"></span>
<span id="在-extendsanitizeschema-回调函数中抛出未捕获异常"></span>
<span id="假定-schema-的每个字段都存在"></span>

### 查看默认规则

```ts
extendSanitizeSchema((draft) => console.log(draft));
```

从类型上看，每个字段都可能不存在。但在你收到的 `draft` 中，上面这些列表始终都有，所以可以放心使用 `!`。函数中抛出的错误不会被捕获。

<span id="urltransform-gate-2"></span>
<span id="urltransform第二道关卡"></span>

## `urlTransform`

```ts
type UrlTransform = (url: string, key: string, node: Readonly<Element>) => string | null | undefined;
```

| 参数   | 含义                                             |
| ------ | ------------------------------------------------ |
| `url`  | 经过第一道检查的地址                             |
| `key`  | 属性名：`href`、`src` 或 `cite`                  |
| `node` | 所在的元素。可以读取标签名和其他属性，不要修改它 |

| 返回值                | 结果                                                 |
| --------------------- | ---------------------------------------------------- |
| 地址                  | 原样使用                                             |
| `null` 或 `undefined` | 不输出这个属性                                       |
| 空字符串              | 输出空属性，例如 `href=""`。React 不会输出空的 `src` |

<span id="keep-the-default-rules"></span>
<span id="composing-with-defaulturltransform"></span>
<span id="setting-urltransformnull"></span>
<span id="与-defaulturltransform-组合使用"></span>
<span id="设置-urltransformnull"></span>

### 保留默认规则

自己不处理的地址，都交给 `defaultUrlTransform`。它是库自带的检查，会被你的函数取代。把 `urlTransform` 设为 `null` 会恢复默认检查，这道检查无法关闭。

<span id="find-out-where-an-address-was-lost"></span>
<span id="find-where-a-url-was-lost"></span>
<span id="footguns"></span>
<span id="查找-url-在哪一步丢失"></span>
<span id="避坑指南"></span>

## 查找地址在哪一步丢失

在浏览器的检查器中查看这个元素：

| 看到的结果                               | 原因                                                     | 修改哪里                              |
| ---------------------------------------- | -------------------------------------------------------- | ------------------------------------- |
| `<a>` 没有 `href`，或 `<img>` 没有 `src` | 被第一道检查去掉，或你的函数返回了 `null`                | 先看 `protocols`，再看 `urlTransform` |
| `<a href="">`                            | `urlTransform` 返回了空字符串。`[text]()` 的结果也是这样 | `urlTransform`                        |
| Vue 中的 `<img src="">`                  | `urlTransform` 返回了空字符串                            | `urlTransform`                        |
| 文字还在，标签没有了                     | 不允许这个标签                                           | `tagNames`                            |
| 地址还在                                 | 两道检查都通过了                                         | 网络、内容安全策略或点击处理函数      |

如果只设置其中一处，`[Open item](myapp://items/42)` 仍然没有地址：

| 配置                                | 页面中的 HTML                              |
| ----------------------------------- | ------------------------------------------ |
| 都没有设置，或只设置 `urlTransform` | `<a>Open item</a>`                         |
| 只设置 `sanitizeSchema`             | `<a href="">Open item</a>`                 |
| 两处都设置                          | `<a href="myapp://items/42">Open item</a>` |

<span id="check-addresses-in-your-own-components"></span>
<span id="what-custom-components-must-check"></span>
<span id="自定义组件需要检查什么"></span>

## 检查自定义组件中的地址

[自定义组件](custom-components.md)收到的地址已经通过两道检查。被拦下的链接没有地址，或者地址为空。下面的例子让读者先经过一个确认页面，被拦下的链接则显示为文字：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  a: ({ href, children }) =>
    href ? <a href={`/leave?to=${encodeURIComponent(href)}`}>{children}</a> : <>{children}</>,
};

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

**Vue**

```vue
<!-- LeaveLink.vue, registered as { a: LeaveLink } -->
<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ href?: string }>();
</script>

<template>
  <a v-if="href" :href="`/leave?to=${encodeURIComponent(href)}`"><slot /></a>
  <slot v-else />
</template>
```

<!-- /framework-tabs -->

新地址 `/leave?to=…` 是你的组件生成的，没有经过任何检查。来自[消息数据](metadata-context.md)或接口的地址，以及你自己插入的 HTML，也是这样。请先检查再使用。`/leave` 页面也要检查 `to`，因为任何人都可以直接打开它。

<span id="answers-in-several-sections"></span>
<span id="cross-chunk-symmetry"></span>
<span id="跨-chunk-引用的过滤规则"></span>

## 分成多段的回答

[同一条回答的各个分段](documents-and-references.md)可以使用彼此的链接定义。由显示链接的分段应用自己的 `sanitizeSchema` 和 `urlTransform`。某一段规则宽松，不会影响其他分段。

<span id="addresses-from-the-document-registry"></span>
<span id="trusting-defurl-from-usedocumentregistry-without-sanitizing"></span>
<span id="盲目信任并直接使用来自-usedocumentregistry-的-defurl"></span>

### 从文档注册表读取的地址

[文档注册表](api/document-registry.md)的 `resolveLinkDef(label)` 返回原文中的地址，可能是 `javascript:alert(1)`。用作链接之前，请先交给 `defaultUrlTransform` 或你自己的函数处理。

<span id="before-you-release"></span>
<span id="check-the-policy-before-release"></span>
<span id="上线前检查策略"></span>

## 上线前检查

请用自己的规则检查这些情况：`https:` 链接和图片、相对地址、`?time=10:30`、`#part`、自己的协议、`javascript:`，以及空地址 `[text]()`。如果回答分成多段，再用另一段中定义的链接检查一遍。

<span id="how-it-works-inside"></span>
<span id="final-element-policy-for-cross-chunk-references"></span>
<span id="跨-chunk-引用的最终元素安全策略"></span>

## 内部怎样工作

第一道检查是 [`rehype-sanitize`](https://github.com/rehypejs/rehype-sanitize)，在转换 Markdown 时执行。第二道在渲染元素时执行。KaTeX 和自定义组件的输出在第一道检查之后加入。公式这一步插入的内容都由 KaTeX 生成，不是从回答中原样复制的。

来自其他分段的链接，会以最终的 `a` 或 `img` 元素经过同样的两道检查，包括对标签、属性和父元素的规则。库会为这类链接使用自己的占位标签，并做上标记。回答中手写的同名标签会被忽略。

源码：[`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts)、[`sanitizeSchema.ts`](../../../../packages/engine/src/components/sanitizeSchema.ts)、[`resolveCrossChunkReference.ts`](../../../../packages/engine/src/components/resolveCrossChunkReference.ts) 和 [`markdown/transform.ts`](../../../../packages/engine/src/components/markdown/transform.ts)。
