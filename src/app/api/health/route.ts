import { driver } from '../../../server/driver';
import { ensureSchema } from '../../../server/pgdb';
import { json } from '../../../server/http';

/** GET /api/health: can the server reach the database right now? Used by "Check connection". */
export async function GET() {
  const started = Date.now();
  try {
    await ensureSchema();
    const r = await driver().query<{ version: number }>('select version from public.schema_meta where id = 1');
    return json({ ok: true, database: driver().kind === 'neon' ? 'Neon Postgres' : 'Local Postgres (PGlite)', schema: r.rows[0]?.version ?? 0, ms: Date.now() - started });
  } catch (e) {
    console.error('[counter] health failed', e);
    return json({ ok: false, message: 'The server cannot reach the database.' }, 503);
  }
}
