'use client';
import dynamic from 'next/dynamic';

/**
 * The POS screens use the URL hash, localStorage (role, kitchen station) and the live mirror, which only exist in
 * the browser, so they are not rendered on the server. The server's job is the API and the database.
 */
const App = dynamic(() => import('./App').then((m) => m.App), {
  ssr: false,
  loading: () => <div className="page" aria-busy="true" />,
});

/** The register for one restaurant (`outlet` is its slug from the URL). */
export function ClientApp({ outlet }: { outlet: string }) {
  return <App outlet={outlet} />;
}
