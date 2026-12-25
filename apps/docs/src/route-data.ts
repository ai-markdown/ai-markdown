import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { guides, maintenanceSlugs } from '../scripts/navigation.mjs';

// Application developers and maintainers each get a sidebar with only their own pages.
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
  route.sidebar = maintenance
    ? [link, ...route.sidebar.slice(guides.length)]
    : [...route.sidebar.slice(0, guides.length), link];
});
