import { useLiveQuery } from '../../client/live';
import { useEffect, useState } from 'react';
import { getDb } from '../../db/db';
import * as R from '../../client/api';
import { formatTime } from '../../domain/businessDate';
import type { KitchenTicket, Station, TicketStatus } from '../../domain/types';
import { Icon } from '../components/icons';
import { errorText, toast, useActor } from '../store';

const KIND_LABEL: Record<KitchenTicket['kind'], string> = { new: '', addition: 'ADDED TO', cancellation: 'CANCEL FROM', void: 'VOID: STOP' };

/** Kitchen queue. Open it on any device (a kitchen tablet, a phone, a second window): tickets arrive live from the server. */
export function KitchenScreen() {
  const [station, setStation] = useState<'all' | Station>(() => {
    try { return (localStorage.getItem('counter.kitchenStation') as 'all' | Station) || 'all'; } catch { return 'all'; }
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  const tickets = useLiveQuery(async () => {
    const all = await getDb().tickets.orderBy('createdAt').toArray();
    const cutoff = Date.now() - 15 * 60_000;
    return all.filter((t) => t.status !== 'ready' || Date.parse(t.statusAt) > cutoff);
  }, []) ?? [];
  const pick = (s: 'all' | Station) => { setStation(s); try { localStorage.setItem('counter.kitchenStation', s); } catch { /* per-device convenience only */ } };
  const cols: Station[] = station === 'all' ? ['food', 'drinks'] : [station];
  const open = tickets.filter((t) => t.status !== 'ready').length;
  return (
    <div className="kitchen" data-testid="kitchen">
      <div className="kitchen-h">
        <h1>Kitchen queue</h1>
        <span className={`pill ${open ? 'info' : ''}`}>{open} open</span>
        <div className="seg" role="group" aria-label="Station">
          {(['all', 'food', 'drinks'] as const).map((s) => <button type="button" key={s} aria-pressed={station === s} onClick={() => pick(s)}>{s === 'all' ? 'Both stations' : s === 'food' ? 'Food' : 'Drinks'}</button>)}
        </div>
        <span className="pill" data-testid="kitchen-scope" title="Tickets come from the server, so this screen can be on its own tablet or phone. New tickets and changes appear within about 2 seconds.">Live from the server: any device can show this queue</span>
        <div className="legend"><span className="pill ok">Under 8 min</span><span className="pill warn">8 to 12 min</span><span className="pill bad">Over 12 min</span></div>
      </div>
      <div className={`kcols ${cols.length === 1 ? 'one' : ''}`}>
        {cols.map((s) => {
          const list = tickets.filter((t) => t.station === s);
          return (
            <section className="kcol" key={s} aria-label={`${s === 'food' ? 'Food' : 'Drinks'} station`}>
              <h2>{s === 'food' ? 'Food' : 'Drinks'} <span>· {list.filter((t) => t.status !== 'ready').length} open</span></h2>
              <div className="kq">
                {list.length === 0 && <div className="kempty"><Icon name="kitchen" size={28} /><span>Nothing waiting. New tickets appear here as soon as the register sends them.</span></div>}
                {list.map((t) => <Ticket key={t.id} t={t} now={now} />)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Ticket({ t, now }: { t: KitchenTicket; now: number }) {
  const actor = useActor();
  const mins = Math.max(0, Math.floor((now - Date.parse(t.createdAt)) / 60_000));
  const age = t.status === 'ready' ? 'done' : mins >= 12 ? 'late' : mins >= 8 ? 'warn' : '';
  const isChange = t.kind === 'cancellation' || t.kind === 'void';
  const next: Record<TicketStatus, { to: TicketStatus; label: string }> = {
    new: isChange ? { to: 'ready', label: 'Got it' } : { to: 'preparing', label: 'Start' },
    preparing: { to: 'ready', label: 'Ready' },
    ready: { to: isChange ? 'new' : 'preparing', label: 'Undo' },
  };
  const go = () => R.setTicketStatus({ actor }, t.id, next[t.status].to).catch((e) => toast(errorText(e), 'bad'));
  const statusText = t.status === 'new' ? 'New' : t.status === 'preparing' ? 'Preparing' : isChange ? 'Seen' : 'Ready';
  const where = t.orderType === 'dine-in' && t.tableLabel ? t.tableLabel : t.token ? `#${t.token}` : '—';
  return (
    <article className={`ticket k-${t.kind} s-${t.status}`} aria-label={`Ticket ${t.code}, ${where}, ${t.kind === 'new' ? 'new order' : KIND_LABEL[t.kind].toLowerCase()}, ${statusText}`} data-testid={`ticket-${t.code}`}>
      <div className="ticket-h">
        <span className="tok">{where}</span>
        <span className="who"><b>{t.orderType === 'dine-in' ? 'Dine-in' : 'Takeaway'}</b>{t.token && t.orderType === 'dine-in' ? ` · #${t.token}` : ''}<br />{t.code} · {formatTime(t.createdAt)}</span>
        <span className={`age ${age}`}>{t.status === 'ready' ? statusText : `${mins} min`}</span>
      </div>
      {t.kind !== 'new' && <div className="kind">{KIND_LABEL[t.kind]} {t.linkedCode ?? ''}</div>}
      <ul>
        {t.lines.map((l) => (
          <li key={l.lineId + t.id}>
            <span className="q">{isChange ? '−' : ''}{l.qty}×</span>
            <span className="it">{l.name}{l.variantName ? ` (${l.variantName})` : ''}</span>
            {l.modifiers.length > 0 && <span className="md">{l.modifiers.join(' · ')}</span>}
            {l.note && <span className="nt">Note: {l.note}</span>}
          </li>
        ))}
      </ul>
      <div className="ticket-f">
        <span className="st">{statusText}</span>
        <button type="button" className={`btn ${t.status === 'ready' ? 'ghost' : 'primary'}`} onClick={go} data-testid={`ticket-action-${t.code}`}>{next[t.status].label}</button>
      </div>
    </article>
  );
}
