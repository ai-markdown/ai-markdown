# Links and HTML safety

Model output is untrusted text. It can contain links, images and raw HTML. The Markdown component removes scripts, event handlers and dangerous addresses without any setup. This page shows what is kept, and how to allow more or less.

<span id="what-the-default-policy-keeps"></span>

## What is kept by default

```md
[Docs](https://example.com/docs)

![Map](https://example.com/map.png)

[Open item](myapp://items/42)

<b onclick="alert(1)">Bold</b> <span style="color:red">styled</span><script>alert(1)</script>
```

| Source                                | HTML in the page                                    | Why                                          |
| ------------------------------------- | --------------------------------------------------- | -------------------------------------------- |
| `[Docs](https://example.com/docs)`    | `<a href="https://example.com/docs">Docs</a>`       | `https:` is allowed on links                 |
| `![Map](https://example.com/map.png)` | `<img src="https://example.com/map.png" alt="Map">` | `https:` is allowed on images                |
| `[Open item](myapp://items/42)`       | `<a>Open item</a>`                                  | `myapp:` is not a known protocol             |
| `<b onclick="alert(1)">Bold</b>`      | `<b>Bold</b>`                                       | The tag is allowed, the event handler is not |
| `<span style="color:red">`            | `<span>`                                            | Inline styles are removed                    |
| `<script>alert(1)</script>`           | Nothing                                             | Removed together with its content            |

<span id="default-allowlist"></span>

### Allowed addresses

| Where                     | Protocols                                        |
| ------------------------- | ------------------------------------------------ |
| Links (`href`)            | `http`, `https`, `mailto`, `irc`, `ircs`, `xmpp` |
| Images (`src`) and `cite` | `http`, `https`                                  |

Relative addresses such as `/docs`, `?page=2` and `#part` are allowed everywhere. `javascript:`, `data:` and `file:` are not. Protocols must be in lower case, so `HTTPS://example.com` loses its address.

