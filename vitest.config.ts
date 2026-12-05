import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/test/**/*.test.ts'],
    // The HTTP tests need Postgres: they run in `npm run test:pg`.
    exclude: ['src/test/server.test.ts', 'src/test/demo.test.ts', '**/node_modules/**'],
    setupFiles: ['src/test/setup.ts'],
  },
});
