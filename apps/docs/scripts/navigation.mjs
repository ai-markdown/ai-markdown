// Reader-facing navigation is shared by both locales. Slugs remain stable.
function page(slug, label, chinese) {
  return { slug, label, translations: { 'zh-CN': chinese } };
}

function group(label, chinese, items, collapsed = true) {
  return { label, translations: { 'zh-CN': chinese }, items, collapsed };
}

const guide = (name, label, chinese) => page(`docs/guides/${name}`, label, chinese);

export const sidebar = [
  group(
    'Start here',
    '开始',
    [
      page('docs', 'Your first Markdown answer', '从一条 Markdown 回答开始'),
      page('docs/examples', 'Interactive examples', '交互示例'),
      guide('verification', 'Validation & measurements', '验证与实测'),
      guide('react-quick-start', 'React quick start', 'React 快速开始'),
      guide('vue-quick-start', 'Vue quick start', 'Vue 快速开始'),
      guide('react-mantine-quick-start', 'React + Mantine quick start', 'React + Mantine 快速开始'),
      page('docs/guides', 'Find a guide by task', '按任务查找'),
    ],
    false
  ),
  group(
    'Stream an answer',
    '流式回答',
    [
      guide('streaming-input', 'Deltas, snapshots & cancellation', '增量、快照、完成与取消'),
      guide('reading-sse', 'Read SSE events', '读取 SSE 事件'),
      guide('streaming-chat-example', 'React chat over SSE', 'React 接入 SSE 聊天'),
      guide('vue-streaming', 'Vue chat over SSE & smooth output', 'Vue 接入 SSE 聊天与平滑输出'),
      guide('smooth-streaming', 'React smooth streaming', 'React 平滑输出与显示完成'),
      guide('streaming-cursor', 'Streaming cursor', '流式光标'),
      guide('documents-and-references', 'Shared documents & references', '分段与共享引用'),
      guide('cross-chunk-coordination', 'React document coordination', 'React 协调多段正文'),
      guide('vue-documents', 'Vue document coordination', 'Vue 协调多段正文'),
    ],
    false
  ),
  group('Content & styling', '内容与样式', [
    guide('configuration', 'Configure rendering', '配置渲染'),
    guide('markdown-features', 'Markdown syntax', 'Markdown 语法'),
    guide('cjk-typography', 'CJK & mixed-language text', '中日韩与混合排版'),
    guide('content-preprocessors', 'Content preprocessing', '内容预处理'),
    guide('rich-components', 'Tables, images, code & diagrams', '表格、图片、代码与图表'),
    guide('mantine-code-blocks', 'Mantine highlighting & diagrams', 'Mantine 高亮、图表与独立入口'),
    guide('custom-components', 'React custom components', 'React 自定义组件'),
    guide('vue-customization', 'Vue components & styles', 'Vue 组件与样式'),
    guide('metadata-context', 'React metadata', 'React 元数据'),
    guide('custom-typography', 'Custom typography', '自定义排版'),
    guide('design-tokens', 'CSS design tokens', 'CSS 设计变量'),
  ]),
  group('Production', '上线', [
    guide('url-sanitization', 'Links & HTML safety', '链接与 HTML 安全'),
    guide('react-ssr', 'React SSR & hydration', 'React SSR 与水合'),
    guide('vue-ssr', 'Vue SSR & lifecycle', 'Vue SSR 与生命周期'),
    guide('rendering-and-performance', 'Measure rendering costs', '测量应用的渲染开销'),
    guide('streaming-and-performance', 'React incremental rendering', 'React 增量渲染'),
  ]),
  group('Packages & API', '包与 API', [
    guide('getting-started', 'Packages & compatibility', '选择包与核对兼容性'),
    guide('api-conventions', 'API stability & conventions', 'API 稳定性与约定'),
    group('React & integrations', 'React 与集成', [
      page('docs/react', 'React components & imports', 'React 组件与导入入口'),
      guide('api/react-props', 'React props', 'React props'),
      guide('api/react-hooks', 'React hooks & providers', 'React Hooks 与 Provider'),
      guide('typescript-generics', 'React TypeScript types', 'React TypeScript 类型'),
      page('docs/react/mantine', 'React + Mantine API', 'React + Mantine API'),
    ]),
    page('docs/vue', 'Vue props, events, slots & composables', 'Vue 属性、事件、插槽与组合式函数'),
    page('docs/styles', 'Styles & CSS imports', 'Styles 样式入口与组合'),
    page('docs/core', 'Core sessions & component tools', 'Core 会话与组件工具'),
    page('docs/engine', 'Engine pipeline & plugins', 'Engine 处理管线与插件'),
    group('Standalone plugins & tools', '独立插件与工具', [
      page('docs/plugins/rehype-katex', 'rehype-katex', 'rehype-katex 公式插件'),
      page('docs/plugins/highlight', 'remark-mark-highlight', 'remark-mark-highlight 标记语法'),
      page('docs/plugins/code-language-detector', 'code-language-detector', 'code-language-detector 语言探测'),
    ]),
  ]),
  group('Troubleshooting & upgrades', '排查与升级', [
    guide('troubleshooting', 'Troubleshooting', '常见问题排查'),
    guide('framework-transition', 'Package & Vue plugin migration', '迁移包名与 Vue 插件入口'),
    guide('release-highlights', 'Release notes', '发布历史与未发布变化'),
    guide('migrating-to-v2', 'Archive: upgrading from 1.x', '从 1.x 升级（归档）'),
  ]),
  group('Extensions & contributions', '扩展与贡献', [
    group(
      'Build an integration',
      '开发新集成',
      [
        guide('api/core-engine-contracts', 'Core & Engine contracts', 'Core 与 Engine 契约'),
        guide('building-an-adapter', 'Framework adapters', '开发框架适配器'),
        guide('extending-via-subpackage', 'React integrations', '开发 React 集成'),
      ],
      false
    ),
    group('Maintain & release', '维护与发布', [
      guide('development-commands', 'Development commands', '开发命令'),
      guide('architecture', 'Architecture', '内部架构'),
      guide('documentation-site', 'Documentation & deployment', '文档维护与部署'),
      guide('storybook', 'Storybook development', 'Storybook 开发'),
      guide('releasing', 'Release process', '发布流程'),
    ]),
    group('Run checks', '运行验证', [
      guide('benchmarking', 'Run benchmarks', '运行性能测试'),
      guide('core-testing', 'Core tests', 'Core 测试'),
      guide('soak-coverage', 'Soak coverage', 'soak 测试覆盖'),
    ]),
    group('Archives', '历史档案', [
      guide('releasing-3.0', '3.0 release review', '3.0 验收记录'),
      guide('benchmark', '1.x measurements', '1.x 性能记录'),
    ]),
  ]),
];

function pagesIn(items) {
  return items.flatMap((item) => (item.items ? pagesIn(item.items) : [item]));
}

const links = new Map(pagesIn(sidebar).map((item) => [item.slug, item]));

// Sidebars group topics by task. Pagination follows short, reversible sequences.
// A branching choice (such as a framework) belongs in the body of the guide.
const paths = new Map();
function readingPath(...topics) {
  topics.forEach((topic, i) => {
    if (!links.has(topic) || paths.has(topic)) throw new Error(`Unknown or repeated topic: ${topic}`);
    paths.set(topic, [topics[i - 1] ?? false, topics[i + 1] ?? false]);
  });
}

readingPath('docs', 'docs/examples', 'docs/guides/verification');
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
  'docs/guides/cjk-typography',
  'docs/guides/content-preprocessors',
  'docs/guides/rich-components'
);
readingPath('docs/styles', 'docs/guides/custom-typography', 'docs/guides/design-tokens');
readingPath('docs/guides/getting-started', 'docs/guides/api-conventions');
readingPath('docs/guides/troubleshooting', 'docs/guides/framework-transition', 'docs/guides/release-highlights');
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
