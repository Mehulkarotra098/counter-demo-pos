"""Builds architecture.html (then print it to PDF with print.mjs). Every figure here was read from the code or measured."""
from pathlib import Path

HERE = Path(__file__).parent
NM = '../../node_modules'

INK, MUTED, LINE, CANVAS, RAIL, COBALT, PALE, SAFFRON = '#182235', '#526078', '#E1E5ED', '#F7F6F2', '#151F33', '#254AE4', '#ECF0FF', '#FFC857'
GREEN, GREEN_BG, AMBER, AMBER_BG, RED = '#1B6948', '#EAF6EF', '#855000', '#FFF2D6', '#A9272B'

OUTLETS = [
    # slug, name, city, accent, weekday orders, open, close, peaks (from src/domain/outlets.ts)
    ('counter-cafe', 'Counter Café', 'Mumbai', '#2F5BEA', 92, 8, 22, {8: .7, 9: 1, 10: .8, 11: .6, 12: .7, 13: .8, 14: .5, 15: .5, 16: .8, 17: 1, 18: .9, 19: .7, 20: .5, 21: .3}),
    ('udupi-tiffin', 'Udupi Tiffin Room', 'Bengaluru', '#D9622B', 150, 7, 21, {7: .9, 8: 1, 9: .9, 10: .6, 11: .4, 12: .7, 13: .8, 14: .4, 15: .3, 16: .5, 17: .7, 18: .6, 19: .4, 20: .25}),
    ('nawab-biryani', 'Nawab Dum Biryani', 'Hyderabad', '#00957A', 72, 12, 23, {12: .6, 13: 1, 14: .8, 15: .35, 16: .25, 17: .3, 18: .45, 19: .75, 20: 1, 21: .95, 22: .5}),
    ('chaat-gali', 'Chaat Gali', 'Delhi', '#6A4CE2', 110, 10, 22, {10: .4, 11: .6, 12: .8, 13: .9, 14: .6, 15: .5, 16: .8, 17: 1, 18: 1, 19: .9, 20: .7, 21: .4}),
    ('thali-ghar', 'Thali Ghar', 'Ahmedabad', '#C2437F', 66, 8, 22, {8: .5, 9: .6, 10: .4, 11: .5, 12: .9, 13: 1, 14: .8, 15: .3, 16: .3, 17: .4, 18: .5, 19: .8, 20: .9, 21: .5}),
]


def hourly(o):
    _, _, _, _, n, op, cl, peaks = o
    w = {h: peaks.get(h, .15) for h in range(op, cl)}
    s = sum(w.values())
    return {h: n * v / s for h, v in w.items()}


def col(x, y, w, h):
    """Column with a 4 px rounded top and square base."""
    if h <= 0:
        return ''
    r = min(4, w / 2, h)
    return f'M{x:.1f},{y + h:.1f}V{y + r:.1f}Q{x:.1f},{y:.1f} {x + r:.1f},{y:.1f}H{x + w - r:.1f}Q{x + w:.1f},{y:.1f} {x + w:.1f},{y + r:.1f}V{y + h:.1f}Z'


def small_multiples():
    hours = list(range(7, 24))
    ymax = 20
    W, H, gap = 188, 262, 15
    out = [f'<svg viewBox="0 0 {5 * W + 4 * gap} {H + 44}" class="fig" role="img" aria-label="Planned orders per hour on a weekday, one chart per restaurant">']
    for i, o in enumerate(OUTLETS):
        x0 = i * (W + gap)
        hv = hourly(o)
        pl, pt, ph = x0 + 26, 34, H - 34
        band = (W - 30) / len(hours)
        bw = min(10, band * .64)
        out.append(f'<text x="{x0}" y="14" class="ct">{o[1]}</text><text x="{x0}" y="28" class="cs">{o[2]} · {o[4]} orders on a weekday</text>')
        for t in (0, 10, 20):
            y = pt + ph - t / ymax * ph
            out.append(f'<line x1="{pl}" x2="{x0 + W - 4}" y1="{y:.1f}" y2="{y:.1f}" stroke="#E6E9EF" stroke-width="1"/>')
            out.append(f'<text x="{pl - 5}" y="{y + 3.5:.1f}" text-anchor="end" class="ax">{t}</text>')
        for j, h in enumerate(hours):
            v = hv.get(h, 0)
            cx = pl + band * j + band / 2
            hh = v / ymax * ph
            if hh > 0:
                out.append(f'<path d="{col(cx - bw / 2, pt + ph - hh, bw, hh)}" fill="{o[3]}"/>')
            if h in (8, 13, 18, 23):
                lab = {8: '8am', 13: '1pm', 18: '6pm', 23: '11pm'}[h]
                out.append(f'<text x="{cx:.1f}" y="{pt + ph + 14}" text-anchor="middle" class="ax">{lab}</text>')
        peak = max(hv, key=hv.get)
        out.append(f'<text x="{x0}" y="{H + 38}" class="cs">Busiest hour {peak % 12 or 12}{"am" if peak < 12 else "pm"}: about {hv[peak]:.0f} orders</text>')
    out.append('</svg>')
    return ''.join(out)


ARROW_DEFS = f'''<defs>
<marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{MUTED}"/></marker>
<marker id="ahb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{COBALT}"/></marker>
</defs>'''


def box(x, y, w, h, title, sub='', fill='#fff', stroke='#CFD6E2', tcls='bt', scls='bs', rx=10, sub2=''):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}"/>'
    s += f'<text x="{x + 14}" y="{y + 24}" class="{tcls}">{title}</text>'
    if sub:
        s += f'<text x="{x + 14}" y="{y + 42}" class="{scls}">{sub}</text>'
    if sub2:
        s += f'<text x="{x + 14}" y="{y + 58}" class="{scls}">{sub2}</text>'
    return s


def overview_diagram():
    s = [f'<svg viewBox="0 0 1000 470" class="fig" role="img" aria-label="Devices talk to Next.js on Vercel, which talks to Neon Postgres">', ARROW_DEFS]
    s.append(f'<text x="0" y="14" class="lbl">PEOPLE AND SCREENS</text>')
    devs = [('Cashier: register', 'tablet or laptop', '/r/‹restaurant›#/register', '#2F5BEA'),
            ('Kitchen screen', 'any device in the kitchen', '#/kitchen', '#D9622B'),
            ('Owner: dashboard', 'laptop or phone', '/admin', '#00957A'),
            ('Anyone: home page', 'the five restaurants', '/', '#6A4CE2')]
    for i, (t, a, b, c) in enumerate(devs):
        y = 30 + i * 108
        s.append(box(0, y, 220, 92, t, a, sub2=b))
        s.append(f'<rect x="0" y="{y + 10}" width="4" height="72" rx="2" fill="{c}"/>')
        s.append(f'<line x1="224" y1="{y + 46}" x2="298" y2="{y + 46 if i < 3 else 120}" stroke="{MUTED}" stroke-width="1.6" marker-end="url(#ah)"/>')
    s.append(f'<text x="232" y="22" class="cs">HTTPS · JSON</text>')
    # Vercel
    s.append(f'<rect x="302" y="10" width="420" height="455" rx="14" fill="{PALE}" stroke="#C9D3F7"/>')
    s.append(f'<text x="320" y="36" class="bt" style="fill:{COBALT}">Vercel · Next.js 16.5 · Singapore (sin1)</text>')
    s.append(f'<text x="320" y="54" class="bs">Node.js functions, started on demand</text>')
    s.append(box(320, 68, 384, 74, 'Pages, rendered on the server', '/  home · /r/[slug]  register app · /admin  dashboard', sub2='Home and dashboard arrive with data; the register loads its own'))
    s.append(f'<rect x="320" y="154" width="384" height="160" rx="10" fill="#fff" stroke="#CFD6E2"/>')
    s.append(f'<text x="334" y="178" class="bt">API route handlers</text>')
    rows = [('POST', '/api/o/‹restaurant›/rpc/‹operation›', '33 actions'),
            ('GET', '/api/o/‹restaurant›/sync?since=', 'changes since last look'),
            ('GET', '/api/admin/dashboard', 'every figure, one reply'),
            ('POST', '/api/admin/demo', 'rebuild demo history'),
            ('GET', '/api/outlets · /api/health', 'home page · database check')]
    for i, (m, p, d) in enumerate(rows):
        y = 200 + i * 22
        s.append(f'<rect x="334" y="{y - 12}" width="38" height="16" rx="4" fill="{"#E8EDFF" if m == "POST" else "#EEF1F5"}"/><text x="353" y="{y}" text-anchor="middle" class="mono">{m}</text>')
        s.append(f'<text x="380" y="{y}" class="mono">{p}</text><text x="694" y="{y}" text-anchor="end" class="bs">{d}</text>')
    for i, (t, a, b) in enumerate([('Engine', 'src/db/repo.ts', 'every rule'), ('Demo trading', 'src/sim', 'plays the day'), ('Dashboard SQL', 'src/server', 'all restaurants')]):
        x = 320 + i * 130
        s.append(box(x, 326, 124, 74, t, a, sub2=b))
    s.append(f'<text x="320" y="428" class="bs">Every action runs in one database transaction,</text><text x="320" y="444" class="bs">under a lock that belongs to that restaurant only.</text>')
    # arrows to db
    s.append(f'<line x1="726" y1="230" x2="782" y2="230" stroke="{COBALT}" stroke-width="2" marker-end="url(#ahb)"/><line x1="782" y1="252" x2="726" y2="252" stroke="{COBALT}" stroke-width="2" marker-end="url(#ahb)"/>')
    s.append(f'<text x="754" y="214" text-anchor="middle" class="cs">SQL · TLS</text><text x="754" y="276" text-anchor="middle" class="cs">pg pool</text>')
    # Neon cylinder
    s.append(f'<path d="M790,48 v390 a105,22 0 0 0 210,0 v-390" fill="#fff" stroke="#9FB0CC" stroke-width="1.4"/><ellipse cx="895" cy="48" rx="105" ry="22" fill="#F3F6FB" stroke="#9FB0CC" stroke-width="1.4"/>')
    s.append(f'<text x="895" y="44" text-anchor="middle" class="bt">Neon Postgres</text><text x="895" y="60" text-anchor="middle" class="bs">Singapore (ap-southeast-1)</text>')
    schemas = [('o_counter_cafe', '#2F5BEA'), ('o_udupi_tiffin', '#D9622B'), ('o_nawab_biryani', '#00957A'), ('o_chaat_gali', '#6A4CE2'), ('o_thali_ghar', '#C2437F'), ('o_e2e  (test)', '#8A94A6'), ('public.schema_meta', '#C3CAD6')]
    for i, (n, c) in enumerate(schemas):
        y = 96 + i * 46
        s.append(f'<rect x="808" y="{y}" width="174" height="36" rx="7" fill="#F8FAFD" stroke="#DCE2EC"/><rect x="808" y="{y}" width="5" height="36" rx="2" fill="{c}"/><text x="822" y="{y + 15}" class="mono">{n}</text><text x="822" y="{y + 29}" class="bs">{"one restaurant, 15 tables" if i < 6 else "schema version: 2"}</text>')
    s.append('</svg>')
    return ''.join(s)


