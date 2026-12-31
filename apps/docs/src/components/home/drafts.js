import { tr, guideBase } from './ui.js';
// Adapted from the mixed-answer-shape, mixed-cjk-answer and mixed-in-table-cells
// examples in corpus/documents/markdown.md.
// The two languages share the same arithmetic, code and streaming boundaries.
function streamExample() {
  return [
    tr('## Why read 1,000 characters?\n\n', '## 为什么要读 1,000 个字符？\n\n'),
    tr('A reply arrives in **four bursts** of 100 characters. ', '一条 400 字的回答分 **4 次**到达，每次 100 字。'),
    tr(
      'Reparse it from the start each time and 400 characters turn into **1,000**.\n\n',
      '每次都从头解析，前面的字就会被反复读到。\n\n'
    ),
    '$$\n100 \\sum_{i=1}^{4} i',
    ' = 100 \\cdot \\frac{4 \\times 5}{2}',
    ' = 1\\,000\n$$\n\n',
    tr('What if we reuse the finished blocks? ', '如果能复用已经稳定的段落呢？'),
    tr(
      'Suppose $n_i$ characters have arrived and $b_i$ of them can be reused.[^1]\n\n',
      '设第 $i$ 次共收到 $n_i$ 个字符，其中 $b_i$ 个可以复用。[^1]\n\n'
    ),
    tr('| Step | Total $n_i$ | Reuse $b_i$ | Read |\n', '| 批次 | 累计 $n_i$ | 复用 $b_i$ | 需读 |\n'),
    '| :--- | ---: | ---: | ---: |\n',
    '| 01 | 100 | 0 | 100 |\n| 02 | 200 | 80 | 120 |\n',
    '| 03 | 300 | 180 | 120 |\n',
    '| 04 | 400 | 280 | 120 |\n\n',
    '$$\n\\sum_{i=1}^{4}',
    ' (n_i - b_i)',
    ' = 460\n$$\n\n',
    tr('### Check the numbers\n\n', '### 用代码验算\n\n'),
    '~~~js\nconst total = [100, 200, 300, 400]\nconst reuse = [0, 80, 180, 280]\n',
    'const read = total.map(\n  (n, i) => n - reuse[i]\n)\n',
    'read.reduce((a, b) => a + b) // 460\n~~~\n\n',
    tr('> **54% fewer characters** read in this example. ', '> 这个例子少读了 **54%** 的字符。') +
      tr('The time saved depends on the content.\n\n', '实际节省的时间取决于内容。\n\n'),
    tr('### What if a link arrives late?\n\n', '### 链接定义迟到了呢？\n\n'),
    tr('A new definition can change a paragraph we already saw. ', '最后一行补上的定义，可能让第一段的文字变成链接。'),
    tr('The parser can revisit the whole answer when needed.\n\n', '遇到这种情况，引擎可以回退到全量解析。\n\n'),
    '~~~mermaid\nflowchart LR\n' +
      tr(
        '  A(Reuse?) --> B[Yes · Tail]\n  A --> C[No · All]\n',
        '  A(复用？) --> B[是 · 读尾部]\n  A --> C[否 · 读全文]\n'
      ) +
      '  classDef default font-size:23px\n  style B fill:#e4edcc,stroke:#678143\n~~~\n\n',
    tr('[^1]: Example data · [How reuse works]', '[^1]: 示例数据 · [增量渲染指南]') +
      '(' +
      guideBase() +
      'incremental-rendering/)',
  ];
}

