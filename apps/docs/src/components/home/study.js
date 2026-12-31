/* global document, window, ResizeObserver */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, many, zh, tr } from './ui.js';
const study = $('#inspect');
const scene = $('.night-scene');
const paper = $('.paper');
const rawToggle = $('.raw-toggle');
const steps = many('[data-point]');
const preview = $('.snapshot');
const rawNote = $('.snapshot-raw');
// Only the build-time, verified snapshots from trace.mjs are inserted as HTML.
const trace = JSON.parse(study.dataset.snapshots);
let point = 0;
let reader = null;

// Keep the unchanged parts of the note in place. These are the same three
// engine snapshots as before, checked against full parses in trace.mjs.
const noteFrames = trace.map(({ html }) => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
});
function showPoint(n) {
  point = n;
  const item = trace[n];
  if (paper.dataset.step !== String(n)) {
    const next = noteFrames[n];
    if (!preview.children.length) preview.replaceChildren(next.cloneNode(true));
    else
      Array.from(next.children).forEach((block, i) => {
        const current = preview.children[i];
        if (!current) preview.append(block.cloneNode(true));
        else if (!current.isEqualNode(block)) current.replaceWith(block.cloneNode(true));
      });
    const oldText = n ? trace[n - 1].content : '';
    const added = document.createElement('span');
    added.textContent = item.content.trimEnd().slice(oldText.length);
    rawNote.replaceChildren(oldText, added);
    steps.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === n)));
    $('.page-no').textContent = '0' + (n + 1);
    paper.dataset.step = n;
  }
  $('.reused').textContent = (
    zh
      ? ['解析了 3 个区块', '复用 2 个区块', '解析了 1 条链接']
      : ['3 blocks parsed', item.reused.length + ' blocks reused', '1 link resolved']
  )[n];
}
steps.forEach((button, n) => {
  button.onclick = () => {
    if (!reader) return showPoint(n);
    // Navigate within the stationary part of the scene. No animation queue:
    // the next scroll in either direction resumes at the selected step.
    const fraction = [0, 0.5, 0.94][n];
    window.scrollTo({ top: reader.start + fraction * (reader.end - reader.start), behavior: 'instant' });
    ScrollTrigger.update();
  };
});
rawToggle.onclick = () => {
  const raw = rawToggle.getAttribute('aria-pressed') !== 'true';
  rawToggle.setAttribute('aria-pressed', String(raw));
  rawToggle.querySelector('use').setAttribute('href', raw ? '#eye' : '#code');
  rawToggle.querySelector('span').textContent = raw ? tr('Preview', '预览') : 'Markdown';
  preview.hidden = raw;
  rawNote.hidden = !raw;
};
showPoint(0);

const essay = $('.chapter.studio');
// The paper settles before the reading track begins. Only this section has
// extra runway; the document's own scroll position is the single playhead.
gsap.registerPlugin(ScrollTrigger);
gsap.matchMedia().add('(prefers-reduced-motion: no-preference) and (min-height: 560px)', () => {
  study.classList.add('guided');
  const moons = many('.orbit .phase');
  const path = $('.lunar-path');
  const sky = $('.sky svg');
  const advance = ({ progress }) => {
    const n = progress < 0.31 ? 0 : progress < 0.69 ? 1 : 2;
    if (n !== point) showPoint(n);
    const lit = 2 + 6 * progress;
    path.style.strokeDashoffset = String(1 - lit / 8);
    moons.forEach((moon, i) => {
      const reveal = Math.min(1, Math.max(0, lit - i + 1));
      moon.style.opacity = 0.24 + 0.76 * reveal;
      moon.style.scale = 0.78 + 0.22 * reveal;
    });
    study.style.setProperty('--read', progress);
    sky.style.transform = 'rotate(' + (progress * 13 - 7) + 'deg) scale(1.16)';
  };
  const inset = () => Math.min(0, document.documentElement.clientHeight - scene.offsetHeight);
  reader = ScrollTrigger.create({
    trigger: study,
    start: () => {
      const top = inset();
      scene.style.top = top + 'px';
      return 'top ' + top + 'px';
    },
    end: () => '+=' + (study.offsetHeight - scene.offsetHeight),
    onUpdate: advance,
    onRefresh: advance,
  });
  const arrival = gsap.fromTo(
    '.plate',
    { rotation: 3.4, y: 42 },
    {
      rotation: 0,
      y: 0,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: study,
        start: 'top 94%',
        end: 'top 4%',
        scrub: true,
      },
    }
  );
  // A layout change can move the chapter while ScrollTrigger is still
  // debouncing a viewport resize. Keep button destinations in the same
  // coordinate system as the sticky scene, even during a live resize.
  const geometry = new ResizeObserver(() => {
    reader?.refresh();
    arrival.scrollTrigger?.refresh();
  });
  for (const el of [$('.cover'), study, scene]) geometry.observe(el);
  return () => {
    geometry.disconnect();
    reader = null;
    study.classList.remove('guided');
    study.style.removeProperty('--read');
    scene.style.removeProperty('top');
    sky.style.removeProperty('transform');
    path.style.removeProperty('stroke-dashoffset');
    moons.forEach((moon) => {
      moon.style.removeProperty('opacity');
      moon.style.removeProperty('scale');
    });
  };
});
gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
  const enter = (trigger, targets, from, stagger = 0.05) =>
    gsap.from(targets, {
      ...from,
      stagger,
      duration: 0.56,
      ease: 'power3.out',
      scrollTrigger: { trigger, start: 'top 93%', once: true },
    });
  enter(essay, '.lab-intro > *', { y: 18 });
  enter('.spread', '.spread', { rotation: -0.7, scale: 0.98, y: 24 });
  enter('.starter', '.orientation > *, .manual', { y: 17 });
  gsap.from('.ridge', {
    y: 46,
    stagger: 0.11,
    ease: 'none',
    scrollTrigger: { trigger: '.landscape', start: 'top bottom', end: 'bottom bottom', scrub: true },
  });
});
document.fonts.ready.then(() => ScrollTrigger.refresh());
