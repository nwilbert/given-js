import { themes as prismThemes } from 'prism-react-renderer';
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const repo = 'https://github.com/nwilbert/given-js';

const config: Config = {
  title: 'Given.js',
  tagline: 'Narrated scenarios for TypeScript and JavaScript tests',
  url: 'https://nwilbert.github.io',
  baseUrl: '/given-js/',
  organizationName: 'nwilbert',
  projectName: 'given-js',
  // As the build writes each page, `docs/x/index.html`, so GitHub Pages serves it without a redirect.
  trailingSlash: true,

  future: { v4: true },

  onBrokenLinks: 'throw',
  markdown: {
    // .md pages are CommonMark, so `<` and `{` in TypeScript prose can't break the build.
    format: 'detect',
    hooks: { onBrokenMarkdownLinks: 'throw' },
  },

  i18n: { defaultLocale: 'en', locales: ['en'] },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: `${repo}/edit/main/website/`,
          // No banner while Next is the only version: an "unreleased" one would link to itself.
          // Once a version is cut, Docusaurus puts that banner on Next by default.
          versions: { current: { label: 'Next' } },
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: { respectPrefersColorScheme: true },
    navbar: {
      title: 'Given.js',
      items: [
        { type: 'docSidebar', sidebarId: 'docs', position: 'left', label: 'Docs' },
        { to: '/examples', label: 'Examples', position: 'left' },
        // The first release adds `{ type: 'docsVersionDropdown', position: 'right' }` here: until
        // then it would offer Next alone.
        { href: repo, label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        { label: 'Getting started', to: '/docs/getting-started' },
        { label: 'pytest-given', href: 'https://nwilbert.github.io/pytest-given/latest/' },
        { label: 'GitHub', href: repo },
      ],
      copyright: 'Given.js is MIT licensed.',
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
