import js from '@eslint/js'
import boundaries from 'eslint-plugin-boundaries'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import sonarjs from 'eslint-plugin-sonarjs'
import prettier from 'eslint-config-prettier/flat'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import { readFileSync } from 'node:fs'
import tseslint from 'typescript-eslint'
import brandedArgs from './eslint-rules/branded-args.ts'
import brandedSchemaFields from './eslint-rules/branded-schema-fields.ts'
import noComments from './eslint-rules/no-comments.ts'

const COMMENT_BASELINE = JSON.parse(
  readFileSync(new URL('./eslint-rules/commentBaseline.json', import.meta.url), 'utf8'),
)

const CANARY = 'tooling/lint-canaries'

const ELEMENTS = [
  { type: 'global', partialMatch: false, pattern: ['src/global', `${CANARY}/global`] },
  {
    type: 'feature',
    partialMatch: false,
    capture: ['featureName'],
    pattern: ['src/features/*', `${CANARY}/features/*`],
  },
  { type: 'app', partialMatch: false, pattern: ['src/routes', `${CANARY}/routes`] },
  { type: 'convex', partialMatch: false, pattern: ['convex', `${CANARY}/convex`] },
]

const FILES = [
  {
    category: 'shared',
    pattern: [
      'src/router.tsx',
      'src/start.ts',
      'src/router.test.tsx',
      'src/routeTree.gen.ts',
      'src/vite-env.d.ts',
      'src/styles.css',
    ],
  },
  { category: 'style', pattern: ['**/*.css'] },
]

const toElement = (type) => ({ to: { element: { type } } })
const toShared = { to: { file: { categories: 'shared' } } }

const sameFeature = {
  to: {
    element: {
      type: 'feature',
      captured: { featureName: '{{ from.element.captured.featureName }}' },
    },
  },
}

const POLICIES = [
  { from: { element: { type: 'global' } }, allow: [toElement('global'), toShared] },
  {
    from: { element: { type: 'feature' } },
    allow: [toElement('global'), toElement('convex'), toShared, sameFeature],
  },
  {
    from: { element: { type: 'app' } },
    allow: [toElement('global'), toElement('feature'), toElement('convex'), toShared],
  },
  {
    from: { file: { categories: 'shared' } },
    allow: ['global', 'feature', 'convex', 'app'].map(toElement).concat([toShared]),
  },
  { from: { element: { type: 'convex' } }, allow: [toElement('convex')] },
]

const ENUMERATE_MESSAGE =
  'Do not enumerate process.env. The Convex runtime gives it no keys. Read each name of CONVEX_ENV_NAMES in convex/lib/env.ts.'

const PROCESS_ENV = "[object.name='process'][property.name='env']"

const ENUMERATE_SYNTAX = [
  { selector: `SpreadElement > MemberExpression${PROCESS_ENV}`, message: ENUMERATE_MESSAGE },
  {
    selector: `CallExpression[callee.object.name='Object'] > MemberExpression${PROCESS_ENV}`,
    message: ENUMERATE_MESSAGE,
  },
  { selector: `ForInStatement > MemberExpression.right${PROCESS_ENV}`, message: ENUMERATE_MESSAGE },
  {
    selector: `VariableDeclarator[init.object.name='process'][init.property.name='env'] > ObjectPattern > RestElement`,
    message: ENUMERATE_MESSAGE,
  },
]

const BASE_SYNTAX = [
  {
    selector: "NewExpression[callee.name='Error'][arguments.0.type='TemplateLiteral']",
    message: 'Throw a stable error code, not a message built from data.',
  },
  ...ENUMERATE_SYNTAX,
]

const DATE_MESSAGE =
  'Do not use Date. Use the time module in convex/lib/time.ts (Temporal): nowMs(), todayIso(), dayOf().'

const DATE_SYNTAX = [
  { selector: "TSTypeReference[typeName.name='Date']", message: DATE_MESSAGE },
  { selector: "TSQualifiedName[left.name='Date']", message: DATE_MESSAGE },
]

const DATE_ALLOWED = ['convex/lib/time.ts', 'convex/lib/time.test.ts']

const ENV_SYNTAX = [
  {
    selector: "MemberExpression[object.name='process'][property.name='env']",
    message: 'Read env in a config module only: server/config.ts or convex/lib/env.ts.',
  },
  {
    selector: "MemberExpression[object.name='process'][property.value='env']",
    message: 'Read env in a config module only: server/config.ts or convex/lib/env.ts.',
  },
  {
    selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
    message: 'Read env in src/global/env.ts only.',
  },
]

