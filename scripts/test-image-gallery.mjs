/* global console, URL, window */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox, webkit } from 'playwright';

export async function checkImageGallery(consumer) {
  const contents = await readFile(new URL('./fixtures/image-gallery.tsx', import.meta.url), 'utf8');
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: consumer, loader: 'tsx' },
    outdir: join(consumer, 'image-gallery'),
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const asset = (ext) => outputFiles.find((file) => file.path.endsWith(ext)).text;
  for (const type of [chromium, firefox, webkit]) {
    const browser = await type.launch();
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('https://example.com/**', (route) =>
        route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>',
        })
      );
      const sections = '<div class="document"></div><div class="selector" data-album></div>';
      await page.setContent(`<!doctype html><main id="react">${sections}</main><main id="vue">${sections}</main>`);
      await page.addStyleTag({ content: asset('.css') });
      await page.addScriptTag({ content: asset('.js') });
      for (const adapter of ['react', 'vue']) {
        const root = page.locator('#' + adapter);
        for (const scope of ['document', 'selector']) {
          await checkGallery(page, root.locator('.' + scope), adapter + '-' + scope);
        }
      }
      assert.deepEqual(errors, [], type.name());
    } finally {
      await browser.close();
    }
  }
  console.log('Packed React and Vue image gallery checks passed in Chromium, Firefox and WebKit');
}

async function checkGallery(page, album, key) {
  const dialog = page.locator('dialog[open]');
  const progress = dialog.locator('.aimd-image-preview-progress');
  const preview = dialog.locator('img');
  const previous = dialog.getByRole('button', { name: 'Previous image' });
  const next = dialog.getByRole('button', { name: 'Next image' });
  const trigger = album.getByRole('button', { name: 'Preview image: A' });
  const images = album.locator('.aimd-image[data-status=ready]:has(button) img');
  await images.nth(2).waitFor();
  const thumbnails = await images.elementHandles();
  const move = async (ids) => {
    await page.evaluate(({ key, ids }) => window.redraw[key](ids), { key, ids });
    await album.locator(`.aimd-typography-root:first-child img[alt="${ids[0]}"]`).waitFor();
    assert.deepEqual(await images.evaluateAll((nodes) => nodes.map((node) => node.alt)), ids);
    for (const thumb of thumbnails)
      assert(await thumb.evaluate((node) => node.isConnected), key + ' retained thumbnail');
  };
  await trigger.locator('..').locator('img').click();
  await progress.filter({ hasText: '1 / 3' }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await move(['C', 'B', 'A']);
  await trigger.locator('..').locator('img').click();
  await progress.filter({ hasText: '3 / 3' }).waitFor();
  assert((await previous.isEnabled()) && (await next.isDisabled()), key + ' after reopening');
  await dialog.getByRole('button', { name: 'Zoom in' }).click();
  await dialog.locator('img[style*="scale3d(1.5"]').waitFor();
  const zoomed = await preview.elementHandle();
  await move(['A', 'B', 'C']);
  await progress.filter({ hasText: '1 / 3' }).waitFor();
  assert((await previous.isDisabled()) && (await next.isEnabled()), key + ' while open');
  assert(
    await zoomed.evaluate((img) => img.isConnected && img.style.transform.includes('scale3d(1.5')),
    key + ' kept zoomed image'
  );
  await page.keyboard.press('ArrowRight');
  await dialog.locator('img[alt="B"]').waitFor();
  await next.click();
  await dialog.locator('img[alt="C"]').waitFor();
  await page.keyboard.press('ArrowLeft');
  await dialog.locator('img[alt="B"]').waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
}
