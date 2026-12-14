/* global process, console, URL */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Standalone consumers have no engine, adapters, workspace overrides or aliases.
// Exercise the oldest supported release in each line and a recent host.
export async function checkPackedKatex(tarball, browser = false) {
  const probe = readFileSync(new URL('./fixtures/katex-consumer.mjs', import.meta.url));
  for (const katex of ['0.16.0', '0.17.0', '0.18.2', '0.19.0', '0.19.1']) {
    const cwd = mkdtempSync(join(tmpdir(), 'aimd-katex-'));
    try {
      const dependencies = {
        '@ai-markdown/rehype-katex': tarball,
        katex,
        unified: '^11.0.5',
        vfile: '^6.0.3',
        ...(browser ? { 'hast-util-to-html': '^9.0.5' } : { typescript: '^6.0.3' }),
      };
      writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, dependencies }));
      execFileSync(
        'npm',
        ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org'],
        { cwd, stdio: 'inherit' }
      );
      const lock = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
      assert.deepEqual(
        Object.keys(lock.packages).filter((key) => key.endsWith('node_modules/katex')),
        ['node_modules/katex']
      );
      if (browser) {
        const { checkKatexBrowser } = await import('./test-katex-browser.mjs');
        await checkKatexBrowser(cwd, katex);
        continue;
      }
      writeFileSync(join(cwd, 'probe.mjs'), probe);
      execFileSync(process.execPath, ['probe.mjs', katex], { cwd, stdio: 'inherit' });
      const types = `
import plugin, { rehypeKatex, type Options } from '@ai-markdown/rehype-katex';
import { unified } from 'unified';
const options: Options = { macros: { R: 'R' }, output: 'htmlAndMathml', strict: 'ignore' };
unified().use(plugin, options).use(rehypeKatex);
const omitted: Options = { output: undefined, strict: undefined, macros: undefined, macroScope: undefined };
plugin(omitted);
plugin({ ...options, macroScope: 'shared' });
// @ts-expect-error only the documented scopes are supported
plugin({ macroScope: 'global' });
// @ts-expect-error the marker determines display mode
plugin({displayMode: true});
// @ts-expect-error the plugin handles the two render attempts
plugin({throwOnError: false});
`;
      for (const ext of ['mts', 'cts']) writeFileSync(join(cwd, 'consumer.' + ext), types);
      execFileSync(
        process.execPath,
        [
          'node_modules/typescript/bin/tsc',
          '--noEmit',
          '--strict',
          '--exactOptionalPropertyTypes',
          '--module',
          'NodeNext',
          '--target',
          'ES2022',
          'consumer.mts',
          'consumer.cts',
        ],
        { cwd, stdio: 'inherit' }
      );
      console.log(`Standalone ESM/CJS plugin and declarations passed with KaTeX ${katex}`);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
}
