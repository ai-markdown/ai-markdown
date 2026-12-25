# Configuration

Every option is a prop of the Markdown component. This page shows which one to use, how to share a setup between several answers, and what is already on. If nothing is on the page yet, start with the [quick start](quick-start.md).

<span id="choose-what-to-change"></span>

## Option overview

| Goal                                         | Option                                                                       | Guide                                                               |
| -------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Show text while it arrives                   | `content` with the complete text so far, and `streaming`                     | [Input, stop and completion](streaming-input.md)                    |
| Make text appear evenly                      | The smooth component or hook                                                 | [Smooth output](smooth-streaming.md)                                |
| Replace a link, code block or other element  | `customComponents`, or a named slot in Vue                                   | [Custom components](custom-components.md)                           |
| Give those components data about the message | `metadata`                                                                   | [Message data](metadata-context.md)                                 |
| Change fonts, sizes, spacing or colors       | `fontSize`, `colorScheme`, `variant` and CSS variables, or the Mantine theme | [Themes and styles](custom-typography.md)                           |
| Turn formulas off                            | `math`                                                                       | [Formulas](markdown-features.md#math-and-incomplete-input)          |
| Choose optional syntax, such as `==marks==`  | `enginePlugins`                                                              | [Markdown and math](markdown-features.md#selectable-engine-plugins) |
| Change the text before it is parsed          | `contentPreprocessors`                                                       | [Text before parsing](content-preprocessors.md)                     |
| Decide which links and HTML to allow         | `sanitizeSchema` and `urlTransform`                                          | [Links and HTML safety](url-sanitization.md)                        |
| Share footnotes and links between sections   | `documentId`, inside `AIMarkdownDocuments`                                   | [Split answers](documents-and-references.md)                        |

<span id="compare-three-requests-on-one-answer"></span>

## Choose the right option

Requests that sound alike can need different options. Take this source:

```markdown
Read ==this== in [the guide](/guide).
```

| Request                      | What to set                         | What changes                                                            |
| ---------------------------- | ----------------------------------- | ----------------------------------------------------------------------- |
| Add an arrow after each link | A component for `a`                 | `the guide` becomes `the guide →`. The address and the marked text stay |
| Show `==` as typed           | `enginePlugins` without `highlight` | `<mark>this</mark>` becomes the text `==this==`. The link stays         |
| Make the text larger         | `fontSize`                          | The size of the whole answer. The elements stay the same                |

If the text or its structure is wrong, look at syntax and preprocessing. If the element is right but should do something else, replace it. If only the look is wrong, change the style.

<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>

## Shared configuration

For one answer, pass the options directly. To use the same setup in several places, define it once in a module. This example makes all three changes:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { definePipeline, defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  a: ({ node, children, ...props }) => <a {...props}>{children} →</a>,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
};

export function Answer({ text }: { text: string }) {
  return <AIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

**Vue**

```ts
// answer-config.ts
import { defineComponent, h } from 'vue';
import { definePipeline, defineTheme } from '@ai-markdown/vue';
import { defaultEnginePlugins, highlight } from '@ai-markdown/vue/plugins';

const AnswerLink = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h('a', attrs, [slots.default?.(), ' →']);
  },
});

export const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents: { a: AnswerLink },
  }),
};
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { ANSWER_CONFIG } from './answer-config';

defineProps<{ text: string }>();
</script>

<template>
  <AIMarkdown v-bind="ANSWER_CONFIG" :content="text" />
</template>
```

**React + Mantine**

```tsx
import { definePipeline, defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/react';
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  a: ({ node, children, ...props }) => <a {...props}>{children} →</a>,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  // Options that only the Mantine component has.
  ...defineMantineBehaviors({ codeBlock: { defaultExpanded: false } }),
};

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

<!-- /framework-tabs -->

`defineTheme`, `definePipeline` and `defineBehaviors` let TypeScript report options that do not exist, and freeze the object. They change nothing for other answers and add no defaults.

An option written after the shared object wins. It replaces the whole value: a second `customComponents` drops the shared link, unless you spread the shared map into the new one.

Define the setup outside render, as here. [Performance](rendering-and-performance.md#keep-options-stable) explains why.

<span id="know-what-is-enabled"></span>
<span id="check-the-scope-before-overriding"></span>

## Defaults

| Part                                                                                        | Default                                                      | How to change it                                                                |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Tables, task lists, footnotes, emoji, line breaks and Chinese, Japanese and Korean emphasis | On                                                           | Always on                                                                       |
| Raw HTML                                                                                    | Allowed after cleaning                                       | `sanitizeSchema`                                                                |
| Formulas                                                                                    | On. You import the KaTeX stylesheet yourself                 | `math={false}` in React, `:math="false"` in Vue                                 |
| The five [optional plugins](markdown-features.md#selectable-engine-plugins)                 | All on                                                       | `enginePlugins` with the ones you want. An empty list turns off only these five |
| Reuse of finished text                                                                      | On                                                           | [Leave it on](rendering-and-performance.md#append-only)                         |
| `streaming`                                                                                 | `false`                                                      | True while text is still arriving                                               |
| Cursor                                                                                      | Off                                                          | [`streamingCursor`](streaming-cursor.md)                                        |
| Code colors, diagrams, table and image buttons                                              | Off in React and Vue, code colors and diagrams on in Mantine | [Optional components](optional-components.md)                                   |
| Color scheme                                                                                | `light` in React and Vue, the provider's scheme in Mantine   | `colorScheme`                                                                   |

`highlight` in the plugin list means `==marked text==`, not code colors. `enginePlugins` accepts only the plugins that ship with the library, not other remark or rehype plugins.

<span id="look-up-exact-options"></span>

## Full reference

Types, defaults and precedence are in the references for [React](api/react-props.md), [Vue](../reference/vue.md#component-props) and [Mantine](../reference/react-mantine.md#configuration). If a result surprises you, see [Troubleshooting](troubleshooting.md).
