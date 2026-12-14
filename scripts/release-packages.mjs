// Which packages a release tag covers. Shared by the release scripts so a new
// package is registered in one place instead of in every script's own list.

// The release train: versioned in lockstep and published from a `vX.Y.Z` tag,
// in dependency order.
export const TRAIN = ['styles', 'engine', 'core', 'react', 'react-mantine', 'vue'];

// The first train version of a package that joined after the train began.
// An earlier tag neither contains nor publishes it, so the scripts that
// audit an existing release must not look for it there.
// 3.9.0 was the last train before the standalone math plugin.
const JOINED = { styles: [3, 8, 0], 'rehype-katex': [3, 9, 1] };
function inTrain(directory, version) {
  const joined = JOINED[directory];
  if (!joined) return true;
  const parts = version.split('-')[0].split('.').map(Number);
  const at = joined.findIndex((part, index) => part !== parts[index]);
  return at < 0 || parts[at] > joined[at];
}

// Independently versioned packages. Each is released alone from a
// `<directory>-vX.Y.Z` tag; a train tag also publishes one whose version was
// bumped, since already-published versions are skipped. They come before the
// train because train packages depend on them: engine on
// remark-mark-highlight and rehype-katex, react-mantine on code-language-detector.
export const INDEPENDENT = ['remark-mark-highlight', 'code-language-detector', 'rehype-katex'];

export const RELEASE_TAG_PATTERN = new RegExp(`^(?:v|(?:${INDEPENDENT.join('|')})-v)\\d+\\.\\d+\\.\\d+(?:-[\\w.]+)?$`);

/** The independent package a package tag names, or null for a train tag. */
function taggedPackage(tag) {
  return tag.startsWith('v') ? null : (INDEPENDENT.find((directory) => tag.startsWith(`${directory}-v`)) ?? null);
}

/** Package directories a release tag publishes and verifies, in publication order. */
export function releaseDirectories(tag) {
  const directory = taggedPackage(tag);
  if (directory) return [directory];
  const version = releaseVersion(tag);
  return [...INDEPENDENT, ...TRAIN].filter((name) => inTrain(name, version));
}

/** The version a release tag names. */
export function releaseVersion(tag) {
  const directory = taggedPackage(tag);
  return tag.slice(directory ? directory.length + 2 : 1);
}
