// @vitest-environment jsdom
import { reactPreviewContract } from '../../../tooling/math-preview/react-host';
import AIMarkdown, { AIMarkdownDocuments } from './index';

reactPreviewContract(AIMarkdown, AIMarkdownDocuments);
