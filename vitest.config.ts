import { defineConfig } from 'vitest/config'

const alias = { '#convex': new URL('./convex', import.meta.url).pathname }

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/**/*.test.ts', 'scripts/**/*.test.ts', 'eslint-rules/**/*.test.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          setupFiles: ['./tests/setup-dom.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'convex',
          environment: 'edge-runtime',
          include: ['convex/**/*.test.ts'],
          server: { deps: { inline: ['convex-test'] } },
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', 'convex/**/*.ts', 'server/**/*.ts', 'scripts/**/*.ts'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'convex/_generated/**',
        'src/routeTree.gen.ts',
        'src/main.tsx',
        'server/server.ts',
        'scripts/**/*-cli.ts',
      ],
      reporter: ['text-summary', 'json-summary', 'json', 'html'],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85,
        'convex/rules/**': {
          perFile: true,
          statements: 95,
          branches: 95,
          functions: 95,
          lines: 95,
        },
        'convex/lib/**': { perFile: true, statements: 95, branches: 90, functions: 95, lines: 95 },
        'src/features/*/domain/**': {
          perFile: true,
          statements: 95,
          branches: 95,
          functions: 95,
          lines: 95,
        },
      },
    },
  },
})
