# Markdown features

React and Vue share the parsing engine. Their component, styling and diagram integrations differ; choose a [framework quick start](getting-started.md) before configuring presentation.

## Built-in syntax and normalization

| Feature                               | Behavior                                                                                            | Try it                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Markdown blocks and inline formatting | Headings, paragraphs, lists, quotes, links, images, emphasis and code                               | `**bold**` → **bold**                                             |
| GFM                                   | Tables, task lists, strikethrough, autolinks and footnotes                                          | `- [x] done` → a checked, disabled checkbox before "done"         |
| Math                                  | LaTeX normalization followed by KaTeX rendering; import KaTeX CSS in the application                | `$E=mc^2$` → a typeset formula                                    |
| Emoji                                 | Shortcodes such as `:smile:` are converted by the emoji transform                                   | `:smile:` → 😄                                                    |
| Paragraph line breaks                 | Source line breaks become hard breaks; this differs from renderers that join soft lines             | Two source lines in one paragraph → two lines separated by `<br>` |
| CJK delimiters                        | CJK-aware emphasis and strikethrough parsing; typography still belongs to the framework/application | `前面**「重点」**后面` → 「重点」 in bold                         |
| CJK autolinks                         | A bare URL ends at fullwidth punctuation; see [CJK typography](cjk-typography.md)                   | `见 https://example.com，然后` → the link ends before `，`        |
| Raw HTML                              | Parsed through the guarded HTML path, then sanitized before framework rendering                     | `<ruby>漢<rt>kan</rt></ruby>` → <ruby>漢<rt>kan</rt></ruby>       |

These stages remain active when `enginePlugins` is an empty array. That prop selects the optional catalog below; it does not disable the base pipeline or sanitization.

## Selectable engine plugins

All five shipped plugins are enabled by default. Passing an array replaces the enabled set. The engine keeps its canonical execution order regardless of the order in your array.

| Export           | Purpose                                                                      | Source                                          | With the plugin                         |
| ---------------- | ---------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------- |
| `highlight`      | `==marked text==` syntax; this is text marking, not code syntax highlighting | `==key point==`                                 | `<mark>key point</mark>`                |
| `definitionList` | Definition-list syntax                                                       | `Token`, then `: A unit of text.` on a new line | A `<dl>` with a term and its definition |
| `removeComments` | Removes HTML comments through the comment-stripping transform                | `<!-- hidden -->`                               | Nothing                                 |
| `smartypants`    | Typographic quotes and punctuation, with a CJK-aware quote pass              | `It's "fine" -- ok...`                          | It’s “fine” — ok…                       |
| `pangu`          | Spacing between CJK and half-width characters                                | `用React19重构`                                 | 用 React19 重构                         |

