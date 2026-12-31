import { docsAddon } from '@ai-markdown/storybook-kit/common/docsAddon';
import type { StorybookConfig } from '@storybook/react-vite';
const config: StorybookConfig = {
  features: { sidebarOnboardingChecklist: false },
  framework: '@storybook/react-vite',
  stories: ['../stories/*.mdx'],
  addons: [docsAddon],
  staticDirs: [{ from: '../../docs/public/favicon.svg', to: '/favicon.svg' }],
  // The composed sidebar filters the refs' stories with this manager's tag
  // options, not with each ref's own: the `qa` exclusion of the React and Vue
  // catalogs has to be repeated here for the public export to hide them.
  tags: { qa: { excludeFromSidebar: Boolean(process.env.STORYBOOK_DOCS_EXPORT) } },
  refs: {
    react: {
      title: 'React',
      url: process.env.STORYBOOK_REACT_URL ?? (process.env.STORYBOOK_BUILD ? './react' : 'http://localhost:6007'),
    },
    vue: {
      title: 'Vue',
      url: process.env.STORYBOOK_VUE_URL ?? (process.env.STORYBOOK_BUILD ? './vue' : 'http://localhost:6008'),
    },
  },
};
export default config;
