import { visit } from 'unist-util-visit';

// These pages use one row per task, option or package. Keep comparison and
// measurement tables elsewhere in their original side-by-side layout.
const references = new Set([
  'docs',
  'docs/guides/reading-sse',
  'docs/guides/streaming-input',
  'docs/guides/verification',
  'docs/guides/troubleshooting',
  'docs/styles',
  'docs/guides/getting-started',
  'docs/guides/configuration',
  'docs/guides/smooth-streaming',
  'docs/guides/optional-components',
  'docs/guides/tables',
  'docs/guides/images',
  'docs/guides/diagrams',
  'docs/guides/code-blocks',
  'docs/guides/interface-text',
  'docs/guides/component-toolkit',
  'docs/guides/api/react-props',
  'docs/guides/api/react-hooks',
  'docs/guides/metadata-context',
  'docs/guides/incomplete-markdown',
  'docs/guides/release-highlights',
  'docs/plugins/code-language-detector',
  'docs/guides/framework-transition',
  'docs/guides/architecture',
  'docs/guides/incremental-rendering',
  'docs/guides/soak-coverage',
  'docs/guides/markdown-features',
  'docs/guides/cjk-typography',
  'docs/guides/design-tokens',
  'docs/guides/custom-typography',
  'docs/guides/content-preprocessors',
  'docs/guides/rendering-and-performance',
  'docs/guides/typescript-generics',
  'docs/guides/api-conventions',
  'docs/guides/benchmarking',
  'docs/guides/core-testing',
  'docs/guides/development-commands',
  'docs/guides/documentation-site',
  'docs/guides/coding-agents',
  'docs/guides/extending-via-subpackage',
  'docs/guides/url-sanitization',
  'docs/guides/api/core-engine-contracts',
  'docs/guides/chat',
  'docs/guides/custom-components',
  'docs/guides/quick-start',
  'docs/guides/documents-and-references',
  'docs/guides/api/document-registry',
  'docs/core',
  'docs/engine',
  'docs/react',
  'docs/react/mantine',
  'docs/vue',
]);

const text = (node) => node.value ?? (node.children ?? []).map(text).join('');
const elements = (node) => node.children.filter((child) => child.type === 'element');

export function referenceTables() {
  return (tree, file) => {
    const slug = file.data.astro?.frontmatter?.slug;
    if (!slug || !references.has(slug.replace(/^zh-cn\//, ''))) return;
    visit(tree, 'element', (table) => {
      if (table.tagName !== 'table') return;
      const [head, body, extra] = elements(table);
      if (head?.tagName !== 'thead' || body?.tagName !== 'tbody' || extra) return;
      const [header, second] = elements(head);
      if (!header || second) return;
      const titles = elements(header);
      // The first cell acts as the title of the record. Only subsequent
      // columns need a short text label beside their values.
      if (titles.length < 2 || titles.slice(1).some((cell) => !text(cell).trim())) return;
      const rows = elements(body);
      if (rows.some((row) => elements(row).length !== titles.length)) return;

      // Explicit roles preserve table navigation when narrow screens change
      // the display of rows and cells. The original headers stay accessible.
      table.properties.dataRecords = '';
      table.properties.role = 'table';
      head.properties.role = body.properties.role = 'rowgroup';
      header.properties.role = 'row';
      for (const title of titles) title.properties.role = 'columnheader';
      for (const row of rows) {
        row.properties.role = 'row';
        elements(row).forEach((cell, i) => {
          cell.properties.role = 'cell';
          if (i > 0) cell.properties.dataLabel = text(titles[i]);
        });
      }
    });
  };
}
