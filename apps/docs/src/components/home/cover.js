/* global document, requestAnimationFrame, cancelAnimationFrame, performance, console, location, URLSearchParams, CustomEvent */
import { $, many, adapter, chooseAdapter, reduced, tr, zh } from './ui.js';
import React from 'react';
import { h } from 'vue';
import ReactMarkdown, { AIMarkdownDocuments as RDocs, AIMarkdownStreamingCursor as RCursor } from '@ai-markdown/react';
import VueMarkdown, { AIMarkdownDocuments as VDocs, AIMarkdownStreamingCursor as VCursor } from '@ai-markdown/vue';
import { createRenderer, contentPreprocessors, urlTransform, chooseCode } from './render.js';
import { duration, example, missingSourceAt, toolAt } from './samples.js';

const params = new URLSearchParams(location.search);
const book = $('.folio'),
  panel = $('#answer'),
  play = $('.play'),
  timerText = $('.stream-time'),
  range = $('#position');
let name = ['reasoning', 'engineering'].includes(params.get('topic')) ? params.get('topic') : 'research',
  lang = zh ? 'zh' : 'en',
  sample,
  elapsed = 0,
  frame,
  playing = false,
  started = 0;
let render,
  unmount,
  failed = false,
  generation = 0,
  lastPosition = -1,
  lastLookup;
const announce = (msg) => ($('.announce').textContent = msg);

