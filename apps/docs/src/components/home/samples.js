// The three chunks are valid independent Markdown. The app inserts the tool row
// between them. Shared links and notes resolve through AIMarkdownDocuments.
const sourceUrl = 'https://science.nasa.gov/moon/moon-phases/';
const lines = (...s) => s.join('\n');
const copy = {
  en: {
    web: 'Web search',
    pending: 'Looking up the source…',
    found: '1 source',
    ran: 'Run code',
    moon: [
      'Why does the Moon change shape?',
      'Moon phases',
      'Crescent',
      'As the Moon orbits Earth, we see more or less of its **sunlit side**.',
      'A [cycle][m] is about **29.5 days**.',
    ],
    fib: [
      'What comes after 0, 1, 1, 2, 3, 5?',
      'Fibonacci',
      'Spiral',
      'Add the **last two** numbers\nto get the next one.',
    ],
    code: [
      'How do I turn a title into a URL slug?',
      'Lowercase the title and replace spaces with hyphens.',
      'Title',
      'Slug',
    ],
  },
  zh: {
    web: '网页检索',
    pending: '查找来源中…',
    found: '1 条来源',
    ran: '运行代码',
    moon: [
      '月亮为什么有时圆，有时弯？',
      '月相的变化',
      '弯月',
      '月球绕地球运行时，我们看到的**向阳面**时多时少。',
      '一个完整的[月相周期][m]约为**29.5天**。',
    ],
    fib: ['0、1、1、2、3、5 之后是几？', '斐波那契数列', '螺旋线', '从0和1开始，后续每项都是**前两项之和**。'],
    code: ['怎么把标题转换成URL短名？', '先把字母转成小写，再用连字符替换空格。', '标题', '短名'],
  },
  ja: {
    web: 'ウェブ検索',
    pending: '出典を検索中…',
    found: '出典 1 件',
    ran: 'コード実行',
    moon: [
      '月の形はなぜ変わるの？',
      '月の満ち欠け',
      '三日月',
      '月が地球を回ると、**「太陽に照らされた部分」**の見える範囲が変わります。',
      '月の満ち欠けの[周期][m]は約**29.5日**です。',
    ],
    fib: ['0、1、1、2、3、5 の次は？', 'フィボナッチ数列', 'らせん', '0と1から始め、**直前の2項**を足します。'],
    code: [
      'タイトルをURLスラッグに変えるには？',
      '小文字に変換し、空白をハイフンに置き換えます。',
      'タイトル',
      'スラッグ',
    ],
  },
  ko: {
    web: '웹 검색',
    pending: '출처 검색 중…',
    found: '출처 1개',
    ran: '코드 실행',
    moon: [
      '달의 모양은 왜 달라지나요?',
      '달의 위상',
      '초승달',
      '달이 지구를 돌면서 **햇빛을 받는 면** 중 우리 눈에 보이는 부분이 달라져요.',
      '달의 위상은 약 **29.5일**을 [주기][m]로 반복돼요.',
    ],
    fib: [
      '0, 1, 1, 2, 3, 5 다음은 뭘까요?',
      '피보나치 수열',
      '나선',
      '0과 1에서 시작해 **앞의 두 수**를 더하면 다음 수가 돼요.',
    ],
    code: ['제목을 URL 슬러그로 바꾸려면요?', '소문자로 바꾸고 공백은 하이픈으로 대체하세요.', '제목', '슬러그'],
  },
};
const fence = '\x60\x60\x60';
// All cover scenes share one real-time clock. Use the same cues for the rail
// and for the tool and footnote transitions, including manual seek and replay.
export const duration = 2400;
export const toolAt = 1184;
export const missingSourceAt = duration - 48;

export function example(name, language) {
  const c = copy[language];
  const build = (question, file, parts, cues) => ({
    question,
    file,
    parts,
    cues,
    c,
    markers: cues.filter(([, , mark]) => mark).map(([ms]) => ms),
    raw: parts.join('\n\n'),
  });
  // The optional third value marks a point on the seek rail.
  if (name === 'research') {
    const [q, title, alt, body, detail] = c.moon;
    const img = '![' + alt + '](moon.svg)';
    const heading = '## ' + title + '\n';
    const first = lines(heading + img, '', body + '[^1]');
    const second = detail + '[^1]';
    const last = lines('[m]: ' + sourceUrl, '[^1]: [NASA · Moon Phases][m]');
    const cut = first.length + 2;
    const end = cut + second.length + 2;
    return build(
      q,
      'moon.md',
      [first, second, last],
      [
        [0, 0],
        [128, heading.length],
        [240, heading.length + img.length - 4],
        [312, heading.length + img.length - 4],
        [360, heading.length + img.length, true],
        [1024, first.lastIndexOf('**')],
        [1088, first.lastIndexOf('**')],
        [toolAt, cut, true],
        [1320, cut],
        [2224, end, true],
        [missingSourceAt, end],
        [duration, end + last.length],
      ]
    );
  }
  if (name === 'reasoning') {
    const [q, title, alt, body] = c.fib;
    const intro = lines('## ' + title, '![' + alt + '](spiral.svg)', '', body, '', '');
    const math = '$$F_6 = F_5 + F_4 = 5 + 3 = 8$$\n\n';
    const table = lines(
      '| n | 0 | 1 | 2 | 3 | 4 | 5 | 6 |',
      '| - | - | - | - | - | - | - | - |',
      '| F(n) | 0 | 1 | 1 | 2 | 3 | 5 | 8 |'
    );
    const raw = intro + math + table;
    const a = intro.indexOf('svg)'),
      b = intro.length,
      d = b + math.length;
    return build(
      q,
      'fibonacci.md',
      [raw],
      [
        [0, 0],
        [216, a],
        [288, a],
        [328, a + 4, true],
        [824, b, true],
        [1392, d - 5],
        [1488, d - 5],
        [1536, d, true],
        [1824, d + table.lastIndexOf('\n') + 1],
        [2320, raw.length - 3],
        [duration, raw.length],
      ]
    );
  }
  const [q, body, from, to] = c.code;
  const code = lines(
    body,
    '',
    fence + 'js',
    'const slug = title => title.trim()',
    '  .toLowerCase().replace(/\\s+/g, "-")',
    fence
  );
  const graph = lines(
    fence + 'mermaid',
    'flowchart LR',
    '  A[' + from + '] --> B["slug()"] --> C[' + to + ']',
    '  style B fill:#e6ecd5,stroke:#81965f',
    fence
  );
  const gap = code.length + 2,
    n = gap + graph.length;
  return build(
    q,
    'slug.md',
    [code, graph],
    [
      [0, 0],
      [384, body.length],
      [480, code.indexOf('const'), true],
      [toolAt, gap, true],
      [1304, gap],
      [1400, gap + graph.indexOf('flowchart'), true],
      [2264, n - 4],
      [2352, n - 4],
      [duration, n],
    ]
  );
}
