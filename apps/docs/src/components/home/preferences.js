/* global document, location, window, sessionStorage */
const language = document.querySelector('#language');
const handoff = 'ai-markdown-home:translation';

// Changing language goes to a real document. Only carry user edits during
// that navigation, never put Markdown in a URL or save it on every keystroke.
export function bindLanguage(presets, buffers, selected) {
  window.addEventListener('pageshow', () => {
    language.value = location.pathname;
  });
  language.addEventListener('change', () => {
    const edits = buffers.map((text, i) => (text === presets[i][1] ? null : text));
    const data = { path: language.value, index: selected(), edits };
    try {
      sessionStorage.setItem(handoff, JSON.stringify(data));
    } catch {
      /* Navigation still works without storage. */
    }
    location.assign(language.value + location.search + location.hash);
  });
  try {
    const saved = sessionStorage.getItem(handoff);
    if (!saved) return 0;
    sessionStorage.removeItem(handoff);
    const { path, index, edits } = JSON.parse(saved);
    if (path !== location.pathname || !Array.isArray(edits) || !Number.isInteger(index) || !presets[index]) return 0;
    for (let i = 0; i < buffers.length; i++) {
      if (typeof edits[i] === 'string') buffers[i] = edits[i];
    }
    return index;
  } catch {
    return 0;
  }
}
