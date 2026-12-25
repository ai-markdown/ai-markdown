import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import starlight from '@astrojs/starlight';
import { env } from 'node:process';
import { locales } from './src/i18n/config.mjs';
import { contentIntegration } from './scripts/content.mjs';
import { referenceTables } from './scripts/reference-tables.mjs';
import { frameworkTabs } from './scripts/framework-tabs.mjs';
import { markdownPagesIntegration } from './scripts/markdown-pages.mjs';
import { movedPagesIntegration } from './scripts/moved-pages.mjs';
import { sidebar } from './scripts/navigation.mjs';
import { normalizeBase, repositoryLinks } from './scripts/links.mjs';

const base = normalizeBase(env.DOCS_BASE);
// Storybook owns its examples and its guide. These documentation addresses were public.
const storybookGuide = 'https://github.com/ai-markdown/ai-markdown/blob/main/apps/storybook-hub/README';
export default defineConfig({
  site: env.DOCS_SITE_URL,
  base,
  trailingSlash: 'always',
  redirects: {
    '/docs/examples': `${base}examples/`,
    '/zh-cn/docs/examples': `${base}zh-cn/examples/`,
    '/docs/guides/storybook': `${storybookGuide}.md`,
    '/zh-cn/docs/guides/storybook': `${storybookGuide}.zh-CN.md`,
  },
  integrations: [
    contentIntegration(),
    movedPagesIntegration(base),
    markdownPagesIntegration(env.DOCS_SITE_URL, base),
    starlight({
      title: 'AI Markdown',
      favicon: '/brand/organization-mark.png',
      defaultLocale: 'root',
      locales,
      components: {
        Header: './src/components/Header.astro',
        Head: './src/components/Head.astro',
        Hero: './src/components/Hero.astro',
        MarkdownContent: './src/components/MarkdownContent.astro',
        PageTitle: './src/components/PageTitle.astro',
        SiteTitle: './src/components/SiteTitle.astro',
        LanguageSelect: './src/components/LanguageSelect.astro',
      },
      description: 'Markdown rendering for React and Vue: installation, streaming, customization and adapter APIs.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/ai-markdown/ai-markdown' }],
      customCss: ['./src/styles/custom.css'],
      // Long lines wrap with their indentation, so no code block needs a horizontal scrollbar.
      expressiveCode: { defaultProps: { wrap: true } },
      routeMiddleware: './src/route-data.ts',
      sidebar,
    }),
  ],
  markdown: {
    processor: unified({
      rehypePlugins: [rehypeRaw, frameworkTabs, referenceTables, [repositoryLinks, { base }]],
    }),
  },
});
