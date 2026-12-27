import { posix, relative } from 'node:path';
import { visit } from 'unist-util-visit';
import { generated, pages, repo } from './content.mjs';

export function normalizeBase(base = '/') {
  if (!base.startsWith('/') || /[?#\\]/.test(base))
    throw new Error('DOCS_BASE must be a URL pathname, e.g. /preview/docs/');
  return `${base.replace(/\/+$/, '')}/`;
}

export function rewriteUrl(url, source, entries, base = '/', locale = '') {
  const localizedBase = `${normalizeBase(base)}${locale ? `${locale}/` : ''}`;
  if (url.startsWith('english:')) return `${normalizeBase(base)}${url.slice('english:'.length)}`;
  const publicSite = 'https://ai-markdown.github.io/';
  // A translation may link to its own locale on the public site; that is the
  // same page the unprefixed URL localizes to.
  const localizedSite = locale ? `${publicSite}${locale}/` : publicSite;
  const site = url.startsWith(localizedSite) ? localizedSite : publicSite;
  if (
    url === site ||
    url.startsWith(`${site}docs/`) ||
    url.startsWith(`${site}examples/`) ||
    (url.startsWith(site) && /^llms(?:-(?:small|full)|\/[\w-]+)?\.txt$/.test(url.slice(site.length)))
  )
    return `${localizedBase}${url.slice(site.length)}`;
  if (url === 'examples:') return `${localizedBase}examples/`;
  const prefix = `${repo}/blob/main/`;
  const absoluteRepo = url.startsWith(prefix);
  if (!absoluteRepo && /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\/)/i.test(url)) return url;
  const [, pathname, suffix] = (absoluteRepo ? url.slice(prefix.length) : url).match(/^([^?#]*)(.*)$/s);
  if (!pathname) return url;
  const target = absoluteRepo
    ? decodeURI(pathname)
    : posix.normalize(posix.join(posix.dirname(source), decodeURI(pathname)));
  const page = entries.find((entry) => entry.source === target || entry.aliases?.includes(target));
  if (page) return `${normalizeBase(base)}${page.slug ? `${page.slug}/` : ''}${suffix}`;
  const publicPrefix = 'apps/docs/public/';
  if (target.startsWith(publicPrefix)) return `${normalizeBase(base)}${target.slice(publicPrefix.length)}${suffix}`;
  if (absoluteRepo) return url;
  return `${repo}/blob/main/${target}${suffix}`;
}

// A link names the English source. In a translation it leads to the page in the same language.
export function localizedEntries(entries, locale) {
  if (!locale) return entries;
  return entries
    .map((entry) => ({ ...entry, source: entry.canonicalSource || entry.source }))
    .sort((a, b) => Number(b.locale === locale) - Number(a.locale === locale));
}

// Transform rendered links, including raw HTML anchors and reference links;
// fenced examples are text nodes and remain byte-for-byte untouched.
export function repositoryLinks({ base = '/' } = {}) {
  return (tree, file) => {
    const entries = pages();
    const slug = relative(generated, file.path)
      .replaceAll('\\', '/')
      .replace(/\.md$/, '')
      .replace(/^index$/, '');
    const page = entries.find((entry) => entry.slug === slug);
    if (!page) return;
    const candidates = localizedEntries(entries, page.locale);
    visit(tree, 'element', (node) => {
      for (const key of ['href', 'src']) {
        if (typeof node.properties[key] === 'string') {
          node.properties[key] = rewriteUrl(
            node.properties[key],
            page.canonicalSource || page.source,
            candidates,
            base,
            page.locale || ''
          );
        }
      }
    });
  };
}
