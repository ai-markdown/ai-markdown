// Before installation the SSH worker has only Node and the checkout.
// Keep these floors in sync with tsdown, Vitest and the DOM test environment.
const build = ['22.18.0', '24.11.0', '26.0.0'];
const dom = ['22.22.2', '24.15.0', '26.0.0'];
const range = ([a, b, c]) => '^' + a + ' || ^' + b + ' || >=' + c;
export const NODE_RANGE = range(build);
export const DOM_NODE_RANGE = range(dom);

export function supportsNode(version, suite) {
  if (typeof version !== 'string' || !/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) return false;
  const [major, minor, patch] = version.replace(/^v/, '').split('.').map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger)) return false;
  const floors = suite === 'react' || suite === 'vue' ? dom : build;
  return floors.some((floor, index) => {
    const [m, n, p] = floor.split('.').map(Number);
    return (index === floors.length - 1 && major > m) || (major === m && (minor > n || (minor === n && patch >= p)));
  });
}
