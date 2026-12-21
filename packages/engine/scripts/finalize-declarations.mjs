import { readFileSync, writeFileSync } from 'node:fs';
import '../../../scripts/strip-declaration-map-comments.mjs';

// Neither runtime plugin augments public types. Node10 resolution cannot
// follow the mhchem package export or rehype-raw's aliased self-reference.
// Only remove these exact bare imports from declarations, never from JS.
const runtimeOnly = /^import ['"](?:katex\/contrib\/mhchem|@ai-markdown\/rehype-raw)['"];?\r?\n/gm;
for (const file of ['dist/index.d.ts', 'dist/index.d.cts']) {
  const text = readFileSync(file, 'utf8');
  const types = text.replace(runtimeOnly, '');
  if (types !== text) writeFileSync(file, types);
}
