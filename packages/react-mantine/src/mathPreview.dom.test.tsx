// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core';
import { AIMarkdownDocuments } from '@ai-markdown/react';
import { beforeAll } from 'vitest';
import { reactPreviewContract } from '../../../tooling/math-preview/react-host';
import { installMantineDomStubs } from './components/customized/domTestHarness';
import MantineAIMarkdown from './MantineAIMarkdown';

beforeAll(installMantineDomStubs);

reactPreviewContract(
  (props) => (
    <MantineProvider>
      <MantineAIMarkdown {...props} />
    </MantineProvider>
  ),
  AIMarkdownDocuments
);
