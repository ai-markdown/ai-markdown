export { defaultCodeBlockPolicy, resolveCodeBlockPolicy, resolveDiagramOptions } from './codeBlockOptions';
export type { CodeBlockPolicy } from './codeBlockOptions';
export {
  CodeLanguageFormat,
  resolveCodeHighlightLanguage,
  resolveCodeHighlightInterval,
  createCodeHighlightSession,
} from './codeHighlight';
export type {
  CodeLanguageResolver,
  CodeHighlightToken,
  CodeHighlightResult,
  CodeHighlightRequest,
  CodeHighlightAdapter,
  CodeHighlightBackend,
  CodeHighlightInput,
  CodeHighlightSnapshot,
} from './codeHighlight';
/** Framework-independent contracts for the opt-in Markdown components. */
export { extractCode, normalizeRenderers, omitUndefined, projectTable, serializeTable } from './nodes';
export type { CodeSource, TableProjection } from './nodes';
export { extendsCode } from './codeText';
export { createCodeLanguageTracker } from './codeLanguage';
export { createCodeBlockSession } from './codeBlock';
export type { CodeBlockInput, CodeBlockSnapshot } from './codeBlock';
export { createCodeFrame, nextCodeFrame } from './codeFrame';
export type { CodeFrame } from './codeFrame';
export { prettyPrintJson } from './formatJson';
export { createJsonCompletenessScanner, jsonLooksComplete } from './jsonCompleteness';
export { mermaidRenderQueue } from './renderQueue';
export {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidAppearanceKey,
  resolveMermaidAppearance,
} from './mermaid';
export type {
  MermaidInitTarget,
  MermaidAppearance,
  MermaidLook,
  MermaidTheme,
  MermaidThemeName,
  MermaidThemeSide,
} from './mermaid';
export { openDiagramStage } from './diagramStage';
export type { DiagramAnchor, DiagramStage } from './diagramStage';

export interface CodeRendererInput {
  /** Raw accumulated source, including its trailing newline. */
  code: string;
  /** Explicit normalized fence language; detection never selects a renderer. */
  language: string;
  /** Document streaming state, not an inferred fence-completion flag. */
  streaming: boolean;
  colorScheme: 'light' | 'dark';
  active: boolean;
  /** Changes on source replacement or identity change; append preserves it. */
  resetKey: string;
}
export type { CodeBlockOptions } from './codeBlockOptions';
export { createDiagramController, diagramErrorText } from './diagram';
export type { DiagramEngine, DiagramState, DiagramRequest, DiagramView, DiagramError } from './diagram';
export {
  resolveLabels,
  defaultCodeBlockLabels,
  defaultDiagramLabels,
  defaultImageLabels,
  defaultTableLabels,
} from './labels';
export type {
  LabelsOption,
  CodeBlockLabels,
  DiagramLabels,
  ImageLabels,
  TableLabels,
  TableExportReason,
} from './labels';
export { lockImagePreviewScroll } from './scroll';
export { createImagePreviewController } from './imagePreview';
export { observeImageOrder } from './imageOrder';
export type {
  ImagePreviewPhase,
  ImagePreviewState,
  ImagePreviewHost,
  ImagePreviewOptions,
  ImagePreviewAction,
  ImagePointer,
} from './imagePreview';
export {
  imageIconPaths,
  imageActionNames,
  isGeneratingImage,
  imageStatusIcon,
  imageStatusText,
  getImageGallery,
} from './image';
export type {
  ImageIconName,
  ImageActionIconName,
  ImageLoadStatus,
  ImageStatus,
  ImageGalleryItem,
  ImageGallery,
} from './image';
export {
  initialImageTransform,
  imageTransformStyle,
  zoomImage,
  imageWheelRatio,
  reboundImage,
  imagePinchCenter,
} from './imageTransform';
export type { ImageTransform, ImageGeometry } from './imageTransform';

export { createPeleLoader, createOndineLoader } from './diagramEngines';
export type { SvgRendererModule } from './diagramEngines';
export type { SvgDiagramEngine, DiagramEngineLoader } from './diagram';

export { createPierreHighlightAdapter } from './pierreHighlight';
export type { PierreHighlightRuntime, PierreLiveTokenizer, PierreHighlightToken } from './pierreHighlight';

export {
  createCachedDiagramLoader,
  preloadDiagramEngine,
  resolveDiagramInterval,
  UnsupportedDiagramError,
} from './diagramPolicy';
export type { DiagramInput } from './diagramPolicy';
export type { DiagramAdapterOptions } from './diagramEngines';
export { CURSOR_ENTRY_ATTRIBUTE, CURSOR_SAFE_TAGS, cursorMayEnter } from './cursorEntry';
export type { CursorEntry, CursorEntryElement } from './cursorEntry';
export {
  CURSOR_STALL_MS,
  cursorPlacement,
  cursorIndicatorGeometry,
  cursorIndicatorState,
  scheduleCursorStall,
} from './cursorIndicator';
