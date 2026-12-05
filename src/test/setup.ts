// Local secrets for `npm run test:pg` (TEST_DATABASE_URL) live in .env.local, which git ignores.
try { process.loadEnvFile('.env.local'); } catch { /* no local env file: in-memory or PGlite tests */ }
// .env.local also holds the deployed app's own database (pulled from Vercel). Tests must never reach it:
// they use TEST_DATABASE_URL (a separate Neon branch) or a throwaway in-memory Postgres.
for (const k of Object.keys(process.env)) {
  if (/^(DATABASE_URL|POSTGRES_|PG(HOST|USER|DATABASE|PASSWORD))/.test(k)) delete process.env[k];
}