def sequence_diagram():
    lanes = [('Register', 'browser, React', 90), ('Next.js API', 'route handler', 360), ('Postgres', 'Neon', 630), ('Kitchen screen', 'another device', 890)]
    s = [f'<svg viewBox="0 0 1000 466" class="fig" role="img" aria-label="Sequence of one order from register to kitchen">', ARROW_DEFS]
    for t, sub, x in lanes:
        s.append(f'<rect x="{x - 80}" y="0" width="160" height="48" rx="10" fill="{RAIL}"/><text x="{x}" y="21" text-anchor="middle" class="bt" style="fill:#fff">{t}</text><text x="{x}" y="38" text-anchor="middle" class="bs" style="fill:#B6C0D4">{sub}</text>')
        s.append(f'<line x1="{x}" y1="48" x2="{x}" y2="464" stroke="#C3CAD6" stroke-dasharray="4 5"/>')
    X = {n: x for n, _, x in lanes}

    def msg(y, a, b, n, text, sub='', blue=False):
        x1, x2 = X[a], X[b]
        d = 1 if x2 > x1 else -1
        out = f'<line x1="{x1 + 6 * d}" y1="{y}" x2="{x2 - 6 * d}" y2="{y}" stroke="{COBALT if blue else MUTED}" stroke-width="1.8" marker-end="url(#{"ahb" if blue else "ah"})"/>'
        tx = min(x1, x2) + 14
        out += f'<circle cx="{tx + 7}" cy="{y - 14}" r="9" fill="{COBALT}"/><text x="{tx + 7}" y="{y - 10}" text-anchor="middle" class="num">{n}</text>'
        out += f'<text x="{tx + 22}" y="{y - 9}" class="st">{text}</text>'
        if sub:
            out += f'<text x="{tx + 22}" y="{y + 15}" class="bs">{sub}</text>'
        return out

    def note(y, at, n, text, sub=''):
        x = X[at]
        w = 250
        out = f'<rect x="{x - 8}" y="{y - 16}" width="{w}" height="{36 if sub else 24}" rx="6" fill="{AMBER_BG}" stroke="#F1D9A6"/>'
        out += f'<circle cx="{x + 6}" cy="{y - 4}" r="9" fill="{COBALT}"/><text x="{x + 6}" y="{y}" text-anchor="middle" class="num">{n}</text>'
        out += f'<text x="{x + 22}" y="{y}" class="st">{text}</text>'
        if sub:
            out += f'<text x="{x + 22}" y="{y + 14}" class="bs">{sub}</text>'
        return out

    s.append(msg(88, 'Register', 'Next.js API', 1, 'POST /rpc/sendToKitchen', '{ args (with an opId), role, since }', True))
    s.append(note(128, 'Next.js API', 2, 'Known restaurant? Valid arguments?', 'zod checks every field'))
    s.append(msg(184, 'Next.js API', 'Postgres', 3, 'BEGIN · lock this restaurant', 'pg_advisory_xact_lock', True))
    s.append(note(226, 'Postgres', 4, 'Engine writes the order, 2 kitchen', 'tickets, audit row, op ID · revision +1'))
    s.append(msg(282, 'Next.js API', 'Postgres', 5, 'COMMIT · read changes since', 'all or nothing', True))
    s.append(msg(330, 'Next.js API', 'Register', 6, 'Reply: result + changes', 'the screen updates at once'))
    s.append(msg(390, 'Kitchen screen', 'Next.js API', 7, 'GET /sync?since=… every 2 seconds', 'only rows with a newer revision'))
    s.append(msg(440, 'Next.js API', 'Kitchen screen', 8, 'Two new tickets appear', 'within about 2 seconds of the tap'))
    s.append('</svg>')
    return ''.join(s)


