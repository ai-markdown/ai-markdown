import type { Element } from 'hast';
export interface MarkdownComponentProps {
  node?: Element | undefined;
  streaming?: boolean | undefined;
  metadata?: unknown;
}