Any `https:` site is allowed. An answer can therefore link to every website, and load images from it. To change that, [limit images to your own server](#limit-images-to-your-own-server).

<span id="the-two-gate-model"></span>

## Two checks

Each address passes two checks, in this order. To allow something new, change both:

| Order | Check            | What it looks at                                                              | If it says no                            |
| ----- | ---------------- | ----------------------------------------------------------------------------- | ---------------------------------------- |
| 1     | `sanitizeSchema` | Tags, attributes and the protocol                                             | The tag, attribute or address is removed |
| 2     | `urlTransform`   | The whole address, for each attribute. It can also return a different address | The address is removed or left empty     |

<span id="allowing-a-custom-scheme"></span>
<span id="allowing-only-one-gate"></span>
<span id="key-aware-policies"></span>
<span id="reference-stability--asymmetric-handling"></span>

## Allow links into your app

This example allows `myapp:` addresses on links, but not on images:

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

`[Open item](myapp://items/42)` now becomes `<a href="myapp://items/42">Open item</a>`. The example checks the protocol only. Check the rest of the address in the code that opens it.

Create both values once, outside render. A `urlTransform` written inline is a new function on every render, and [all finished blocks render again](rendering-and-performance.md#keep-options-stable). If the rules depend on a setting, create new values when that setting changes.

<span id="regex-escaping-for-scheme-names"></span>

### Several protocols

Compare names instead of writing a regular expression. In `/^web+share:/`, the `+` would mean "one or more b":

```ts
const SCHEMES = new Set(['myapp', 'web+share']);

const urlTransform: UrlTransform = (url, key, node) => {
  const scheme = url.slice(0, Math.max(0, url.indexOf(':')));
  return key === 'href' && SCHEMES.has(scheme) ? url : defaultUrlTransform(url, key, node);
};
```

Add the same names to `draft.protocols!.href!`.

## Limit images to your own server

An image is loaded as soon as it appears. An answer could use its address to report that it was read, or to send out text from the conversation. Allow only your own server:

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

Use the React example, and pass both values to `MantineAIMarkdown`.

<!-- /framework-tabs -->

Pass both as `sanitizeSchema` and `urlTransform`. Relative image addresses such as `/logo.png` are blocked too. Keep the slash at the end of the address, or `https://images.example.com.evil.test` would pass as well. A [Content Security Policy](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP) with `img-src` is a good second barrier.

<span id="sanitizeschema-gate-1-via-extendsanitizeschema"></span>
<span id="why-use-the-helper-instead-of-building-a-schema-from-scratch"></span>
<span id="why-isnt-the-default-schema-exported-as-a-value"></span>
<span id="why-use-the-helper-instead-of-importing-the-default-schema"></span>
<span id="reassigning-the-local-schema-parameter-inside-extendsanitizeschema"></span>
<span id="keep-the-policy-boundary-explicit"></span>

## Allow more HTML

`extendSanitizeSchema` gives you a copy of the default rules to change. This example lets `<span class="badge">New</span>` keep its class:

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.span = [['className', 'badge', 'badge-new']];
});
```

| To allow                | Change                                                                          |
| ----------------------- | ------------------------------------------------------------------------------- |
| A tag                   | `draft.tagNames`                                                                |
| An attribute on one tag | `draft.attributes.<tag>`: a name, or `[name, value, …]` for certain values only |
| A protocol              | `draft.protocols.href`, `.src` or `.cite`, and `urlTransform`                   |

- **Allow as little as possible.** A tag in `tagNames` is let through with everything it can do. Never add `script`, `iframe`, `style`, `object`, `form` or `base` for model output.
- **Change the draft.** Assigning a new object to the parameter, as in `draft = { … }`, has no effect. If you return an object, it replaces the rules completely and nothing is merged. A returned `protocols: { href: ['myapp'] }` would remove the limits on `src`.
- **Start from this function**, not from the default of `rehype-sanitize`. The library's rules also contain what `==marks==`, formulas, image placeholders and shared references need.

<span id="inspecting-the-default-schema"></span>
<span id="throwing-inside-the-extendsanitizeschema-modifier"></span>
<span id="assuming-every-schema-field-is-present"></span>

### See the default rules

```ts
extendSanitizeSchema((draft) => console.log(draft));
```

The types say that every field can be missing. In the draft you receive, the lists above are always there, so `!` is safe. An error thrown in the function is not caught.

<span id="urltransform-gate-2"></span>

## `urlTransform`

```ts
type UrlTransform = (url: string, key: string, node: Readonly<Element>) => string | null | undefined;
```

| Parameter | Meaning                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `url`     | The address after the first check                                            |
| `key`     | The attribute: `href`, `src` or `cite`                                       |
| `node`    | The element. Read its tag name and its other attributes, and don't change it |

| Return                | Result                                                                 |
| --------------------- | ---------------------------------------------------------------------- |
| An address            | It is used as it is                                                    |
| `null` or `undefined` | The attribute is left out                                              |
| An empty string       | An empty attribute, such as `href=""`. React leaves out an empty `src` |

<span id="composing-with-defaulturltransform"></span>
<span id="setting-urltransformnull"></span>

### Keep the default rules

Call `defaultUrlTransform` for everything you don't handle yourself. It is the library's own check, and your function replaces it. Passing `null` as `urlTransform` restores the default; the check cannot be turned off.

<span id="find-where-a-url-was-lost"></span>
<span id="footguns"></span>

## Find out where an address was lost

Look at the element in the browser's inspector:

| What you see                                   | Reason                                                             | What to change                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| `<a>` without `href`, or `<img>` without `src` | The first check removed it, or your function returned `null`       | `protocols`, then `urlTransform`                                |
| `<a href="">`                                  | `urlTransform` returned an empty string. `[text]()` looks the same | `urlTransform`                                                  |
| `<img src="">` in Vue                          | `urlTransform` returned an empty string                            | `urlTransform`                                                  |
| Text without its tag                           | The tag is not allowed                                             | `tagNames`                                                      |
| The address is there                           | Both checks passed                                                 | The network, your Content Security Policy or your click handler |

With only one of the two set, `[Open item](myapp://items/42)` stays without an address:

| Configuration                   | HTML in the page                           |
| ------------------------------- | ------------------------------------------ |
| Neither, or only `urlTransform` | `<a>Open item</a>`                         |
| Only `sanitizeSchema`           | `<a href="">Open item</a>`                 |
| Both                            | `<a href="myapp://items/42">Open item</a>` |

<span id="what-custom-components-must-check"></span>

## Check addresses in your own components

A [custom component](custom-components.md) receives an address that has passed both checks. A blocked link has no address, or an empty one. This example sends readers through a confirmation page, and shows blocked links as text:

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

Nothing checks the new address `/leave?to=…`, because your component created it. The same is true for addresses from [message data](metadata-context.md) or an API, and for HTML you insert yourself. Check them before you use them. The page behind `/leave` must check `to` as well, because anyone can open it directly.

<span id="cross-chunk-symmetry"></span>

## Answers in several sections

[Sections of one answer](documents-and-references.md) can use each other's link definitions. The section that shows a link applies its own `sanitizeSchema` and `urlTransform`. Permissive rules in one section don't affect the others.

<span id="trusting-defurl-from-usedocumentregistry-without-sanitizing"></span>

### Addresses from the document registry

`resolveLinkDef(label)` in the [document registry](api/document-registry.md) returns the address as it was written, which can be `javascript:alert(1)`. Pass it through `defaultUrlTransform` or your own function before you use it as a link.

<span id="check-the-policy-before-release"></span>

## Before you release

Check these with your own rules: an `https:` link and image, a relative address, `?time=10:30`, `#part`, your own protocol, `javascript:`, and an empty address `[text]()`. If you split answers into sections, repeat the check with a link defined in another section.

<span id="final-element-policy-for-cross-chunk-references"></span>

## How it works inside

The first check is [`rehype-sanitize`](https://github.com/rehypejs/rehype-sanitize), which runs while the Markdown is converted. The second runs when the elements are rendered. KaTeX and custom components add their output after the first check. Everything that the formula step inserts is created by KaTeX, not copied from the answer.

For a link from another section, the finished `a` or `img` element passes through the same two checks, including the rules for tags, attributes and parent elements. The library marks its own placeholder tags for these links. The same tags written in an answer are ignored.

Source: [`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts), [`sanitizeSchema.ts`](../../../../packages/engine/src/components/sanitizeSchema.ts), [`resolveCrossChunkReference.ts`](../../../../packages/engine/src/components/resolveCrossChunkReference.ts) and [`markdown/transform.ts`](../../../../packages/engine/src/components/markdown/transform.ts).