// Both locales pause at the same decisions, table rows and changes of speaker.
function chatExample() {
  return [
    tr('## Tea between trains in Kyoto\n\n', '## 在京都换乘，来得及喝一杯抹茶吗？\n\n'),
    tr('**Yes, if your tea is on the table by 14:18.** ', '**可以，前提是 14:18 前能喝上第一口。**'),
    tr(
      'You arrive at 14:05 and leave at 14:50. That gives you 45 minutes, including the walk back to the platform.\n\n',
      '你说列车 14:05 到站，下一班 14:50 发车。两趟车之间有 45 分钟，得把走回站台的时间也算进去。\n\n'
    ),
    tr('### Work backwards from the train\n\n', '### 从发车时间往前推\n\n'),
    tr(
      'Suppose the walk takes **8 minutes each way**, from the platform to the shop. ',
      '假设从站台走到茶室，单程要 **8 分钟**。'
    ),
    tr(
      'Keep the last nine minutes free to find your carriage and board. That puts the latest departure from the shop at **14:33**.\n\n',
      '给找车厢和上车留 9 分钟，最晚 14:41 要回到站台。再往前推 8 分钟，**14:33 就得离开茶室**。\n\n'
    ),
    tr('| Time | Plan | Minutes |\n', '| 时间 | 安排 | 用时 |\n') + '| :--- | :--- | ---: |\n',
    tr('| 14:05 | Walk to the shop | 8 |\n', '| 14:05 | 步行到茶室 | 8 分钟 |\n'),
    tr('| 14:13 | Order and wait | 5 |\n', '| 14:13 | 点单等茶 | 5 分钟 |\n'),
    tr('| 14:18 | Sit down for tea | 15 |\n', '| 14:18 | 坐下喝茶 | 15 分钟 |\n'),
    tr('| 14:33 | Walk back | 8 |\n', '| 14:33 | 原路返回 | 8 分钟 |\n'),
    tr('| 14:41 | Find your carriage | 9 |\n\n', '| 14:41 | 找车厢、上车 | 9 分钟 |\n\n'),
    tr('### At the counter\n\n', '### 到了店门口，先问一句\n\n'),
    tr(
      'Ask when the tea will be ready. A short queue can still mean a long wait if several people have ordered ahead.\n\n',
      '看队伍长短容易误判。前面即使只站了两个人，店里也可能还有好几碗茶没做完。可以直接问店员：\n\n'
    ),
    '> すみません、抹茶は何分くらいでできますか？\n>\n',
    tr('> *Excuse me, how long will the matcha take?*\n\n', '> *请问，抹茶大概要等几分钟？*\n\n'),
    tr(
      '1. **Ready in five minutes.** Sit down. Set an alarm for 14:30 so you have time to pay.\n',
      '1. **5 分钟内能上茶**，就坐下来。把闹钟定在 14:30，给结账留出 3 分钟。\n'
    ),
    tr(
      '2. **Ready in ten.** That leaves ten minutes at the table. Ask for takeaway if you want to stroll back.\n',
      '2. **要等 10 分钟**，坐下来只剩 10 分钟。想沿路慢慢走，可以先问能不能外带。\n'
    ),
    tr(
      '3. **No clear estimate.** Go back now and look for tea near your gate.\n\n',
      '3. **说不准要多久**，就先回车站，在离站台近的地方看看。\n\n'
    ),
    tr('### “I also left a bag in a locker.”\n\n', '### 「我还得去寄存柜取箱子呢？」\n\n'),
    tr(
      'If that adds six minutes, move the alarm to **14:24** and leave by **14:27**. ',
      '如果取箱子要多绕 6 分钟，把闹钟提前到 **14:24**，最晚 **14:27** 出门。'
    ),
    tr(
      'You still get nine minutes at the table if the tea arrives at 14:18.\n\n',
      '这样 14:18 上茶，你还能坐 9 分钟，回到站台的时间仍是 14:41。\n\n'
    ),
    tr('Before you walk out of the station, check two things.\n\n', '出站前，我会再确认两件事。\n\n'),
    tr('- [ ] Is the return platform on the same side of the station?\n', '- [ ] 下一班车的站台和来时在同一侧吗？\n'),
    tr(
      '- [ ] Does the eight-minute walk include the ticket gates and stairs?\n\n',
      '- [ ] 地图上的 8 分钟，算上了过闸机和上下楼吗？\n\n'
    ),
    tr(
      'If either answer is unclear, take your tea near the platform. Save the window seat for a quieter morning.',
      '如果这两件事还没弄清楚，我会在站内喝茶。那张靠窗的座位，留到下次有空的早晨。'
    ),
  ];
}