def entity_map():
    BW, BH = 150, 62
    s = [f'<svg viewBox="0 0 700 486" class="fig" role="img" aria-label="Tables inside one restaurant schema and how they link">', ARROW_DEFS]
    cx = [0, 183, 366, 549]
    ry = [20, 150, 280]
    N = {
        'shifts': (0, 0, 'shifts', 'open → closed, counted'),
        'orders': (1, 0, 'orders', 'lines, type, status'),
        'tickets': (2, 0, 'tickets', 'one per kitchen station'),
        'prints': (0, 1, 'prints', 'receipt print requests'),
        'sales': (1, 1, 'sales', 'receipt R1-000001…'),
        'tenders': (2, 1, 'tenders', 'cash or UPI attempt'),
        'merchant': (3, 1, 'merchant', 'simulated UPI notices'),
        'refunds': (1, 2, 'refunds', 'one per sale at most'),
        'issues': (3, 2, 'issues', 'payments to check'),
    }
    P = {k: (cx[c], ry[r]) for k, (c, r, *_) in N.items()}
    for k, (c, r, t, sub) in N.items():
        fin = k in ('sales', 'tenders', 'refunds')
        x, y = P[k]
        s.append(box(x, y, BW, BH, t, sub, fill='#FFFBF0' if fin else '#fff', stroke='#E9CF8F' if fin else '#CFD6E2'))

    def line(x1, y1, x2, y2, dash=False):
        d = ' stroke-dasharray="4 3"' if dash else ''
        s.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{MUTED}" stroke-width="1.4"{d} marker-end="url(#ah)"/>')
    mid = BH / 2
    line(P['shifts'][0] + BW, ry[0] + mid, P['orders'][0] - 2, ry[0] + mid)
    line(P['orders'][0] + BW, ry[0] + mid, P['tickets'][0] - 2, ry[0] + mid)
    line(P['orders'][0] + 75, ry[0] + BH, P['orders'][0] + 75, ry[1] - 2)
    line(P['orders'][0] + BW - 16, ry[0] + BH, P['tenders'][0] + 24, ry[1] - 2)
    line(P['merchant'][0], ry[1] + mid, P['tenders'][0] + BW + 2, ry[1] + mid, True)
    line(P['sales'][0], ry[1] + mid, P['prints'][0] + BW + 2, ry[1] + mid)
    line(P['sales'][0] + 75, ry[1] + BH, P['sales'][0] + 75, ry[2] - 2)
    line(P['merchant'][0] + 75, ry[1] + BH, P['merchant'][0] + 75, ry[2] - 2, True)
    s.append(f'<text x="{P["merchant"][0] + 84}" y="{ry[1] + BH + 38}" class="cs">mismatch</text>')
    s.append(f'<text x="0" y="{ry[2] + 18}" class="cs">Solid arrow: belongs to</text><text x="0" y="{ry[2] + 34}" class="cs">Dashed: checked against</text><text x="0" y="{ry[2] + 50}" class="cs">Shaded: money records,</text><text x="0" y="{ry[2] + 64}" class="cs">never edited</text>')
    s.append(f'<text x="0" y="380" class="lbl">ALSO IN EVERY RESTAURANT SCHEMA</text>')
    extra = [('menu', 'dishes, options'), ('audit', 'who did what'), ('ops', 'operation IDs'), ('meta', 'settings, sim state'), ('sync_state', 'revision, epoch'), ('tombstones', 'deleted rows')]
    for i, (t, sub) in enumerate(extra):
        x = (i % 3) * 240
        y = 394 + (i // 3) * 44
        s.append(f'<rect x="{x}" y="{y}" width="220" height="36" rx="7" fill="#F3F5F9" stroke="#DCE2EC"/><text x="{x + 12}" y="{y + 22}" class="mono">{t}</text><text x="{x + 208}" y="{y + 22}" text-anchor="end" class="bs">{sub}</text>')
    s.append('</svg>')
    return ''.join(s)


def pyramid():
    s = ['<svg viewBox="0 0 520 330" class="fig" role="img" aria-label="Test pyramid">']
    s[0] = '<svg viewBox="0 0 520 386" class="fig" role="img" aria-label="Test pyramid">'
    tiers = [('100 browser checks', 'real Chromium on the production build · 9 flows', COBALT, '#fff'),
             ('46 Postgres tests', 'API, ledger and dashboard against real Postgres (PGlite)', '#3D4B63', '#fff'),
             ('48 fast tests', 'money, tax, search, CSV, engine, demo generator (in memory)', '#B4BDCB', INK)]
    for i, (t, sub, fill, ink) in enumerate(tiers):
        top = 14 + i * 124
        inset_top = 150 - i * 70
        inset_bot = 150 - (i + 1) * 70
        s.append(f'<path d="M{inset_top},{top} H{520 - inset_top} L{520 - max(inset_bot, 0)},{top + 116} H{max(inset_bot, 0)} Z" fill="{fill}"/>')
        s.append(f'<text x="260" y="{top + 56}" text-anchor="middle" class="pt" style="fill:{ink}">{t}</text><text x="260" y="{top + 78}" text-anchor="middle" class="ps" style="fill:{ink}">{sub}</text>')
    s.append('</svg>')
    return ''.join(s)


SHOT = lambda name, cap, cls='': f'<figure class="shot {cls}"><img src="img/{name}.jpg" alt="{cap}"><figcaption>{cap}</figcaption></figure>'
TOTAL = 17


def page(n, kicker, title, lede, body, cls=''):
    return f'''<section class="page {cls}">
<div class="kick"><span class="pn">{n:02d}</span>{kicker}</div>
<h1>{title}</h1>{f'<p class="lede">{lede}</p>' if lede else ''}
<div class="body">{body}</div>
<footer><span>Counter Demo · How the system is built · 5 December 2026</span><span>{n} / {TOTAL}</span></footer>
</section>'''


pages = []

# 1 cover
cover_dots = ''.join(f'<li><span style="background:{o[3]}"></span>{o[1]}<small>{o[2]}</small></li>' for o in OUTLETS)
pages.append(f'''<section class="page cover">
<div class="cover-top"><div class="logo"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></div><span>Counter Demo</span></div>
<div class="cover-main">
<p class="eyebrow">System architecture</p>
<h1>How Counter Demo is built</h1>
<p class="cover-lede">The software it uses, how a sale travels from the counter to the kitchen and the owner's dashboard, how the data is kept right, and the best way to take it from demo to real restaurants.</p>
<ul class="cover-stack"><li>React 19</li><li>Next.js 16</li><li>Neon Postgres</li><li>Vercel</li><li>TypeScript</li></ul>
</div>
<ul class="cover-outlets">{cover_dots}</ul>
<div class="cover-foot"><span>5 December 2026 · live at counter-demo-pos-jet.vercel.app</span><span>Designed by U Scale</span></div>
</section>''')

# 2 overview
pages.append(page(2, 'The whole system', 'One page: who uses it, where it runs, where the data lives',
    'Every screen is a React app in the browser. Every rule and every write happens on the server, in Next.js on Vercel. Every record lives in Neon Postgres.',
    overview_diagram() + '''<div class="strip3">
<div><b>About 2 s</b><span>for a ticket to reach the kitchen screen on another device</span></div>
<div><b>1 transaction</b><span>per action: it all saves, or none of it does</span></div>
<div><b>6 schemas</b><span>one per restaurant, so receipts and cash never mix</span></div></div>'''))

# 3 software
def chip(name, ver, job):
    return f'<div class="chip"><div><b>{name}</b><em>{ver}</em></div><span>{job}</span></div>'
layers = [
    ('Screens', 'In the browser', COBALT, [chip('React', '19.3.1', 'every screen: register, kitchen, orders, close, menu, dashboard'), chip('TypeScript', '5.9.3', 'strict types across browser and server'), chip('Own CSS', '825 lines', 'warm canvas, ink rail, cobalt actions; no UI kit'), chip('Two typefaces', 'bundled', 'Instrument Sans, plus Noto Devanagari for the ₹ sign and Hindi dish names'), chip('Own SVG charts', 'no library', 'thin columns, tooltips, keyboard focus, table view')]),
    ('Server', 'On Vercel', '#00957A', [chip('Next.js', '16.5.0', 'App Router: server-rendered pages and API route handlers'), chip('Node.js functions', 'Vercel', 'start on demand; 300 s allowed for a history rebuild'), chip('zod', '4.6.7', 'checks the arguments of every API call'), chip('node-postgres (pg)', '8.23.1', 'connection pool to Neon over TLS'), chip('@vercel/functions', '3.12.1', 'closes idle database connections cleanly')]),
    ('Data', 'Postgres everywhere', '#D9622B', [chip('Neon Postgres', 'serverless', 'production database, Singapore'), chip('PGlite', '0.6.1', 'the same Postgres in WebAssembly: local runs and tests'), chip('jsonb + indexed columns', 'design', 'whole record in one column, searchable fields beside it')]),
    ('Delivery and checks', 'Around the code', '#6A4CE2', [chip('GitHub', 'public repo', 'branch nextjs-neon, pull request #1'), chip('Vercel', 'team uscale1', 'hosting, region sin1, Neon connected via Marketplace'), chip('Vitest', '2.1.8', '94 unit, ledger, API and dashboard tests'), chip('Playwright', '1.65.2', '100 checks in a real Chromium browser'), chip('axe-core', '4.10.2', 'accessibility scan of every screen')]),
]
lay_html = ''.join(f'<div class="layer"><div class="lname" style="border-color:{c}"><b>{n}</b><span>{w}</span></div><div class="chips">{"".join(ch)}</div></div>' for n, w, c, ch in layers)
pages.append(page(3, 'Software used', 'The software, layer by layer', 'Few moving parts on purpose: one language (TypeScript) from screen to database, one database engine (Postgres) in every environment.',
    '<div class="layers grow">' + lay_html + '</div>' + '<div class="notused"><b>Left out on purpose</b><span>ORM</span><span>chart library</span><span>UI component kit</span><span>state library</span><span>separate backend server</span><span>login provider (it’s a demo)</span><p>Each would add weight without adding something the system needs today. The engine writes its own SQL through a small table adapter, so the rules stay readable in one file.</p></div>' + '''<div class="strip3">
<div><b>One language</b><span>TypeScript from the register screen down to the SQL the engine runs</span></div>
<div><b>One database engine</b><span>Postgres on a laptop, in every test run and in production</span></div>
<div><b>No server of our own</b><span>Vercel starts functions on demand and Neon runs the database, so there is nothing to patch or restart</span></div></div>'''))

# 4 principles
rules = [
    ('One engine, on the server', 'POST /rpc/‹action› → repo.ts', 'All 33 actions live in one file (src/db/repo.ts) and run only on the server. Screens ask; they never write data themselves.'),
    ('One action, one transaction', 'BEGIN … COMMIT, or nothing', 'Each tap is a single Postgres transaction. A sale, its payment and its receipt number save together, or not at all.'),
    ('A lock per restaurant', 'pg_advisory_xact_lock(746002, ‹restaurant›)', 'Each restaurant has its own advisory lock, so two tills at one restaurant take turns, and different restaurants never wait for each other.'),
    ('A schema per restaurant', 'o_counter_cafe.sales · o_thali_ghar.sales', 'Each restaurant has its own set of tables. Receipt numbers, shifts and cash drawers can’t mix, and one can be reset without touching the rest.'),
    ('Money in whole paise', '₹430.50 → 43050', '₹430.50 is stored as 43050. Integers only, so totals, tax and change never drift by a paisa.'),
    ('Money records are never edited', 'sale R1-000041 + refund, both kept', 'Sales and refunds are written once. A mistake is corrected with a new record: a void, a refund, a resolved issue. The audit table says who did what, and when.'),
    ('A double tap counts once', 'same opId → the first result', 'Every action carries an operation ID. If a tap is repeated, or a reply is lost and the request retried, the server returns the first result instead of charging again.'),
    ('Devices fetch only what changed', 'GET /sync?since=119', 'Each change bumps a revision number. A device asks for everything after the number it last saw, so a busy restaurant stays fast.'),
]
pages.append(page(4, 'What it is based on', 'Eight rules the whole system follows', '',
    '<div class="rules grow">' + ''.join(f'<div class="rule"><i>{i + 1}</i><b>{t}</b><p>{d}</p><code class="ex">{e}</code></div>' for i, (t, e, d) in enumerate(rules)) + '</div>'))

# 5 sequence
pages.append(page(5, 'How a sale travels', 'One order: from the tap at the counter to the kitchen screen', 'This is the real path in the code, step by step. Every register action follows the same eight steps.', sequence_diagram() + '''<div class="strip3">
<div><b>Paying is the same trip</b><span>POST /rpc/checkoutCash writes the sale, its tender and the receipt number in one transaction</span></div>
<div><b>A lost reply is safe</b><span>the register retries with the same operation ID and gets the first result back, never a second sale</span></div>
<div><b>Two tills at once</b><span>the restaurant’s lock makes them take turns, while every other restaurant carries on</span></div></div>''', 'spread'))

# 6 sync
sync_svg = f'''<svg viewBox="0 0 1000 200" class="fig" role="img" aria-label="Time window sent to devices">
<rect x="0" y="40" width="640" height="56" rx="10" fill="#EEF1F5"/><text x="20" y="64" class="bt">Older history</text><text x="20" y="82" class="bs">stays in Postgres; the owner dashboard reads it with SQL</text>
<rect x="646" y="40" width="354" height="56" rx="10" fill="{COBALT}"/><text x="664" y="64" class="bt" style="fill:#fff">Open shift + last 36 hours</text><text x="664" y="82" class="bs" style="fill:#DCE4FF">sent to a device on its first load</text>
<line x1="0" y1="120" x2="1000" y2="120" stroke="#C3CAD6"/><text x="0" y="140" class="ax">35 days ago</text><text x="646" y="140" class="ax">36 hours ago</text><text x="1000" y="140" text-anchor="end" class="ax">now</text>
<text x="0" y="20" class="lbl">WHAT A REGISTER OR KITCHEN KEEPS IN MEMORY</text>
<text x="0" y="186" class="bs">After the first load, a device asks every 2 seconds only for what changed, as shown below.</text></svg>'''
def rev_timeline():
    cells = [(116, 'cash taken', 'sale, tender, audit'), (117, 'ticket started', '1 ticket'), (118, 'ticket ready', '1 ticket'), (119, 'item sold out', 'menu, audit'),
             (120, 'order sent', 'order, 2 tickets, audit'), (121, 'ticket started', '1 ticket'), (122, 'cash taken', 'sale, tender, audit')]
    W, G = 128, 8
    o = [f'<svg viewBox="0 0 1000 236" class="fig tl" role="img" aria-label="Example: a kitchen screen that last saw revision 119 asks for everything newer">', ARROW_DEFS]
    o.append('<text x="0" y="14" class="lbl">HOW A DEVICE CATCHES UP (EXAMPLE)</text>')
    seen_w = 4 * (W + G) - G
    o.append(f'<path d="M0,40 V34 H{seen_w} V40" fill="none" stroke="#9FB0CC"/><text x="0" y="28" class="cs">The kitchen screen already has everything up to revision 119</text>')
    x_new = 4 * (W + G)
    o.append(f'<path d="M{x_new},40 V34 H{x_new + 3 * (W + G) - G} V40" fill="none" stroke="{COBALT}"/><text x="{x_new}" y="28" class="cs" style="fill:{COBALT};font-weight:700">Saved since then</text>')
    for i, (r, t, sub) in enumerate(cells):
        x = i * (W + G)
        new = r > 119
        o.append(f'<rect x="{x}" y="46" width="{W}" height="72" rx="9" fill="{PALE if new else "#EEF1F5"}" stroke="{COBALT if new else "#DCE2EC"}"/>')
        o.append(f'<text x="{x + 12}" y="68" class="mono" style="font-weight:700">rev {r}</text><text x="{x + 12}" y="88" class="st">{t}</text><text x="{x + 12}" y="106" class="bs">{sub}</text>')
    o.append(f'<text x="964" y="80" text-anchor="middle" class="bs">next</text><text x="964" y="96" text-anchor="middle" class="bs">action</text><text x="964" y="112" text-anchor="middle" class="mono">123</text>')
    steps = [('Kitchen asks', 'GET /sync?since=119'), ('Server reads', 'rows with rev above 119, plus deletions'), ('Kitchen gets', 'revs 120 to 122; next it asks since=122')]
    for i, (t, sub) in enumerate(steps):
        x = i * 340
        o.append(f'<rect x="{x}" y="150" width="310" height="62" rx="10" fill="#fff" stroke="#CFD6E2"/><text x="{x + 14}" y="174" class="bt">{t}</text><text x="{x + 14}" y="194" class="{"mono" if i == 0 else "bs"}">{sub}</text>')
        if i < 2:
            o.append(f'<line x1="{x + 312}" y1="181" x2="{x + 337}" y2="181" stroke="{COBALT}" stroke-width="2" marker-end="url(#ahb)"/>')
    o.append('<text x="0" y="232" class="bs">Every row a saved action writes carries that action’s revision number, so one number is enough to know what a device is missing.</text>')
    o.append('</svg>')
    return ''.join(o)


facts = [('2 s', 'between checks while someone is using the screen'), ('30 min', 'of no taps or scrolling and the screen pauses checking, so an idle tab costs nothing'), ('1.4 MB', 'first load for the busiest restaurant (Vercel allows 4.5 MB per reply)'), ('2,500', 'changes behind: the device gets a fresh window instead of a long catch-up'), ('New epoch', 'after a reset or restore: every device reloads cleanly instead of mixing old and new')]
pages.append(page(6, 'Keeping devices in step', 'How every screen stays up to date', 'There is no data kept only on a device. Each screen holds a copy of recent rows for speed, and the server is always the source of truth.',
    sync_svg + rev_timeline() + '<div class="facts5">' + ''.join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in facts) + '</div>', 'spread'))

# 7 database
schema_side = f'''<div class="dbside">
<div class="lbl">ONE DATABASE, ONE SCHEMA PER RESTAURANT</div>
<ul class="schemas">{''.join(f'<li><span style="background:{o[3]}"></span><code>o_{o[0].replace("-", "_")}</code>{o[1]}</li>' for o in OUTLETS)}<li><span style="background:#8A94A6"></span><code>o_e2e</code>hidden test restaurant</li><li><span style="background:#C3CAD6"></span><code>public.schema_meta</code>schema version 2</li></ul>
<div class="lbl" style="margin-top:16px">HOW EACH ROW IS STORED</div>
<div class="rowshape"><div><code>id</code><span>key</span></div><div class="wide"><code>doc</code><span>the whole record, jsonb</span></div><div><code>rev</code><span>change no.</span></div><div class="wide"><code>status · shift_id · created_at …</code><span>indexed copies for SQL</span></div></div>
</div>'''
pages.append(page(7, 'Database design', 'Inside the database', 'Neon Postgres holds one schema per restaurant. Each has the same 13 ledger tables plus 2 for keeping devices in step. Money tables are shaded.',
    f'<div class="split">{schema_side}<div>{entity_map()}</div></div>' + '''<div class="strip3">
<div><b>Postgres guards the rules</b><span>one sale per order, one receipt number per sale, one refund per sale; a second attempt fails the whole transaction</span></div>
<div><b>Upgrades itself</b><span>the schema is created and upgraded on the first request after a deploy, under its own lock</span></div>
<div><b>Stays small</b><span>demo history older than 42 days is pruned, so each restaurant keeps about five weeks</span></div></div>''', 'spread'))

# 8 states
def flow(title, steps, note):
    parts = []
    for st in steps:
        if isinstance(st, tuple):
            parts.append(f'<span class="state {st[1]}">{st[0]}</span>')
        else:
            parts.append('<span class="arr">→</span>' if st == '>' else f'<span class="or">{st}</span>')
    return f'<div class="flow"><b>{title}</b><div class="states">{"".join(parts)}</div><p>{note}</p></div>'
flows = ''.join([
    flow('Order', [('draft', ''), '>', ('sent', ''), '>', ('awaiting payment', ''), '>', ('completed', 'ok'), 'or', ('voided', 'bad')], 'Sent means the kitchen has tickets. A void needs a manager and a reason, and keeps the audit trail.'),
    flow('Kitchen ticket', [('new', ''), '>', ('preparing', ''), '>', ('ready', 'ok')], 'One ticket per station (food, drinks). Additions to a sent order get their own ticket, marked “added to”.'),
    flow('UPI payment', [('pending', 'warn'), '>', ('confirmed', 'ok'), 'or', ('cancelled · failed · expired · superseded', 'bad')], 'A pending UPI amount is never counted as money. Only a confirmed tender becomes part of a sale.'),
    flow('Payment issue', [('open', 'warn'), '>', ('resolved', 'ok')], 'Raised when UPI is abandoned for cash, paid twice or arrives late. A manager writes what was done.'),
    flow('Shift', [('open', ''), '>', ('closed', 'ok')], 'Close compares the cash the ledger expects with what the manager counts. Any difference needs an explanation.'),
])
pages.append(page(8, 'Rules that keep the money right', 'Every record moves one way, through known steps', 'These are the states the engine allows. Anything else is refused with a plain message, and nothing is saved.', '<div class="flowlist grow">' + flows + '</div>'))

# 9 demo trading
pipe = [('Profile', 'opening hours, rush hours, orders per day, UPI share, cashiers, cooking times'), ('Seeded plan', 'the same restaurant and date always give the same day'), ('Events', 'open, order, start cooking, ready, check UPI, refund, close'), ('Real engine', 'each event is played through repo.ts with the clock set to its time'), ('Postgres', 'receipts, tickets, tenders and audit, like a real day')]
pipe_html = '<div class="pipe">' + '<span class="parr">→</span>'.join(f'<div><b>{t}</b><span>{d}</span></div>' for t, d in pipe) + '</div>'
pages.append(page(9, 'Demo data', 'The five restaurants trade on their own', 'The demo data isn’t typed in or faked in SQL: a generator plays each restaurant’s day through the same engine the register uses. This is what a normal weekday is planned to look like.',
    small_multiples() + pipe_html + '''<div class="strip3">
<div><b>35 days</b><span>of history per restaurant, about 20,000 sales in all; rebuilding all five takes about 30 s on the live site</span></div>
<div><b>Every 45 s</b><span>at most, when someone opens a register or the dashboard, each restaurant is played forward to now</span></div>
<div><b>1.5% · 3% · 1.2%</b><span>of orders switch UPI to cash, get a discount, or are voided; refunds about 0.7%</span></div></div>''', 'spread'))

# 10 dashboard
dash_flow = '<div class="vflow">' + ''.join(f'<div><i>{i + 1}</i><p>{t}</p></div>' for i, t in enumerate([
    'The browser asks <code>/api/admin/dashboard?range=7d&amp;outlet=all</code>',
    'Restaurants are played forward to now (it waits at most 3.5 s; the rest finishes after the reply)',
    '15 SQL queries run side by side, each across every restaurant’s schema with <code>UNION ALL</code>',
    'One JSON reply (about 80 KB for 30 days) feeds all six sections',
    'It refreshes every 15 s while the period includes today, and pauses when the tab is hidden or idle',
])) + '</div>'
secs = '<ul class="secs"><li><b>Overview</b>net sales vs last week, 8 key figures, sales by hour, payment and order mix, leaderboard, busy hours, best dishes, needs a look</li><li><b>Restaurants</b>a panel per restaurant with its own chart, kitchen speed, staff</li><li><b>Daily report</b>chart, best day, one row per restaurant per day, CSV</li><li><b>Live sales</b>latest sales and what each restaurant is doing now</li><li><b>Menu &amp; dishes</b>best and slowest sellers, sales by category</li><li><b>Cash &amp; exceptions</b>shift closes, refunds, voids, discounts, open payment issues</li></ul>'
pages.append(page(10, 'Owner dashboard', 'The owner sees every restaurant from one screen', '',
    f'<div class="split dash"><div class="dleft">{SHOT("admin-overview", "Overview, today, all five restaurants")}<div class="thumbs">{SHOT("admin-restaurants", "Restaurants: a panel each")}{SHOT("admin-cash", "Cash and exceptions")}</div></div><div>{dash_flow}{secs}</div></div>'))

# 11 screens
pages.append(page(11, 'The screens', 'What people actually use', 'Real screenshots of the running system with the demo data.',
    '<div class="mont">' + SHOT('home', 'Home: the five restaurants and how each one’s day is going', 'm-a') + SHOT('register', 'Register: search, bill, send to kitchen, pay', 'm-b') + SHOT('kitchen', 'Kitchen: one ticket per station, live', 'm-c') + SHOT('admin-daily', 'Daily report: chart first, then every day in a table', 'm-d') + SHOT('phone-admin', 'Phone: no sideways scrolling', 'm-e') + '</div>'))

# 12 environments
envs = [('Your laptop', 'npm run build · npm start', ['Next.js on localhost:4173', 'PGlite: real Postgres in WebAssembly, stored in .data/pglite', 'Nothing leaves the machine', 'Careful: .env.local holds the live database address; run with DATABASE_URL= to stay local']),
        ('Automated checks', 'npm test · test:pg · e2e', ['A throwaway PGlite database for every run', 'Tests delete every database address before they start, so they can’t reach production', 'Browser checks use a hidden test restaurant, never the five showcase ones']),
        ('Production', 'counter-demo-pos-jet.vercel.app', ['Vercel project counter-demo-pos, team uscale1, region Singapore', 'Neon Postgres in Singapore, connected through the Vercel Marketplace (sets DATABASE_URL)', 'Secrets only in Vercel and the git-ignored .env.local'])]
env_html = '<div class="envs">' + ''.join(f'<div class="env"><b>{t}</b><code>{c}</code><ul>{"".join(f"<li>{x}</li>" for x in li)}</ul></div>' for t, c, li in envs) + '</div>'
deploy = ['Code on GitHub, branch nextjs-neon', 'Pull request #1 for review', 'vercel deploy --prod (team uscale1)', 'First request upgrades the schema', 'Build the demo history once']
dep_html = '<div class="lbl" style="margin:0 0 8px">HOW A CHANGE GOES LIVE</div><div class="pipe dep">' + '<span class="parr">→</span>'.join(f'<div><i>{i + 1}</i><span>{t}</span></div>' for i, t in enumerate(deploy)) + '</div>'
gauges = [('Largest first load for a device', 1.4, 4.5, '1.4 MB', 'of the 4.5 MB a Vercel function may send'),
          ('Dashboard reply for 30 days', 0.08, 4.5, 'about 80 KB', 'of the same 4.5 MB'),
          ('Rebuilding all five histories', 30, 300, 'about 30 s', 'on the live site, of the 300 s it may run'),
          ('Demo history kept', 35, 42, '35 days', 'built; anything older than 42 days is pruned')]
gauge_html = '<div><div class="lbl" style="margin:0 0 8px">LIMITS THE DESIGN STAYS INSIDE</div><div class="gauges">' + ''.join(f'<div><b>{t}</b><div class="bar"><i style="width:{max(v / m * 100, 1):.1f}%"></i></div><span><strong>{a}</strong> {o}</span></div>' for t, v, m, a, o in gauges) + '</div></div>'
pages.append(page(12, 'Where it runs', 'Three places, one database engine', 'The same Postgres runs everywhere, so what passes on a laptop behaves the same in production.', env_html + '<div>' + dep_html + '</div>' + gauge_html, 'spread'))

# 13 safety
good = ['Every API call is checked field by field before the engine sees it', 'SQL uses bound parameters; schema names are quoted', 'One transaction per action; Postgres enforces the unique rules', 'A repeated tap or retried request is done once (operation IDs)', 'Restaurants are walled off: own schema, own lock', 'The five showcase restaurants can’t be wiped, restored or exported by a visitor', 'Rebuilding demo history: at most once every 10 minutes per restaurant', 'Tests can never reach the live database', 'No secrets in git; exports are safe to open in spreadsheets']
notyet = ['No login: the cashier/manager switch and the PIN 2468 are a simulation', 'Anyone with the link shares the same data and can ring sales', 'UPI is simulated; there is no payment provider', 'No rate limiting or bot protection beyond the rebuild cooldown', 'No offline billing: without a connection, saves are refused plainly', 'No GST invoice and no printer control']
guards = [('Known action and restaurant?', 'otherwise 404'), ('Showcase restaurant?', 'reset, restore and export refused'), ('Every field checked', 'zod; otherwise 400'), ('BEGIN and the restaurant’s lock', 'one till at a time'), ('Operation ID seen before?', 'the first result comes back'), ('Engine and Postgres rules', 'break one and nothing saves'), ('COMMIT', 'all of it saves, or none')]
guards_html = '<div><div class="lbl" style="margin:18px 0 8px">THE CHECKS ONE REGISTER ACTION PASSES, IN ORDER</div><div class="pipe guards">' + '<span class="parr">→</span>'.join(f'<div><i>{i + 1}</i><b>{t}</b><span>{d}</span></div>' for i, (t, d) in enumerate(guards)) + '</div></div>'
pages.append(page(13, 'Safety', 'What is protected today, and what isn’t yet', 'It’s honest to say where the demo stops. The right-hand list is exactly what a pilot with a real café needs first.',
    '<div class="two grow"><div class="ok"><div class="lbl">PROTECTED</div><ul>' + ''.join(f'<li>{x}</li>' for x in good) + '</ul></div><div class="warn"><div class="lbl">NOT YET (DEMO LIMITS)</div><ul>' + ''.join(f'<li>{x}</li>' for x in notyet) + '</ul></div></div>' + guards_html))

# 14 quality
flows9 = ['Laptop and keyboard: sample order, kitchen on another device, cash, receipt, close, export', 'Tablet and touch: basket and checkout stay reachable', 'Connection loss: saves refused plainly, a lost reply isn’t paid twice', 'Double clicks, two tabs racing, reload mid-sale', 'Amend a sent ticket, sold-out item, void, refund', 'Simulated UPI: pending never counts, late payment flagged', 'Menu import rejects bad files whole; exports are spreadsheet-safe', 'Register layout, focus, zoom to 200%, accessibility', 'Home and owner dashboard: filters, sections, phones, accessibility']
pages.append(page(14, 'Quality checks', '194 automated checks, all passing', 'All run on this version before it goes live. The browser checks run on the real production build, at laptop, tablet and phone sizes.',
    f'<div class="split q grow"><div>{pyramid()}</div><div><div class="lbl">THE 9 BROWSER FLOWS · CHECKS IN EACH</div><ol class="flows">' + ''.join(f'<li><i>{k + 1}</i><span>{x}</span><em><u style="width:{n / 34 * 100:.0f}%"></u>{n}</em></li>' for k, (x, n) in enumerate(zip(flows9, [13, 4, 6, 6, 9, 4, 7, 34, 17]))) + '</ol><p class="small">Plus a colour-contrast check of every text colour pair, and a strict TypeScript check of the whole codebase.</p></div></div>' + '''<div class="strip3">
<div><b>100 / 100 live</b><span>the same browser checks also pass against the live site, in a hidden test restaurant</span></div>
<div><b>18 accessibility scans</b><span>axe with the WCAG 2.2 AA rules, on every screen and dialog: no violations</span></div>
<div><b>6 screen set-ups</b><span>1366 and 1024 px wide, 390 and 360 px phones, 150% and 200% zoom</span></div></div>'''))

# 15 numbers
nums = [('5 + 1', 'restaurants: five to show, one hidden for tests', 'Scale'), ('33', 'actions in the engine', 'Engine'), ('15', 'tables per restaurant', 'Database'), ('2 s', 'from tap to the kitchen screen', 'Speed'), ('36 h', 'of recent rows on each device', 'Devices'), ('1.4 MB', 'largest first load (limit 4.5 MB)', 'Devices'), ('~20,000', 'demo sales over 35 days', 'Demo data'), ('under 1 s', 'live dashboard reply, for today or for 30 days', 'Speed'), ('42 days', 'of history kept, older is pruned', 'Demo data'), ('~8,300', 'lines of TypeScript in the app', 'Code'), ('~2,800', 'lines of tests and checks', 'Quality'), ('0', 'secrets in the repository', 'Safety')]
pages.append(page(15, 'Numbers to know', 'The system in twelve numbers', '', '<div class="nums grow">' + ''.join(f'<div><b>{a}</b><span>{b}</span><small>{c}</small></div>' for a, b, c in nums) + '</div>'))

# 16 roadmap
phases = [('Now', 'Demo, live', COBALT, 'showing owners how it works', ['Five restaurants trading on their own', 'Register, kitchen, shift close', 'Owner dashboard with daily report', 'Shared link, synthetic data']),
          ('Next', 'Pilot with one real café', '#00957A', 'a first paying café', ['Staff login and real roles, a PIN per manager', 'Real UPI: a payment gateway’s QR codes and its webhooks', 'GST invoice numbering and tax set-up', 'Receipt printer bridge', 'Offline queue for patchy connections', 'Daily backups with point-in-time restore (Neon)']),
          ('Then', 'Many restaurants', '#D9622B', 'chains and many cafés on one system', ['An account per business, restaurants inside it (the schema-per-restaurant design already fits)', 'Push updates over WebSockets instead of checking every 2 s', 'Rate limits and bot protection (Vercel Firewall)', 'Error tracking, uptime alerts', 'Stock, purchase and accounting exports'])]
road = '<div class="road grow">' + ''.join(f'<div class="phase" style="--c:{c}"><b>{n}</b><span>{s}</span><ul>{"".join(f"<li>{x}</li>" for x in li)}</ul><p class="unl">Ready for: <strong>{r}</strong></p></div>' for n, s, c, r, li in phases) + '</div>'
why = '<div class="why"><b>Why this is the right base</b><p>The hard parts of a point of sale are already right and tested: money in whole paise, one transaction per action, double taps counted once, a schema and a lock per restaurant, and a server that is always the source of truth. Login, real payments and printing can be added on top without changing them.</p></div>'
pages.append(page(16, 'The best way forward', 'From demo to real restaurants', 'Our recommended order: each step builds on what’s already there, and the riskiest gaps (login and payments) come first.', road + why))

# 17 code map + glossary
tree = [('src/app', 'pages and API route handlers (Next.js)'), ('src/server', 'database driver, schemas, sync, dashboard SQL, demo trading'), ('src/db', 'the engine: every rule for orders, kitchen, payments, refunds, close'), ('src/domain', 'money, tax, search, CSV, the restaurant list'), ('src/sim', 'the demo day planner and player'), ('src/client', 'API calls and the device’s copy of recent rows'), ('src/ui', 'register, kitchen, orders, close, menu, settings'), ('src/admin', 'owner dashboard sections and charts'), ('src/home', 'the restaurant directory'), ('src/test · scripts', 'tests, browser checks, screenshots, contrast')]
gloss = [('KOT / kitchen ticket', 'the slip that tells the kitchen what to make'), ('Tender', 'how a bill was paid: cash or UPI'), ('Shift close', 'end-of-day count of the cash drawer against what the system expects'), ('Ledger', 'the permanent record of sales, payments and refunds'), ('Paise', 'one hundredth of a rupee; all money is stored in paise'), ('Schema', 'a named set of tables inside one database'), ('Transaction', 'a group of writes that all save, or none do'), ('Revision', 'a counter that goes up with every change, so devices know what’s new'), ('Route handler', 'a Next.js file that answers one API address on the server')]
starts = [('src/db/repo.ts', 'every rule: orders, kitchen, payments, refunds, shift close'), ('src/server/sync.ts', 'how a device gets only what changed'), ('src/server/dashboard.ts', 'every dashboard figure, in SQL'), ('src/sim/generate.ts', 'how a demo restaurant’s day is planned')]
start_html = '<div><div class="lbl" style="margin:0 0 8px">START READING THE CODE HERE</div><div class="starts">' + ''.join(f'<div><code>{a}</code><span>{b}</span></div>' for a, b in starts) + '</div></div>'
pages.append(page(17, 'Reference', 'Where things live, and the words used', '',
    '<div class="split ref"><div><div class="lbl">CODE MAP</div><dl class="tree">' + ''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a, b in tree) + '</dl></div><div><div class="lbl">GLOSSARY</div><dl class="gloss">' + ''.join(f'<dt>{a}</dt><dd>{b}</dd>' for a, b in gloss) + '</dl><p class="small" style="margin-top:14px">Repository: github.com/Mehulkarotra098/counter-demo-pos · README.md and docs/architecture.md hold the same facts in text.</p></div></div>' + start_html, 'spread'))