function tool(v, state) {
  if (!state) return null;
  const { c } = sample;
  const el = v ? h : React.createElement,
    cls = v ? 'class' : 'className';
  const code = state === 'code',
    pending = state === 'waiting' || state === 'missing';
  const path = code
    ? 'M5 6l6 6-6 6m8 0h7'
    : 'M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0M3 12h18M12 3c-5.5 5-5.5 13 0 18 5.5-5 5.5-13 0-18';
  const icon = (d, key) => el('svg', { key, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, el('path', { d }));
  const result = code
    ? '"Moon Phases" → "moon-phases"'
    : pending
      ? state === 'missing'
        ? ''
        : c.pending
      : 'NASA  ·  ' + c.found;
  return el(
    'div',
    {
      [cls]: 'tool ' + state,
      title: tr('Simulated tool result · supplied by the app', '由应用提供的模拟结果'),
      key: 'tool',
    },
    [
      icon(path, 'type'),
      el('b', { key: 'label' }, code ? c.ran : c.web),
      el('span', { key: 'value' }, !code && !pending ? 'NASA' : result),
      !code &&
        (state === 'found' || state === 'missing') &&
        el(
          'button',
          {
            key: 'source',
            onClick: toggleSource,
            type: 'button',
            title: tr('Toggle the simulated source', '切换模拟来源'),
          },
          pending ? tr('Add source', '补上来源') : tr('Remove source', '移除来源')
        ),
      icon(pending ? 'M12 3a9 9 0 1 1-9 9' : 'M4 12.5 9.5 18 20 6', 'check'),
    ]
  );
}
// Both adapters get the same boundaries and position. Append the source
// definition separately, without remounting the two preceding blocks.
function view(v, state) {
  const el = v ? h : React.createElement,
    cls = v ? 'class' : 'className';
  const base = {
    accessibilityLabels: zh
      ? {
          footnotes: '来源',
          footnote: (n) => '查看来源 ' + n,
          footnoteBackref: (n, i) => '回到来源 ' + n + ' 的第 ' + i + ' 处引用',
        }
      : undefined,
    urlTransform,
    colorScheme: 'light',
    streamingCursor: v ? VCursor : RCursor,
  };
  const chunk = (id) => {
    const props = { ...base, content: state.blocks[id], streaming: state.active === id };
    if (props.streaming) props.contentPreprocessors = contentPreprocessors;
    if (state.name === 'research') Object.assign(props, { documentId: 'research', documentIndex: id });
    if (state.name === 'engineering') props.customComponents = chooseCode(v);
    return el('div', { [cls]: 'chunk part' + id, key: id }, [
      el(v ? VueMarkdown : ReactMarkdown, { ...props, key: 'md' }),
    ]);
  };
  const children = () => {
    const body = [chunk(0), tool(v, state.lookup)];
    if (state.blocks.length > 1) body.push(chunk(1));
    if (state.blocks[2]) body.push(chunk(2));
    return body;
  };
  if (state.name === 'research') return v ? h(VDocs, null, { default: children }) : el(RDocs, null, children());
  return v ? h('div', children()) : el('div', null, children());
}
function toggleSource() {
  stop();
  elapsed = elapsed >= duration ? missingSourceAt : duration;
  update();
  announce(
    elapsed >= duration
      ? tr('One source, two backlinks.', '一条来源，两处回链。')
      : tr('Source removed.', '已移除来源。')
  );
}
function mount() {
  const id = ++generation;
  unmount?.();
  const onError = (e) => {
    if (id === generation) failure(e);
  };
  const renderer = createRenderer(panel, adapter, view, onError);
  render = renderer.render;
  unmount = renderer.dispose;
  lastPosition = -1;
}
function failure(error) {
  if (failed) return;
  failed = true;
  stop();
  panel.hidden = true;
  $('.failure').hidden = false;
  play.disabled = range.disabled = true;
  book.dataset.state = 'failed';
  announce(tr('Preview unavailable. Try again.', '预览暂不可用，请重试。'));
  console.error(error);
}
function showLines(raw, done) {
  const rows = document.createDocumentFragment();
  const lines = raw.split('\n');
  for (const [i, line] of lines.entries()) {
    const row = document.createElement('div');
    row.className = 'row';
    if (/^\[.*\]:/.test(line)) row.classList.add('definition');
    for (const m of line.matchAll(
      /(##[^\n]+|\[\^1\]|\[m\]|\*\*[^*]+\*{0,2}|!\[[^\]]+\]|\bconst\b|\bflowchart\b)|(https:\/\/\S+|\x60+|\$+|[\w-]+\.svg|=>|-->|\{|\}|\^|_)|(\||-{2,})|(\w+| +|.)/gu
    )) {
      const tag = document.createElement(m[1] ? 'b' : m[2] ? 'em' : m[3] ? 'u' : 'span');
      tag.textContent = m[0];
      row.append(tag);
    }
    if (!done && i === lines.length - 1) {
      row.classList.add('current');
      row.append(document.createElement('ins'));
    }
    rows.append(row);
  }
  $('.source').replaceChildren(rows);
  const tail = $('.wire code');
  tail.textContent = done
    ? tr('Simulated stream', '模拟输入') + ' · ' + sample.file
    : raw.trimEnd().split('\n').at(-1) || sample.file;
  tail.scrollLeft = tail.scrollWidth;
}
const recap = play.querySelector('svg').innerHTML;
const resume = '<path d="M6 3.5 20 12 6 20.5Z" fill="currentColor" />';
const pause = '<path d="M8 5v14M16 5v14" stroke-width="3.5" />';
const frames = {
  playing: [pause, tr('Pause stream', '暂停')],
  paused: [resume, tr('Resume stream', '继续')],
  done: [recap, tr('Replay stream', '重播')],
  start: [resume, tr('Play stream', '播放')],
};
function update() {
  const { cues, raw, parts } = sample;
  const done = elapsed >= duration;
  const state = playing ? 'playing' : done ? 'done' : elapsed ? 'paused' : 'start';
  if (state !== book.dataset.state) {
    book.dataset.state = state;
    const [icon, text] = frames[state];
    play.querySelector('svg').innerHTML = icon;
    play.querySelector('span').textContent = text;
    play.title = text;
    play.setAttribute('aria-label', text);
    play.dataset.short = zh ? text : text.split(' ')[0];
  }
  range.value = Math.round((elapsed / duration) * 1000);
  const seconds = (elapsed / 1000).toFixed(1);
  if (timerText.textContent !== seconds + 's') timerText.textContent = seconds + 's';
  range.setAttribute(
    'aria-valuetext',
    tr(seconds + ' of ' + duration / 1000 + ' seconds', seconds + ' 秒，共 ' + duration / 1000 + ' 秒')
  );
  book.style.setProperty('--progress', range.value / 10 + '%');
  for (const mark of $('.rail').children) mark.classList.toggle('past', Number(mark.dataset.time) <= elapsed);
  const cue = cues.findIndex(([time]) => time > elapsed);
  let n = raw.length;
  if (!done) {
    const [t0, p0] = cues[cue - 1],
      [t1, p1] = cues[cue];
    n = Math.floor(p0 + (p1 - p0) * ((elapsed - t0) / (t1 - t0)));
    if (name === 'research' && cue === cues.length - 1) n = p0;
  }
  const lookup =
    name === 'research' && elapsed >= toolAt
      ? done
        ? 'found'
        : elapsed >= missingSourceAt
          ? 'missing'
          : 'waiting'
      : name === 'engineering' && elapsed >= toolAt
        ? 'code'
        : '';
  if (n === lastPosition && lookup === lastLookup) return;
  lastPosition = n;
  lastLookup = lookup;
  let offset = 0,
    active = -1;
  const blocks = parts.map((text, i) => {
    const count = Math.max(0, Math.min(n - offset, text.length));
    if (count > 0 && count < text.length) active = i;
    offset += text.length + 2;
    return text.slice(0, count);
  });
  showLines(raw.slice(0, n), done);
  book.dataset.arrived = String(done);
  try {
    render({ blocks, active, lookup, name });
  } catch (error) {
    failure(error);
  }
}
function stop() {
  cancelAnimationFrame(frame);
  playing = false;
}
function tick(now) {
  if (!playing) return;
  elapsed = Math.max(0, Math.min(now - started, duration));
  if (elapsed === duration) {
    stop();
    announce(tr('Stream complete.', '已播放完毕。'));
  }
  update();
  if (playing) frame = requestAnimationFrame(tick);
}
function run() {
  if (elapsed >= duration) elapsed = 0;
  started = performance.now() - elapsed;
  playing = true;
  update();
  frame = requestAnimationFrame(tick);
}
function toggle() {
  if (failed) return;
  if (playing) {
    stop();
    update();
    announce(tr('Stream paused.', '已暂停。'));
  } else {
    run();
    announce(tr('Playing ', '正在播放 ') + sample.file);
  }
}
function side(value) {
  book.dataset.side = value;
  for (const b of many('button[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === value));
}
function select({ restart = false, fromUser = false } = {}) {
  const animate = restart ? !reduced.matches && (fromUser || !location.hash) && !document.hidden : playing;
  stop();
  if (restart) elapsed = animate ? 0 : duration;
  failed = false;
  play.disabled = range.disabled = panel.hidden = false;
  $('.failure').hidden = true;
  sample = example(name, lang);
  book.dataset.example = name;
  $('.question').textContent = sample.question;
  $('.print').lang = $('[data-lang="' + lang + '"]').lang;
  $('.wire').lang = 'en';
  $('#file').textContent = sample.file;
  for (const [key, selected] of [
    ['lang', lang],
    ['topic', name],
    ['adapter', adapter],
  ]) {
    for (const b of many('button[data-' + key + ']'))
      b.setAttribute('aria-pressed', String(b.dataset[key] === selected));
  }
  document.dispatchEvent(new CustomEvent('cover-change'));
  $('.rail').replaceChildren(
    ...sample.markers.map((time) => {
      const dot = document.createElement('i');
      dot.style.left = (time / duration) * 100 + '%';
      dot.dataset.time = time;
      return dot;
    })
  );
  mount();
  if (animate) run();
  else update();
}
for (const b of many('[data-topic]'))
  b.onclick = () => {
    name = b.dataset.topic;

    side('preview');
    select({ restart: true, fromUser: true });
    announce(tr('Showing ', '正在显示 ') + sample.file);
  };
for (const b of many('button[data-side]')) b.onclick = () => side(b.dataset.side);
for (const b of many('[data-lang]'))
  b.onclick = () => {
    if (b.dataset.lang === lang && !failed) return;

    lang = b.dataset.lang;
    select();
    announce(b.getAttribute('aria-label'));
  };
for (const b of many('[data-adapter]'))
  b.onclick = () => {
    if (b.dataset.adapter === adapter && !failed) return;
    chooseAdapter(b.dataset.adapter);
    select();
    announce(tr('Rendering with ', '当前框架为 ') + adapter);
  };
$('.failure button').onclick = () => {
  select({ restart: true, fromUser: true });
  play.focus();
};
play.onclick = toggle;
range.oninput = () => {
  stop();
  elapsed = duration * (Number(range.value) / 1000);
  update();
};
range.onkeydown = (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    stop();
    elapsed = Math.max(0, Math.min(duration, elapsed + (e.key === 'ArrowLeft' ? -100 : 100)));
    update();
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) toggle();
});
reduced.addEventListener('change', () => {
  if (reduced.matches && playing) {
    stop();
    elapsed = duration;
    update();
  }
});
select({ restart: true });

export { name as topic, lang };
export function showResearch() {
  name = 'research';
  stop();
  elapsed = missingSourceAt;
  side('preview');
  select();
  $('.stage').scrollIntoView({ block: 'center' });
}
panel.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a) return;
  if (a.hasAttribute('data-footnote-ref') || a.hasAttribute('data-footnote-backref')) {
    const destination = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (destination) {
      e.preventDefault();
      destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
      destination.scrollIntoView({ block: 'nearest' });
      if (!reduced.matches)
        destination.animate([{ backgroundColor: 'rgba(146, 185, 86, .35)' }, { backgroundColor: 'transparent' }], 1000);
    }
  } else if (a.protocol === 'https:') {
    a.target = '_blank';
    a.rel = 'noopener';
  }
});
