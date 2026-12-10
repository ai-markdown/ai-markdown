/**
 * True in the public documentation export (`STORYBOOK_DOCS_EXPORT=1`).
 *
 * Storybook runs a story's play function whenever the story opens, also on the
 * published site. A play that clicks, selects or types to check the story
 * starts with `if (PUBLIC_DOCS_EXPORT) return;`, so a visitor gets the story
 * as it opens, not the check driving it. Local Storybook and Vitest still run
 * the check.
 */
export const PUBLIC_DOCS_EXPORT = Boolean(import.meta.env.STORYBOOK_DOCS_EXPORT);
