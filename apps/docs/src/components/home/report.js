/* global MutationObserver, matchMedia, document */
import { MarkdownTable as rTable, createMarkdownTable as rMakeTable } from '@ai-markdown/react/components/table';
import { MarkdownTable as vTable, createMarkdownTable as vMakeTable } from '@ai-markdown/vue/components/table';
import { $, adapter as framework, tr, zh, onApproach } from './ui.js';
import { chooseCode, createRenderer } from './render.js';
const tableSettings = {
  labels: {
    actions: '表格操作',
    copy: '复制表格',
    download: '下载 CSV',
    copied: '已复制表格',
    copyFailed: '复制失败',
    scrollRegion: '数据表格',
  },
};
const vCnTable = vMakeTable(tableSettings),
  rCnTable = rMakeTable(tableSettings);
const reportScript =
  '~~~js\nconst origin = (requests, hitRate) =>\n  Math.round(requests * (1 - hitRate))\n\norigin(10000, 0.80) / origin(10000, 0.95) // 4\n~~~';
const reportFormula = '$$\\frac{1 - 0.80}{1 - 0.95} = \\frac{2{,}000}{500} = 4$$';
const enReport = {
  numbers: [
    '## Count the misses',
    'Think of **10,000 requests**. If every miss goes to the origin once, a 95% hit rate sends 500 requests upstream. At 80%, it sends 2,000.',
    '| Period | Requests | Hit rate | Miss rate | Origin requests |\n|:--|--:|--:|--:|--:|\n| Before | 10000 | 95% | 5% | 500 |\n| After | 10000 | 80% | 20% | 2000 |',
    'The miss rate rose from 5% to 20%. Divide one by the other to get the change in origin traffic.',
    reportFormula,
    '> This comparison assumes constant demand and one origin request per miss. If several misses share one fetch, count the actual requests instead.',
  ],
  flow: [
    '## Follow one request',
    'A hit ends at the cache. A miss takes one more trip.',
    '~~~mermaid\nflowchart LR\n B{Cache} -->|Hit| C[Reply]\n B -->|Miss| D[Origin]\n D --> C\n style B fill:#edf1d7,stroke:#72904e\n classDef service fill:#fafbef,stroke:#61784c,color:#273e1d\n class C,D service\n linkStyle default stroke:#647849,color:#32431c\n~~~',
    '## Check the numbers',
    'Try a different hit rate with the same request count.',
    reportScript,
  ],
};
const zhReport = {
  numbers: [
    '## 先看未命中的请求',
    '假设有 **10,000 次请求**，每次未命中都要回源一次。命中率为 95% 时，需要回源 500 次。降到 80% 后，需要回源 2,000 次。',
    '| 时段 | 总请求量 | 命中率 | 未命中率 | 回源次数 |\n|:--|--:|--:|--:|--:|\n| 调整前 | 10000 | 95% | 5% | 500 |\n| 调整后 | 10000 | 80% | 20% | 2000 |',
    '未命中率从 5% 增加到 20%。用调整后的回源次数除以调整前的次数，就能算出倍数。',
    reportFormula,
    '> 这里假设总请求量不变，每次未命中都单独回源。如果多个请求可以合并，需要按实际回源次数计算。',
  ],
  flow: [
    '## 跟踪一次请求',
    '命中时，缓存直接返回结果。未命中时，还需要访问源站。',
    '~~~mermaid\nflowchart LR\n B{缓存} -->|命中| C[返回]\n B -->|未命中| D[源站]\n D --> C\n style B fill:#edf1d7,stroke:#72904e\n classDef service fill:#fafbef,stroke:#61784c,color:#273e1d\n class C,D service\n linkStyle default stroke:#647849,color:#32431c\n~~~',
    '## 自己算一遍',
    '保持请求总数不变，试着换一个命中率。',
    reportScript,
  ],
};

let activeReport, pendingReport;
export let reportText;
let visible = false;
const reportHost = $('#report-live');
const smallSheet = matchMedia('(max-width:520px)');
smallSheet.addEventListener('change', () => {
  displayReport();
});
export function displayReport() {
  const parts = tr(enReport, zhReport);
  const numbers = parts.numbers.join('\n\n');
  const flow = parts.flow.join('\n\n').replace('flowchart LR', smallSheet.matches ? 'flowchart TB' : 'flowchart LR');
  reportText = numbers + '\n\n' + flow;
  $('#report-text').textContent = reportText;
  if (!visible) return;
  const key = [framework, zh, smallSheet.matches].join('/');
  if (pendingReport?.key === key) return;
  pendingReport?.dispose();
  pendingReport = null;
  if (reportHost.hidden || activeReport?.key === key) return;
  const v = framework === 'Vue';
  const customComponents = { ...chooseCode(v), table: v ? (zh ? vCnTable : vTable) : zh ? rCnTable : rTable };
  const options = { streaming: false, colorScheme: 'light', customComponents };
  // The two frameworks commit at different times. Measure the incoming report
  // at the same width and keep the current one live until the diagram settles.
  const grid = document.createElement('div');
  grid.className = 'report-grid';
  grid.inert = !!activeReport;
  const left = document.createElement('div');
  const right = document.createElement('div');
  left.className = 'report-numbers';
  right.className = 'report-flow';
  grid.append(left, right);
  reportHost.append(grid);
  const columns = [createRenderer(left, framework), createRenderer(right, framework)];
  // Keep the reader's source/preview and fold choices. These are local to
  // each rich code component, so restore them through its public controls.
  let restored = false;
  const ready = new MutationObserver(() => {
    if (!left.querySelector('table') || !right.querySelector('[data-language=js] pre')) return;
    const diagram = right.querySelector('.aimd-diagram[aria-busy="false"], .aimd-diagram [role="alert"]');
    const source = right.querySelector('[data-language=mermaid] button[aria-pressed=true]');
    if (!diagram && !source) return;
    if (!restored) {
      restored = true;
      let changed = false;
      for (const attr of ['aria-expanded', 'aria-pressed']) {
        for (const btn of right.querySelectorAll('button[' + attr + ']')) {
          const lang = btn.closest('[data-language]').dataset.language;
          const old = $('#flow [data-language="' + lang + '"] button[' + attr + ']');
          if (old && old.getAttribute(attr) !== btn.getAttribute(attr)) {
            btn.click();
            changed = true;
          }
        }
      }
      if (changed) return;
    }
    show();
  });
  const next = {
    key,
    dispose() {
      ready.disconnect();
      grid.remove();
      for (const column of columns) column.dispose();
    },
  };
  function show() {
    if (pendingReport !== next) return;
    ready.disconnect();
    activeReport?.dispose();
    grid.inert = false;
    left.id = 'numbers';
    right.id = 'flow';
    activeReport = next;
    pendingReport = null;
  }
  pendingReport = next;
  if (activeReport)
    ready.observe(grid, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-busy', 'aria-pressed', 'aria-expanded'],
    });
  else show();
  columns[0].render({ ...options, content: numbers });
  columns[1].render({ ...options, content: flow });
}
function sourceMode(raw) {
  $('#report-source').hidden = !raw;
  reportHost.hidden = raw;
  if (!raw) displayReport();
  $('.report-mode').setAttribute('aria-pressed', String(raw));
  $('.report-mode span').textContent = raw ? tr('Preview', '预览') : 'Markdown';
  $('.report-mode use').setAttribute('href', raw ? '#eye' : '#code');
}
$('.report-mode').onclick = () => sourceMode($('#report-source').hidden);

displayReport();
onApproach($('#report'), () => {
  visible = true;
  displayReport();
});
export { smallSheet };
