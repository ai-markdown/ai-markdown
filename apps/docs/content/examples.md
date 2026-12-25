# Interactive examples

[Open the examples on this site](examples:) and switch between React, Vue and Mantine, or go straight to an effect below. Everything runs in your browser, with nothing to install.

<span id="playgrounds-try-your-own-markdown"></span>

## Try your own Markdown

Open a Playground and replace the text in the `content` control:

- [React Playground](storybook:react/?path=/story/playground--default)
- [Vue Playground](storybook:vue/?path=/story/playground--interactive)
- [Mantine Playground](storybook:react/?path=/docs/integrations-mantine-playground--docs)

For example, paste this answer:

```markdown
**Rain today.** Two routes are open:

| Route | Minutes |
| ----- | ------- |
| A     | 15      |
| B     | 24      |
```

The first words turn bold and the routes appear as a table. That is the base component.

Now paste the same text into the rich components example for [React](storybook:react/?path=/story/customization-rich-components--direct-registration) or [Vue](storybook:vue/?path=/story/customization-rich-components--direct-registration). The table gains **Copy table** and **Download CSV** buttons because that example registers a table component. To do the same in your app, see [Table export](guides/rich-components.md#table-export).

## Choose an effect

| Effect                            | Open                                                                                                                                                                            | What to look for                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Text arriving bit by bit          | [React](storybook:react/?path=/story/playground--streaming) · [Vue](storybook:vue/?path=/story/streaming-streaming-basics--accumulated-source)                                  | Select **Restart** in React or **Replay corpus** in Vue. Unfinished code and tables take shape as text is added. |
| Smooth display                    | [React](storybook:react/?path=/story/streaming-smooth-streaming--demo) · [Vue](storybook:vue/?path=/story/streaming-smooth-streaming--smooth-reveal)                            | Text that arrives in bursts appears at a steadier pace.                                                          |
| Streaming cursor                  | [React](storybook:react/?path=/story/streaming-streaming-cursor--demo) · [Vue](storybook:vue/?path=/story/streaming-streaming-cursor--default-indicator)                        | The cursor follows the last visible text.                                                                        |
| Unfinished formulas               | [React](storybook:react/?path=/story/basics-math--streaming-math) · [Vue](storybook:vue/?path=/story/basics-math--streaming-math)                                               | A formula is laid out before its closing delimiter arrives.                                                      |
| Code, diagrams, images and tables | [React](storybook:react/?path=/story/customization-rich-components--direct-registration) · [Vue](storybook:vue/?path=/story/customization-rich-components--direct-registration) | Each kind of content has its own buttons, image preview or diagram view.                                         |
| Your own elements                 | [React](storybook:react/?path=/story/customization-custom-components--custom-link-and-pre) · [Vue](storybook:vue/?path=/story/customization-custom-components--scoped-slots)    | Selected elements change while the rest keep their default rendering.                                            |
| Footnotes shared across sections  | [React](storybook:react/?path=/story/documents-cross-chunk-coordination--two-chunks) · [Vue](storybook:vue/?path=/story/documents-cross-chunk-coordination--late-definitions)   | A reference in one section finds its definition in another. In Vue, select **Deliver definitions**.              |
| Mantine code                      | [Mantine](storybook:react/?path=/story/integrations-mantine-code-blocks--language-tabs)                                                                                         | Each block has a language label, highlighted code and a copy button.                                             |
| Mantine diagrams                  | [Mantine](storybook:react/?path=/story/integrations-mantine-mermaid-diagrams--flowchart-and-sequence)                                                                           | Diagrams can switch back to their source.                                                                        |

To browse everything, open the full [React](storybook:react/) or [Vue](storybook:vue/) catalog. Mantine examples are under **Integrations** in the React catalog.

## If the links open a setup page

This copy of the site has no hosted catalog. Follow the [local Storybook instructions](guides/storybook.md), or run `pnpm storybook` from the repository root. The combined catalog runs on port 6006, React on 6007 and Vue on 6008.

## Use it in your app

Continue with the [React](guides/react-quick-start.md), [Vue](guides/vue-quick-start.md) or [React + Mantine](guides/react-mantine-quick-start.md) quick start. For exact props and imports, see the [React](reference/react.md), [Vue](reference/vue.md) or [Mantine](reference/react-mantine.md) reference.