function multilingualExample() {
  return [
    tr('## Four voices at one tea table\n\n', '## 同一张茶桌上的四种声音\n\n'),
    tr('At **7 am** a wooden shutter slides open in Kyoto. ', '京都，早上 **7 点**。茶室拉开临街的木窗，'),
    tr(
      'The sign says **「本日の一服」**. We have half an hour before the bus.\n\n',
      '门口挂出手写的**「本日の一服」**。离公交车到站还有半小时，我们挑了靠窗的两张椅子。\n\n'
    ),
    '### 07:05 · 一杯目\n\n',
    '窓ぎわの席で、今朝の**一杯**を待つ。',
    'お茶は抹茶、お菓子は小さな羊羹。隣の席から、茶筅が器に触れる音が聞こえる。\n\n',
    '窗外有3棵松树，桌上有2只茶碗。转动右边那只，',
    '一条细细的金线从碗底爬上来，刚好在碗口分成两岔。\n\n',
    '> 「这道**金色的线**，是后来补的吗？」\n>\n',
    '> 「はい。ここで一度、割れたんです。」\n\n',
    tr(
      'The owner turns the bowl a quarter turn. “It broke right here.” From this angle the two branches look like a little river on a map.\n\n',
      '店主把碗转了四分之一圈，说它从这里裂开过。从我的角度看，那两条分岔像地图上的一条小河。\n\n'
    ),
    '### 07:12 · A word in the margin\n\n',
    tr(
      'I write ~~gold paint~~ in my notebook. My friend points to the label on the shelf and writes **金継ぎ** beside it.\n\n',
      '我在手账上写下~~金色的颜料~~。同伴指着架子上的小说明牌，在旁边添了三个字：**金継ぎ**。\n\n'
    ),
    tr('| Language | What we wrote |\n', '| 语言 | 我们记下的说法 |\n') + '| :--- | :--- |\n',
    '| 中文 | 用金线补过的茶碗 |\n| 日本語 | 金継ぎの茶碗 |\n',
    '| 한국어 | 금빛 선이 있는 찻사발 |\n| English | A bowl with a golden seam |\n\n',
    tr(
      'Our captions disagree on what to name. One describes the repair, another the line that catches the light.\n\n',
      '四句图注里，有的在说修补茶碗的手艺，有的在说光落在碗口时，那道线看起来像什么。\n\n'
    ),
    '### 07:20 · 한 잔 더\n\n',
    '“한 잔 더 마실래요?” 친구가 물었다. ',
    '창밖으로 버스가 한 대 지나갔다. 우리는 시계를 보고 웃었다.\n\n',
    '> *오늘은 조금 천천히 걸어요.*\n\n',
    tr(
      '“Let’s take it slowly today.” We trade seats for the second cup. Now the seam is on the far side, and the tea looks almost black.\n\n',
      '「今天走慢一点吧。」第二碗茶端上来时，我们交换了座位。金线藏到了背面，茶汤从这边看几乎是黑色的。\n\n'
    ),
    tr('### 07:30 · One last photograph\n\n', '### 07:30 · 离开前的两张照片\n\n'),
    tr(
      '- \x60IMG_0705\x60 · The empty bowl, the morning sun, a fork in the gold line.\n',
      '- \x60IMG_0705\x60：空碗、晨光，还有金线分岔的地方。\n'
    ),
    tr(
      '- \x60IMG_0730\x60 · Two reflections in the tea, just before we leave.\n\n',
      '- \x60IMG_0730\x60：茶汤里映出两个人的影子，窗外是刚开走的公交车。\n\n'
    ),
    tr(
      'On the bus I find a third caption in the notebook, in writing I know by heart.\n\n',
      '坐上下一班车，翻到手账背面，我才看到同伴还留了一行字。\n\n'
    ),
    '> **Same bowl, different light.**  \n',
    tr('> 同じ茶碗、違う光。', '> 同一只碗，换了个方向，光也跟着变了。'),
  ];
}

