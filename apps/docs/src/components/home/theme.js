/* global document, localStorage, matchMedia, window */
// Inlined before paint. Starlight stores an empty string for "auto".
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const key = 'starlight-theme';
  const update = () => {
    let mode = 'auto';
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'light' || saved === 'dark') mode = saved;
    } catch {
      /* System preference still works when storage is blocked. */
    }
    const select = document.querySelector('#theme');
    if (select) select.value = mode;
    document.documentElement.dataset.theme = mode === 'auto' ? (system.matches ? 'dark' : 'light') : mode;
  };
  update();
  window.addEventListener('pageshow', update);
  window.addEventListener('storage', update);
  system.addEventListener('change', update);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.querySelector('#theme');
    update();
    select.addEventListener('change', () => {
      const manual = select.value === 'auto' ? '' : select.value;
      document.documentElement.dataset.theme = manual || (system.matches ? 'dark' : 'light');
      try {
        localStorage.setItem(key, manual);
      } catch {
        /* Keep the selection on this page. */
      }
    });
  });
})();
