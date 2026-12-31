/* global document, window, IntersectionObserver, location, URL, history, localStorage, matchMedia */
export const $ = (s) => document.querySelector(s);
export const many = (s) => Array.from(document.querySelectorAll(s));
export const zh = document.documentElement.lang.startsWith('zh');
export const tr = (en, cn) => (zh ? cn : en);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const guideBase = () => document.documentElement.dataset.guides;
export const guideUrl = (slug) => guideBase() + slug + '/?framework=' + adapter.toLowerCase();

const preference = 'ai-markdown-docs-framework';
const url = new URL(location.href);
let requested = url.searchParams.get('framework') ?? url.searchParams.get('fw');
try {
  requested ??= localStorage.getItem(preference);
} catch {
  /* A URL selection still works without storage. */
}
export let adapter = requested?.toLowerCase() === 'vue' ? 'Vue' : 'React';

export function chooseAdapter(name) {
  adapter = name;
  const next = new URL(location.href);
  next.searchParams.delete('fw');
  next.searchParams.set('framework', name.toLowerCase());
  history.replaceState(history.state, '', next);
  try {
    localStorage.setItem(preference, name.toLowerCase());
  } catch {
    /* The URL still records the selection. */
  }
}

// Approach the demo before it becomes visible. Deep links and keyboard
// navigation can jump over the observer's margin in a single frame.
export function onApproach(section, init) {
  let observer;
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    observer?.disconnect();
    section.removeEventListener('focusin', start);
    section.removeEventListener('pointerdown', start);
    init();
  };
  if (!('IntersectionObserver' in window) || location.hash === '#' + section.id) return start();
  observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) start();
    },
    { rootMargin: '500px 0px' }
  );
  observer.observe(section);
  section.addEventListener('focusin', start);
  section.addEventListener('pointerdown', start);
}
