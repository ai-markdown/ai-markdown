# Tables

`MarkdownTable` adds buttons to Markdown tables for copying and downloading as CSV. Without it, tables are plain HTML.

- **Copy table** - paste the result into a spreadsheet.
- **Download CSV** - saves the table as `table.csv`.
- **Scrolling** - wide tables scroll sideways, also with the keyboard.

<span id="table-export"></span>
<span id="table-in-react"></span>
<span id="table-in-vue"></span>

## Copy and download

Register the component under `table`:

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

Keep `@ai-markdown/styles` at the same version as the framework package. The downloaded file contains:

```text
Route,Minutes
A,15
B,24
```

<span id="what-is-exported"></span>

## Export format

- **Text only** - links export their label, images their `alt` text, and formulas their TeX source.
- **Current rows** - while content is streaming, the export contains the rows received so far.
- **No added content** - buttons and other elements from custom `th` and `td` components are left out.
- **Formulas for spreadsheets** - text such as `=1+1` gets an apostrophe in front, so that a spreadsheet does not run it. Negative numbers stay numbers.
- **Encoding** - CSV files are UTF-8 with a BOM. Copied tables use tabs between columns.

### Disabled buttons

Tables with merged cells or rows of different lengths cannot be exported. The buttons are disabled and state the reason. This mostly affects tables written in HTML.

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