function mathExample() {
  return [
    tr('## A shortcut across the garden\n\n', '## 穿过庭院能少走多远？\n\n'),
    tr(
      'A rectangular garden measures **3 m by 4 m**. You can follow two edges or walk straight to the opposite corner. ',
      '长方形庭院的两条边分别是 **3 米**和 **4 米**。从一角走到对角，可以沿着两条边走，也可以穿过草地。'
    ),
    tr(
      'How much distance does the diagonal save? Could a different shape save even more?\n\n',
      '抄近路能少走多少？如果把庭院改得更窄、更长，节省的比例会更大吗？\n\n'
    ),
    tr('### 1. Measure the two routes\n\n', '### 1. 先算两条路的长度\n\n'),
    tr(
      'The edges add up to 7 m. The diagonal is the hypotenuse of a right triangle. By the Pythagorean theorem,\n\n',
      '沿边走需要 7 米。把两条边看成直角三角形的两条直角边，斜边就是要走的对角线。由勾股定理得\n\n'
    ),
    '$$\nc = \\sqrt{3^2',
    ' + 4^2}',
    ' = 5\n$$\n\n',
    tr('| Route | Length (m) |\n', '| 路线 | 长度（米） |\n') + '| :--- | ---: |\n',
    tr('| Two edges | 7 |\n| Diagonal | 5 |\n\n', '| 沿两条边 | 7 |\n| 对角线 | 5 |\n\n'),
    tr(
      'Each crossing saves **2 m**. Divide by the original distance of 7 m to find the fraction saved.\n\n',
      '走一次少走 **2 米**。问题问的是原来那条路缩短了多少，所以分母取原来的 7 米。\n\n'
    ),
    '~~~math\n\\frac{7-5}{7}',
    ' = \\frac{2}{7}',
    ' \\approx 28.6\\%\n~~~\n\n',
    tr('### 2. Change the shape\n\n', '### 2. 换一个形状试试\n\n'),
    tr(
      'Keep the walk along the edges at 7 m. Move the fence so that one edge measures 1 m and the other 6 m.\n\n',
      '保持沿边的总路程为 7 米，把围栏挪一挪，让短边变成 1 米，长边变成 6 米。此时对角线长\n\n'
    ),
    '$$\n\\sqrt{1^2 + 6^2} = \\sqrt{37} \\approx 6.08\n$$\n\n',
    tr(
      'Now the shortcut saves only **0.92 m**. The longer and thinner the garden, the closer the diagonal gets to the long edge.\n\n',
      '现在只能少走 **0.92 米**。庭院越狭长，对角线的长度就越接近长边，抄近路省下的距离也越少。\n\n'
    ),
    tr('### 3. Which rectangle wins?\n\n', '### 3. 什么形状最省路？\n\n'),
    tr(
      'Call the sides $a$ and $b$. Rewrite the square of the diagonal in terms of their sum and difference.\n\n',
      '把两条边记为 $a$ 和 $b$。把对角线长度的平方改写成含有两边之和、两边之差的形式：\n\n'
    ),
    '$$\n\\begin{aligned}\nc^2 &= a^2 + b^2 \\\\\n',
    '&= \\frac{(a+b)^2 + (a-b)^2}{2}\n\\end{aligned}\n$$\n\n',
    tr(
      'The sum stays fixed. The only part that can shrink is $(a-b)^2$, and its minimum is zero. ',
      '两边之和固定，能改变的只有 $(a-b)^2$ 这一项。平方最小为零，恰好在两边相等时取得。'
    ),
    tr(
      'That happens when both sides measure **3.5 m**. The shortest possible diagonal is then $7/\\sqrt{2}$ metres.\n\n',
      '所以把两条边都改成 **3.5 米**，对角线最短，长度为 $7/\\sqrt{2}$ 米。\n\n'
    ),
    tr(
      'The greatest possible saving, expressed as a share of the walk along the edges, is\n\n',
      '把省下的距离除以原来的 7 米，就能算出走对角线最多可以节省的比例：\n\n'
    ),
    '$$\n1 - \\frac{1}{\\sqrt{2}}',
    ' \\approx 29.3\\%\n$$\n\n',
    tr(
      '> **A square saves the most.** The original 3 × 4 garden was already within 0.7 percentage points of that limit.',
      '> **正方形最省路。** 原来 3 米 × 4 米的庭院已经很接近极限，只差约 0.7 个百分点。'
    ),
  ];
}

