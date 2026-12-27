/* global HTMLElement, URL, addEventListener, customElements, document, history, localStorage, location, scrollBy */
// Runs inline while the page is parsed, so the saved framework is shown before the first paint.
// Without JavaScript every framework stays visible, one after the other.
(() => {
  const key = 'ai-markdown-docs-framework';
  const save = (name) => {
    try {
      localStorage.setItem(key, name);
    } catch {
      // The choice still applies to this page.
    }
  };
  const read = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  // ?framework=vue opens a page for one framework. "mantine" stands for "React + Mantine".
  const requested = new URL(location.href).searchParams.get('framework');
  const groups = new Set();
  let count = 0;

  class FrameworkTabs extends HTMLElement {
    setup() {
      if (this.tabs) return;
      const id = ++count;
      this.panels = [...this.children].filter((child) => child.dataset.framework);
      const list = document.createElement('div');
      list.className = 'framework-tablist not-content';
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-label', document.documentElement.lang.startsWith('zh') ? '框架' : 'Framework');
      this.tabs = this.panels.map((panel, i) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.id = `framework-tab-${id}-${i}`;
        tab.setAttribute('role', 'tab');
        tab.textContent = panel.dataset.framework;
        tab.addEventListener('click', () => this.choose(i));
        tab.addEventListener('keydown', (event) => {
          const last = this.tabs.length - 1;
          const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i ? i - 1 : last, Home: 0, End: last }[
            event.key
          ];
          if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          this.choose(next);
          this.tabs[next].focus({ preventScroll: true });
        });
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        // Find in page opens a closed panel; keep the tabs in step with it.
        panel.addEventListener('beforematch', () => this.select(i));
        list.append(tab);
        return tab;
      });
      this.prepend(list);
      this.dataset.ready = '';
      groups.add(this);
      const linked = this.panels.find(({ dataset }) => dataset.framework.split(' ').at(-1).toLowerCase() === requested)
        ?.dataset.framework;
      // A link sets the first choice, but does not replace one the reader made.
      if (linked && !read()) save(linked);
      this.follow(linked ?? (requested === 'mantine' ? 'React' : read()));
      this.reveal();
    }
    disconnectedCallback() {
      groups.delete(this);
    }
    select(index) {
      this.tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        if (i === index) this.panels[i].removeAttribute('hidden');
        else this.panels[i].setAttribute('hidden', 'until-found');
      });
    }
    // Mantine is a React integration, so its readers fall back to React.
    follow(name) {
      const find = (label) => this.panels.findIndex((panel) => panel.dataset.framework === label);
      let index = find(name);
      if (index < 0 && name === 'React + Mantine') index = find('React');
      if (index >= 0) this.select(index);
      else if (!this.tabs.some((tab) => tab.ariaSelected === 'true')) this.select(0);
    }
    choose(index) {
      const name = this.panels[index].dataset.framework;
      const top = this.getBoundingClientRect().top;
      for (const group of groups) group.follow(name);
      // Panels above can change height. Keep the clicked tab where it was.
      scrollBy({ top: this.getBoundingClientRect().top - top, behavior: 'instant' });
      save(name);
      const address = new URL(location.href);
      if (!address.searchParams.has('framework')) return;
      address.searchParams.delete('framework');
      history.replaceState(history.state, '', address);
    }
    // An address can point into a closed panel, such as a former heading.
    reveal() {
      let id;
      try {
        id = decodeURIComponent(location.hash.slice(1));
      } catch {
        return;
      }
      const target = id && document.getElementById(id);
      const index = target ? this.panels.findIndex((panel) => panel.contains(target)) : -1;
      if (index < 0) return;
      this.select(index);
      return target;
    }
  }
  customElements.define('framework-tabs', FrameworkTabs);
  customElements.define(
    'framework-tabs-ready',
    class extends HTMLElement {
      connectedCallback() {
        this.closest('framework-tabs')?.setup();
      }
    }
  );
  addEventListener('hashchange', () => {
    for (const group of groups) group.reveal()?.scrollIntoView();
  });
})();
