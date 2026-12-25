# Tables

Let readers copy a table or download it as a CSV file. Without any setup, tables are plain HTML.

<span id="table-export"></span>
<span id="table-in-react"></span>
<span id="table-in-vue"></span>

## Copy and download

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function Routes() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function Routes() {
  return <MantineAIMarkdown content={content} customComponents={components} />;
}
```

<!-- /framework-tabs -->

Install `@ai-markdown/styles` at the same version as your framework package. Two buttons appear above the table, **Copy table** and **Download CSV**. The downloaded `table.csv` contains:

```text
Route,Minutes
A,15
B,24
```

A copied table can be pasted into a spreadsheet. Wide tables scroll sideways, also with the keyboard.

<span id="what-is-exported"></span>

## Export format

- **Text, not markup.** Links give their label, images their `alt` text, inline code its text, and formulas their TeX source.
- **The table as it is now.** If the answer is still arriving, the export contains the rows shown when the reader presses the button.
- **Nothing you added.** Buttons and other content from your own `td` or `th` component are left out.
- **Safe text for spreadsheets.** Text that looks like a formula gets an apostrophe in front, so that a spreadsheet does not run it. Negative numbers stay numbers.
- **CSV in UTF-8 with a BOM,** so that spreadsheet programs read non-English text correctly. Copying uses tabs between the columns.

### Disabled buttons

Only a rectangular table without merged cells can be exported. Other tables stay readable, and the disabled buttons give the reason. This happens mostly with tables written in raw HTML.

## Customize the table

- **Button text:** pass [`labels`](interface-text.md) to `createMarkdownTable`.
- **Cells:** register your own [`th` or `td`](custom-components.md). They work inside this component.
- **Look:** change the [colors and spacing](optional-components.md#import-the-styles).

The component does not sort, filter, edit or page through data. To do that, register your own `table` component. To reuse only the export, use `projectTable` and `serializeTable` from the [component toolkit](component-toolkit.md).

<span id="fix-common-problems"></span>

## Common problems

| What you see                     | What to check                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| No buttons                       | The component is registered under `table`. A stylesheet alone adds no buttons       |
| Buttons without styling          | `@ai-markdown/styles/components/table.css` is imported                              |
| The table itself appears as text | The row with dashes is missing, or the answer has not reached it yet                |
| "Copy failed"                    | The page uses HTTPS or `localhost`. Browsers block the clipboard on other addresses |
