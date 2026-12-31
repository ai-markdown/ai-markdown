/* global document, ResizeObserver, requestAnimationFrame, cancelAnimationFrame, performance */
import { createSmoothStreamController } from '@ai-markdown/engine';
import { $, many, tr, adapter, onApproach, reduced } from './ui.js';
import { defaultUrlTransform, AIMarkdownStreamingCursor as RCursor } from '@ai-markdown/react';
import { AIMarkdownStreamingCursor as VCursor } from '@ai-markdown/vue';
import { chooseCode, contentPreprocessors, createRenderer } from './render.js';
import { presets } from './drafts.js';
import { bindLanguage } from './preferences.js';

const noImages = (url, key, node) => (key === 'src' ? null : defaultUrlTransform(url, key, node));
let visible = false;
const draft = $('#draft'),
  desk = $('.desk'),
  duet = $('.duet'),
  go = $('.stream-draft'),
  status = $('.play-state');
const buffers = presets.map((s) => s[1]),
  roots = new Map();
let draftIndex = 0,
  stream = null,
  raf,
  prevTime = 0;
function mountAt(id) {
  const previous = roots.get(id);
  if (previous?.framework === adapter) return previous.render;
  previous?.dispose();
  const renderer = createRenderer($('#' + id), adapter);
  roots.set(id, renderer);
  return renderer.render;
}
// Follow layout commits, including the last non-streaming render. A reader
// scrolling back in one pane should not change the other pane's position.
function followOutput(id) {
  const content = $('#' + id);
  const pane = content.parentElement;
  let previousBottom = 0;
  new ResizeObserver(([entry]) => {
    if (!stream || duet.hidden) return;
    const height = entry.contentRect.height;
    const following = previousBottom - pane.scrollTop < 16;
    previousBottom = Math.max(0, height - pane.clientHeight);
    const live = id === 'immediate' ? !stream.finished : !stream.end;
    // A delimiter or table header can temporarily remove the preceding line.
    // Preserve the occupied space until it refills or the stream completes.
    if (live && height > pane.clientHeight) content.style.minHeight = height + 'px';
    if (following) pane.scrollTop = pane.scrollHeight;
  }).observe(content);
  return () => {
    content.style.minHeight = '';
    pane.scrollTop = 0;
    previousBottom = 0;
  };
}
const resetPanes = ['immediate', 'smooth'].map(followOutput);
function paint(id, content, live) {
  if (!live) $('#' + id).style.minHeight = '';
  mountAt(id)({
    content,
    streaming: live,
    streamingCursor: adapter === 'Vue' ? VCursor : RCursor,
    contentPreprocessors: live ? contentPreprocessors : undefined,
    urlTransform: noImages,
    customComponents: chooseCode(adapter === 'Vue'),
    colorScheme: 'light',
  });
}
// A fade is useful only at a clipped edge. Observe the rendered block as
// well as the viewport: math and diagrams may resize after the text arrives.
function cueEdges(pane) {
  const top = pane.scrollTop;
  pane.toggleAttribute('data-more-above', top > 1);
  pane.toggleAttribute('data-more-below', pane.scrollHeight - pane.clientHeight - top > 1);
}
const edgeObserver = new ResizeObserver((changes) => {
  for (const { target } of changes) cueEdges(target.closest('.preview-scroll') ?? draft);
});
for (const pane of [draft, ...many('.spread .preview-scroll')]) {
  pane.addEventListener('scroll', () => cueEdges(pane), { passive: true });
  edgeObserver.observe(pane);
  if (pane.firstElementChild) edgeObserver.observe(pane.firstElementChild);
}
function draftPreview() {
  requestAnimationFrame(() => cueEdges(draft));
  $('.empty').hidden = !!draft.value.trim();
  $('.undo').disabled = draft.value === presets[draftIndex][1];
  go.disabled = !draft.value.trim();
  $('.draft-info').textContent =
    draft.value.length >= draft.maxLength
      ? tr('Preview limited to the first 24,000 UTF-16 units.', '仅预览前 24,000 个 UTF-16 单元。')
      : '';
  if (visible) paint('live-result', draft.value, false);
}
function showEditor() {
  cancelAnimationFrame(raf);
  stream?.engine.dispose();
  stream = null;
  desk.hidden = false;
  duet.hidden = true;
  controls();
  draftPreview();
}
function choosePreset(id) {
  draftIndex = id;
  draft.value = buffers[id];
  many('.sample-switch button').forEach((b, i) => b.setAttribute('aria-pressed', i === id ? 'true' : 'false'));
  showEditor();
  draft.scrollTop = $('#live-result').parentElement.scrollTop = 0;
}
draft.oninput = () => {
  buffers[draftIndex] = draft.value;
  draftPreview();
};
$('.undo').onclick = () => {
  buffers[draftIndex] = presets[draftIndex][1];
  choosePreset(draftIndex);
};
presets.forEach(([key], i) => {
  const b = document.createElement('button');
  b.dataset.preset = key.toLowerCase();
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(icon.namespaceURI, 'use');
  use.setAttribute('href', '#symbol-' + b.dataset.preset);
  icon.append(use);
  b.append(icon, tr(key, ['综合', '聊天', '混排', '公式', '笔记'][i]));
  b.onclick = () => choosePreset(i);
  $('.sample-switch').append(b);
});
function controls() {
  const active = stream && !stream.end;
  $('.edit-input').hidden = !stream;
  $('.all-text').hidden = !stream || (stream.end && !stream.stopped);
  $('.cancel-input').hidden = !active || stream.finished;
  $('#local-note').hidden = !!stream;
  status.hidden = !stream;
  go.querySelector('span').textContent = !stream
    ? tr('Compare streams', '对比输出')
    : stream.end
      ? tr('Replay', '重播')
      : stream.paused
        ? tr('Resume', '继续')
        : tr('Pause', '暂停');
  go.querySelector('use').setAttribute(
    'href',
    !stream ? '#play' : stream.end ? '#reset' : stream.paused ? '#play' : '#pause'
  );
  const msg = !stream
    ? ''
    : stream.end
      ? stream.stopped
        ? tr('Stopped · received text kept', '已停止 · 保留已收内容')
        : stream.skipped
          ? tr('Full draft', '完整原稿')
          : tr('Complete', '已完成')
      : stream.paused
        ? tr('Paused', '已暂停')
        : stream.finished
          ? tr('Finishing received text…', '正在显示已收文字…')
          : tr('Simulated bursts', '模拟分批到达');
  if (msg !== status.textContent) status.textContent = msg;
}
function renderPair(force = false) {
  const s = stream;
  if (!s) return;
  const shown = s.engine.getVisible();
  const live = !s.end;
  const a = s.raw.length,
    b = shown.length,
    n = s.input.length;
  if (force || s.seenRaw !== s.raw || s.former !== s.finished) paint('immediate', s.raw, !s.finished);
  if (force || s.seen !== shown || s.wasLive !== live) paint('smooth', shown, live);
  s.seenRaw = s.raw;
  s.seen = shown;
  s.wasLive = live;
  s.former = s.finished;
  for (const [i, len] of [a, b].entries()) {
    const label = i ? $('#revealed') : $('#received');
    label.textContent = Math.floor((len / n) * 100) + '%';
    label.parentElement.nextElementSibling.firstElementChild.style.transform = 'scaleX(' + len / n + ')';
  }
  controls();
}
function drive(now) {
  if (!stream || stream.end || stream.paused) return;
  const s = stream;
  s.clock += Math.min(120, now - prevTime);
  prevTime = now;
  while (!s.finished && s.events.length && s.clock >= s.events[0][0]) {
    s.raw = s.input.slice(0, s.events.shift()[1]);
    s.engine.update(s.raw);
    if (!s.events.length) {
      s.finished = true;
      s.engine.finish();
    }
  }
  const runTick = s.callback;
  s.callback = null;
  runTick?.();
  s.end = s.finished && s.engine.isDrained();
  renderPair();
  if (!s.end) raf = requestAnimationFrame(drive);
}
function restartClock() {
  cancelAnimationFrame(raf);
  prevTime = performance.now();
  raf = requestAnimationFrame(drive);
}
// Keep the two renderers on the same imperfect network. Presets pause between
// meaningful pieces, including unfinished math. User edits use grapheme cuts.
function sampleEvents(chunks) {
  const gaps = [95, 170, 65, 120, 80, 180, 135, 160, 75];
  let time = 0,
    end = 0;
  return chunks.map((piece, index) => {
    end += piece.length;
    const event = [time, end];
    time += gaps[index % gaps.length];
    return event;
  });
}
function draftEvents(input) {
  const units = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(input)].map(
    (x) => x.index + x.segment.length
  );
  const times = [
    [0, 0.12],
    [145, 0.23],
    [365, 0.285],
    [450, 0.39],
    [610, 0.51],
    [805, 0.59],
    [1125, 0.62],
    [1225, 0.68],
    [1495, 0.815],
    [1655, 0.91],
    [1910, 1],
  ];
  return times
    .map(([ms, fraction]) => [ms, units[Math.max(0, Math.floor(units.length * fraction) - 1)]])
    .filter((event, i, all) => !i || event[1] !== all[i - 1][1]);
}
function begin() {
  if (!draft.value.trim()) return;

  stream?.engine.dispose();
  const input = draft.value;
  const s = (stream = {
    input,
    clock: 0,
    finished: false,
    stopped: false,
    paused: false,
    end: false,
    raw: '',
  });
  const [, original, chunks] = presets[draftIndex];
  s.events = input === original ? sampleEvents(chunks) : draftEvents(input);
  s.engine = createSmoothStreamController({
    pacing: 'balanced',
    now: () => s.clock,
    schedule: (cb) => {
      s.callback = cb;
      return () => {
        if (s.callback === cb) s.callback = null;
      };
    },
  });
  s.engine.update('');
  desk.hidden = true;
  duet.hidden = false;
  for (const reset of resetPanes) reset();
  renderPair(true);
  restartClock();
}
go.onclick = () => {
  if (!stream || stream.end) return begin();
  stream.paused = !stream.paused;
  if (!stream.paused) restartClock();
  else cancelAnimationFrame(raf);
  controls();
};
$('.cancel-input').onclick = () => {
  if (!stream || stream.finished) return;
  stream.stopped = true;
  stream.finished = true;
  stream.paused = false;
  stream.engine.finish();
  renderPair();
  restartClock();
};
$('.all-text').onclick = () => {
  if (!stream) return;
  cancelAnimationFrame(raf);
  stream.engine.snap(stream.input);
  stream.raw = stream.input;
  Object.assign(stream, { finished: true, end: true, stopped: false, skipped: true });
  renderPair(true);
};
$('.edit-input').onclick = () => {
  showEditor();
  draft.focus({ preventScroll: true });
};
function suspendStream() {
  if (stream && !stream.end && !stream.paused) go.click();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspendStream();
});

choosePreset(bindLanguage(presets, buffers, () => draftIndex));
onApproach($('#try'), () => {
  visible = true;
  if (!stream) draftPreview();
});
export function refreshPlayground() {
  if (stream) renderPair(true);
  else if (visible) draftPreview();
}
export function showChat() {
  choosePreset(presets.findIndex(([key]) => key === 'Chat'));
  if (!reduced.matches) begin();
  $('.spread').scrollIntoView({ block: 'center' });
}
