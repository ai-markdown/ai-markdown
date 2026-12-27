# Markdown and math

The React, Vue and Mantine components share one parser and render the same syntax.

- **GitHub Flavored Markdown** - tables, task lists, strikethrough, autolinks and footnotes.
- **Math** - KaTeX formulas and chemical equations.
- **Optional plugins** - highlighted text, definition lists, comment removal, typographic punctuation and CJK spacing.
- **HTML** - rendered after [sanitization](url-sanitization.md).

Everything on this page is on by default. `enginePlugins` controls only the five [optional plugins](#optional-plugins).

<span id="built-in-syntax-and-normalization"></span>

## GitHub Flavored Markdown

### Tables

```markdown
| Route | Minutes |
| :---- | ------: |
| A     |      15 |
| B     |      24 |
```

Renders as:

| Route | Minutes |
| :---- | ------: |
| A     |      15 |
| B     |      24 |

Colons in the second row align a column to the left, center or right. For copy and CSV buttons, see [Tables](tables.md).

### Task lists

```markdown
- [x] Install
- [ ] Deploy
```

Renders as:

- [x] Install
- [ ] Deploy

The checkboxes are disabled. To make them clickable, see [Interactive task lists](custom-components.md#interactive-task-lists).

### Strikethrough

```markdown
~~old price~~
```

Renders as: ~~old price~~

### Autolinks

```markdown
https://example.com, www.example.com and me@example.com
```

Web addresses starting with `http://`, `https://` or `www.` and email addresses become links. An address ends before Chinese, Japanese or Korean [punctuation](cjk-typography.md#url-boundaries).

### Footnotes

```markdown
Rain today.[^1]

[^1]: Weather station.
```

The reference becomes a numbered link, and the note appears in a list at the end of the content. To share footnotes between components, see [Split rendering](documents-and-references.md).

## Line breaks

A line break inside a paragraph is kept:

```markdown
Line one
Line two
```

Renders as:

Line one<br>Line two

Many Markdown renderers join these lines instead.

## Emoji

```markdown
:tada: Released
```

Renders as: 🎉 Released

## HTML

```markdown
Press <kbd>Ctrl</kbd> + <kbd>C</kbd>. H<sub>2</sub>O, <ruby>漢<rt>kan</rt></ruby>字
```

Renders as: Press <kbd>Ctrl</kbd> + <kbd>C</kbd>. H<sub>2</sub>O, <ruby>漢<rt>kan</rt></ruby>字

Scripts, event handlers, inline styles and `<iframe>` are removed. See [Links and HTML safety](url-sanitization.md).

<span id="code-blocks-and-diagrams"></span>

## Code

A code fence shows its text and never runs it. Without further setup, the text has no colors.

| Feature                                   | Page                          | Included in Mantine |
| ----------------------------------------- | ----------------------------- | ------------------- |
| Highlighting, copy button, formatted JSON | [Code blocks](code-blocks.md) | Yes                 |
| Mermaid diagrams                          | [Diagrams](diagrams.md)       | Yes                 |

<span id="math-and-incomplete-input"></span>

## Math

Install `katex` and import its stylesheet:

```ts
import 'katex/dist/katex.min.css';
```

<span id="write-inline-and-display-formulas"></span>

### Inline and display formulas

```markdown
The mass is $m$ and the energy is \(E\):

$$
E = mc^2
$$
```

Renders as:

The mass is <math><mi>m</mi></math> and the energy is <math><mi>E</mi></math>:

<math display="block"><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math>

- **Inline** - `$x$` or `\(x\)`.
- **Display** - use `$$` at both ends, or open with `\[` and close with `\]`. Put each delimiter on its own line. A `math` code fence also works.
- **Prices** - `It costs $5 and $10` stays text.
- **JavaScript strings** - write `\\frac` or use `String.raw`, because JavaScript consumes a single backslash.

### Chemistry

The mhchem extension is included:

```markdown
$\ce{2H2 + O2 -> 2H2O}$ releases $\pu{285.8 kJ//mol}$.
```

Formulas may stand inside a text or chemistry argument, such as `$\text{if $x > 0$}$` and `$\ce{Fe_{$x$}O}$`. Keep the argument on one line. Versions up to 3.13.2 show an error for these two.

<span id="keep-one-renderer-for-incomplete-input"></span>
<span id="what-appears-before-a-formula-closes"></span>

### Streaming preview

Pass all text received so far to one component with `streaming` set to `true`. Once mounted, the component previews an unfinished formula as soon as it has enough input.

When `streaming` becomes `false`, unfinished inline `$` formulas revert to text. An unclosed block disappears if it starts with `$$` on its own line at the top level. See [Incomplete Markdown](incomplete-markdown.md#formulas) for `math` fences, lists and block quotes.

### Turn math off

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} math={false} />
```

**Vue**

```vue
<AIMarkdown :content="content" :math="false" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={content} math={false} />
```

<!-- /framework-tabs -->

Dollar signs then stay as typed, and a `math` fence becomes an ordinary code block. Markdown escapes still apply, so `\(x\)` appears as `(x)`.

### Formula normalization

Before parsing, formulas are rewritten to one form, such as `$x$` to `$$x$$`:

- **Delimiters** - `$$x$$` and `\[x\]` render inline when written on one line, even if the line contains only the formula.
- **Protected** - code, HTML tags, and the content of `<code>`, `<pre>`, `<kbd>`, `<samp>`, `<math>` and `<svg>`. An unclosed tag of this kind protects everything after it. Write it as inline code to mention it in text.
- **Currency** - a single `$` without a partner on the same line stays text, as in `US$ per unit`.
- **Tables** - `|` inside a formula does not split the cell.
- **Unclosed `$$`** - when `$$` opens a top-level block on its own line, parsing skips that block until the closing `$$` arrives. In prose, a mid-line `$$` can only pair within the same paragraph.
- **Misplaced closers** - `$$` at the end of the last formula line, or with extra indentation, is corrected. This does not cover block quotes, deeply indented lists, formulas that start on a list marker line, or a closing `$$` followed by text.
- **Punctuation** - a period after the closing `$$` or `\]` stays outside the formula.
- **First line** - TeX after the opening `$$`, such as `$$\frac{a}{b}`, belongs to the formula. Plain words there are metadata.

For reliable streaming, put each display delimiter on its own line. In block quotes and lists, keep the prefix on both lines.

Normalization runs before your own functions. See [Execution order](content-preprocessors.md#execution-order).

<span id="selectable-engine-plugins"></span>

## Optional plugins

| Plugin           | Source                                           | Result                     |
| ---------------- | ------------------------------------------------ | -------------------------- |
| `highlight`      | `==key point==`                                  | <mark>key point</mark>     |
| `definitionList` | `Token` and `: A unit of text.` on the next line | A term with its definition |
| `removeComments` | `<!-- hidden -->`                                | Nothing                    |
| `smartypants`    | `It's "fine" -- ok...`                           | It’s “fine” — ok…          |
| `pangu`          | `用React19重构`                                  | 用 React19 重构            |

### Select plugins

`enginePlugins` replaces the default list. Filter the list to turn one off:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { defaultEnginePlugins, smartypants } from '@ai-markdown/react/plugins';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} enginePlugins={plugins} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { defaultEnginePlugins, smartypants } from '@ai-markdown/vue/plugins';

defineProps<{ content: string }>();
const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);
</script>

