// Local secrets for `npm run test:pg` (TEST_DATABASE_URL) live in .env.local, which git ignores.
try { process.loadEnvFile('.env.local'); } catch { /* no local env file: in-memory or PGlite tests */ }
