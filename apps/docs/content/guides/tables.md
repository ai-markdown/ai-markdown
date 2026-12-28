# Tables

`MarkdownTable` adds buttons to Markdown tables for copying and downloading as CSV. Without it, tables are plain HTML.

- **Copy table** - paste the result into a spreadsheet.
- **Download CSV** - saves the table as `table.csv`.
- **Scrolling** - wide tables scroll sideways, also with the keyboard.

<span id="table-export"></span>
<span id="table-in-react"></span>
<span id="table-in-vue"></span>

## Copy and download

Register the component under `table`.

Skip the install command if you already have `@ai-markdown/styles`. When adding it to an existing app, [match your React or Vue adapter version](troubleshooting.md#the-build-cannot-find-ai-markdownstyles).

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/styles
```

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

```bash
pnpm add @ai-markdown/styles
```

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

```bash
pnpm add @ai-markdown/styles
```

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

The downloaded file contains:

```text
Route,Minutes
A,15
B,24
```

<span id="what-is-exported"></span>

## Export format

- **Text only** - links export their label, images their `alt` text, and formulas their TeX source.
- **Streaming** - copy and download use the parsed table at the time of the click. Later updates do not change that export.
- **No added content** - buttons and other elements from custom `th` and `td` components are left out.
- **Formulas for spreadsheets** - text such as `=1+1` gets an apostrophe in front, so that a spreadsheet does not run it. Negative numbers stay numbers.
- **Encoding** - CSV files are UTF-8 with a BOM. Copied tables use tabs between columns.

### Disabled buttons

In Markdown tables, the header sets the number of columns. The parser adds empty cells to short rows and drops extra cells from long rows.

If rows still have different numbers of cells after parsing, or the table has merged cells, both export buttons are disabled. The table stays visible and scrollable, and the toolbar shows a message.

For nested tables, the outer table disables both buttons and shows `Table source is unavailable` by default. The inner table can still be exported if it meets the export requirements.

## Customize the table

### Button labels

Create the component with `labels`:

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownTable } from '@ai-markdown/react/components/table';

const components = { table: createMarkdownTable({ labels: { copy: 'Copier', download: 'Télécharger' } }) };
```

**Vue**

```ts
import { createMarkdownTable } from '@ai-markdown/vue/components/table';

export const AppTable = createMarkdownTable({ labels: { copy: 'Copier', download: 'Télécharger' } });
```

**React + Mantine**

Use the React example, also with the import from `@ai-markdown/react/components/table`.

<!-- /framework-tabs -->

See [Localization](interface-text.md) for all labels.

### Cells and styles

- Custom [`th` and `td` components](custom-components.md) work inside `MarkdownTable`.
- Colors and spacing follow the [CSS variables](optional-components.md#import-the-styles).
- For sorting or filtering, register your own `table` component. `projectTable` and `serializeTable` from the [component toolkit](component-toolkit.md) provide the export.

<span id="fix-common-problems"></span>

## FAQ

### No buttons appear

Register the component under `table`. Importing the stylesheet alone adds no buttons.

### The buttons have no styling

Import `@ai-markdown/styles/components/table.css`.

### The table appears as text

The row with dashes below the header is missing or has not arrived yet.

### Copying fails

Browsers allow clipboard access only on HTTPS pages and `localhost`.

### The copy confirmation disappears

Only the latest copy request can show a result. Switching documents or changing the text available to copy clears the message and discards pending results.