<template>
  <AIMarkdown :content="content" :engine-plugins="plugins" />
</template>
```

**React + Mantine**

```tsx
import { defaultEnginePlugins, smartypants } from '@ai-markdown/react/plugins';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);

export function Answer({ content }: { content: string }) {
  return <MantineAIMarkdown content={content} enginePlugins={plugins} />;
}
```

<!-- /framework-tabs -->

- An empty array turns off the five plugins only. All other syntax and the sanitizer stay on.
- Only these five plugins are accepted. Other remark and rehype plugins cannot be passed.
- The order of the array has no effect.

### Definition lists

```markdown
Token
: A unit of text.
```

Renders as:

<dl><dt>Token</dt><dd>A unit of text.</dd></dl>

<span id="marks-code-and-formulas-side-by-side"></span>

## Highlighted text, code and formulas

"Highlighting" can mean two things, and each has its own switch:

| Source                 | Controlled by                                |
| ---------------------- | -------------------------------------------- |
| `==key point==`        | The `highlight` plugin                       |
| Colors in a code block | A [highlighter](code-blocks.md#highlighters) |
| `$x^2$`                | The `math` prop                              |

<span id="output-policy-and-references"></span>
<span id="safety-and-references"></span>

## Related pages

- [Links and HTML safety](url-sanitization.md) - the allowed HTML and URLs.
- [Split rendering](documents-and-references.md) - footnotes and link definitions shared between components.
- [Content preprocessing](content-preprocessors.md) - changes to the text before parsing.
