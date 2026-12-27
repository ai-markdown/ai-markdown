import { channel } from 'node:diagnostics_channel';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Server } from 'node:http';
import { dirname, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import { pages, root, withoutReadmeHeader } from './content.mjs';
import { FRAMEWORKS } from './framework-tabs.mjs';
import { localizedEntries, rewriteUrl } from './links.mjs';
import { addCollections } from './llms.mjs';

// Applies `text` to everything outside fenced code, and `link` to each link target there.
function outsideCode(markdown, text, link, framework) {
  let fence;
  let inTabs = false;
  let found = false;
  let skip = false;
  const lines = [];
  for (const line of markdown.split('\n')) {
    const [, mark] = line.match(/^\s*(`{3,}|~{3,})/) ?? [];
    if (fence || mark) {
      if (!fence) fence = mark;
      else if (mark?.startsWith(fence) && line.trim() === mark) fence = undefined;
      if (!skip) lines.push(line);
      continue;
    }
    // Only explicit framework tabs may be filtered. A missing example must fail the build.
    if (framework) {
      const label = line.trim();
      if (label === '<!-- framework-tabs -->') {
        inTabs = true;
        found = false;
      } else if (label === '<!-- /framework-tabs -->') {
        if (!found) throw new Error(`Missing ${framework} example in ${markdown.split('\n', 1)[0]}`);
        inTabs = skip = false;
      } else if (inTabs && FRAMEWORKS.some((name) => label === `**${name}**`)) {
        skip = label !== `**${framework}**`;
        if (!skip) found = true;
      }
    }
    if (skip) continue;
    const next = text(line);
    if (next === undefined || (next === '' && lines.at(-1) === '')) continue;
    lines.push(
      next
        // Skip inline code before matching either Markdown or HTML links.
        .replace(/(`+)(?!`).*?[^`]\1(?!`)|(?<=\]\()[^)\s]+|(?<=\s(?:href|src)=")[^"]+(?=")/g, (match, ticks) =>
          ticks ? match : link(match)
        )
        .replace(/^(\s*\[[^\]]+\]:\s+)(\S+)/, (_, open, url) => open + link(url))
    );
  }
  if (inTabs) throw new Error('Unclosed framework tabs');
  return `${lines.join('\n').trim()}\n`;
}

/** The source of a page without its compatibility anchors, with links that work outside the site. */
export function pageMarkdown(markdown, resolveLink, framework) {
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
    resolveLink,
    framework
  );
}

function pageSource({ source }) {
  const [title, ...body] = readFileSync(resolve(root, source), 'utf8').split('\n');
  return `${title}\n\n${withoutReadmeHeader(body.join('\n'))}`;
}

export function markdownFiles(site, base) {
  const entries = pages();
  const files = new Map();
  const render = new Map();
  const absolute = (path) => (site && path.startsWith('/') ? new URL(path, site).href : path);
  for (const page of entries) {
    const candidates = localizedEntries(entries, page.locale);
    const source = page.canonicalSource || page.source;
    const link = (url) =>
      url.startsWith('#')
        ? absolute(`${base}${page.slug}/${url}`)
        : absolute(rewriteUrl(url, source, candidates, base, page.locale || ''));
    const markdown = pageSource(page);
    const file = `${page.slug}.md`;
    render.set(file, (framework) => pageMarkdown(markdown, link, framework));
    files.set(file, render.get(file)());
  }
  addCollections(files, base, absolute, (file, framework) => render.get(file)(framework));
  return files;
}

function textType(path) {
  if (path.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (path.endsWith('.txt')) return 'text/plain; charset=utf-8';
}

// Astro omits user Vite plugins from static preview. Attach to that HTTP server
// once, before it starts accepting requests. Ignore Vite's TCP port probes.
function previewTextHeaders(config, base) {
  const listening = channel('tracing:net.server.listen:asyncStart');
  function attach({ server, options }) {
    if (!(server instanceof Server) || (config.server.port && options.port !== config.server.port)) return;
    listening.unsubscribe(attach);
    server.prependListener('request', (request, response) => {
      const path = request.url.split('?', 1)[0];
      if (!path.startsWith(base)) return;
      const file = path.slice(base.length);
      const type = textType(file);
      if (!type || !/^(?:zh-cn\/)?(?:docs[./]|llms[./-])/.test(file)) return;
      const target = new URL(file, config.outDir);
      if (target.href.startsWith(config.outDir.href) && existsSync(target)) response.setHeader('Content-Type', type);
    });
  }
  listening.subscribe(attach);
}

export function markdownPagesIntegration(site, base) {
  return {
    name: 'ai-markdown-markdown-pages',
    hooks: {
      'astro:config:setup': ({ command, config }) => {
        if (command === 'preview') previewTextHeaders(config, base);
      },
      'astro:server:setup': ({ server }) => {
        let files;
        server.watcher.on('all', (_, path) => {
          if (path.endsWith('.md')) files = undefined;
        });
        server.middlewares.use((req, res, next) => {
          // Astro has already stripped the deployment base and added a trailing slash to req.url.
          const path = (req.originalUrl ?? req.url).split('?', 1)[0];
          const type = textType(path);
          if (!type || !['GET', 'HEAD'].includes(req.method) || !path.startsWith(base)) return next();
          files ??= markdownFiles(site || server.resolvedUrls?.local?.[0], base);
          const content = files.get(path.slice(base.length));
          if (!content) return next();
          res.setHeader('Content-Type', type);
          res.setHeader('Cache-Control', 'no-cache');
          res.end(req.method === 'HEAD' ? undefined : content);
        });
      },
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
