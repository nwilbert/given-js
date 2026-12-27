import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The strict preset's options, and the glossary's term handles, which a scenario title names:
// `A ${gj.case} fails`. They resolve to Core's sources here, so to no package.
const TEMPLATE_EXPRESSIONS = {
  allowAny: false,
  allowBoolean: false,
  allowNever: false,
  allowNullish: false,
  allowNumber: false,
  allowRegExp: false,
  allow: [{ from: 'file', name: ['TermHandle', 'TermRef'] }],
};

export default defineConfig(
  {
    ignores: [
      '**/dist/',
      '**/coverage/',
      'spike/',
      'packages/*/test/fixtures/',
      'examples/coffeeshop-js/',
      // The site's own workspace, outside the root tsconfig.json.
      'website/',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Step lines are tagged templates standing as statements of their own.
    rules: {
      '@typescript-eslint/no-unused-expressions': ['error', { allowTaggedTemplates: true }],
    },
  },
  {
    // A scenario title names the glossary's terms through their handles: `A ${gj.case} fails`.
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', TEMPLATE_EXPRESSIONS],
    },
  },
  {
    // A loop's title names the row's values as they are: `Paying ${euros} €`.
    files: ['examples/**/*.spec.ts'],
    rules: {
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { ...TEMPLATE_EXPRESSIONS, allowNumber: true },
      ],
    },
  },
  prettier,
);
