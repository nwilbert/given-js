import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  docs: [
    'getting-started',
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
        'narration/ai-agents',
      ],
    },
    {
      type: 'category',
      label: 'Reports',
      collapsed: false,
      items: [
        'reports/producing-reports',
        'reports/projects-and-shards',
        'reports/reading-reports',
        { type: 'link', label: 'Example reports', href: '/examples' },
      ],
    },
    {
      type: 'category',
      label: 'Reference',
      collapsed: false,
      items: [
        'reference/authoring-api',
        'reference/plugin-options',
        'reference/given-command',
        'reference/coming-from-pytest-given',
      ],
    },
  ],
};

export default sidebars;
