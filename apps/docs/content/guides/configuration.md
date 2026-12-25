# Configuration

All options are props of the Markdown component. Only `content` is required.

- **Same names in every framework** - Vue templates use kebab case, such as `font-size`.
- **Mantine** accepts all of them and adds `codeBlock`.
- **`undefined` and `null`** both use the default.

## Usage

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';

export function Answer({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} fontSize={16} colorScheme="dark" />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="!done" :font-size="16" color-scheme="dark" />
</template>
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function Answer({ content, done }: { content: string; done: boolean }) {
  return <MantineAIMarkdown content={content} streaming={!done} fontSize={16} codeBlock={{ defaultExpanded: false }} />;
}
```

<!-- /framework-tabs -->

<span id="look-up-exact-options"></span>
<span id="know-what-is-enabled"></span>
<span id="choose-what-to-change"></span>
<span id="compare-three-requests-on-one-answer"></span>
<span id="check-the-scope-before-overriding"></span>
<span id="content-and-streaming"></span>
<span id="parsing"></span>
<span id="components-and-data"></span>
<span id="styling"></span>
<span id="safety"></span>
<span id="split-rendering"></span>
<span id="performance"></span>

## Option overview

| Option                                                            | Default            | Description                                                                                            |
| ----------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------ |
| [`content`](streaming-input.md)                                   | Required           | All text received so far                                                                               |
| [`streaming`](streaming-input.md)                                 | `false`            | Whether content is still arriving. Set it to `false` on completion, errors and stop                    |
| [`streamingCursor`](streaming-cursor.md)                          | None               | Component shown at the end while streaming                                                             |
| [`math`](markdown-features.md#math)                               | `true`             | Formulas. Showing them needs the KaTeX stylesheet                                                      |
| [`enginePlugins`](markdown-features.md#selectable-engine-plugins) | All five           | Optional syntax and typography plugins. Your list replaces the default list                            |
| [`contentPreprocessors`](content-preprocessors.md)                | None               | Functions that change the text before parsing                                                          |
| [`customComponents`](custom-components.md)                        | None               | Components that replace elements                                                                       |
| [`metadata`](metadata-context.md)                                 | None               | Data for custom components                                                                             |
| [`fontSize`](custom-typography.md)                                | `0.9375rem`        | Base size. Headings and spacing scale with it                                                          |
| [`variant`](custom-typography.md#style-variants)                  | `default`          | Name of a style variant                                                                                |
| [`colorScheme`](custom-typography.md#dark-mode)                   | `light`            | `light`, `dark` or your own name. React and Vue do not follow the system, Mantine follows its provider |
| [`Typography`](custom-typography.md#custom-typography-component)  | Built-in component | Typography component around the content                                                                |
| [`ExtraStyles`](custom-typography.md#extra-styles-component)      | None               | Extra element inside `Typography`                                                                      |
| [`sanitizeSchema`](url-sanitization.md#extend-the-html-allowlist) | Built-in schema    | Allowed HTML and protocols                                                                             |
| [`urlTransform`](url-sanitization.md#urltransform)                | Built-in function  | Checks or rewrites each URL                                                                            |
| [`documentId`](documents-and-references.md)                       | Generated          | Same ID for the sections of one document                                                               |
| [`documentIndex`](documents-and-references.md)                    | Page order         | Position of a section                                                                                  |
| [`preserveOrphanReferences`](documents-and-references.md)         | `true`             | Keep footnotes that nothing refers to yet                                                              |
| [`accessibilityLabels`](interface-text.md#accessible-names)       | English            | Screen reader names                                                                                    |
| [`blockMemo`](rendering-and-performance.md)                       | `true`             | Reuse finished blocks. Turning it off also turns off incremental parsing and shared references         |
| [`incrementalParse`](rendering-and-performance.md)                | `true`             | Parse only the new end                                                                                 |

- Complete types are in the references for [React](api/react-props.md), [Vue](../reference/vue.md#component-props) and [Mantine](../reference/react-mantine.md#configuration).
- Code highlighting, diagrams and buttons for tables and images are [optional components](optional-components.md) in React and Vue. Mantine includes highlighting and diagrams, and `codeBlock` [configures them](code-blocks.md?framework=mantine#options).

<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>

## Shared configuration

Define options once and spread them into every component. This example sets the font size, turns off formulas, shows `==` as typed and loads images lazily:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, {
  defineBehaviors,
  definePipeline,
  defineTheme,
  type AIMarkdownCustomComponents,
} from '@ai-markdown/react';
import { defaultEnginePlugins, highlight } from '@ai-markdown/react/plugins';

const customComponents = {
  img: ({ node, alt = '', ...props }) => <img {...props} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  ...defineBehaviors({ math: false }),
};

export function Answer({ text }: { text: string }) {
  return <AIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

**Vue**

```ts
// answer-config.ts
import { defineComponent, h } from 'vue';
import { defineBehaviors, definePipeline, defineTheme } from '@ai-markdown/vue';
import { defaultEnginePlugins, highlight } from '@ai-markdown/vue/plugins';

const LazyImage = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    return () => h('img', { ...attrs, loading: 'lazy' });
  },
});

export const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents: { img: LazyImage },
  }),
  ...defineBehaviors({ math: false }),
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
  img: ({ node, alt = '', ...props }) => <img {...props} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const ANSWER_CONFIG = {
  ...defineTheme({ fontSize: 18 }),
  ...definePipeline({
    enginePlugins: defaultEnginePlugins.filter((plugin) => plugin !== highlight),
    customComponents,
  }),
  // Replaces `defineBehaviors` and adds `codeBlock`.
  ...defineMantineBehaviors({ math: false, codeBlock: { defaultExpanded: false } }),
};

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown {...ANSWER_CONFIG} content={text} />;
}
```

<!-- /framework-tabs -->

| Function                 | Options                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `defineTheme`            | `fontSize`, `variant`, `colorScheme`, `Typography`, `ExtraStyles`                                                    |
| `definePipeline`         | `contentPreprocessors`, `enginePlugins`, `customComponents`, `sanitizeSchema`, `urlTransform`, `accessibilityLabels` |
| `defineBehaviors`        | `math`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences`                                                  |
| `defineMantineBehaviors` | The same as `defineBehaviors`, and `codeBlock`                                                                       |

- An option in the wrong function is a type error. Pass all other options, such as `metadata` and `documentId`, to each component.
- The functions only check option names and freeze the object. They register nothing globally.
- A later prop replaces the whole value. To add to `customComponents`, spread the shared map into the new one.
- Define the object [outside render](rendering-and-performance.md#keep-options-stable).
