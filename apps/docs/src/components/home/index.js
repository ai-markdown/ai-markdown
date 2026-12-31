/* global document, window, location */
import './study.js';
import { many, adapter } from './ui.js';
import { showResearch } from './cover.js';
import { refreshPlayground, showChat } from './playground.js';
import { displayReport } from './report.js';
import { refreshRecipes, followCode } from './recipes.js';

for (const group of many('.adapter-pair')) {
  for (const original of many('.tabset button')) {
    const button = original.cloneNode(true);
    button.dataset.renderer = original.dataset.adapter;
    delete button.dataset.adapter;
    button.onclick = () => {
      if (adapter !== button.dataset.renderer) original.click();
    };
    group.append(button);
  }
}

let current;
function syncRenderer() {
  if (current !== adapter) {
    current = adapter;
    for (const b of many('[data-renderer]')) b.setAttribute('aria-pressed', String(b.dataset.renderer === adapter));
    refreshPlayground();
    displayReport();
  }
  refreshRecipes();
}

function followHash() {
  const hash = location.hash.slice(1);
  if (hash === 'research') showResearch();
  if (hash === 'chat') showChat();
  followCode(hash);
}
document.addEventListener('cover-change', syncRenderer);
window.addEventListener('hashchange', followHash);
syncRenderer();
followHash();
