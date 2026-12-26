import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { guides, maintenanceSlugs, packageDocs } from '../scripts/navigation.mjs';

// The two sidebars share the Coding Agents group and link to each other.
export const onRequest = defineRouteMiddleware(async (context, next) => {
  await next();
  const route = context.locals.starlightRoute;
  const slug = route.locale ? route.id.replace(`${route.locale}/`, '') : route.id;
  const maintenance = maintenanceSlugs.has(slug);
  const base = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}${route.locale ? `${route.locale}/` : ''}`;
  const chinese = route.locale === 'zh-cn';
  const [label, href] = maintenance
    ? [chinese ? '← 返回使用文档' : '← Back to the guides', 'docs/']
    : [chinese ? '集成与维护 →' : 'Integrations & maintenance →', 'docs/guides/api/core-engine-contracts/'];
  const link = {
    type: 'link' as const,
    label,
    href: base + href,
    isCurrent: false,
    badge: undefined,
    attrs: { class: 'area-link' },
  };
  const agents = route.sidebar[guides.length];
  if (agents?.type !== 'group') return;
  const file = (label: string, path: string) => ({
    type: 'link' as const,
    label,
    href: base + path,
    isCurrent: false,
    badge: undefined,
    attrs: {},
  });
  const resources = {
    ...agents,
    entries: [
      ...agents.entries,
      file(chinese ? '文档索引' : 'Docs index', 'llms.txt'),
      file(chinese ? '精简文档' : 'Short docs', 'llms-small.txt'),
      {
        type: 'group' as const,
        label: chinese ? '按包查看' : 'By package',
        collapsed: true,
        badge: undefined,
        entries: packageDocs.map(({ name }) => file(name, `llms/${name}.txt`)),
      },
      file(chinese ? '完整文档' : 'Full docs', 'llms-full.txt'),
    ],
  };
  route.sidebar = maintenance
    ? [link, ...route.sidebar.slice(guides.length + 1), resources]
    : [...route.sidebar.slice(0, guides.length), resources, link];
});