const ENV_ALLOWED = [
  'server/config.ts',
  'convex/lib/env.ts',
  'src/global/env.ts',
  '*.config.{ts,js,mjs}',
  '.github/actions/**',
]

const PROJECT_PLUGIN = {
  rules: {
    'no-comments': noComments,
    'branded-schema-fields': brandedSchemaFields,
    'branded-args': brandedArgs,
  },
}

export default defineConfig(
  globalIgnores([
    'dist',
    '.output',
    'coverage',
    'playwright-report',
    'test-results',
    'convex/_generated',
    'src/routeTree.gen.ts',
    `${CANARY}/**`,
  ]),
  { languageOptions: { globals: { ...globals.node } } },
  {
    linterOptions: { reportUnusedDisableDirectives: 'error', noInlineConfig: false },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  { files: ['**/*.{js,mjs}'], ...tseslint.configs.disableTypeChecked },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, URL: 'readonly' },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { project: PROJECT_PLUGIN, sonarjs },
    rules: {
      'project/no-comments': ['error', { baseline: COMMENT_BASELINE }],
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/prefer-promise-reject-errors': ['error', { allowThrowingUnknown: true }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      eqeqeq: ['error', 'always'],
      complexity: ['error', { max: 10 }],
      'sonarjs/cognitive-complexity': ['error', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 4],
      'max-nested-callbacks': ['error', 3],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      'no-restricted-globals': ['error', { name: 'Date', message: DATE_MESSAGE }],
      'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...DATE_SYNTAX, ...ENV_SYNTAX],
    },
  },
  {
    name: 'project/env-allow-list',
    files: ENV_ALLOWED,
    rules: { 'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...DATE_SYNTAX] },
  },
  {
    name: 'project/date-allow-list',
    files: DATE_ALLOWED,
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-syntax': ['error', ...BASE_SYNTAX, ...ENV_SYNTAX],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}', `${CANARY}/**/*.{ts,tsx}`],
    ...reactHooks.configs.flat.recommended,
  },
  {
    files: ['src/**/*.tsx', `${CANARY}/**/*.tsx`],
    ...jsxA11y.flatConfigs.strict,
  },
  {
    name: 'project/boundaries',
    files: ['src/**/*.{ts,tsx}', 'convex/**/*.ts', `${CANARY}/**/*.{ts,tsx}`],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/include': ['src/**/*', 'convex/**/*', `${CANARY}/**/*`],
      'boundaries/elements': ELEMENTS,
      'boundaries/files': FILES,
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      'boundaries/no-unknown-dependencies': 'error',
      'boundaries/dependencies': [
        'error',
        { default: 'disallow', checkInternals: true, policies: POLICIES },
      ],
    },
  },
  {
    name: 'project/jitless-zod',
    files: ['src/**/*.{ts,tsx}', `${CANARY}/zod-import.ts`],
    ignores: ['src/global/zod.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message:
                'Import z from src/global/zod.ts. It sets jitless mode, so Zod never probes eval under the CSP.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'project/convex-builders',
    files: ['convex/**/*.ts', `${CANARY}/convex/**/*.ts`],
    ignores: ['convex/lib/functions.ts', 'convex/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/_generated/server'],
              importNamePattern: '^(query|mutation|action)$',
              message:
                'Import publicQuery, authedQuery or the matching builder from convex/lib/functions.',
            },
          ],
        },
      ],
    },
  },
  {
    name: 'project/branded-schema-fields',
    files: ['convex/**/*.ts', `${CANARY}/convex/**/*.ts`],
    ignores: ['convex/lib/brand.ts', 'convex/**/*.test.ts'],
    plugins: { project: PROJECT_PLUGIN },
    rules: { 'project/branded-schema-fields': 'error' },
  },
  {
    name: 'project/branded-args',
    files: ['convex/**/*.ts', `${CANARY}/convex/**/*.ts`],
    ignores: ['convex/lib/brand.ts', 'convex/**/*.test.ts'],
    plugins: { project: PROJECT_PLUGIN },
    rules: { 'project/branded-args': 'error' },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'tests/**', 'e2e/**'],
    rules: { 'max-lines-per-function': 'off', 'max-nested-callbacks': 'off' },
  },
  prettier,
)
