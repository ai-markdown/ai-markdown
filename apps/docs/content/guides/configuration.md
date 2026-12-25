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

## Option overview

| Option                                         | Default           | Description                                                                 |
| ---------------------------------------------- | ----------------- | --------------------------------------------------------------------------- |
| [`content`](#content-and-streaming)            | Required          | The complete Markdown so far                                                |
| [`streaming`](#content-and-streaming)          | `false`           | Whether content is still arriving                                           |
| [`streamingCursor`](#content-and-streaming)    | None              | Component shown at the end while streaming                                  |
| [`math`](#parsing)                             | `true`            | Formulas                                                                    |
| [`enginePlugins`](#parsing)                    | All five          | Optional syntax and typography plugins                                      |
| [`contentPreprocessors`](#parsing)             | None              | Functions that change the text before parsing                               |
| [`customComponents`](#components-and-data)     | None              | Components that replace elements                                            |
| [`metadata`](#components-and-data)             | None              | Data for custom components                                                  |
| [`fontSize`](#styling)                         | `0.9375rem`       | Base size. Headings and spacing scale with it                               |
| [`variant`](#styling)                          | `default`         | Name of a style variant                                                     |
| [`colorScheme`](#styling)                      | `light`           | `light`, `dark` or your own name. Mantine follows its provider              |
| [`Typography`](#styling)                       | Default wrapper   | Component around the content                                                |
| [`ExtraStyles`](#styling)                      | None              | Extra element inside `Typography`                                           |
| [`sanitizeSchema`](#safety)                    | Built-in schema   | Allowed HTML and protocols                                                  |
| [`urlTransform`](#safety)                      | Built-in function | Checks or rewrites each URL                                                 |
| [`documentId`](#split-rendering)               | Generated         | Same ID for the sections of one document                                    |
| [`documentIndex`](#split-rendering)            | Page order        | Position of a section                                                       |
| [`preserveOrphanReferences`](#split-rendering) | `true`            | Keep footnotes that nothing refers to yet                                   |
| [`accessibilityLabels`](#styling)              | English           | Screen reader names. See [localization](interface-text.md#accessible-names) |
| [`blockMemo`](#performance)                    | `true`            | Reuse finished blocks                                                       |
| [`incrementalParse`](#performance)             | `true`            | Parse only the new end                                                      |

Complete types are in the references for [React](api/react-props.md), [Vue](../reference/vue.md#component-props) and [Mantine](../reference/react-mantine.md#configuration).

## Content and streaming

Pass the complete text on every update, and set `streaming` to `false` on completion, errors and stop:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
```

**Vue**

```vue
<AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
```

<!-- /framework-tabs -->

See [Streaming input](streaming-input.md), [Streaming cursor](streaming-cursor.md) and [Smooth output](smooth-streaming.md).

## Parsing

<!-- framework-tabs -->

**React**

```tsx
// Turn off formulas, and keep every optional plugin except pangu.
<AIMarkdown content={content} math={false} enginePlugins={withoutPangu} />
```

**Vue**

```vue
<!-- Turn off formulas, and keep every optional plugin except pangu. -->
<AIMarkdown :content="content" :math="false" :engine-plugins="withoutPangu" />
```

<!-- /framework-tabs -->

```ts
// Vue: '@ai-markdown/vue/plugins'
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

- **Always on** - tables, task lists, footnotes, emoji, line breaks and CJK emphasis.
- **`math`** - formulas also need the KaTeX stylesheet.
- **`enginePlugins`** - replaces the default list, so an empty list turns off all five. Only the [included plugins](markdown-features.md#selectable-engine-plugins) are accepted, not other remark or rehype plugins.
- **`contentPreprocessors`** - see [Content preprocessing](content-preprocessors.md).

`highlight` in the plugin list is the `==marked text==` syntax. Code colors come from the [code block component](code-blocks.md).

## Components and data

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} customComponents={components} metadata={metadata} />
```

**Vue**

```vue
<AIMarkdown :content="content" :custom-components="components" :metadata="metadata" />
```

<!-- /framework-tabs -->

- **`customComponents`** - replaces [links, headings and other elements](custom-components.md).
- **`metadata`** - passes [message data](metadata-context.md) to these components.

Code highlighting, diagrams and buttons for tables and images are [optional components](optional-components.md) in React and Vue. Mantine includes highlighting and diagrams.

## Styling

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} fontSize={14} variant="compact" colorScheme="dark" />
```

**Vue**

```vue
<AIMarkdown :content="content" :font-size="14" variant="compact" color-scheme="dark" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={content} fontSize={14} />
```

<!-- /framework-tabs -->

React and Vue do not follow the system color scheme. Pass the current one. See [Styling](custom-typography.md) and [Design tokens](design-tokens.md).

## Safety

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />
```

**Vue**

```vue
<AIMarkdown :content="content" :sanitize-schema="schema" :url-transform="urlTransform" />
```

<!-- /framework-tabs -->

Raw HTML is cleaned and dangerous URLs are removed by default. See [Links and HTML safety](url-sanitization.md).

## Split rendering

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownDocuments>
  <AIMarkdown documentId="answer-1" content={before} />
  <AIMarkdown documentId="answer-1" content={after} />
</AIMarkdownDocuments>
```

**Vue**

```vue
<AIMarkdownDocuments>
  <AIMarkdown document-id="answer-1" :content="before" />
  <AIMarkdown document-id="answer-1" :content="after" />
</AIMarkdownDocuments>
```

<!-- /framework-tabs -->

Sections with the same `documentId` share footnotes and link definitions. See [Split rendering](documents-and-references.md).

## Performance

Keep both options on. Turn one off only to find the cause of a problem:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} incrementalParse={false} />
```

**Vue**

```vue
<AIMarkdown :content="content" :incremental-parse="false" />
```

<!-- /framework-tabs -->

Turning off `blockMemo` also turns off incremental parsing and shared references. See [Performance](rendering-and-performance.md).

<span id="configure-one-answer-or-share-a-setup"></span>
<span id="keep-configuration-stable"></span>

## Shared configuration

Define options once and spread them into every component. This example sets the font size, shows `==` as typed and adds an arrow to links:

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

- `defineTheme`, `definePipeline`, `defineBehaviors` and `defineMantineBehaviors` check the option names and freeze the object. They have no global effect.
- A later prop replaces the whole value. To add to `customComponents`, spread the shared map into the new one.
- Define the object [outside render](rendering-and-performance.md#keep-options-stable).
