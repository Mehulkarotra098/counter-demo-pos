import { defineConfig } from 'vitest/config';

/** The same ledger tests, run against Postgres through the server's adapter (see src/test/db.ts). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/test/ledger.test.ts', 'src/test/engine-audit.test.ts', 'src/test/server.test.ts', 'src/test/demo.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    env: { COUNTER_TEST_PG: '1' },
    // One shared database: run files one after another.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
