import { ClientApp } from '../ui/ClientApp';

/** The whole POS is one client-side app (hash routes #/register, #/kitchen, …) talking to the API routes. */
export default function Page() {
  return <ClientApp />;
}
