/** Framework-independent adapter contracts. Public contracts follow semantic versioning from 3.0.0. */
export {
  buildBlocks,
  computeBlockFingerprint,
  computeHtmlBlockDigest,
  computeHtmlBlockDigestWithExtent,
  hasMdastSource,
  hastShape,
  isFootnoteSection,
  referenceCtx,
} from './blockPlan';
export type { BlockInfo, RenderItem, BuildBlocksOptions, BuildBlocksResult } from './blockPlan';
export type { BlockPlanner } from './blockPlanner';
export { createBlockPlanner } from './blockPlanner';
export { createBlockCache, displayPlan, reuseBlocks, scopedFormalTree } from './blockReuse';
export type { BlockCache, BlockDocument, RenderedBlock } from './blockReuse';
export { createContributionSession } from './contribution';
export type { ContributionOptions, ContributionRegistry, ContributionSession } from './contribution';
export { createSmoothCoordinator } from './coordinator';
export { evaluateGateWarn } from './smoothCoordinator';
export type { SmoothCoordinator, GateWarnVerdict } from './smoothCoordinator';
export { detectAnchorTextNode } from './cursorAnchor';
export type { CursorAnchorNode, CursorAnchorText } from './cursorAnchor';
export { deriveTailSignal } from './tailSignal';
export type { TailSignal } from './tailSignal';
export { buildAggregateTree } from './aggregateFootnotes';
export { buildFootnoteMark, resolveDocumentReference, scopeLocalFootnotes } from './documentRendering';
export type {
  FootnoteMarkInput,
  DocumentReferenceInput,
  DocumentReferenceOptions,
  DocumentReferenceResult,
} from './documentRendering';
export { cloneHastForRender } from './cloneHastForRender';
export { createPipelineSession } from './pipelineSession';
export type { IncrementalParseMode, PipelineFrameOptions, PipelineSession, PipelineTrees } from './pipelineSession';
export { derivePhantomTargets, deriveCoordinationPolicy, buildContributionChain } from './coordinationPreparation';
export type {
  DefinitionLabels,
  PhantomTargets,
  CoordinationPolicy,
  ContributionPolicyInputs,
} from './coordinationPreparation';
export { createMathPreviewSession } from './mathPreview';
export type { MathPreviewSession } from './mathPreview';
