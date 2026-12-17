import { readFileSync } from 'node:fs';

// Check actual JS exports, including both module formats and development
// conditions. Shared chunks, CSS and type-only entries are not client roots.
export function assertClientEntries(exclude = []) {
  const entries = new Set();
  function collect(value) {
    if (typeof value === 'string') {
      if (/\.c?js$/.test(value)) entries.add(value);
    } else if (value) {
      for (const child of Object.values(value)) collect(child);
    }
  }
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  for (const [name, value] of Object.entries(manifest.exports)) {
    if (!exclude.includes(name)) collect(value);
  }
  const missingDirective = [...entries].filter((file) => {
    const lines = readFileSync(file, 'utf8').split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (t === '' || t.startsWith('//')) continue;
      if (/^["']use client["'];?$/.test(t)) return false;
      if (!/^["'][^"']*["'];?$/.test(t)) return true;
    }
    return true;
  });

  if (missingDirective.length) throw new Error(`Missing 'use client' in ${missingDirective.join(', ')}`);
}
