/** The fixed futures already define a, ^a and x. Probe other labels from
 * fuzzGenerators, including soft-wrapped references, in one extra append.
 * Read the frozen source directly: a detector that missed a reference
 * cannot be trusted to tell us which definition would expose it. */
export function lateDefinitionFuture(frozen: string): string | undefined {
  const labels = new Set<string>();
  const candidate = /\[(\^?(?:b|spec|注一)|(?:a|b|spec|注一)(?:\r\n?|\n)(?:a|b|spec|注一))\]/g;
  for (const match of frozen.matchAll(candidate)) labels.add(match[1].replace(/\r\n?|\n/, ' '));
  if (!labels.size) return;
  return '\n\n' + [...labels].map((label) => `[${label}]: /u\n`).join('\n');
}
