import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  fixedExtension: false,
  target: 'esnext',
  clean: false,
  dts: true,
  sourcemap: true,
  cjsDefault: false,
  // Resolve KaTeX in the host. Keep the HTML parser external so the
  // consumer's browser/worker conditions select its appropriate entry.
  deps: { onlyBundle: [] },
  checks: { legacyCjs: false, circularDependency: true },
  failOnWarn: true,
  outputOptions: { strict: true, esModule: true, comments: { legal: true, jsdoc: false } },
});
