import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { locales } from '../src/i18n/config.mjs';
import { pages, root, withoutReadmeHeader } from './content.mjs';
import { localizedEntries, rewriteUrl } from './links.mjs';
import { guides, maintenance } from './navigation.mjs';

const introduction = {
  root: [
    'Show a growing Markdown answer in React or Vue: streamed text, code, tables, formulas and diagrams.',
    'Every link below opens Markdown. To convert a documentation URL, remove the query string and fragment, then replace the final `/` with `.md`.',
    'Optional',
  ],
  'zh-cn': [
    '在 React 或 Vue 中显示正在生成的 Markdown 回答：流式文字、代码、表格、公式和图表。',
    '以下链接均指向 Markdown 文件。从文档页地址中去掉查询参数和锚点，再将末尾的 `/` 换成 `.md`，即可得到对应的文件地址。',
    'Optional',
  ],
};

// Applies `text` to everything outside fenced code, and `link` to each link target there.
function outsideCode(markdown, text, link) {
  let fence;
  const lines = [];
  for (const line of markdown.split('\n')) {
    const [, mark] = line.match(/^\s*(`{3,}|~{3,})/) ?? [];
    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = undefined;
      lines.push(line);
    } else {
      fence = mark;
      const next = mark ? line : text(line);
      if (next === undefined) continue;
      lines.push(
        mark
          ? next
          : next
              // Skip inline code before matching either Markdown or HTML links.
              .replace(/(`+)(?!`).*?[^`]\1(?!`)|(?<=\]\()[^)\s]+|(?<=\s(?:href|src)=")[^"]+(?=")/g, (match, ticks) =>
                ticks ? match : link(match)
              )
              .replace(/^(\s*\[[^\]]+\]:\s+)(\S+)/, (_, open, url) => open + link(url))
      );
    }
  }
  return `${lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}

/** The source of a page without its compatibility anchors, with links that work outside the site. */
export function pageMarkdown(markdown, resolveLink) {
  let frameworkPaths = false;
  return outsideCode(
    markdown,
    (line) => {
      // Keep the introduction's quick starts usable in readers that omit raw HTML.
      if (line.startsWith('<nav class="framework-paths ')) {
        frameworkPaths = true;
        return;
      }
      if (frameworkPaths && line === '</nav>') {
        frameworkPaths = false;
        return;
      }
      if (frameworkPaths)
        return line.replace(
          /^\s*<a href="([^"]+)"><strong>([^<]+)<\/strong><span>([^<]+)<\/span><\/a>$/,
          '- [$2]($1) · `$3`'
        );
      if (/^\s*(?:<span id="[^"]*"><\/span>\s*)+$/.test(line)) return;
      if (/^\s*<!-- .* -->\s*$/.test(line)) return;
      return line.replace(/\s*<a id="[^"]*" href="#[^"]*" aria-label="[^"]*">#<\/a>/g, '');
    },
    resolveLink
  );
}

/** The first sentence of the first paragraph, as plain text. */
export function summary(markdown) {
  const paragraph = markdown
    .split(/\n{2,}/)
    .slice(1)
    .find((block) => !/^(?:[#<|>]|\[?!\[|```|[-*+] |\d+\. )/.test(block));
  const plain = paragraph
    // A note such as "**Archive.**" introduces the first sentence.
    ?.replace(/^\*\*[^*]+(?:[.。]\*\*\s|\*\*\u3000)/, '')
    .replaceAll('\n', ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)|\*\*/g, '$1');
  return plain?.match(/^.*?(?:[.!?](?=\s|$)|[。！？])/)?.[0] ?? plain ?? '';
}

function pageSource({ source }) {
  const [title, ...body] = readFileSync(resolve(root, source), 'utf8').split('\n');
  return `${title}\n\n${withoutReadmeHeader(body.join('\n'))}`;
}

export function markdownFiles(site, base) {
  const entries = pages();
  const files = new Map();
  const absolute = (path) => (site && path.startsWith('/') ? new URL(path, site).href : path);
  for (const page of entries) {
    const candidates = localizedEntries(entries, page.locale);
    const source = page.canonicalSource || page.source;
    const link = (url) =>
      url.startsWith('#')
        ? absolute(`${base}${page.slug}/${url}`)
        : absolute(rewriteUrl(url, source, candidates, base, page.locale || ''));
    files.set(`${page.slug}.md`, pageMarkdown(pageSource(page), link));
  }
  for (const locale of Object.keys(locales)) {
    const prefix = locale === 'root' ? '' : `${locale}/`;
    const [description, note, optional] = introduction[locale];
    const example = `${base}${prefix}docs/vue`;
    const name = (item) => (locale === 'root' ? item.label : item.translations[locales[locale].lang]);
    const item = (page) => {
      const file = `${prefix}${page.slug}.md`;
      const about = summary(files.get(file));
      return `- [${name(page)}](${absolute(base + file)})${about ? `: ${about}` : ''}`;
    };
    const sections = guides.map((group) => `## ${name(group)}\n\n${group.items.map(item).join('\n')}`);
    // "Optional" is a reserved heading: tools may skip its links when they need less text.
    sections.push(`## ${optional}\n\n${maintenance.flatMap((group) => group.items.map(item)).join('\n')}`);
    files.set(
      `${prefix}llms.txt`,
      `# AI Markdown\n\n> ${description}\n\n${note} \`${example}/\` → \`${example}.md\`\n\n${sections.join('\n\n')}\n`
    );
  }
  return files;
}

export function markdownPagesIntegration(site, base) {
  return {
    name: 'ai-markdown-markdown-pages',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const dist = fileURLToPath(dir);
        for (const [name, content] of markdownFiles(site, base)) {
          const target = resolve(dist, name);
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, content);
        }
      },
    },
  };
}
