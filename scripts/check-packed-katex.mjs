/* global process, console, URL */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Standalone consumers have no engine, adapters, workspace overrides or aliases.
// Exercise the oldest supported release in each line and a recent host.
export function checkPackedKatex(tarball) {
  const probe = readFileSync(new URL('./fixtures/katex-consumer.mjs', import.meta.url));
  for (const katex of ['0.16.0', '0.17.0', '0.18.2', '0.19.0', '0.19.1']) {
    const cwd = mkdtempSync(join(tmpdir(), 'aimd-katex-'));
    try {
      const dependencies = {
        '@ai-markdown/rehype-katex': tarball,
        katex,
        unified: '^11.0.5',
        vfile: '^6.0.3',
        typescript: '^6.0.3',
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
      writeFileSync(join(cwd, 'probe.mjs'), probe);
      execFileSync(process.execPath, ['probe.mjs', katex], { cwd, stdio: 'inherit' });
      const types = `
import plugin, { rehypeKatex, type Options } from '@ai-markdown/rehype-katex';
import { unified } from 'unified';
const options: Options = { macros: { R: 'R' }, output: 'htmlAndMathml', strict: 'ignore' };
unified().use(plugin, options).use(rehypeKatex);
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
