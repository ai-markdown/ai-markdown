import { Buffer } from 'node:buffer';
import { locales } from '../src/i18n/config.mjs';
import { agents, archiveSlugs, guides, maintenance, packageDocs, sidebar } from './navigation.mjs';

const introduction = {
  root: {
    description:
      'Render streaming Markdown in React, Vue or Mantine. Use Engine and Core directly for parsing and block planning without a UI framework.',
    usage:
      'For one task, read its Markdown page. See Optional for the essentials (`llms-small.txt`), a package with examples (`llms/<package>.txt`) or all pages (`llms-full.txt`).',
    versions:
      'These docs follow `main` and can include unreleased APIs. Check the exports and types of the installed version.',
    convert: 'To get Markdown from a page URL, remove the query and fragment, then replace the final `/` with `.md`.',
    index: 'Topic index',
    small: 'Short docs',
    withGuides: 'with guides',
    full: 'Full documentation',
    source: 'Source',
    history: 'Release notes and archives',
    warning:
      'These records describe specific versions. Check the current package reference before using older examples.',
  },
  'zh-cn': {
    description:
      '在 React、Vue 或 Mantine 中渲染流式 Markdown。无需 UI 框架时，可直接使用 Engine 和 Core 解析内容、规划区块。',
    usage:
      '解决单个问题，直接读对应的 Markdown 页面。Optional 下有精简文档（`llms-small.txt`）、各包的参考与示例（`llms/<包名>.txt`）和完整文档（`llms-full.txt`）。',
    versions: '文档跟随 `main` 分支，可能包含尚未发布的 API。请核对已安装版本的导出项和类型声明。',
    convert: '从文档页地址中去掉查询参数和锚点，再将末尾的 `/` 换成 `.md`，即可得到对应的文件地址。',
    index: '主题索引',
    small: '精简文档',
    withGuides: '及相关指南',
    full: '完整文档',
    source: '来源',
    history: '版本更新与历史归档',
    warning: '以下记录针对特定版本。使用旧示例前，请核对当前包参考。',
  },
};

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

const topics = sidebar.flatMap((group) => group.items);
const historical = ({ slug }) => slug === 'docs/guides/release-highlights' || archiveSlugs.has(slug);
const essentials = ['quick-start', 'streaming-input', 'engine-and-core', 'url-sanitization'];

export function addCollections(files, base, absolute, render) {
  for (const [locale, config] of Object.entries(locales)) {
    const prefix = locale === 'root' ? '' : `${locale}/`;
    const copy = introduction[locale];
    const name = (item) => (locale === 'root' ? item.label : item.translations[config.lang]);
    const href = (file) => absolute(base + prefix + file);
    const page = (slug) => {
      const file = `${prefix}${slug}.md`;
      if (!files.has(file)) throw new Error(`Missing Markdown page: ${file}`);
      return files.get(file);
    };
    const item = (topic) => {
      const about = summary(page(topic.slug));
      return `- [${name(topic)}](${href(topic.slug + '.md')})${about ? `: ${about}` : ''}`;
    };
    const chapter = ({ slug }, framework) => {
      const content = framework ? render(`${prefix}${slug}.md`, framework) : page(slug);
      return `---\n\n[${copy.source}](${href(slug + '.md')})\n\n${content}`;
    };
    const index = `[${copy.index}](${href('llms.txt')})`;
    const optional = [];
    function collection(file, title, body, contents = '') {
      const text = `# AI Markdown · ${title}\n\n> ${copy.versions}\n\n${index}${contents}\n\n${body.join('\n')}`;
      files.set(prefix + file, text);
      optional.push(`- [${title}](${href(file)}): ${Math.ceil(Buffer.byteLength(text) / 1000)} kB${contents}`);
    }
    function selection(file, title, guideNames, pkg) {
      const selected = guideNames.map((id) => {
        const slug = `docs/guides/${id}`;
        const topic = topics.find((entry) => entry.slug === slug);
        if (!topic || historical(topic)) throw new Error(`Invalid topic in ${file}: ${slug}`);
        return topic;
      });
      const contents = ` · ${selected.map(name).join(' · ')}`;
      const chapters = pkg ? [pkg, ...selected] : selected;
      collection(
        file,
        title,
        chapters.map((topic) => chapter(topic, pkg?.framework)),
        contents
      );
    }
    selection('llms-small.txt', copy.small, essentials);
    for (const pkg of packageDocs)
      selection(`llms/${pkg.name}.txt`, `@ai-markdown/${pkg.name} ${copy.withGuides}`, pkg.guides, pkg);
    collection('llms-full.txt', copy.full, [
      ...topics.filter((topic) => !historical(topic)).map((topic) => chapter(topic)),
      `---\n\n# ${copy.history}\n\n> ${copy.warning}\n`,
      ...topics.filter(historical).map((topic) => chapter(topic)),
    ]);

    // Readers can skip Optional without downloading overlapping copies of every page.
    const sections = [...guides, agents].map((group) => {
      const current = group.items.filter((topic) => !historical(topic));
      return `## ${name(group)}\n\n${current.map(item).join('\n')}`;
    });
    for (const [other, { label }] of Object.entries(locales)) {
      if (locale === other) continue;
      const translation = absolute(base + (other === 'root' ? '' : other + '/') + 'llms.txt');
      optional.push(`- [${label}](${translation})`);
    }
    optional.push(...maintenance.flatMap((group) => group.items.filter((topic) => !historical(topic)).map(item)));
    optional.push(...topics.filter(historical).map(item));
    sections.push(`## Optional\n\n${optional.join('\n')}`);
    const example = `${base}${prefix}docs/vue`;
    files.set(
      `${prefix}llms.txt`,
      `# AI Markdown\n\n> ${copy.description}\n\n${copy.usage}\n\n${copy.versions}\n\n${copy.convert} \`${example}/\` → \`${example}.md\`\n\n${sections.join('\n\n')}\n`
    );
  }
}
