/* global document, location, navigator, history, clearTimeout, setTimeout, getSelection, matchMedia, ResizeObserver */
import { $, many, tr, adapter as framework, guideUrl } from './ui.js';
import { images } from './render.js';
import hl from 'highlight.js/lib/core';
import { topic, lang } from './cover.js';
import { example } from './samples.js';
import { reportText, smallSheet } from './report.js';
import snippets from './starters.json';
import xml from 'highlight.js/lib/languages/xml';
import ts from 'highlight.js/lib/languages/typescript';

let manager = 'pnpm';
function command() {
  return snippets[framework].install.replace(/^pnpm add/, manager === 'npm' ? 'npm install' : manager + ' add');
}
hl.registerLanguage('xml', xml);
hl.registerLanguage('typescript', ts);
const usageBox = $('#usage-box');
const codeToggle = $('.expand-code');
function fitCode() {
  const open = codeToggle.getAttribute('aria-expanded') === 'true';
  usageBox.classList.toggle('limited', codeExample !== 'basic' && !open);
  codeToggle.hidden = !open && usageBox.scrollHeight <= usageBox.clientHeight + 1;
  codeToggle.textContent = open ? tr('Collapse', '收起') : tr('Expand', '展开全部');
}
codeToggle.onclick = () => {
  codeToggle.setAttribute('aria-expanded', String(codeToggle.getAttribute('aria-expanded') !== 'true'));
  fitCode();
};
const smallCode = matchMedia('(max-width: 496px)');
smallCode.addEventListener('change', () => recipe());
function recipe() {
  const vue = framework === 'Vue';
  let script = snippets[framework].code.replace(
    'export function Answer({ content, streaming = false }: { content: string; streaming?: boolean })',
    'type Props = { content: string; streaming?: boolean };\n\nexport function Answer({ content, streaming = false }: Props)'
  );
  if (smallCode.matches) {
    script = script
      .replace(/^(import AIMarkdown from) /m, '$1\n  ')
      .replace(/^(import) (['"]@ai-markdown\/styles)/m, '$1\n  $2')
      .replace(
        'export function Answer({ content, streaming = false }: Props)',
        'export function Answer({\n  content,\n  streaming = false,\n}: Props)'
      )
      .replace(
        'type Props = { content: string; streaming?: boolean };',
        'type Props = {\n  content: string;\n  streaming?: boolean;\n};'
      )
      .replace(
        'defineProps<{ content: string; streaming?: boolean }>();',
        'defineProps<{\n  content: string;\n  streaming?: boolean;\n}>();'
      )
      .replace(
        'return <AIMarkdown content={content} streaming={streaming} />;',
        'return (\n    <AIMarkdown\n      content={content}\n      streaming={streaming}\n    />\n  );'
      )
      .replace(
        '<AIMarkdown :content="content" :streaming="streaming" />',
        '<AIMarkdown\n    :content="content"\n    :streaming="streaming"\n  />'
      );
  }
  if (codeExample !== 'basic') script = buildExample(codeExample, vue);
  const rich = codeExample === 'engineering' || codeExample === 'report';
  const install = command() + (rich ? ' mermaid@^12.4.1 highlight.js' : '');
  $('.filename').textContent = vue ? 'Answer.vue' : 'Answer.tsx';
  $('#requirements').textContent = vue
    ? tr('Requires Vue 3.5.13 or later in 3.x.', '适用于 Vue 3.5.13 及以上的 3.x 项目。')
    : tr('Requires React 19 and React DOM 19.', '需要 React 19 和 React DOM 19。');
  $('#usage').innerHTML = hl.highlight(script, { language: vue ? 'xml' : 'typescript', ignoreIllegals: true }).value;
  $('#install').replaceChildren(
    ...install.split(' ').flatMap((v, i) => {
      const part = document.createElement('span');
      part.textContent = v;
      return i ? [' ', part] : [part];
    })
  );
  explainExample();
  fitCode();
  many('.managers button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === manager)));
  many('.copy-it').forEach((b) => copyState(b, 'Copy'));
}
function copyState(btn, label) {
  clearTimeout(btn.timer);
  btn.querySelector('use').setAttribute('href', label === 'Copied' ? '#check' : '#copy');
  btn.querySelector('span').textContent = tr(label, { Copied: '已复制', Copy: '复制', Selected: '已选中' }[label]);
  if (label !== 'Copy') btn.timer = setTimeout(() => copyState(btn, 'Copy'), 2200);
}
async function copyValue(btn) {
  const target = $('#' + btn.dataset.copy),
    value = target.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    // Leave the text selected for a manual copy below.
  }
  if (value !== target.textContent) return;
  if (!ok) {
    const section = document.createRange();
    section.selectNodeContents(target);
    getSelection().removeAllRanges();
    getSelection().addRange(section);
  }
  copyState(btn, ok ? 'Copied' : 'Selected');
  const output = btn.closest('.manual')?.querySelector('.copy-status');
  if (output)
    output.textContent = ok
      ? tr('Copied to clipboard.', '已复制到剪贴板。')
      : tr('Text selected. Use the copy shortcut.', '已选中文字，请手动复制。');
}
many('.managers button').forEach(
  (btn) =>
    (btn.onclick = () => {
      manager = btn.textContent;
      recipe();
    })
);
many('.copy-it').forEach((btn) => (btn.onclick = () => copyValue(btn)));
const descriptions = {
  research: tr(
    'Two sections cite one source. The app supplies the search row. Toggle the last section to resolve or withdraw both citations.',
    '两段正文引用同一条来源。应用提供检索行，切换末段即可补上或撤销两处引用。'
  ),
  reasoning: tr(
    'A single Markdown string contains the formula and the table. Include the KaTeX stylesheet for the equation.',
    '把公式和表格放在同一段 Markdown 里。公式需要引入 KaTeX 样式。'
  ),
  engineering: tr(
    'The app supplies the sample result. The registered code block highlights JavaScript and renders a Mermaid preview.',
    '应用提供预设的运行结果。额外注册的代码组件负责 JavaScript 高亮和 Mermaid 预览。'
  ),
  report: tr(
    'A single answer with an exportable table, highlighted JavaScript and a Mermaid diagram. The report text is included.',
    '一条回答展示可导出的表格、JavaScript 高亮和 Mermaid 图表。代码包含报告全文。'
  ),
  chat: tr(
    'Append decoded text to one string. Set done when input stops. Both views receive the same text and the smooth view can finish revealing it.',
    '把已解码的文字追加到同一个字符串。停止接收时将 done 设为真，两种显示方式都保留已收文本，平滑输出会继续显示剩余部分。'
  ),
};
let codeExample = 'basic';
const guides = {
  research: 'documents-and-references',
  reasoning: 'markdown-features',
  engineering: 'diagrams',
  report: 'tables',
  chat: 'smooth-streaming',
};
const stories = {
  research: ['documents-definition-lifecycle--interactive', 'documents-definition-lifecycle--definition-lifecycle'],
  reasoning: ['basics-footnotes-definition-lists--footnotes', 'basics-footnotes-definition-lists--footnotes'],
  engineering: ['customization-diagram-engines--mermaid', 'customization-diagram-engines--mermaid'],
  report: ['customization-rich-components--direct-registration', 'customization-rich-components--direct-registration'],
  chat: ['streaming-smooth-streaming--demo', 'streaming-smooth-streaming--smooth-reveal'],
};
const storyUrl = (k) =>
  document.documentElement.dataset.catalog +
  framework.toLowerCase() +
  '/?path=/story/' +
  (k
    ? stories[k][framework === 'React' ? 0 : 1]
    : framework === 'React'
      ? 'playground--default'
      : 'playground--interactive');
function buildExample(k, v) {
  const rich = k === 'report' || k === 'engineering',
    docs = k === 'research',
    chat = k === 'chat',
    table = k === 'report';
  const parts = chat || table ? [] : example(k, lang).parts;
  const pkg = '@ai-markdown/' + (v ? 'vue' : 'react');
  const imports = ['AIMarkdownStreamingCursor', 'createRemendPreprocessor'];
  if (docs) imports.push('AIMarkdownDocuments');
  if (chat) imports.push('AIMarkdownSmoothStream');
  const output = table ? [reportText] : parts;
  const lines = [
    ...(v
      ? [
          '<script setup lang="ts">',
          ...(docs ? ["import { ref } from 'vue'"] : rich ? ["import { h } from 'vue'"] : []),
        ]
      : ["'use client'", ...(docs ? ["import { useState } from 'react'"] : [])]),
    `import AIMarkdown, {\n  ${imports.join(',\n  ')}\n} from '${pkg}'`,
    "import '@ai-markdown/styles/markdown.css'",
    "import 'katex/dist/katex.min.css'",
    ...(rich
      ? [
          `import { createMarkdownCodeBlock } from '${pkg}/components/code'`,
          ...(table ? [`import { MarkdownTable } from '${pkg}/components/table'`] : []),
          "import '@ai-markdown/styles/components.css'",
          "import hljs from 'highlight.js/lib/core'",
          "import js from 'highlight.js/lib/languages/javascript'",
          "import 'highlight.js/styles/github.css'",
          '',
          "hljs.registerLanguage('js', js)",
          'const components = {',
          ...(table ? ['  table: MarkdownTable,'] : []),
          '  pre: createMarkdownCodeBlock({',
          "    mermaidTheme: 'neutral',",
          '    autoDetectUnknownLanguage: false,',
          '    highlight(code, language) {',
          "      if (language !== 'js' && language !== 'javascript') return code",
          "      const html = hljs.highlight(code, { language: 'js' }).value",
          v
            ? "      return h('span', { innerHTML: html })"
            : '      return <span dangerouslySetInnerHTML={{ __html: html }} />',
          '    }',
          '  })',
          '}',
        ]
      : []),
    '',
    ...(chat ? [] : output.map((p, i) => `const part${i} = ${JSON.stringify(p).replaceAll('<', '\\u003c')}`)),
    ...(docs && v ? ['const ready = ref(false)'] : []),
    ...(chat
      ? [
          'const repair = [createRemendPreprocessor()]',
          'type Props = { text: string; done: boolean }',
          ...(v ? ['defineProps<Props>()'] : []),
        ]
      : []),
    ...(v
      ? ['</script>', '', '<template>']
      : [
          '',
          `export default function Answer(${chat ? '{ text, done }: Props' : ''}) {`,
          ...(docs ? ['  const [ready, setReady] = useState(false)'] : []),
          '  return (',
          '    <>',
        ]),
  ];
  if (!chat)
    lines[lines.findIndex((x) => x.startsWith('import AIMarkdown, '))] = docs
      ? `import AIMarkdown, { AIMarkdownDocuments } from '${pkg}'`
      : `import AIMarkdown from '${pkg}'`;
  const element = (i) =>
    v
      ? `<AIMarkdown :content="part${i}"${docs ? ' document-id="moon" :document-index="' + i + '"' : ''}${rich ? ' :custom-components="components"' : ''} />`
      : `<AIMarkdown content={part${i}}${docs ? ' documentId="moon" documentIndex={' + i + '}' : ''}${rich ? ' customComponents={components}' : ''} />`;
  const body = [];
  if (chat) {
    for (const [component, title] of [
      ['AIMarkdown', tr('As received', '即时')],
      ['AIMarkdownSmoothStream', tr('Smooth', '平滑')],
    ]) {
      body.push(
        '<h3>' + title + '</h3>',
        '<' + component,
        ...(v
          ? [
              '  :content="text"',
              '  :streaming="!done"',
              '  :streaming-cursor="AIMarkdownStreamingCursor"',
              '  :content-preprocessors="done ? undefined : repair"',
            ]
          : [
              '  content={text}',
              '  streaming={!done}',
              '  streamingCursor={AIMarkdownStreamingCursor}',
              '  contentPreprocessors={done ? undefined : repair}',
            ]),
        '/>'
      );
    }
  } else if (docs) {
    body.push(
      '<AIMarkdownDocuments>',
      '  ' + element(0),
      v ? '  <button @click="ready = !ready">' : '  <button onClick={() => setReady(!ready)}>',
      '    ' + tr('Toggle search result', '切换检索结果'),
      '  </button>',
      '  ' + element(1),
      v ? '  ' + element(2).replace('<AIMarkdown', '<AIMarkdown v-if="ready"') : '  {ready && ' + element(2) + '}',
      '</AIMarkdownDocuments>'
    );
  } else {
    body.push(element(0));
    if (k === 'engineering') body.push('<p>“Moon Phases” → “moon-phases”</p>', element(1));
  }
  return [
    ...lines,
    ...body.map((l) => (v ? '  ' : '      ') + l),
    ...(v ? ['</template>'] : ['    </>', '  )', '}']),
  ].join('\n');
}

function explainExample() {
  const k = codeExample,
    basic = k === 'basic';
  const brief = $('#brief');
  brief.textContent = basic
    ? tr(
        'Pass the full text so far as content. Set streaming to true as it arrives and false when it ends or stops.',
        '将已收到的完整文本传给 content。接收时将 streaming 设为 true，结束或停止时设为 false。'
      )
    : descriptions[k];
  if (basic) {
    const words = brief.textContent.split(/\b(content|streaming|true|false)\b/);
    brief.replaceChildren(
      ...words.map((word, i) => {
        if (!(i % 2)) return word;
        const tag = document.createElement('code');
        tag.textContent = word;
        return tag;
      })
    );
  }
  if (k === 'reasoning' || k === 'research') {
    const file = k === 'research' ? 'moon.svg' : 'spiral.svg';
    const link = document.createElement('a');
    link.download = file;
    link.href = images[file];
    link.textContent = file;
    brief.append(tr(' Save ', ' 将 '), link, tr(' next to the page.', ' 放在页面同一目录。'));
  }
  const guide = basic ? 'quick-start' : guides[k];
  $('.quick span').textContent = framework + (basic ? tr(' quick start', ' 快速开始') : tr(' guide', ' 指南'));
  $('.quick').href = guideUrl(guide);
  const related = $('.related');
  related.href = basic
    ? guideUrl('custom-components')
    : k === 'reasoning'
      ? guideUrl('content-preprocessors')
      : storyUrl(k);
  related.textContent = basic
    ? tr('Use your own components ↗', '换成自己的组件 ↗')
    : k === 'reasoning'
      ? tr('Tail repair ↗', '尾部修复 ↗')
      : tr('Related Storybook ↗', '相关示例（英文）↗');
  for (const b of many('[data-recipe]')) b.setAttribute('aria-pressed', String(b.dataset.recipe === k));
}

function chooseCodeSample(k) {
  if (k === codeExample) return;
  codeExample = k;
  codeToggle.setAttribute('aria-expanded', 'false');
  recipe();
  $('.recipe pre').scrollTop = 0;
}
function jumpToCode(k) {
  chooseCodeSample(k);
  const anchor = k === 'basic' ? 'start' : 'code-' + k;
  if (location.hash !== '#' + anchor) history.pushState(null, '', '#' + anchor);
  $('#start').focus({ preventScroll: true });
  $('#start').scrollIntoView({ block: 'start' });
}
for (const b of many('[data-build]'))
  b.onclick = () => jumpToCode(b.dataset.build === 'cover' ? topic : b.dataset.build);
for (const b of many('[data-recipe]'))
  b.onclick = () => {
    chooseCodeSample(b.dataset.recipe);
    const anchor = codeExample === 'basic' ? 'start' : 'code-' + codeExample;
    history.replaceState(null, '', '#' + anchor);
  };
for (const a of many('a[href="#start"]')) a.addEventListener('click', () => chooseCodeSample('basic'));

smallSheet.addEventListener('change', () => {
  if (codeExample === 'report') recipe();
});
new ResizeObserver(fitCode).observe(usageBox);
export function refreshRecipes() {
  $('.guide-rich').href = guideUrl('optional-components');
  const story = $('.stories');
  story.href = storyUrl();
  story.textContent = framework + tr(' Storybook', ' 示例库（英文）');
  recipe();
}
export function followCode(hash) {
  if (hash === 'start') chooseCodeSample('basic');
  if (hash.startsWith('code-') && Object.hasOwn(guides, hash.slice(5))) {
    chooseCodeSample(hash.slice(5));
  }
}
