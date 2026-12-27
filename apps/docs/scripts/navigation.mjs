// Reader-facing navigation is shared by both locales. Slugs remain stable.
function page(slug, label, chinese) {
  return { slug, label, translations: { 'zh-CN': chinese } };
}

function group(label, chinese, items, collapsed = true) {
  return { label, translations: { 'zh-CN': chinese }, items, collapsed };
}

const guide = (name, label, chinese) => page(`docs/guides/${name}`, label, chinese);

// Two reading areas share one site. A page shows only the sidebar of its own area.
// Each package has one sidebar reference. Its text export also includes these guides.
const rendering = ['quick-start', 'streaming-input'];
const standalone = ['engine-and-core', 'api/core-engine-contracts'];
export const packageDocs = [
  {
    name: 'react',
    slug: 'docs/react',
    framework: 'React',
    guides: [...rendering, 'api/react-props', 'api/react-hooks'],
  },
  { name: 'vue', slug: 'docs/vue', framework: 'Vue', guides: rendering },
  {
    name: 'react-mantine',
    slug: 'docs/react/mantine',
    framework: 'React + Mantine',
    guides: [...rendering, 'api/react-props'],
  },
  { name: 'styles', slug: 'docs/styles', guides: ['custom-typography', 'design-tokens'] },
  { name: 'core', slug: 'docs/core', guides: standalone },
  { name: 'engine', slug: 'docs/engine', guides: standalone },
  { name: 'rehype-katex', slug: 'docs/plugins/rehype-katex', guides: ['markdown-features'] },
  { name: 'remark-mark-highlight', slug: 'docs/plugins/highlight', guides: ['markdown-features'] },
  { name: 'code-language-detector', slug: 'docs/plugins/code-language-detector', guides: ['language-detection-rules'] },
];

export const guides = [
  group(
    'Getting started',
    '入门',
    [
      page('docs', 'Introduction', '介绍'),
      guide('quick-start', 'Quick start', '快速开始'),
      guide('chat', 'Streaming chat', '流式聊天'),
      guide('engine-and-core', 'Engine and Core without a framework', '独立使用 Engine 和 Core'),
      guide('framework-transition', 'Migration', '迁移'),
      guide('troubleshooting', 'FAQ', '常见问题'),
    ],
    false
  ),
  group(
    'Packages',
    '包',
    [
      guide('getting-started', 'Overview', '概览'),
      ...packageDocs.map(({ slug, name }) => page(slug, `@ai-markdown/${name}`, `@ai-markdown/${name}`)),
    ],
    false
  ),
  group(
    'Streaming',
    '流式输出',
    [
      guide('streaming-input', 'Streaming input', '流式输入'),
      guide('reading-sse', 'Read SSE', '读取 SSE'),
      guide('smooth-streaming', 'Smooth output', '平滑输出'),
      guide('streaming-cursor', 'Streaming cursor', '流式光标'),
      guide('incomplete-markdown', 'Incomplete Markdown', '不完整的 Markdown'),
      guide('documents-and-references', 'Split rendering', '分段渲染'),
    ],
    false
  ),
  group(
    'Content',
    '内容',
    [
      guide('markdown-features', 'Markdown and math', 'Markdown 语法与公式'),
      guide('code-blocks', 'Code blocks', '代码块'),
      guide('diagrams', 'Diagrams', '图表'),
      guide('tables', 'Tables', '表格'),
      guide('images', 'Images', '图片'),
      guide('optional-components', 'Optional components', '可选组件'),
      guide('cjk-typography', 'CJK typography', '中日韩排版'),
    ],
    false
  ),
  group(
    'Customization',
    '自定义',
    [
      guide('configuration', 'Configuration', '配置'),
      guide('custom-typography', 'Styling', '样式'),
      guide('design-tokens', 'Design tokens', '设计变量'),
      guide('custom-components', 'Custom components', '自定义组件'),
      guide('metadata-context', 'Metadata', '元数据'),
      guide('content-preprocessors', 'Content preprocessing', '内容预处理'),
      guide('interface-text', 'Localization and accessibility', '本地化与无障碍'),
    ],
    false
  ),
  group(
    'Production',
    '部署',
    [
      guide('url-sanitization', 'Links and HTML safety', '链接与 HTML 安全'),
      guide('react-ssr', 'React server rendering', 'React 服务端渲染'),
      guide('vue-ssr', 'Vue server rendering', 'Vue 服务端渲染'),
      guide('rendering-and-performance', 'Performance', '性能'),
    ],
    false
  ),
  group('Reference', '参考', [
    guide('api/react-props', 'React props', 'React props'),
    guide('api/react-hooks', 'React hooks', 'React Hooks'),
    guide('typescript-generics', 'React types', 'React 类型'),
    guide('api/document-registry', 'Shared references', '共享引用'),
    guide('api-conventions', 'API conventions', 'API 约定'),
    guide('verification', 'Validation and measurements', '验证与实测'),
    guide('release-highlights', 'Release notes', '版本更新'),
  ]),
];

const archives = 'Archives';

