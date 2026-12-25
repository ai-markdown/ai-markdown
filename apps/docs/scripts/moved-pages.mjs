import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromHtml } from 'hast-util-from-html';
import { visit } from 'unist-util-visit';
import { locales } from '../src/i18n/config.mjs';

const documents = ['docs/guides/documents-and-references', 'docs/guides/api/document-registry'];

const components = [
  'docs/guides/optional-components',
  'docs/guides/code-blocks',
  'docs/guides/diagrams',
  'docs/guides/tables',
  'docs/guides/images',
  'docs/guides/interface-text',
  'docs/guides/component-toolkit',
];

// Former address → the page that replaced it, then any page that took over some of its sections.
export const movedPages = {
  'docs/guides': {
    to: ['docs', 'docs/guides/getting-started', 'docs/guides/troubleshooting', 'docs/guides/api-conventions'],
  },
  'docs/guides/streaming-and-performance': {
    to: ['docs/guides/rendering-and-performance', 'docs/guides/incremental-rendering'],
  },
  'docs/guides/rich-components': { to: components },
  'docs/guides/mantine-code-blocks': { to: components.slice(1), framework: 'mantine' },
  'docs/guides/react-quick-start': { to: ['docs/guides/quick-start'], framework: 'react' },
  'docs/guides/vue-quick-start': { to: ['docs/guides/quick-start'], framework: 'vue' },
  'docs/guides/react-mantine-quick-start': { to: ['docs/guides/quick-start'], framework: 'mantine' },
  'docs/guides/cross-chunk-coordination': { to: documents, framework: 'react' },
  'docs/guides/vue-documents': { to: documents, framework: 'vue' },
  'docs/guides/streaming-chat-example': { to: ['docs/guides/chat'], framework: 'react' },
  'docs/guides/vue-streaming': { to: ['docs/guides/chat', 'docs/guides/smooth-streaming'], framework: 'vue' },
  'docs/guides/vue-customization': { to: ['docs/guides/custom-components'], framework: 'vue' },
};

export function pageIds(html) {
  const ids = new Set();
  visit(fromHtml(html), 'element', ({ properties }) => {
    if (properties.id) ids.add(properties.id);
  });
  return ids;
}

const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');

export function redirectPage(target, sections) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI Markdown</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${target.split('?')[0]}">
<script>
const sections = ${json(sections)};
let id = location.hash.slice(1);
try { id = decodeURIComponent(id); } catch {}
location.replace((Object.hasOwn(sections, id) ? sections[id] : ${json(target)}) + location.hash);
</script>
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript>
</head><body><p><a href="${target}">${target}</a></p></body></html>
`;
}

// A plain redirect would drop the fragment, and with it the section a reader was sent to.
export function movedPagesIntegration(base) {
  return {
    name: 'ai-markdown-moved-pages',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const dist = fileURLToPath(dir);
        for (const locale of Object.keys(locales)) {
          const prefix = locale === 'root' ? '' : `${locale}/`;
          for (const [from, { to, framework }] of Object.entries(movedPages)) {
            const address = (page) => `${base}${prefix}${page}/${framework ? `?framework=${framework}` : ''}`;
            const ids = to.map((page) => pageIds(readFileSync(resolve(dist, prefix + page, 'index.html'), 'utf8')));
            const sections = {};
            to.slice(1).forEach((page, i) => {
              for (const id of ids[i + 1]) if (!ids[0].has(id)) sections[id] ??= address(page);
            });
            const output = resolve(dist, prefix + from);
            mkdirSync(output, { recursive: true });
            writeFileSync(resolve(output, 'index.html'), redirectPage(address(to[0]), sections));
          }
        }
      },
    },
  };
}