Import the plugin catalog from `@ai-markdown/react/plugins` or `@ai-markdown/vue/plugins`. If you use `@ai-markdown/vue@3.10.0`, check the [version-specific imports](framework-transition.md#vue-adapter-migration). For example, select `defaultEnginePlugins.filter((plugin) => plugin !== pangu)` to keep the other default plugins. Keep that array stable until configuration changes.

Only shipped catalog objects are accepted. `enginePlugins` is not an arbitrary remark/rehype plugin extension point. See the [React plugin reference](../reference/react.md#engine-plugins) and [preprocessing guide](content-preprocessors.md) for supported application-level configuration.

## Marks, code and formulas side by side

These three can all be called "highlighting" or "preview", but each has its own switch. With the default options:

````markdown
The ==median== is $\frac{a+b}{2}$.

```js
const median = (a + b) / 2;
```
````

| Part           | Default output                                                            | How to change it                                                                                                                 |
| -------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `==median==`   | `<mark>median</mark>`                                                     | The `highlight` engine plugin                                                                                                    |
| The `js` fence | Plain code text with the class `language-js`, no token colors             | Register a [code block component](optional-components.md) with a highlighter, or use [Mantine](code-blocks.md?framework=mantine) |
| The formula    | Typeset by KaTeX; while `streaming`, it can appear before the closing `$` | The `math` option; see [Math and incomplete input](#math-and-incomplete-input)                                                   |

Removing `highlight` leaves code colors unchanged, and adding a code highlighter leaves `==` unchanged. A `mermaid` fence also stays code text until you add a component that draws diagrams.

## Code blocks and diagrams

The React and Vue adapters render code text. Fences do not execute JavaScript, compile Vue templates or evaluate MDX. Custom renderers are application code and define their own behavior.

Mantine adds code highlighting, JSON display formatting, copy controls and Mermaid diagrams to React. Complete its provider/CSS setup and read [Code blocks and diagrams](code-blocks.md?framework=mantine). Without Mantine, the optional [rich components](optional-components.md) for React and Vue add a code block with copy controls, optional highlighting and Mermaid diagrams. Mantine is React-only.

## Math and incomplete input

Math is enabled by default. Install the required `katex` peer in the application and load `import 'katex/dist/katex.min.css'`. Without that stylesheet a formula can appear twice, once as MathML and once as unstyled text.

### Write inline and display formulas

Use `$x_i$` or `\(x_i\)` in prose. For displays, put `$$` or `\[` and `\]` on separate lines, or use a fenced code block labeled `math`. Formula text written right after an opening `$$` (`$$\frac{a}{b}` followed by more lines) stays part of the formula; plain words there are metadata.

The same renderer understands mhchem, including `$\ce{2H2 + O2 -> 2H2O}$` and `$\pu{285.8 kJ//mol}$`. Math can stand inside a text or chemistry argument, as in `$\text{if $x > 0$}$` and `$\ce{Fe_{$x$}O}$`; keep such an argument on one line. In 3.13.2 and earlier, these two examples show a KaTeX error.

In a JavaScript string, write `\\frac` or use `String.raw`. A single backslash in `'$\frac{a}{b}$'` is consumed by JavaScript before the renderer sees it.

### What appears before a formula closes

Keep passing the accumulated source to one component with `streaming` enabled. Preview starts after mount.

| `content` so far        | `streaming` | What the reader sees                                        |
| ----------------------- | ----------- | ----------------------------------------------------------- |
| `Mean: $\frac{a`        | `true`      | Mean: and the numerator a                                   |
| `Mean: $\frac{a+b}{c`   | `true`      | Mean: and the typeset fraction, still a visual preview      |
| `Mean: $\frac{a+b}{c}$` | `true`      | The complete formula with its accessible MathML             |
| `Mean: $\frac{a+b}{c`   | `false`     | The source text `$\frac{a+b}{c`, because the answer stopped |

Stopping early restores static rendering, and the result depends on how the formula was opened. An unclosed inline formula returns to source text. An unclosed display opened by `$$` on its own line disappears, while the text before it stays. An unclosed `math` fence is typeset as it stands, so incomplete TeX shows KaTeX's error output. If readers may stop an answer inside a formula, keep the raw text available for copying or retrying.

Ambiguous prices such as `$5` and partial command names such as `\fra` can wait for the next token. Smooth streaming continues to preview until the visible text catches up. [Tail repair](content-preprocessors.md#built-in-optional-streaming-tail-repair-createremendpreprocessor) can suppress the preview of a formula inside unfinished bold or italic text.

### Turn math off

Use `const plain = defineBehaviors({ math: false })` with the React or Vue adapter. Spread `{...plain}` in React or use `v-bind="plain"` in Vue. Mantine accepts `defineMantineBehaviors({ math: false })`. This switches off math normalization, parsing, preview and typesetting together. Ordinary Markdown still applies to escapes and emphasis. A `math` fence becomes a regular code block. Setting `enginePlugins` to `[]` leaves the math setting unchanged.

**Upgrading existing applications.** Remove any workaround that doubles the backslash before `\ce` or `\pu` after an opening dollar; keep normal JavaScript escaping. The engine loads mhchem once per shared KaTeX module instance, so check any custom `\ce`, `\pu` or `\tripledash` definitions. Disabling math for one component leaves those registrations and the bundle size unchanged. The independent `@ai-markdown/rehype-katex` plugin keeps its own registration policy.

### Keep one renderer for incomplete input

Do not split formulas, fences or table rows into separate renderers as network data arrives. Accumulate the source and let one renderer process it. Optional content repair can change what is displayed; configure it deliberately through [content preprocessors](content-preprocessors.md).

## Output policy and references

Sanitization and final URL transformation are separate stages. Custom components are responsible for their own output. Read [URLs and raw HTML](url-sanitization.md) before broadening either policy.

For one logical document spread across independently mounted sections, use [document coordination](documents-and-references.md). It shares definitions and footnote numbering; it does not concatenate syntax across renderer boundaries.