CSS = f'''
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2'); font-weight: 400; }}
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-500-normal.woff2'); font-weight: 500; }}
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2'); font-weight: 600; }}
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2'); font-weight: 700; }}
@font-face {{ font-family: 'ND'; src: url('{NM}/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2'); font-weight: 400 500; }}
@font-face {{ font-family: 'ND'; src: url('{NM}/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff2'); font-weight: 600 700; }}
@page {{ size: 297mm 210mm; margin: 0; }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; background: #888; }}
body {{ font-family: 'IS', 'ND', system-ui, sans-serif; color: {INK}; font-size: 12.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
.page {{ width: 297mm; height: 210mm; background: {CANVAS}; position: relative; overflow: hidden; padding: 30px 46px 50px; page-break-after: always; break-after: page; display: flex; flex-direction: column; }}
.page:last-child {{ page-break-after: auto; }}
.kick {{ font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: {MUTED}; display: flex; align-items: center; gap: 10px; }}
.pn {{ background: {RAIL}; color: #fff; border-radius: 5px; padding: 2px 7px; letter-spacing: .02em; }}
h1 {{ font-size: 27px; line-height: 1.15; letter-spacing: -.02em; margin: 8px 0 4px; font-weight: 700; }}
.lede {{ font-size: 13.5px; color: {MUTED}; max-width: 980px; margin: 0 0 12px; }}
.body {{ margin-top: 10px; flex: 1; min-height: 0; display: flex; flex-direction: column; }}
.body > * {{ flex-shrink: 0; }}
.body > .grow {{ flex: 1 0 auto; }}
.spread .body {{ justify-content: space-between; }}
footer {{ position: absolute; left: 46px; right: 46px; bottom: 14px; display: flex; justify-content: space-between; font-size: 10px; color: {MUTED}; border-top: 1px solid {LINE}; padding-top: 7px; }}
.fig {{ width: 100%; display: block; }}
svg text {{ font-family: 'IS', 'ND', sans-serif; }}
.bt {{ font-size: 14px; font-weight: 700; fill: {INK}; }}
.bs {{ font-size: 11px; fill: {MUTED}; }}
.st {{ font-size: 12.5px; font-weight: 600; fill: {INK}; }}
.ct {{ font-size: 13px; font-weight: 700; fill: {INK}; }}
.cs {{ font-size: 10.5px; fill: {MUTED}; }}
.ax {{ font-size: 10px; fill: {MUTED}; }}
.lbl {{ font-size: 10px; font-weight: 700; letter-spacing: .08em; fill: {MUTED}; color: {MUTED}; text-transform: uppercase; }}
.mono {{ font-family: Consolas, 'Cascadia Mono', monospace; font-size: 11px; fill: {INK}; }}
.num {{ font-size: 10.5px; font-weight: 700; fill: #fff; }}
.pt {{ font-size: 17px; font-weight: 700; }}
.ps {{ font-size: 11.5px; }}
code {{ font-family: Consolas, 'Cascadia Mono', monospace; font-size: .92em; background: #EEF1F5; border-radius: 4px; padding: 0 4px; }}
.small {{ font-size: 12px; color: {MUTED}; margin: 10px 0 0; line-height: 1.5; }}
.strip3 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 12px; }}
.strip3 div {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 10px 14px; display: grid; gap: 2px; }}
.strip3 b {{ font-size: 20px; letter-spacing: -.01em; }}
.strip3 span {{ color: {MUTED}; font-size: 12px; }}

/* cover */
.cover {{ background: {RAIL}; color: #fff; padding: 40px 56px; display: flex; flex-direction: column; }}
.cover-top {{ display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 18px; }}
.logo {{ width: 46px; height: 46px; border-radius: 11px; background: {COBALT}; display: grid; place-items: center; }}
.cover-main {{ margin-top: 90px; max-width: 820px; }}
.eyebrow {{ color: {SAFFRON}; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; font-size: 13px; margin: 0; }}
.cover h1 {{ font-size: 56px; letter-spacing: -.03em; margin: 10px 0 14px; line-height: 1.02; }}
.cover-lede {{ font-size: 17px; color: #C8D1E3; line-height: 1.5; margin: 0; }}
.cover-stack {{ list-style: none; padding: 0; margin: 24px 0 0; display: flex; gap: 8px; }}
.cover-stack li {{ border: 1px solid #3A4866; border-radius: 999px; padding: 5px 14px; font-weight: 600; font-size: 13px; color: #E7EDFA; }}
.cover-outlets {{ list-style: none; padding: 0; margin: auto 0 0; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }}
.cover-outlets li {{ border-top: 3px solid #2A3856; padding-top: 10px; font-weight: 700; font-size: 13.5px; display: grid; grid-template-columns: 12px 1fr; column-gap: 8px; align-items: center; }}
.cover-outlets li span {{ width: 10px; height: 10px; border-radius: 50%; }}
.cover-outlets small {{ grid-column: 2; font-weight: 400; color: #9DA9C0; font-size: 12px; }}
.cover-foot {{ display: flex; justify-content: space-between; color: #9DA9C0; font-size: 12px; margin-top: 26px; border-top: 1px solid #2A3856; padding-top: 12px; }}

/* software */
.layers {{ display: grid; gap: 9px; margin-bottom: 10px; }}
.layer {{ display: grid; grid-template-columns: 140px 1fr; gap: 12px; }}
.lname {{ border-left: 4px solid; padding: 6px 0 6px 12px; display: grid; align-content: center; }}
.lname b {{ font-size: 16px; }}
.lname span {{ color: {MUTED}; font-size: 12px; }}
.chips {{ display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }}
.chip {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 9px 11px; display: grid; gap: 4px; align-content: start; }}
.chip div {{ display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 6px; align-items: baseline; }}
.chip b {{ font-size: 13px; line-height: 1.2; }}
.chip em {{ font-style: normal; font-size: 10px; font-weight: 700; color: {COBALT}; background: {PALE}; border-radius: 4px; padding: 1px 5px; white-space: nowrap; }}
.chip span {{ font-size: 11.5px; color: {MUTED}; line-height: 1.38; }}
.notused {{ margin-top: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }}
.notused b {{ font-size: 12px; margin-right: 6px; }}
.notused span {{ font-size: 11px; color: {MUTED}; border: 1px dashed #B4BDCB; border-radius: 999px; padding: 2px 10px; text-decoration: line-through; text-decoration-color: #B4BDCB; }}
.notused p {{ flex-basis: 100%; margin: 2px 0 0; font-size: 11px; color: {MUTED}; }}

/* rules */
.rules {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }}
.rule {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 18px 18px 16px; display: flex; flex-direction: column; align-items: flex-start; }}
.rule i {{ font-style: normal; display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; background: {RAIL}; color: {SAFFRON}; font-weight: 700; font-size: 14px; }}
.rule b {{ display: block; font-size: 17px; margin: 14px 0 8px; line-height: 1.25; }}
.rule p {{ margin: 0; color: {MUTED}; font-size: 13.5px; line-height: 1.5; }}
.rule .ex {{ margin-top: auto; font-size: 11.5px; padding: 5px 8px; color: {INK}; background: {PALE}; border-radius: 6px; }}

/* sync */
.facts5 {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-top: 10px; }}
.facts5 div {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 12px 14px; display: grid; gap: 4px; align-content: start; }}
.facts5 b {{ font-size: 24px; letter-spacing: -.01em; }}
.facts5 span {{ color: {MUTED}; font-size: 11.5px; }}

/* database */
.split {{ display: grid; grid-template-columns: 330px 1fr; gap: 28px; align-items: start; }}
.schemas {{ list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 5px; }}
.schemas li {{ background: #fff; border: 1px solid {LINE}; border-radius: 7px; padding: 8px 10px; display: grid; grid-template-columns: 8px 150px 1fr; gap: 8px; align-items: center; font-size: 12px; color: {MUTED}; }}
.schemas li span {{ width: 8px; height: 8px; border-radius: 50%; }}
.schemas code {{ background: none; padding: 0; color: {INK}; }}
.rowshape {{ display: grid; grid-template-columns: 1fr 1.6fr 1fr 2.2fr; gap: 2px; margin-top: 8px; }}
.rowshape div {{ background: #fff; border: 1px solid {LINE}; padding: 6px 7px; display: grid; gap: 2px; }}
.rowshape div:first-child {{ border-radius: 7px 0 0 7px; }}
.rowshape div:last-child {{ border-radius: 0 7px 7px 0; }}
.rowshape code {{ background: none; padding: 0; font-size: 10.5px; }}
.rowshape span {{ font-size: 10px; color: {MUTED}; }}

/* states */
.flowlist {{ display: grid; gap: 12px; }}
.flow {{ display: grid; grid-template-columns: 170px 1fr; gap: 8px 20px; background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 14px 20px; align-items: center; align-content: center; }}
.flow > b {{ font-size: 17px; grid-row: span 2; }}
.states {{ display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }}
.state {{ border-radius: 999px; padding: 6px 14px; font-weight: 700; font-size: 13px; background: #EEF1F5; }}
.state.ok {{ background: {GREEN_BG}; color: {GREEN}; }}
.state.warn {{ background: {AMBER_BG}; color: {AMBER}; }}
.state.bad {{ background: #FDECEE; color: {RED}; }}
.arr {{ color: {MUTED}; font-weight: 700; }}
.or {{ color: {MUTED}; font-size: 11px; font-style: italic; }}
.flow p {{ margin: 0; color: {MUTED}; font-size: 13px; }}

/* pipeline */
.pipe {{ display: flex; align-items: stretch; gap: 6px; margin-top: 10px; }}
.pipe > div {{ flex: 1; background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 9px 12px; display: grid; gap: 2px; align-content: start; }}
.pipe b {{ font-size: 14px; }}
.pipe span {{ color: {MUTED}; font-size: 12px; }}
.parr {{ align-self: center; color: {COBALT}; font-weight: 700; font-size: 16px; }}
.pipe.dep > div {{ grid-template-columns: 26px 1fr; align-items: center; }}
.pipe.dep i {{ font-style: normal; width: 22px; height: 22px; border-radius: 50%; background: {COBALT}; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 11px; }}
.pipe.dep span {{ color: {INK}; font-size: 13px; font-weight: 600; }}
.pipe.dep > div {{ padding: 12px 12px; }}
.gauges {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }}
.gauges > div {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 12px 14px; display: grid; gap: 8px; }}
.gauges b {{ font-size: 13px; }}
.gauges .bar {{ height: 10px; border-radius: 5px; background: #EEF1F5; overflow: hidden; }}
.gauges .bar i {{ display: block; height: 100%; min-width: 4px; border-radius: 5px; background: {COBALT}; }}
.gauges span {{ font-size: 12px; color: {MUTED}; }}
.gauges strong {{ color: {INK}; font-size: 15px; margin-right: 3px; }}

/* dashboard */
.split.dash {{ grid-template-columns: 1.45fr 1fr; gap: 22px; }}
.shot {{ margin: 0; background: #fff; border: 1px solid {LINE}; border-radius: 10px; overflow: hidden; }}
.shot img {{ display: block; width: 100%; }}
.shot figcaption {{ font-size: 10.5px; color: {MUTED}; padding: 6px 10px; border-top: 1px solid {LINE}; }}
.vflow {{ display: grid; gap: 9px; }}
.vflow div {{ display: grid; grid-template-columns: 24px 1fr; gap: 10px; align-items: start; }}
.vflow i {{ font-style: normal; width: 22px; height: 22px; border-radius: 50%; background: {COBALT}; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 11px; }}
.vflow p {{ margin: 2px 0 0; font-size: 13px; }}
.dleft {{ display: grid; gap: 10px; }}
.thumbs {{ display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }}
.thumbs img {{ height: 148px; object-fit: cover; object-position: top left; }}
.secs {{ list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 7px; }}
.secs li {{ background: #fff; border: 1px solid {LINE}; border-radius: 8px; padding: 8px 12px; font-size: 12px; color: {MUTED}; }}
.secs b {{ color: {INK}; font-size: 13px; margin-right: 6px; }}

/* montage */
.mont {{ display: grid; grid-template-columns: 1fr 1fr 264px; grid-template-rows: auto auto; gap: 10px; }}
.mont .m-a {{ grid-column: 1; grid-row: 1; }}
.mont .m-b {{ grid-column: 2; grid-row: 1; }}
.mont .m-c {{ grid-column: 1; grid-row: 2; }}
.mont .m-d {{ grid-column: 2; grid-row: 2; }}
.mont .m-e {{ grid-column: 3; grid-row: 1 / span 2; }}
.mont .shot img {{ height: 266px; object-fit: cover; object-position: top left; }}
.mont .m-e img {{ height: auto; }}
.mont .m-e {{ align-self: start; }}

/* environments */
.envs {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }}
.env {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 14px 16px; }}
.env:last-child {{ border-color: #C9D3F7; box-shadow: inset 0 3px 0 {COBALT}; }}
.env b {{ font-size: 18px; display: block; }}
.env code {{ display: inline-block; margin: 6px 0 8px; }}
.env ul {{ margin: 0; padding-left: 16px; display: grid; gap: 7px; font-size: 13px; color: {MUTED}; }}

/* safety */
.two {{ display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }}
.two > div {{ border-radius: 12px; padding: 16px 20px; }}
.two .ok {{ background: {GREEN_BG}; }}
.two .warn {{ background: {AMBER_BG}; }}
.two ul {{ list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 7px; }}
.two li {{ display: grid; grid-template-columns: 20px 1fr; gap: 6px; font-size: 13.5px; }}
.two ul {{ gap: 10px; }}
.guards > div {{ padding: 10px 11px; gap: 4px; }}
.guards i {{ font-style: normal; width: 22px; height: 22px; border-radius: 50%; background: {RAIL}; color: {SAFFRON}; display: grid; place-items: center; font-weight: 700; font-size: 11px; }}
.guards b {{ font-size: 12.5px; line-height: 1.25; }}
.guards span {{ font-size: 11.5px; }}
.guards .parr {{ font-size: 13px; }}
.two .ok li::before {{ content: '✓'; color: {GREEN}; font-weight: 700; }}
.two .warn li::before {{ content: '!'; color: {AMBER}; font-weight: 700; text-align: center; }}

/* quality */
.split.q {{ grid-template-columns: 1fr 1.15fr; gap: 34px; align-items: center; }}
.flows {{ margin: 10px 0 0; padding: 0; list-style: none; display: grid; gap: 9px; font-size: 12.5px; }}
.flows li {{ display: grid; grid-template-columns: 18px 1fr 130px; gap: 8px; align-items: center; }}
.flows i {{ font-style: normal; color: {COBALT}; font-weight: 700; }}
.flows em {{ font-style: normal; display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 12px; }}
.flows u {{ display: block; height: 9px; border-radius: 0 4px 4px 0; background: {COBALT}; text-decoration: none; }}

/* numbers */
.nums {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }}
.nums div {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 20px 22px; display: flex; flex-direction: column; gap: 8px; box-shadow: inset 0 3px 0 {PALE}; }}
.nums small {{ margin-top: auto; font-size: 10.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: {COBALT}; }}
.nums b {{ font-size: 42px; letter-spacing: -.02em; line-height: 1.05; }}
.nums span {{ color: {MUTED}; font-size: 14px; }}

/* roadmap */
.road {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }}
.phase {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 18px 20px 16px; box-shadow: inset 0 4px 0 var(--c); display: flex; flex-direction: column; }}
.phase b {{ font-size: 26px; display: block; color: var(--c); }}
.phase span {{ font-weight: 700; font-size: 15px; }}
.phase ul {{ margin: 18px 0 0; padding-left: 18px; display: grid; gap: 13px; font-size: 14.5px; line-height: 1.45; color: {MUTED}; }}
.phase .unl {{ margin: auto 0 0; padding-top: 12px; border-top: 1px solid {LINE}; font-size: 12.5px; color: {MUTED}; }}
.phase .unl strong {{ color: var(--c); }}
.why {{ margin-top: 16px; padding: 18px 22px !important; background: {RAIL}; color: #fff; border-radius: 12px; padding: 14px 18px; display: grid; grid-template-columns: 220px 1fr; gap: 18px; align-items: center; }}
.why b {{ font-size: 16px; color: {SAFFRON}; }}
.why p {{ margin: 0; color: #C8D1E3; font-size: 13.5px; line-height: 1.55; }}
.why b {{ font-size: 18px !important; }}

/* reference */
.split.ref {{ grid-template-columns: 1fr 1fr; gap: 30px; }}
.tree, .gloss {{ margin: 10px 0 0; display: grid; grid-template-columns: 175px 1fr; gap: 11px 16px; font-size: 13.5px; }}
.tree dt {{ font-family: Consolas, monospace; font-size: 12.5px; font-weight: 700; }}
.starts {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }}
.starts div {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 12px 14px; display: grid; gap: 6px; box-shadow: inset 3px 0 0 {COBALT}; }}
.starts code {{ background: none; padding: 0; font-weight: 700; font-size: 12.5px; }}
.starts span {{ font-size: 12.5px; color: {MUTED}; }}
.gloss dt {{ font-weight: 700; }}
.tree dd, .gloss dd {{ margin: 0; color: {MUTED}; }}
'''

html = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Counter Demo: how the system is built</title><style>{CSS}</style></head><body>{"".join(pages)}</body></html>'
(HERE / 'architecture.html').write_text(html, encoding='utf-8')
print('pages', len(pages))
