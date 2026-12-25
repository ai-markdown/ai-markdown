# Configure rendering

Start with a working [React](quick-start.md?framework=react), [Vue](quick-start.md?framework=vue) or [Mantine](quick-start.md?framework=mantine) setup. Then choose the layer you need to change. React and Vue share parsing options, but their component and styling APIs differ.

## Choose what to change

| Goal                                         | Configuration                                                                                                         | Guide                                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Show incoming text                           | Update the accumulated `content`; set `streaming` from producer state                                                 | [Streaming input](streaming-input.md)                                                                                      |
| Smooth bursty updates                        | Use the framework's smooth component or hook/composable                                                               | [React](smooth-streaming.md) · [Vue](vue-streaming.md)                                                                     |
| Render math and chemistry                    | `math` (default `true`)                                                                                               | [Progressive formulas](markdown-features.md#math-and-incomplete-input)                                                     |
| Select optional syntax transforms            | `enginePlugins`                                                                                                       | [Markdown features](markdown-features.md#selectable-engine-plugins)                                                        |
| Clean up source text before parsing          | `contentPreprocessors`                                                                                                | [Preprocessors](content-preprocessors.md)                                                                                  |
| Replace links, code blocks or other elements | React `customComponents`; Vue `customComponents` or named slots                                                       | [React](custom-components.md) · [Vue](vue-customization.md)                                                                |
| Change fonts, spacing and colors             | React and Vue typography/CSS variables; for Mantine, the theme for fonts and colors, `fontSize` for sizes and spacing | [React](custom-typography.md) · [Vue](vue-customization.md) · [Mantine](../../../../packages/styles/README.md#mantine-css) |
| Control allowed HTML and URLs                | `sanitizeSchema` and `urlTransform`                                                                                   | [Links and HTML safety](url-sanitization.md)                                                                               |
| Share references across sections             | `AIMarkdownDocuments` with an explicit document id                                                                    | [Split answers and shared references](documents-and-references.md)                                                         |

## Compare three requests on one answer

Requests that sound alike can belong to different layers. Take this source:

```markdown
Read ==this== in [the guide](/guide).
```

| Request                      | What to set                         | What changes in the output                                                     |
| ---------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| Add an arrow after each link | A component or slot for `a`         | `the guide` becomes `the guide →`; its `href` and the marked text stay         |
| Show `==` as typed           | `enginePlugins` without `highlight` | `<mark>this</mark>` becomes the text `==this==`; the link stays                |
| Make the text larger         | `fontSize`                          | The font size on the outer wrapper; the elements and text inside stay the same |

If the text or structure is wrong, look at syntax or preprocessing. If the right element needs other behavior, replace that element. If only its look is wrong, change CSS. [Styles](../../../../packages/styles/README.md) lists the stylesheet entries.

## Configure one answer or share a setup

Each renderer reads its own props. For a single answer, pass the options directly. To use the same setup in several places, define it once in a module and spread it. `defineTheme`, `definePipeline` and `defineBehaviors` check the option names and freeze the object; they do not add defaults or apply anything globally.

The example applies all three changes from the table.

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

A prop placed after the shared object overrides the same option for that renderer. Whole values are replaced, not merged: a second `customComponents` drops the shared link unless you spread the shared map into the new one. Mantine accepts the React fragments and adds `defineMantineBehaviors` for its own options.

## Know what is enabled

GFM, math processing, emoji, source line breaks, CJK-aware delimiter parsing and guarded raw HTML belong to the base pipeline. The five shipped optional plugins are enabled by default. Passing `enginePlugins` replaces that optional set; an empty array does not disable the base pipeline or sanitization.

The `highlight` plugin means `==marked text==`, not code syntax highlighting. For syntax highlighting and Mermaid, use the [React or Vue code block](rich-components.md), [Mantine](mantine-code-blocks.md) or your own renderer. See [marks, code and formulas side by side](markdown-features.md#marks-code-and-formulas-side-by-side).

## Keep configuration stable

Define plugin arrays, preprocessors and policy objects outside the render function when they are constant. If they depend on application settings, keep their references stable until those settings change. For Vue composables, pass a live getter so later updates remain observable.

The plugin catalog accepts only the shipped objects. Arbitrary remark/rehype plugins are not accepted through `enginePlugins`; use the documented preprocessing and custom-rendering extension points instead.

## Check the scope before overriding

`streaming` describes the producer; it is not the switch for incremental parsing. The cursor is opt-in in both React and Vue.

URL transformation runs after sanitization. A custom component must also apply the application's output policy to URLs or HTML it creates. Follow [Links and HTML safety](url-sanitization.md) before changing either stage.

## Look up exact options

Use [React props](api/react-props.md), [Vue component props](../reference/vue.md#component-props) or [Mantine configuration](../reference/react-mantine.md#configuration) for types, defaults and precedence. For an unexpected result, start with [troubleshooting](troubleshooting.md).
