import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  docs: [
    'getting-started',
    'ai-agents',
    {
      type: 'category',
      label: 'Narration',
      collapsed: false,
      items: [
        'narration/scenarios',
        'narration/step-text',
        'narration/parameter-tables',
        'narration/attachments',
        'narration/glossary',
      ],
    },
    {
      type: 'category',
      label: 'Test runners',
      collapsed: false,
      items: ['vitest', 'playwright'],
    },
    {
      type: 'category',
      label: 'Reports',
      collapsed: false,
      items: [
        'reports/producing-reports',
        'reports/projects-and-shards',
        'reports/reading-reports',
      ],
    },
    {
      type: 'category',
      label: 'Reference',
      collapsed: false,
      items: [
        'reference/authoring-api',
        'reference/plugin-options',
        'reference/narration-lint',
        'reference/given-command',
        'reference/coming-from-pytest-given',
      ],
    },
  ],
};

export default sidebars;
