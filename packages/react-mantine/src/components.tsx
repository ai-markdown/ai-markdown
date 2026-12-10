'use client';
export { MarkdownCodeBlock, createMarkdownCodeBlock } from './rich/code';
export type { MantineMarkdownCodeBlockOptions, MarkdownCodeBlockProps, CodeRendererInput } from './rich/code';
export type { MermaidLook, MermaidTheme, MermaidThemeName, MermaidThemeSide } from '@ai-markdown/core/components';
export { MarkdownImage, createMarkdownImage } from './rich/image';
export type {
  MarkdownImageOptions,
  MarkdownImageIcon,
  MarkdownImagePreviewOptions,
  ImageIconProps,
  ImageIconName,
  ImageLabels,
} from './rich/image';
export { MarkdownTable, createMarkdownTable } from '@ai-markdown/react/components/table';
export type { MarkdownTableOptions, TableLabels } from '@ai-markdown/react/components/table';
