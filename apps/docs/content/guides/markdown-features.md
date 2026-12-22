# Markdown features

React and Vue share the parsing engine. Their component, styling and diagram integrations differ; choose a [framework quick start](getting-started.md) before configuring presentation.

## Built-in syntax and normalization

| Feature                               | Behavior                                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Markdown blocks and inline formatting | Headings, paragraphs, lists, quotes, links, images, emphasis and code                               |
| GFM                                   | Tables, task lists, strikethrough, autolinks and footnotes                                          |
| Math                                  | LaTeX normalization followed by KaTeX rendering; import KaTeX CSS in the application                |
| Emoji                                 | Shortcodes such as `:smile:` are converted by the emoji transform                                   |
| Paragraph line breaks                 | Source line breaks become hard breaks; this differs from renderers that join soft lines             |
| CJK delimiters                        | CJK-aware emphasis and strikethrough parsing; typography still belongs to the framework/application |
| CJK autolinks                         | A bare URL ends at fullwidth punctuation; see [CJK typography](cjk-typography.md)                   |
| Raw HTML                              | Parsed through the guarded HTML path, then sanitized before framework rendering                     |

These stages remain active when `enginePlugins` is an empty array. That prop selects the optional catalog below; it does not disable the base pipeline or sanitization.

## Selectable engine plugins

All five shipped plugins are enabled by default. Passing an array replaces the enabled set. The engine keeps its canonical execution order regardless of the order in your array.

| Export           | Purpose                                                                      |
| ---------------- | ---------------------------------------------------------------------------- |
| `highlight`      | `==marked text==` syntax; this is text marking, not code syntax highlighting |
| `definitionList` | Definition-list syntax                                                       |
| `removeComments` | Removes HTML comments through the comment-stripping transform                |
| `smartypants`    | Typographic quotes and punctuation, with a CJK-aware quote pass              |
| `pangu`          | Spacing between CJK and half-width characters                                |

Import the plugin catalog from `@ai-markdown/react/plugins` or `@ai-markdown/vue/plugins`. If you use `@ai-markdown/vue@3.10.0`, check the [version-specific imports](framework-transition.md#vue-adapter-migration). For example, select `defaultEnginePlugins.filter((plugin) => plugin !== pangu)` to keep the other default plugins. Keep that array stable until configuration changes.

Only shipped catalog objects are accepted. `enginePlugins` is not an arbitrary remark/rehype plugin extension point. See the [React plugin reference](../reference/react.md#engine-plugins) and [preprocessing guide](content-preprocessors.md) for supported application-level configuration.

## Code blocks and diagrams

The React and Vue adapters render code text. Fences do not execute JavaScript, compile Vue templates or evaluate MDX. Custom renderers are application code and define their own behavior.

Mantine adds code highlighting, JSON display formatting, copy controls and Mermaid diagrams to React. Complete its provider/CSS setup and read [Code blocks and diagrams](mantine-code-blocks.md). Without Mantine, the optional [rich components](rich-components.md) for React and Vue add a code block with copy controls, optional highlighting and Mermaid diagrams. Mantine is React-only.

## Math and incomplete input

Math is enabled by default. Install the required `katex` peer in the application and load `import 'katex/dist/katex.min.css'`. Use `$x_i$` or `\(x_i\)` in prose. For displays, put `$$` or `\[` and `\]` on separate lines, or use a fenced code block labeled `math`. Formula text written right after an opening `$$` (`$$\frac{a}{b}` followed by more lines) stays part of the formula; plain words there are metadata. The same renderer understands mhchem, including `$\ce{2H2 + O2 -> 2H2O}$` and `$\pu{285.8 kJ//mol}$`. Math can stand inside a text or chemistry argument, as in `$\text{if $x > 0$}$` and `$\ce{Fe_{$x$}O}$`; keep such an argument on one line.

Keep passing the accumulated source to one component with `streaming` enabled. As `$\frac{a` grows to `$\frac{a+b}{c`, the numerator appears first, followed by the denominator. Preview starts after mount. Ambiguous prices and partial command names can wait for the next token. Receiving the closing delimiter restores the complete formula and its accessible MathML. Stopping the stream early restores static rendering, which can hide an unclosed display. Smooth streaming continues to preview until the visible text catches up.

Use `const plain = defineBehaviors({ math: false })` with the React or Vue adapter. Spread `{...plain}` in React or use `v-bind="plain"` in Vue. Mantine accepts `defineMantineBehaviors({ math: false })`. This switches off math normalization, parsing, preview and typesetting together. Ordinary Markdown still applies to escapes and emphasis. A `math` fence becomes a regular code block. Setting `enginePlugins` to `[]` leaves the math setting unchanged.

**Upgrading existing applications.** Remove any workaround that doubles the backslash before `\ce` or `\pu` after an opening dollar. Keep normal JavaScript escaping or use `String.raw`. The engine loads mhchem once per shared KaTeX module instance, so check any custom `\ce`, `\pu` or `\tripledash` definitions. Disabling math for one component leaves those registrations and the bundle size unchanged. The independent `@ai-markdown/rehype-katex` plugin keeps its own registration policy.

Do not split formulas, fences or table rows into separate renderers as network data arrives. Accumulate the source and let one renderer process it. Optional content repair can change what is displayed; configure it deliberately through [content preprocessors](content-preprocessors.md).

## Output policy and references

Sanitization and final URL transformation are separate stages. Custom components are responsible for their own output. Read [URLs and raw HTML](url-sanitization.md) before broadening either policy.

For one logical document spread across independently mounted sections, use [document coordination](documents-and-references.md). It shares definitions and footnote numbering; it does not concatenate syntax across renderer boundaries.
