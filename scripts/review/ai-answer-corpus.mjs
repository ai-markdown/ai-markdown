/**
 * Deterministic AI-answer corpus shared by the review evidence scripts:
 * prose with `[n]` citations, headings, lists, code, tables, display math
 * and quotes — and no definitions, which `referenceList` supplies.
 */

/** One answer of about `targetBytes`, as a list of blocks; it cites `[1]`
 *  in its first sentence. */
export function buildBlocks(targetBytes, seed = 7) {
  const words =
    'the model streams tokens while the renderer keeps a frozen prefix and parses only the tail of each frame so that long answers stay responsive under load'.split(
      ' '
    );
  let s = seed >>> 0;
  const r = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  const sentence = (cite) => {
    const w = Array.from({ length: 8 + Math.floor(r() * 12) }, () => words[Math.floor(r() * words.length)]);
    if (r() < 0.2) w.splice(3, 0, '**important**');
    if (r() < 0.15) w.splice(5, 0, '`code()`');
    if (r() < 0.1) w.splice(2, 0, '$x^2 + y_1$');
    let text = w.join(' ');
    text = text[0].toUpperCase() + text.slice(1);
    if (cite) text += ` [${1 + Math.floor(r() * 9)}]`;
    return `${text}.`;
  };
  const para = () => Array.from({ length: 3 + Math.floor(r() * 3) }, () => sentence(r() < 0.5)).join(' ');
  const blocks = [`According to the latest survey [1], ${para()}`];
  let size = blocks[0].length + 2;
  let heading = 1;
  while (size < targetBytes) {
    const k = r();
    let b;
    if (k < 0.45) b = para();
    else if (k < 0.55) b = `## Section ${heading++}`;
    else if (k < 0.7) b = Array.from({ length: 3 + Math.floor(r() * 3) }, () => `- ${sentence(r() < 0.5)}`).join('\n');
    else if (k < 0.78)
      b = '```ts\n' + Array.from({ length: 6 }, (_, i) => `const v${i} = compute(${i}, [${i}]);`).join('\n') + '\n```';
    else if (k < 0.85)
      b =
        '| key | value | note |\n| --- | ---: | --- |\n' +
        Array.from({ length: 4 }, (_, i) => `| k${i} | ${i * 7} | see [${1 + i}] |`).join('\n');
    else if (k < 0.92) b = '$$\n\\sum_{i=1}^{n} a_i [1] = b\n$$';
    else b = `> ${sentence(true)}\n> ${sentence(false)}`;
    blocks.push(b);
    size += b.length + 2;
  }
  return blocks;
}

export function blockFrames(blocks) {
  const frames = [];
  let doc = '';
  for (const block of blocks) {
    doc += `${block}\n\n`;
    frames.push(doc);
  }
  return frames;
}

/** The reference list an answer ends with: `[1]` … `[count]` with url and title. */
export function referenceList(count = 9) {
  return Array.from(
    { length: count },
    (_, i) => `[${i + 1}]: https://example.test/source-${i + 1} "Source ${i + 1}"\n`
  ).join('');
}
