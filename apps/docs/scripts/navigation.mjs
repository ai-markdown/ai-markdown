// Reader-facing navigation is shared by both locales. Slugs remain stable.
function page(slug, label, chinese) {
  return { slug, label, translations: { 'zh-CN': chinese } };
}

function group(label, chinese, items, collapsed = true) {
  return { label, translations: { 'zh-CN': chinese }, items, collapsed };
}

const guide = (name, label, chinese) => page(`docs/guides/${name}`, label, chinese);

// Two reading areas share one site. A page shows only the sidebar of its own area.
// Guides follow one answer from its first text to the finished page.
export const guides = [
  group(
    'Start',
    '开始',
    [
      page('docs', 'Introduction', '介绍'),
      guide('react-quick-start', 'React quick start', 'React 快速开始'),
      guide('vue-quick-start', 'Vue quick start', 'Vue 快速开始'),
      guide('react-mantine-quick-start', 'React + Mantine quick start', 'React + Mantine 快速开始'),
      guide('verification', 'Validation & measurements', '验证与实测'),
      page('docs/guides', 'Find a guide by task', '按任务查找'),
    ],
    false
  ),
  group(
    'Streaming answers',
    '流式回答',
    [
      guide('streaming-input', 'Input, stop & completion', '输入、停止与完成'),
      guide('reading-sse', 'Read SSE', '读取 SSE'),
      guide('streaming-chat-example', 'React chat', 'React 聊天'),
      guide('vue-streaming', 'Vue chat', 'Vue 聊天'),
      guide('smooth-streaming', 'Smooth output', '平滑输出'),
      guide('streaming-cursor', 'Streaming cursor', '流式光标'),
      guide('content-preprocessors', 'Unfinished content', '还没写完的内容'),
      guide('documents-and-references', 'Split answers & shared references', '多段回答与共享引用'),
      guide('cross-chunk-coordination', 'React document coordination', 'React 协调多段正文'),
      guide('vue-documents', 'Vue document coordination', 'Vue 协调多段正文'),
    ],
    false
  ),
  group(
    'Content',
    '内容',
    [
      guide('markdown-features', 'Markdown & math', 'Markdown 语法与公式'),
      guide('code-blocks', 'Code blocks', '代码块'),
      guide('rich-components', 'Diagrams, images & tables', '图表、图片与表格'),
      guide('mantine-code-blocks', 'Mantine code & diagrams', 'Mantine 代码与图表'),
      guide('cjk-typography', 'CJK & mixed-language text', '中日韩排版'),
    ],
    false
  ),
  group('Appearance & behavior', '外观与行为', [
    guide('configuration', 'Configuration', '配置与复用'),
    guide('metadata-context', 'React metadata', 'React 元数据'),
    guide('custom-typography', 'Themes & styles', '主题与样式'),
    guide('design-tokens', 'Design tokens', '设计变量'),
    guide('custom-components', 'React custom components', 'React 自定义组件'),
    guide('vue-customization', 'Vue custom components', 'Vue 自定义组件'),
  ]),
  group('Production', '上线', [
    guide('url-sanitization', 'Links & HTML safety', '链接与 HTML 安全'),
    guide('react-ssr', 'React server rendering', 'React 服务端渲染'),
    guide('vue-ssr', 'Vue server rendering', 'Vue 服务端渲染'),
    guide('rendering-and-performance', 'Performance', '性能'),
    guide('streaming-and-performance', 'React incremental rendering', 'React 增量渲染'),
    guide('troubleshooting', 'Troubleshooting', '常见问题'),
  ]),
  group('API reference', 'API 参考', [
    guide('getting-started', 'Packages & compatibility', '包与兼容性'),
    page('docs/react', 'React components', 'React 组件'),
    guide('api/react-props', 'React props', 'React props'),
    guide('api/react-hooks', 'React hooks & providers', 'React Hooks 与 Provider'),
    guide('typescript-generics', 'React types', 'React 类型'),
    page('docs/react/mantine', 'React + Mantine', 'React + Mantine'),
    page('docs/vue', 'Vue', 'Vue'),
    page('docs/styles', 'Styles', 'Styles 样式'),
    guide('api-conventions', 'API conventions', 'API 约定'),
  ]),
  group('Upgrades', '升级', [
    guide('release-highlights', 'Release notes', '版本更新'),
    guide('framework-transition', 'Migration', '迁移'),
  ]),
];

// For readers who build on the lower-level packages or maintain this repository.
export const maintenance = [
  group(
    'Build an integration',
    '构建集成',
    [
      page('docs/core', 'Core', 'Core'),
      page('docs/engine', 'Engine', 'Engine'),
      guide('api/core-engine-contracts', 'Core & Engine contracts', 'Core 与 Engine 契约'),
      guide('building-an-adapter', 'Framework adapters', '开发框架适配器'),
      guide('extending-via-subpackage', 'React integrations', '开发 React 集成'),
      page('docs/plugins/rehype-katex', 'rehype-katex', 'rehype-katex 公式插件'),
      page('docs/plugins/highlight', 'remark-mark-highlight', 'remark-mark-highlight 标记语法'),
      page('docs/plugins/code-language-detector', 'code-language-detector', 'code-language-detector 语言检测'),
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
  group('Archives', '归档', [
    guide('migrating-to-v2', 'Upgrading from 1.x', '从 1.x 升级'),
    guide('releasing-3.0', '3.0 release review', '3.0 验收记录'),
    guide('benchmark', '1.x measurements', '1.x 性能记录'),
  ]),
];

export const sidebar = [...guides, ...maintenance];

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

readingPath('docs', 'docs/guides/verification');
readingPath('docs/guides', 'docs/guides/streaming-input', 'docs/guides/reading-sse');
readingPath(
  'docs/guides/react-quick-start',
  'docs/guides/streaming-chat-example',
  'docs/guides/smooth-streaming',
  'docs/guides/cross-chunk-coordination',
  'docs/guides/custom-components',
  'docs/guides/metadata-context',
  'docs/guides/react-ssr',
  'docs/guides/streaming-and-performance',
  'docs/react',
  'docs/guides/api/react-props',
  'docs/guides/api/react-hooks',
  'docs/guides/typescript-generics'
);
readingPath(
  'docs/guides/vue-quick-start',
  'docs/guides/vue-streaming',
  'docs/guides/vue-customization',
  'docs/guides/vue-documents',
  'docs/guides/vue-ssr',
  'docs/vue'
);
readingPath('docs/guides/react-mantine-quick-start', 'docs/guides/mantine-code-blocks', 'docs/react/mantine');
readingPath(
  'docs/guides/configuration',
  'docs/guides/markdown-features',
  'docs/guides/code-blocks',
  'docs/guides/rich-components',
  'docs/guides/cjk-typography'
);
readingPath('docs/styles', 'docs/guides/custom-typography', 'docs/guides/design-tokens');
readingPath('docs/guides/getting-started', 'docs/guides/api-conventions');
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
