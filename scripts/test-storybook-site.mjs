/* eslint-disable no-undef */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startStorybookServer } from './storybook-static-server.mjs';
import { chromium } from 'playwright';

const { server, origin, base } = await startStorybookServer();
// Storybook 10.6 can drop a composed catalog's index while the manager loads
// (see the note in tooling/storybook-kit/common/manager.ts). The manager
// config restores it, but a Controls panel drawn in the meantime stays empty
// until its tab is selected again, so select it a second time when needed.
async function openControls(page, storyEntry, control) {
  // The panel belongs to the story the manager has loaded, which can follow
  // the preview by a moment.
  await page.locator(storyEntry).waitFor();
  const controls = page.getByRole('tab', { name: /^Controls/ });
  await controls.click();
  try {
    await page.locator(control).waitFor({ timeout: 5000 });
  } catch {
    await page.getByRole('tab', { name: /^Actions/ }).click();
    await controls.click();
  }
  return page.locator(control);
}
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Live demos use Picsum; fulfill only its seeded photo requests locally so
  // acceptance remains deterministic and does not depend on a third-party CDN.
  const isPicsumImage = (req) =>
    req.resourceType() === 'image' && /^https:\/\/picsum\.photos\/seed\/[a-z0-9-]+\/\d+\/\d+$/.test(req.url());
  const photoFixture = await readFile('tooling/storybook-kit/assets/placeholder-200x300.svg');
  await page.route('https://picsum.photos/**', (route) =>
    isPicsumImage(route.request()) ? route.fulfill({ contentType: 'image/svg+xml', body: photoFixture }) : route.abort()
  );
  // react-scan (the dev overlay, armed in this build but not in the docs
  // export) asks react-grab.com for its latest version once it loads. Answer
  // that one check offline instead of reaching the network.
  const isReactGrabVersionCheck = (req) => /^https:\/\/www\.react-grab\.com\/api\/version\?/.test(req.url());
  await page.route('https://www.react-grab.com/**', (route) =>
    isReactGrabVersionCheck(route.request()) ? route.fulfill({ status: 204 }) : route.abort()
  );
  // All other remote assets remain unexpected.
  page.on('request', (req) => {
    if (
      /^https?:/.test(req.url()) &&
      new URL(req.url()).origin !== origin &&
      !isPicsumImage(req) &&
      !isReactGrabVersionCheck(req)
    )
      errors.push(`External request: ${req.url()}`);
  });
  // The hub's links must work under a deployment prefix, not open iframe.html
  // with a manager query. MDX-only pages must show their real tables and code.
  await page.goto(`${base}?path=/docs/ai-markdown-overview--docs`);
  const hub = page.frameLocator('iframe[src*="iframe.html"]');
  await hub.locator('.aimd-catalog-link').first().waitFor();
  assert.equal(await hub.locator('a[href*="%7B"]').count(), 0, 'MDX links must not contain literal expressions');
  await hub.locator('.aimd-catalog-link[href*="vue_introduction"]').click();
  await page.waitForURL(`${base}?path=/docs/vue_introduction--docs`);
  await page.frameLocator('iframe[src*="/vue/iframe.html"]').locator('.aimd-docs-code').waitFor();
  for (const [framework, id] of [
    ['react', 'introduction--docs'],
    ['vue', 'introduction--docs'],
    ['react', 'integrations-mantine-overview--docs'],
  ]) {
    await page.goto(`${base}${framework}/iframe.html?id=${id}&viewMode=docs&globals=theme:light`);
    await page.locator('.sbdocs-content > table').waitFor();
    const samples = page.locator('.aimd-docs-code');
    await samples.first().waitFor();
    assert(
      (await samples.first().innerText()).includes('import') ||
        (await samples.first().innerText()).includes('npm install')
    );
    assert((await samples.first().boundingBox()).height > 30, 'Code sample must be visible');
  }
  // Rich Vue code reads a factory theme callback, including proxied Controls args.
  for (const theme of ['light', 'dark']) {
    await page.goto(
      `${base}vue/iframe.html?id=customization-rich-components--direct-registration&viewMode=story&globals=theme:${theme}`
    );
    await page.locator(`.aimd-code[data-aimd-color-scheme="${theme}"]`).first().waitFor();
    assert.equal(await page.locator('.aimd-code').count(), 2);
  }
  // A globals change can remount docs while its iframe URL still has the old
  // theme. Verify both shell and embedded renderer without reloading.
  await page.goto(`${base}vue/?path=/docs/customization-custom-components--docs&globals=theme:light`);
  const docs = page.frameLocator('iframe[src*="iframe.html"]');
  await docs.locator('.aimd-story').first().waitFor();
  for (const theme of ['Dark', 'Light']) {
    await page.getByRole('button', { name: /Preview color scheme/ }).click();
    await page.getByRole('option', { name: theme, exact: true }).click();
    const frame = page.frames().find((f) => f.url().includes('/vue/iframe.html'));
    await frame.waitForFunction(
      (scheme) =>
        document.querySelector('.aimd-docs')?.style.colorScheme === scheme &&
        [...document.querySelectorAll('.aimd-story')].every((node) => node.style.colorScheme === scheme),
      theme.toLowerCase()
    );
  }
  assert(
    (await docs.locator('.aimd-story').first().boundingBox()).height < 600,
    'Embedded samples should fit their content'
  );
  // The Theme toolbar offers System next to Light and Dark. On System the preview follows the system setting;
  // on a fixed scheme it does not.
  const vueFrame = () => page.frames().find((f) => f.url().includes('/vue/iframe.html'));
  const previewScheme = (scheme) =>
    vueFrame().waitForFunction(
      (expected) => document.querySelector('.aimd-docs')?.style.colorScheme === expected,
      scheme
    );
  const pickTheme = async (name) => {
    await page.getByRole('button', { name: /Preview color scheme/ }).click();
    await page.getByRole('option', { name, exact: true }).click();
  };
  const savedMode = () => page.evaluate(() => localStorage.getItem('aimd-storybook-color-scheme-mode'));
  assert.equal(await savedMode(), 'light', 'a fixed scheme is remembered');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(300);
  await previewScheme('light');
  await pickTheme('System');
  await previewScheme('dark');
  assert.equal(await savedMode(), null, 'System is the absence of a saved scheme');
  await page.emulateMedia({ colorScheme: 'light' });
  await previewScheme('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await previewScheme('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await previewScheme('light');
  // Embedded in the documentation site, System means that page's theme, whatever the operating system says.
  const story = `${base}vue/iframe.html?id=customization-rich-components--direct-registration&viewMode=story`;
  await page.route(`${base}embedding-page.html`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html data-theme="dark"><body><iframe id="embedded-catalog" src="${story}" style="width:900px;height:600px"></iframe></body></html>`,
    })
  );
  await page.goto(`${base}embedding-page.html`);
  const embedded = page.frameLocator('#embedded-catalog');
  await embedded.locator('.aimd-code[data-aimd-color-scheme="dark"]').first().waitFor();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
  });
  await embedded.locator('.aimd-code[data-aimd-color-scheme="light"]').first().waitFor();
  const react = await (await fetch(base + 'react/index.json')).json();
  const vue = await (await fetch(base + 'vue/index.json')).json();
  // Common capabilities must remain discoverable under identical chapter names.
  const commonChapters = [
    'Playground',
    'Basics/Markdown Basics',
    'Basics/Math',
    'Basics/CJK & International Text',
    'Basics/Footnotes & Definition Lists',
    'Basics/Engine Plugins',
    'Customization/Custom Components',
    'Customization/Rich Components',
    'Customization/Theming/Font Size & Color Scheme',
    'Customization/Theming/Custom Typography & ExtraStyles',
    'Customization/Theming/Design Tokens',
    'Customization/Metadata',
    'Customization/URL Sanitization',
    'Customization/Content Preprocessors',
    'Customization/Orphan References',
    'Streaming/Streaming Basics',
    'Streaming/Streaming Images',
    'Streaming/Incremental Parsing',
    'Streaming/Smooth Streaming',
    'Streaming/Streaming Cursor',
    'Streaming/Turn Taking',
    'Streaming/Error Recovery',
    'Documents/Cross-Chunk Coordination',
    'Documents/Definition Lifecycle',
  ];
  const sharedSequence = (index) => [
    ...new Set(
      Object.values(index.entries)
        .filter((entry) => entry.type === 'story' && commonChapters.includes(entry.title))
        .map((entry) => entry.title)
    ),
  ];
  assert.deepEqual(sharedSequence(vue), sharedSequence(react), 'Shared chapter order must match across renderers');
  for (const title of commonChapters) {
    for (const [framework, index] of [
      ['react', react],
      ['vue', vue],
    ]) {
      assert(
        Object.values(index.entries).some((entry) => entry.type === 'story' && entry.title === title),
        `${framework}: shared chapter missing: ${title}`
      );
    }
  }
  for (const [framework, index] of [
    ['react', react],
    ['vue', vue],
  ]) {
    assert(
      Object.values(index.entries).some((entry) => entry.tags.includes('qa')),
      `${framework}: public export must retain QA in its index`
    );
    const entry = Object.values(index.entries).find((e) => e.title === 'Playground' && e.type === 'story');
    assert(entry, `${framework} playground missing`);
    await page.goto(`${base}${framework}/iframe.html?id=${entry.id}&viewMode=story&globals=autoStart:off`);
    await page.locator('#storybook-root table').waitFor({ timeout: 30000 });
    await page.reload();
    await page.locator('#storybook-root table').waitFor({ timeout: 30000 });
    await page.goto(`${base}?path=/story/${framework}_${entry.id}&globals=autoStart:off`);
    await page
      .frameLocator(`iframe[src*="/${framework}/iframe.html"]`)
      .locator('#storybook-root table')
      .waitFor({ timeout: 30000 });
    // The composed sidebar hides the QA checks; the top-level group always renders when shown.
    await page.locator(`#${framework}_${entry.id}`).waitFor();
    assert.equal(
      await page.locator(`[id="${framework}_qa"]`).count(),
      0,
      `${framework}: QA group in the public sidebar`
    );
    if (framework === 'vue') {
      const corpus = await readFile('corpus/documents/markdown.md', 'utf8');
      const sample = corpus
        .slice(corpus.indexOf('### block-quotes\n'), corpus.indexOf('### block-thematic-breaks\n'))
        .trim();
      assert(sample.length > 0);
      const frame = page.frames().find((candidate) => candidate.url().includes('/vue/iframe.html'));
      assert(frame, 'Vue playground preview frame missing');
      await frame.waitForFunction(
        (id) =>
          window.__STORYBOOK_PREVIEW__?.storyRenders.some((render) => render.id === id && render.phase === 'finished'),
        entry.id
      );
      // Addon selection persists independently from the rendered story. Exercise
      // a non-Controls starting state instead of relying on the default panel.
      await page.getByRole('tab', { name: /^Interactions/ }).click();
      await (await openControls(page, `#vue_${entry.id}`, '#control-content')).fill(sample);
      const preview = page.frameLocator('iframe[src*="/vue/iframe.html"]');
      await preview.locator('#storybook-root table').waitFor({ state: 'detached' });
      await preview.locator('#storybook-root blockquote').first().waitFor();
      assert.equal(await preview.locator('#storybook-root h3').first().textContent(), 'block-quotes');
    }
  }
  const chipStory = 'integrations-mantine-rich-components--default-generating-chip';
  await page.goto(`${base}?path=/story/react_${chipStory}`);
  const chipCanvas = page.frameLocator('iframe[src*="/react/iframe.html"]').locator('#storybook-root');
  await chipCanvas.locator('.aimd-image-generating').waitFor();
  const contentControl = await openControls(page, `#react_${chipStory}`, '#control-content');
  const partialImage = await contentControl.inputValue();
  assert.equal(partialImage, '![Architecture sketch](./placeholder-');
  await contentControl.fill(partialImage + '200x300.svg)');
  await chipCanvas.locator('img[src="./placeholder-200x300.svg"]').waitFor();
  await chipCanvas.locator('.aimd-image-generating').waitFor({ state: 'detached' });

  // Public component subentries and the Markdown root must share context in
  // the static build too; development source aliases can hide a duplicate.
  for (const framework of ['react', 'vue']) {
    await page.goto(
      `${base}${framework}/iframe.html?id=customization-rich-components--direct-registration&viewMode=story`
    );
    await page.locator('#storybook-root .aimd-diagram svg').waitFor();
    assert.equal(await page.locator('#storybook-root .aimd-code').count(), 2);
    assert.equal(await page.locator('#storybook-root .aimd-table-scroll table').count(), 1);
    assert.equal(await page.locator('#storybook-root .aimd-image-trigger').count(), 1);
    // A mounted image component can still hide a broken deployment URL.
    await page.waitForFunction(() => {
      const image = document.querySelector('#storybook-root .aimd-image:has(.aimd-image-trigger) img');
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    });
  }
  // Plugin comparisons must read live Controls, not capture their initial source.
  const pluginStory = 'basics-engine-plugins--smartypants';
  await page.goto(`${base}?path=/story/vue_${pluginStory}`);
  await page.frameLocator('iframe[src*="/vue/iframe.html"]').locator('[data-plugin-panel="enabled"]').waitFor();
  const pluginFrame = page.frames().find((frame) => frame.url().includes('/vue/iframe.html'));
  assert(pluginFrame, 'Vue plugin preview frame missing');
  await pluginFrame.waitForFunction(
    (id) =>
      window.__STORYBOOK_PREVIEW__?.storyRenders.some((render) => render.id === id && render.phase === 'finished'),
    pluginStory
  );
  const comparisonSource = (await readFile('corpus/documents/markdown.md', 'utf8'))
    .split('### block-quotes\n')[1]
    .split('### block-thematic-breaks\n')[0]
    .trim();
  assert(comparisonSource.length > 0);
  await (await openControls(page, `#vue_${pluginStory}`, '#control-content')).fill(comparisonSource);
  await pluginFrame.waitForFunction(() =>
    ['enabled', 'disabled'].every(
      (panel) =>
        document.querySelector(`[data-plugin-panel="${panel}"] blockquote`) &&
        document.querySelector(`[data-plugin-panel="${panel}"] pre code`)?.textContent?.includes('const x = 1;')
    )
  );
  // The context example must stay connected to the public Controls.
  const contextStory = 'customization-metadata--reactive-context';
  // Keep the composed manager mounted while switching stories, as a visitor
  // does. A composed-manager reload can leave Controls on its loading
  // skeleton even after the preview has finished; direct reload is tested above.
  await page.locator('#vue_customization-metadata').click();
  await page.locator(`#vue_${contextStory}`).click();
  await page.waitForURL(`${base}?path=/story/vue_${contextStory}`);
  const contextPreview = page.frameLocator('iframe[src*="/vue/iframe.html"]');
  await contextPreview.locator('[data-context-owner="slot"]').first().waitFor();
  const contextFrame = page.frames().find((frame) => frame.url().includes('/vue/iframe.html'));
  assert(contextFrame, 'Vue context preview frame missing');
  await contextFrame.waitForFunction(
    (id) =>
      window.__STORYBOOK_PREVIEW__?.storyRenders.some((render) => render.id === id && render.phase === 'finished'),
    contextStory
  );
  await page.getByRole('tab', { name: /^Controls/ }).click();
  await page.locator('#control-metadata').fill('Metadata from Controls');
  await contextFrame.waitForFunction(
    () => {
      const links = document.querySelectorAll('[data-context-owner]');
      return (
        ['component', 'slot'].every((owner) => document.querySelector(`[data-context-owner="${owner}"]`)) &&
        Array.from(links).every((link) => link.getAttribute('title') === 'Metadata from Controls')
      );
    },
    undefined,
    { timeout: 5000 }
  );
  // A play that drives its story to check it does nothing here: the visitor
  // gets the failure the story opens on, not the retry the check clicks.
  const drivenStory = 'customization-code-highlighting--failure-and-retry';
  // A single story tagged qa in a public component is hidden too; opening a
  // sibling expands the component so the check cannot pass on a collapsed node.
  const mermaidAppearance = 'react_customization-mermaid-appearance--';
  await page.goto(`${base}?path=/story/${mermaidAppearance}themes-follow-the-scheme`);
  await page.locator(`#${mermaidAppearance}gantt-uses-the-column-width`).waitFor();
  assert.equal(
    await page.locator(`#${mermaidAppearance}measurement-layer-falls-back-to-the-body`).count(),
    0,
    'react: a qa story in the public sidebar'
  );
  for (const framework of ['react', 'vue']) {
    await page.goto(`${base}${framework}/iframe.html?id=${drivenStory}&viewMode=story`);
    await page.locator('#storybook-root [data-highlight-status="error"]').waitFor();
    await page.waitForFunction(
      (id) =>
        window.__STORYBOOK_PREVIEW__?.storyRenders.some((render) => render.id === id && render.phase === 'finished'),
      drivenStory
    );
    assert.equal(
      await page.locator('#storybook-root [data-highlight-status="ready"]').count(),
      0,
      `${framework}: the failure story retried by itself`
    );
  }
  // Storybook runs play functions outside Vitest too. The public performance
  // instrument must remain idle until a visitor explicitly starts a measurement.
  await page.goto(`${base}vue/iframe.html?id=performance-lab-dom-update--corpus-commit&viewMode=story`);
  await page.locator('[data-measurement="idle"]').waitFor();
  // Wait through play/afterEach so an automatic click cannot race the idle assertion.
  await page.waitForFunction(() =>
    window.__STORYBOOK_PREVIEW__?.storyRenders.some(
      (render) => render.id === 'performance-lab-dom-update--corpus-commit' && render.phase === 'finished'
    )
  );
  assert.equal(await page.locator('[data-measurement]').getAttribute('data-measurement'), 'idle');
  assert.equal(await page.locator('#storybook-root table').count(), 0);
  await page.getByRole('button', { name: 'Measure corpus update' }).click();
  await page.locator('[data-measurement="complete"]').waitFor();
  await page.locator('#storybook-root table').waitFor();
  const isolated = 'performance-lab-streaming-comparisons--block-memo-side';
  assert(react.entries[isolated], 'Isolated comparison iframe target missing');
  await page.goto(`${base}react/iframe.html?id=${isolated}&viewMode=story&globals=autoStart:off`);
  await page.locator('#storybook-root').waitFor();
  await page.waitForFunction(() => document.querySelector('#storybook-root')?.childElementCount > 0);
  assert.deepEqual(errors, [], 'Static catalogs must load without browser errors or external requests');
  console.log(
    'Storybook static acceptance passed: nested deployment, direct reload, both composed renderers, Vue Controls updates, QA index and isolated iframe.'
  );
} catch (error) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      console.error(
        'Page:',
        page.url(),
        'Frames:',
        page.frames().map((frame) => frame.url())
      );
      console.error('Selected addon:', await page.locator('[role=tab][aria-selected=true]').allTextContents());
      console.error((await page.locator('body').innerText()).slice(0, 3000));
    }
  throw error;
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
