/** Names for generated Markdown controls. All ordinals start at one.
 * Supply the same overrides to every chunk of a coordinated document. */
export interface AIMarkdownAccessibilityLabels {
  /** Name of the footnotes landmark. */
  footnotes?: string | undefined;
  /** Name of a numbered footnote link. */
  footnote?: ((number: number) => string) | undefined;
  /** Name of a back link, including the occurrence of a repeated reference. */
  footnoteBackref?: ((number: number, occurrence: number) => string) | undefined;
  /** Used only when a task has no usable text or image alternative. */
  task?: string | undefined;
}

/** Shared by standalone and coordinated renderers. */
export const defaultAccessibilityLabels = Object.freeze({
  footnotes: 'Footnotes',
  footnote: (number: number) => `Footnote ${number}`,
  footnoteBackref: (number: number, occurrence: number) =>
    occurrence === 1 ? `Back to reference ${number}` : `Back to reference ${number}-${occurrence}`,
  task: 'Task',
});
