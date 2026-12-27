/* global Blob, ClipboardItem, document, fetch, navigator, clearTimeout, setTimeout */
// The link next to the button leads to the same file, so the page works without this script.
(() => {
  const button = document.querySelector('.copy-page');
  const { href } = document.querySelector('.view-markdown');
  const status = document.querySelector('.copy-page-status');
  let timer;
  let last = '';
  const report = (message) => {
    clearTimeout(timer);
    // Some screen readers skip a message that repeats the previous one.
    status.textContent = last = message === last ? `${message}\u00A0` : message;
    timer = setTimeout(() => (status.textContent = ''), 3000);
  };
  const load = async () => {
    const response = await fetch(href);
    if (!response.ok) throw new Error(`${response.status}`);
    return new Blob([await response.text()], { type: 'text/plain' });
  };
  button.addEventListener('click', async () => {
    try {
      // Safari allows the write only if it starts during the click, before the file has arrived.
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': load() })]);
      report(button.dataset.copied);
    } catch {
      report(button.dataset.failed);
    }
  });
  button.hidden = false;
})();