// For readers who build on the lower-level packages or maintain this repository.
export const maintenance = [
  group(
    'Build an integration',
    '构建集成',
    [
      guide('api/core-engine-contracts', 'Core & Engine contracts', 'Core 与 Engine 契约'),
      guide('component-toolkit', 'Component toolkit', '组件开发工具'),
      guide('incremental-rendering', 'Incremental rendering', '增量渲染'),
      guide('building-an-adapter', 'Framework adapters', '开发框架适配器'),
      guide('extending-via-subpackage', 'React integrations', '开发 React 集成'),
      guide('language-detection-rules', 'Language detection rules', '语言检测规则'),
    ],
    false
  ),
  group(
    'Maintain the repository',
    '维护仓库',
    [
      guide('development-commands', 'Development commands', '开发命令'),
      guide('architecture', 'Architecture', '内部架构'),
      guide('documentation-site', 'Documentation site', '文档维护与部署'),
      guide('releasing', 'Release process', '发布流程'),
      guide('benchmarking', 'Benchmarks', '性能测试'),
      guide('core-testing', 'Core tests', 'Core 测试'),
      guide('soak-coverage', 'Soak coverage', 'soak 测试覆盖'),
    ],
    false
  ),
  group(archives, '归档', [
    guide('migrating-to-v2', 'Upgrading from 1.x', '从 1.x 升级'),
    guide('releasing-3.0', '3.0 release review', '3.0 验收记录'),
    guide('benchmark', '1.x measurements', '1.x 性能记录'),
  ]),
];

// Both sidebars expose the same overview. route-data.ts adds direct file links for the current locale.
export const agents = group('Coding Agents', 'AI 编程助手', [guide('coding-agents', 'Overview', '概览')], false);
export const sidebar = [...guides, agents, ...maintenance];

function pagesIn(items) {
  return items.flatMap((item) => (item.items ? pagesIn(item.items) : [item]));
}

const links = new Map(pagesIn(sidebar).map((item) => [item.slug, item]));
export const maintenanceSlugs = new Set(pagesIn(maintenance).map((item) => item.slug));

// Sidebars group topics by task. Pagination follows short, reversible sequences.
// A branching choice (such as a framework) belongs in the body of the guide.
const paths = new Map();
function readingPath(...topics) {
  topics.forEach((topic, i) => {
    if (!links.has(topic) || paths.has(topic)) throw new Error(`Unknown or repeated topic: ${topic}`);
    paths.set(topic, [topics[i - 1] ?? false, topics[i + 1] ?? false]);
  });
}

readingPath(
  'docs',
  'docs/guides/quick-start',
  'docs/guides/chat',
  'docs/guides/streaming-input',
  'docs/guides/reading-sse'
);
readingPath(
  'docs/guides/smooth-streaming',
  'docs/guides/streaming-cursor',
  'docs/guides/incomplete-markdown',
  'docs/guides/documents-and-references',
  'docs/guides/api/document-registry'
);
readingPath(
  'docs/guides/markdown-features',
  'docs/guides/code-blocks',
  'docs/guides/diagrams',
  'docs/guides/tables',
  'docs/guides/images',
  'docs/guides/optional-components'
);
readingPath(
  'docs/guides/configuration',
  'docs/guides/custom-typography',
  'docs/guides/design-tokens',
  'docs/guides/custom-components',
  'docs/guides/metadata-context',
  'docs/guides/content-preprocessors',
  'docs/guides/interface-text'
);
readingPath(
  'docs/react',
  'docs/guides/api/react-props',
  'docs/guides/api/react-hooks',
  'docs/guides/typescript-generics'
);
readingPath('docs/guides/release-highlights', 'docs/guides/framework-transition');
readingPath('docs/guides/api/core-engine-contracts', 'docs/guides/building-an-adapter');
readingPath('docs/guides/development-commands', 'docs/guides/architecture');
readingPath('docs/guides/core-testing', 'docs/guides/soak-coverage');

export function readingNavigation(slug, locale, base = '/') {
  const canonical = locale ? slug.replace(`${locale}/`, '') : slug;
  const path = paths.get(canonical);
  // Standalone references and archived records must not fall through to sidebar order.
  if (!path) return links.has(canonical) ? { prev: false, next: false } : {};
  const link = (target) => {
    if (target === false) return false;
    const item = links.get(target);
    if (!item) throw new Error(`Unknown reading-path target: ${target}`);
    return {
      label: locale === 'zh-cn' ? item.translations['zh-CN'] : item.label,
      link: `${base}${locale ? `${locale}/` : ''}${target}/`,
    };
  };
  return { prev: link(path[0]), next: link(path[1]) };
}

// Release notes and repository pages mention every feature. Guides come first in the search results.
export function searchWeight(id) {
  const slug = id.replace(/^zh-cn\//, '');
  return maintenanceSlugs.has(slug) || slug === 'docs/guides/release-highlights' ? '0.1' : undefined;
}

/** Archives describe old versions, so the site search leaves them out. */
export const archiveSlugs = new Set(
  pagesIn(maintenance.filter((item) => item.label === archives)).map((item) => item.slug)
);