function notesExample() {
  return [
    tr('## Review notes · Exporting an answer\n\n', '## 评审笔记 · 把一条回答导出为 Markdown\n\n'),
    tr(
      '**Decision.** Put the sources at the end of each reply. If two sentences cite the same page, give them one footnote with two links back to the text.\n\n',
      '**这次的决定**　每条回答在末尾列出自己的来源。同一页资料被引用两次，文末只列一次，保留两个能跳回原文的入口。\n\n'
    ),
    tr('### What the reader saw\n\n', '### 读者当时看到的内容\n\n'),
    tr(
      'The reply started with a question about the Moon. A search card appeared between two paragraphs, and the source arrived after the last sentence.\n\n',
      '我们从上周的月相问答里挑了一个例子。助手先写了一段话，中间插入一张搜索卡片，接着写完第二段，最后才收到出处。\n\n'
    ),
    tr('> **Question** · Why does the Moon change shape?\n>\n', '> **提问**　月亮为什么有时圆、有时弯？\n>\n'),
    tr(
      '> As the Moon moves around Earth, we see different amounts of its sunlit half.[^a]\n>\n',
      '> 月球绕地球运行时，我们能看到的受光部分会发生变化。[^a]\n>\n'
    ),
    tr('> A full cycle takes about **29.5 days**.[^a]\n\n', '> 从这一次新月到下一次新月，大约要 **29.5 天**。[^a]\n\n'),
    tr('### What belongs in the file?\n\n', '### 哪些内容要带进文件？\n\n'),
    tr('| In the chat | In the export |\n', '| 聊天界面 | 导出的文稿 |\n') + '| :--- | :--- |\n',
    tr('| Two paragraphs | Keep their order |\n', '| 两段正文 | 按原顺序保留 |\n'),
    tr(
      '| Search progress | Omit |\n| Source title | Link to the page |\n',
      '| 搜索进度 | 略过 |\n| 资料标题 | 保留可点击的链接 |\n'
    ),
    tr('| Two citations | One note, two returns |\n\n', '| 两处引用 | 一条脚注，两条回链 |\n\n'),
    tr('### A small reproduction\n\n', '### 留一份最小样本\n\n'),
    tr(
      'Save the following as \x60moon.md\x60. Leave the last line out on the first pass, then append it and watch both references resolve.\n\n',
      '把下面几行存为 \x60moon.md\x60。第一次先不贴最后一行，留意正文里的两个标记。再把末尾的定义补上，检查两处引用能否同时生效。\n\n'
    ),
    '~~~markdown\n' + tr('The shape changes.[^moon]\n\n', '看得见的形状会变。[^moon]\n\n'),
    tr('A cycle takes 29.5 days.[^moon]\n\n', '一个周期约 29.5 天。[^moon]\n\n'),
    '[^moon]: NASA · Moon Phases\n~~~\n\n',
    tr('### Before merging\n\n', '### 合入前逐项检查\n\n'),
    tr('- [x] Open the exported file in a fresh editor.\n', '- [x] 在空白编辑器中打开导出的文件。\n'),
    tr('- [x] Check that the source appears only once.\n', '- [x] 确认文末的来源只出现一次。\n'),
    tr(
      '- [ ] Follow each return link with the keyboard.\n',
      '- [ ] 用键盘分别沿两条回链返回，确认焦点落在各自的引用处。\n'
    ),
    tr(
      '- [ ] Export another answer with the same note label.\n\n',
      '- [ ] 再导出另一条也用 \x60[^moon]\x60 的回答，确认两条回答的编号彼此独立。\n\n'
    ),
    tr(
      'The last check matters when someone copies just one message out of a longer conversation. ',
      '最后一项很容易漏掉。有人只想把十轮对话里的第七条回答发给同事。'
    ),
    tr(
      'The file should still make sense without the other replies or the original search card.\n\n',
      '同事拿到这一个文件，应该能直接打开资料，读完还能跳回引用它的那句话。\n\n'
    ),
    tr(
      'See the [shared references guide][docs] for the implementation.\n\n',
      '接入时可以对照[跨区块引用指南][docs]，检查来源和正文的归属。\n\n'
    ),
    '[docs]: ' + guideBase() + 'documents-and-references/\n',
    '[^a]: [NASA · Moon Phases](https://science.nasa.gov/moon/moon-phases/)',
  ];
}

function writingSamples() {
  return [
    ['Stream', streamExample()],
    ['Chat', chatExample()],
    ['CJK', multilingualExample()],
    ['Math', mathExample()],
    ['Notes', notesExample()],
  ].map(([key, chunks]) => [key, chunks.join(''), chunks]);
}
export const presets = writingSamples();
