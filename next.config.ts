import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // PGlite (local runs without DATABASE_URL) loads its own WebAssembly files; keep it out of the server bundle.
  serverExternalPackages: ['@electric-sql/pglite'],
  // Deployed functions always have DATABASE_URL (Neon) and never load PGlite, so leave its ~21 MB out of them.
  // `next start` on a laptop reads node_modules directly and is unaffected.
  outputFileTracingExcludes: { '/**': ['node_modules/@electric-sql/pglite/**/*'] },
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      { source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'same-origin' }] },
    ];
  },
};
export default config;
