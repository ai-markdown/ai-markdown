/** Ten tokens worth watching, module-level so the readout's identity is stable. */
export const HEADLINE_TOKENS: readonly string[] = [
  '--aimd-font-size-root',
  '--aimd-h1-font-size',
  '--aimd-line-height',
  '--aimd-spacing-md',
  '--aimd-radius-sm',
  '--aimd-color-anchor',
  '--aimd-color-border',
  '--aimd-color-code-bg',
  '--aimd-color-blockquote-bg',
  '--aimd-color-mark-bg',
];

export interface BrandArgs {
  anchorColor: string;
  borderColor: string;
  codeBackground: string;
  blockquoteBackground: string;
  headingScale: string;
  cornerRadius: string;
}

export function brandDeclarations(brand: BrandArgs) {
  return [
    `--aimd-color-anchor: light-dark(${brand.anchorColor}, color-mix(in srgb, ${brand.anchorColor}, white 55%));`,
    `--aimd-color-border: ${brand.borderColor};`,
    `--aimd-color-code-bg: light-dark(${brand.codeBackground}, color-mix(in srgb, ${brand.codeBackground}, #161b22 90%));`,
    `--aimd-color-blockquote-bg: light-dark(${brand.blockquoteBackground}, color-mix(in srgb, ${brand.blockquoteBackground}, #161b22 90%));`,
    `--aimd-h1-font-size: ${brand.headingScale};`,
    `--aimd-radius-sm: ${brand.cornerRadius};`,
  ].join(' ');
}
