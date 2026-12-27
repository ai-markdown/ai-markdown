# Links and HTML safety

`AIMarkdown` sanitizes links, images and raw HTML in the content. Sanitization is always on and needs no setup.

- **No scripts** - `<script>`, event handlers and inline styles are removed.
- **Protocol allowlist** - links and images accept known protocols only.
- **Two checks** - `sanitizeSchema` covers tags, attributes and protocols, `urlTransform` covers each address.
- **Any `https:` host** - messages can link to every website and load images from it. [Restrict image hosts](#restrict-image-hosts) if that is a risk.

<span id="what-the-default-policy-keeps"></span>

## Default rules

| Source                                | Rendered HTML                                       |
| ------------------------------------- | --------------------------------------------------- |
| `[Docs](https://example.com/docs)`    | `<a href="https://example.com/docs">Docs</a>`       |
| `![Map](https://example.com/map.png)` | `<img src="https://example.com/map.png" alt="Map">` |
| `[Open item](myapp://items/42)`       | `<a>Open item</a>`                                  |
| `<b onclick="alert(1)">Bold</b>`      | `<b>Bold</b>`                                       |
| `<span style="color:red">`            | `<span>`                                            |
| `<script>alert(1)</script>`           | Nothing                                             |

<span id="default-allowlist"></span>

### Allowed protocols

| Attribute        | Protocols                                        |
| ---------------- | ------------------------------------------------ |
| `href`           | `http`, `https`, `mailto`, `irc`, `ircs`, `xmpp` |
| `src` and `cite` | `http`, `https`                                  |

- Relative addresses such as `/docs`, `?page=2` and `#part` are always allowed.
- `javascript:`, `data:` and `file:` are removed.
- Protocols must be in lower case. `HTTPS://example.com` loses its address.

<span id="the-two-gate-model"></span>

## How URLs are checked

| Order | Check            | Covers                               | On rejection                             |
| ----- | ---------------- | ------------------------------------ | ---------------------------------------- |
| 1     | `sanitizeSchema` | Tags, attributes and protocols       | Removes the tag, attribute or address    |
| 2     | `urlTransform`   | The full address, for each attribute | Removes, empties or rewrites the address |

A new protocol has to pass both.

<span id="allowing-a-custom-scheme"></span>
<span id="allowing-only-one-gate"></span>
<span id="key-aware-policies"></span>
<span id="reference-stability--asymmetric-handling"></span>

## Custom protocols

Allow `myapp:` on links, but not on images:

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

`[Open item](myapp://items/42)` renders as `<a href="myapp://items/42">Open item</a>`.

- Only the protocol is checked. Validate the rest of the address in the code that opens it.
- Create both values outside render. An inline `urlTransform` [renders every finished block again](rendering-and-performance.md#keep-options-stable).

<span id="regex-escaping-for-scheme-names"></span>

### Allow several protocols

Compare names instead of using a regular expression, where the `+` in `web+share` has a special meaning:

```ts
const SCHEMES = new Set(['myapp', 'web+share']);

const urlTransform: UrlTransform = (url, key, node) => {
  const scheme = url.slice(0, Math.max(0, url.indexOf(':')));
  return key === 'href' && SCHEMES.has(scheme) ? url : defaultUrlTransform(url, key, node);
};
```

Add the same names to `draft.protocols!.href!`.

## Restrict image hosts

An image loads as soon as it appears, so its address can carry data out of the conversation. Allow only your own server:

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

Pass both values as `sanitizeSchema` and `urlTransform`.

- Relative image addresses such as `/logo.png` are blocked too.
- With `MarkdownImage`, a blocked image stays in the loading state. Show the [alternative text](images.md#blocked-images) instead.
- Keep the slash at the end of the address. Without it, `https://images.example.com.evil.test` passes.
- To allow one directory, compare the resolved address. With `startsWith`, `https://images.example.com/public/../private.png` passes. `URL.canParse(url) && new URL(url).href.startsWith(IMAGES)` resolves `..` first.
- Add a [Content Security Policy](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP) with `img-src` as a second barrier.

### Custom protocol and image limit together

A component accepts one `sanitizeSchema` and one `urlTransform`. Put all rules into them:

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

<span id="sanitizeschema-gate-1-via-extendsanitizeschema"></span>
<span id="why-use-the-helper-instead-of-building-a-schema-from-scratch"></span>
<span id="why-isnt-the-default-schema-exported-as-a-value"></span>
<span id="why-use-the-helper-instead-of-importing-the-default-schema"></span>
<span id="reassigning-the-local-schema-parameter-inside-extendsanitizeschema"></span>
<span id="keep-the-policy-boundary-explicit"></span>

## Extend the HTML allowlist

`extendSanitizeSchema` passes a copy of the default rules to your function. Allow certain class names on one tag:

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.attributes!.span = [['className', 'badge', 'badge-new']];
});
```

Allow another tag:

```ts
const schema = extendSanitizeSchema((draft) => {
  draft.tagNames!.push('video');
  draft.attributes!.video = ['src', 'controls'];
});
```

| To allow     | Change                                                                  |
| ------------ | ----------------------------------------------------------------------- |
| A tag        | `draft.tagNames`                                                        |
| An attribute | `draft.attributes.<tag>`: a name, or `[name, value, …]` to limit values |
| A protocol   | `draft.protocols.href`, `.src` or `.cite`, and `urlTransform`           |

- Never add `script`, `iframe`, `style`, `object`, `form` or `base` for model output.
- Change the draft in place. `draft = { … }` has no effect, and a returned object replaces all rules without merging.
- Do not start from the default schema of `rehype-sanitize`. It lacks the entries for `==marks==`, formulas, image placeholders and shared references.

<span id="inspecting-the-default-schema"></span>
<span id="throwing-inside-the-extendsanitizeschema-modifier"></span>
<span id="assuming-every-schema-field-is-present"></span>

### Default sanitize schema

Print the default rules:

```ts
extendSanitizeSchema((draft) => console.log(draft));
```

`tagNames`, `attributes` and `protocols` are always present in the draft, so `!` is safe. An error thrown in the function is not caught.

<span id="urltransform-gate-2"></span>

## `urlTransform`

Import the `UrlTransform` type from `@ai-markdown/react` or `@ai-markdown/vue`, as in [Custom protocols](#custom-protocols). The callback returns `string | null | undefined`.

| Parameter | Type                | Description                                                                |
| --------- | ------------------- | -------------------------------------------------------------------------- |
| `url`     | `string`            | The address after the first check                                          |
| `key`     | `string`            | The attribute name, such as `href`, `src` or `cite`                        |
| `node`    | `Readonly<Element>` | `Element` comes from `hast`. Read only its tag name and non-URL attributes |

| Return value          | Result                                                         |
| --------------------- | -------------------------------------------------------------- |
| An address            | Used as it is                                                  |
| `null` or `undefined` | The attribute is left out                                      |
| An empty string       | An empty attribute, `href=""`. React leaves out an empty `src` |

<span id="composing-with-defaulturltransform"></span>
<span id="setting-urltransformnull"></span>

### Reuse the default transform

Your function replaces the default one. Call `defaultUrlTransform(url, key, node)` for every address you do not handle. `urlTransform={null}` restores the default. The check cannot be turned off.

<span id="what-custom-components-must-check"></span>

## URLs in custom components

A [custom component](custom-components.md) receives addresses that passed both checks. A blocked address is missing or empty. This component sends external links through a confirmation page and shows blocked ones as text:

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

- Relative links and footnotes such as `#part` keep their address. Pass on all other attributes, because footnotes need them.
- Addresses your component creates, or reads from [metadata](metadata-context.md), are not checked. Validate them first.
- The page behind `/leave` has to check `to` as well.

<span id="cross-chunk-symmetry"></span>

## Split rendering

With [split rendering](documents-and-references.md), the section that shows a link applies its own rules. The rules of the section that defines the address do not matter.

<span id="trusting-defurl-from-usedocumentregistry-without-sanitizing"></span>

### URLs in the document registry

`resolveLinkDef(label)` returns a link definition or `null`. If a definition exists, apply `defaultUrlTransform(def.url, 'href', link)` to its raw address. See [Link source list](api/document-registry.md#link-source-list).

<span id="find-where-a-url-was-lost"></span>
<span id="footguns"></span>

## Debug a missing URL

Inspect the element in the browser:

| Element                                     | Cause                                                                | Change                           |
| ------------------------------------------- | -------------------------------------------------------------------- | -------------------------------- |
| `<a>` without `href`, `<img>` without `src` | The schema removed it, or the function returned `null`               | `protocols`, then `urlTransform` |
| `<a href="">`, or `<img src="">` in Vue     | `urlTransform` returned an empty string, or the source is `[text]()` | `urlTransform`                   |
| Text without its tag                        | The tag is not allowed                                               | `tagNames`                       |
| The address is present                      | Both checks passed                                                   | Network, CSP or click handler    |

`[Open item](myapp://items/42)` with only one of the two set:

| Set                             | Rendered HTML                              |
| ------------------------------- | ------------------------------------------ |
| Neither, or only `urlTransform` | `<a>Open item</a>`                         |
| Only `sanitizeSchema`           | `<a href="">Open item</a>`                 |
| Both                            | `<a href="myapp://items/42">Open item</a>` |

<span id="check-the-policy-before-release"></span>

## Security checklist

Test your rules with:

- an `https:` link and image
- a relative address, `?time=10:30` and `#part`
- your own protocol
- `javascript:alert(1)` and the empty link `[text]()`
- a link defined in another section, with split rendering

<span id="final-element-policy-for-cross-chunk-references"></span>

## Implementation

- The first check is [`rehype-sanitize`](https://github.com/rehypejs/rehype-sanitize) and runs during conversion. The second runs when elements are rendered.
- KaTeX and custom components add their output after the first check. Formula markup is created by KaTeX, not copied from the content.
- A link defined in another section passes through both checks again as a finished element.
- Placeholder tags of the library are ignored when they appear in the content.

Source: [`pluginChain.ts`](../../../../packages/engine/src/components/pluginChain.ts), [`sanitizeSchema.ts`](../../../../packages/engine/src/components/sanitizeSchema.ts), [`resolveCrossChunkReference.ts`](../../../../packages/engine/src/components/resolveCrossChunkReference.ts) and [`markdown/transform.ts`](../../../../packages/engine/src/components/markdown/transform.ts).
