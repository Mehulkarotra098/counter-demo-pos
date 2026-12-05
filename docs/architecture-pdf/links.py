"""Builds links.html: a two-page guide where every card, button and picture opens the live system.
Print it with: node print.mjs ../Counter-Demo-Live-Links.pdf links.html"""
from pathlib import Path
import qrcode
import qrcode.image.svg

HERE = Path(__file__).parent
NM = '../../node_modules'
B = 'https://counter-demo-pos-jet.vercel.app'
GH = 'https://github.com/Mehulkarotra098/counter-demo-pos'

INK, MUTED, LINE, CANVAS, RAIL, COBALT, PALE, SAFFRON = '#182235', '#526078', '#E1E5ED', '#F7F6F2', '#151F33', '#254AE4', '#ECF0FF', '#FFC857'

# From src/domain/outlets.ts (trading hours are India time)
OUTLETS = [
    ('counter-cafe', 'Counter Café', 'Bandra West', 'Mumbai', 'Chai, coffee & sandwiches', '#2F5BEA', 8, 22),
    ('udupi-tiffin', 'Udupi Tiffin Room', 'Jayanagar', 'Bengaluru', 'South Indian tiffin', '#D9622B', 7, 21),
    ('nawab-biryani', 'Nawab Dum Biryani', 'Banjara Hills', 'Hyderabad', 'Biryani & kebabs', '#00957A', 12, 23),
    ('chaat-gali', 'Chaat Gali', 'Rajouri Garden', 'Delhi', 'Street food & chaat', '#6A4CE2', 10, 22),
    ('thali-ghar', 'Thali Ghar', 'Navrangpura', 'Ahmedabad', 'Gujarati thali & farsan', '#C2437F', 8, 22),
]


def hour(h):
    return f'{h % 12 or 12} {"am" if h < 12 else "pm"}'


def qr_svg(url):
    img = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, border=0, box_size=10)
    svg = img.to_string(encoding='unicode')
    return svg.replace('<svg ', '<svg class="qr" ', 1)


ARROW = '<span class="go" aria-hidden="true">↗</span>'


def top(n):
    return f'''<header class="bar"><div class="brand"><span class="logo"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></span>Counter Demo<em>Live links</em></div>
<a class="barlink" href="{B}">Tap any link to open the live system · counter-demo-pos-jet.vercel.app {ARROW}</a></header>'''


def foot(n):
    return f'<footer><span>Counter Demo · live links · 5 December 2026 · all restaurants, people and sales are made up</span><span>Designed by U Scale · {n} / 2</span></footer>'


# ---------- page 1: start here + the five restaurants ----------
big = [
    (B + '/', 'live-home', 'Home', 'The five restaurants and how each one’s day is going, with a button to every register, kitchen and dashboard.', 'counter-demo-pos-jet.vercel.app'),
    (B + '/admin', 'live-overview', 'Owner dashboard', 'Every restaurant on one screen: sales against last week, payments, best dishes, and anything that needs a look.', 'counter-demo-pos-jet.vercel.app/admin'),
]
big_html = ''.join(f'<a class="big" href="{u}"><img src="img/{img}.jpg" alt=""><div><b>{t}{ARROW}</b><span>{d}</span><code>{short}</code></div></a>' for u, img, t, d, short in big)
qr_html = f'<a class="qrcard" href="{B}">{qr_svg(B)}<div><b>Open it on a phone</b><span>Scan with the camera. Everything works on phones and tablets too.</span><code>counter-demo-pos-jet.vercel.app</code></div></a>'


def outlet_card(o):
    slug, name, area, city, cuisine, accent, op, cl = o
    r = f'{B}/r/{slug}'
    links = [('Register', f'{r}#/register', 'primary'), ('Kitchen', f'{r}#/kitchen', ''), ('Orders', f'{r}#/orders', ''),
             ('Shift close', f'{r}#/close', ''), ('Menu', f'{r}#/menu', ''), ('Dashboard', f'{B}/admin?outlet={slug}', 'dash')]
    btns = ''.join(f'<a class="lk {c}" href="{u}">{t}</a>' for t, u, c in links)
    return f'''<div class="oc" style="--c:{accent}"><a class="ocname" href="{r}#/register"><b>{name}</b><span>{area}, {city}</span></a>
<p>{cuisine}</p><p class="hrs">Trades {hour(op)} to {hour(cl)}, India time</p><div class="lks">{btns}</div></div>'''


page1 = f'''<section class="page">{top(1)}<div class="in">
<h1>Open the live system</h1>
<p class="lede">Five demo restaurants and one owner dashboard, running live on Vercel with a Neon Postgres database. Every card, button and picture in this document opens the real thing.</p>
<div class="start">{big_html}{qr_html}</div>
<div class="lbl">THE FIVE RESTAURANTS · EACH HAS ITS OWN REGISTER, KITCHEN, MENU AND CASH DRAWER</div>
<div class="outlets">{"".join(outlet_card(o) for o in OUTLETS)}</div>
</div>{foot(1)}</section>'''

# ---------- page 2: dashboard views, try it, good to know, developers ----------
views = [
    ('Overview', '/admin#overview', 'live-overview', 'Net sales against the same time last week, 8 key figures, sales by hour, payments, leaderboard, best dishes'),
    ('Restaurants', '/admin#restaurants', 'live-restaurants', 'A panel per restaurant with its own chart, kitchen speed and staff'),
    ('Daily report', '/admin?range=7d#daily', 'live-daily', 'Best day, one row per restaurant per day, CSV download'),
    ('Live sales', '/admin#live', 'live-live', 'The latest sales as they happen, and what each restaurant is doing now'),
    ('Menu & dishes', '/admin?range=30d#items', 'live-items', 'Best and slowest sellers, sales by category'),
    ('Cash & exceptions', '/admin?range=7d#cash', 'live-cash', 'Shift closes, refunds, voids, discounts and open payment issues'),
]
views_html = ''.join(f'<a class="view" href="{B}{u}"><img src="img/{img}.jpg" alt=""><b>{t}{ARROW}</b><span>{d}</span></a>' for t, u, img, d in views)
periods = [('Today', 'today'), ('Yesterday', 'yesterday'), ('7 days', '7d'), ('30 days', '30d')]
period_html = ''.join(f'<a class="chip" href="{B}/admin?range={k}">{t}</a>' for t, k in periods)
steps = [
    (f'{B}/r/counter-cafe#/register', 'Open Counter Café’s register', 'tap a few dishes, then Send to kitchen'),
    (f'{B}/r/counter-cafe#/kitchen', 'Open its kitchen on a second device', 'the ticket arrives within about 2 seconds'),
    (f'{B}/admin?outlet=counter-cafe#live', 'Take the payment, then open Live sales', 'your sale joins the day’s figures'),
]
steps_html = ''.join(f'<a class="step" href="{u}"><i>{i + 1}</i><div><b>{t}{ARROW}</b><span>{s}</span></div></a>' for i, (u, t, s) in enumerate(steps))
dev = [
    (f'{B}/api/health', 'Database check', '<code>/api/health</code>'),
    (f'{B}/api/outlets', 'Restaurants, as data', '<code>/api/outlets</code>'),
    (f'{B}/api/admin/dashboard?range=today&outlet=all', 'Dashboard, as data', '<code>/api/admin/dashboard</code>'),
    (GH, 'The code on GitHub', '<span>public repository, branch nextjs-neon</span>'),
    (f'{GH}/pull/1', 'Pull request #1', '<span>the change that built this version</span>'),
    (f'{GH}/blob/nextjs-neon/docs/Counter-Demo-Architecture.pdf', 'Architecture PDF', '<span>how the system is built, 17 pages</span>'),
]
dev_html = ''.join(f'<a class="dev" href="{u}"><b>{t}{ARROW}</b>{c}</a>' for u, t, c in dev)
good = ['Everyone with the link sees and changes the same data, so your sale appears for every visitor.',
        'The restaurants keep taking orders on their own during their trading hours (India time).',
        'Discounts, voids and refunds need a manager. Working as a cashier, approve them with the demo PIN <b>2468</b>.',
        'UPI payments are simulated: no real money moves.']
good_html = ''.join(f'<li><span>{g}</span></li>' for g in good)

page2 = f'''<section class="page">{top(2)}<div class="in">
<h1>The owner dashboard, and how to try it</h1>
<div class="two">
<div><div class="lbl">SIX VIEWS OF THE OWNER DASHBOARD</div><div class="views">{views_html}</div>
<div class="lbl" style="margin-top:14px">CHOOSE A PERIOD · ALL FIVE RESTAURANTS</div><div class="chips">{period_html}</div></div>
<div class="side"><div class="lbl">TRY IT IN TWO MINUTES</div><div class="steps">{steps_html}</div>
<div class="lbl" style="margin-top:14px">GOOD TO KNOW</div><ul class="good">{good_html}</ul></div>
</div>
<div class="lbl" style="margin-top:14px">FOR DEVELOPERS</div><div class="devs">{dev_html}</div>
</div>{foot(2)}</section>'''

CSS = f'''
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2'); font-weight: 400; }}
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2'); font-weight: 600; }}
@font-face {{ font-family: 'IS'; src: url('{NM}/@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2'); font-weight: 700; }}
@page {{ size: 297mm 210mm; margin: 0; }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; background: #888; }}
body {{ font-family: 'IS', system-ui, sans-serif; color: {INK}; font-size: 12.5px; line-height: 1.4; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
a {{ color: inherit; text-decoration: none; }}
.page {{ width: 297mm; height: 210mm; background: {CANVAS}; position: relative; overflow: hidden; display: flex; flex-direction: column; break-after: page; }}
.page:last-child {{ break-after: auto; }}
.bar {{ background: {RAIL}; color: #fff; display: flex; align-items: center; justify-content: space-between; padding: 0 46px; height: 58px; flex-shrink: 0; }}
.brand {{ display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 16px; }}
.brand em {{ font-style: normal; color: {SAFFRON}; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; margin-left: 6px; }}
.logo {{ width: 34px; height: 34px; border-radius: 9px; background: {COBALT}; display: grid; place-items: center; }}
.barlink {{ color: #C8D1E3; font-size: 12px; }}
.go {{ color: {COBALT}; font-weight: 700; margin-left: 5px; font-size: .92em; }}
.barlink .go {{ color: {SAFFRON}; }}
.in {{ flex: 1; padding: 20px 46px 46px; display: flex; flex-direction: column; }}
h1 {{ font-size: 27px; letter-spacing: -.02em; margin: 0 0 4px; line-height: 1.15; }}
.lede {{ color: {MUTED}; font-size: 13.5px; margin: 0 0 14px; max-width: 900px; }}
.lbl {{ font-size: 10px; font-weight: 700; letter-spacing: .08em; color: {MUTED}; margin: 0 0 8px; }}
code {{ font-family: Consolas, 'Cascadia Mono', monospace; font-size: 11px; color: {COBALT}; }}
footer {{ position: absolute; left: 46px; right: 46px; bottom: 14px; display: flex; justify-content: space-between; font-size: 10px; color: {MUTED}; border-top: 1px solid {LINE}; padding-top: 7px; }}

/* page 1 */
.start {{ display: grid; grid-template-columns: 1fr 1fr .92fr; gap: 14px; margin-bottom: 18px; }}
.big, .qrcard {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }}
.big img {{ display: block; width: 100%; height: 196px; object-fit: cover; object-position: top left; border-bottom: 1px solid {LINE}; }}
.big div, .qrcard div {{ padding: 11px 14px 12px; display: grid; gap: 4px; }}
.big b, .qrcard b {{ font-size: 16px; }}
.big span, .qrcard span {{ color: {MUTED}; font-size: 12px; }}
.qrcard {{ flex-direction: row; align-items: center; padding-left: 18px; }}
.qrcard code {{ font-size: 10.5px; }}
.qr {{ width: 136px; height: 136px; flex-shrink: 0; }}
.qr path {{ fill: {INK}; }}
.outlets {{ display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; flex: 1; }}
.oc {{ background: #fff; border: 1px solid {LINE}; border-radius: 12px; padding: 14px 14px 14px; box-shadow: inset 0 4px 0 var(--c); display: flex; flex-direction: column; }}
.ocname {{ display: grid; gap: 1px; }}
.ocname b {{ font-size: 15.5px; }}
.ocname span {{ font-size: 12px; color: {MUTED}; }}
.oc p {{ margin: 8px 0 0; font-size: 12.5px; }}
.oc .hrs {{ color: {MUTED}; font-size: 11px; margin-top: 2px; }}
.lks {{ margin-top: auto; padding-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }}
.lk {{ border: 1px solid #C9D0DC; border-radius: 8px; padding: 7px 6px; text-align: center; font-weight: 600; font-size: 12px; background: #fff; }}
.lk.primary {{ background: var(--c); border-color: var(--c); color: #fff; }}
.lk.dash {{ background: {PALE}; border-color: #C9D3F7; color: {COBALT}; }}

/* page 2 */
.two {{ display: grid; grid-template-columns: 1.55fr 1fr; gap: 22px; flex: 1; }}
.views {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }}
.view {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; overflow: hidden; display: grid; align-content: start; }}
.view img {{ display: block; width: 100%; height: 116px; object-fit: cover; object-position: top left; border-bottom: 1px solid {LINE}; }}
.view b {{ font-size: 13.5px; padding: 8px 11px 0; }}
.view span {{ font-size: 11px; color: {MUTED}; padding: 2px 11px 10px; }}
.chips {{ display: flex; gap: 8px; }}
.chip {{ border: 1px solid #C9D3F7; background: {PALE}; color: {COBALT}; font-weight: 700; border-radius: 999px; padding: 6px 16px; font-size: 12.5px; }}
.steps {{ display: grid; gap: 8px; }}
.step {{ background: #fff; border: 1px solid {LINE}; border-radius: 10px; padding: 13px 14px; display: grid; grid-template-columns: 26px 1fr; gap: 10px; align-items: center; }}
.step i {{ font-style: normal; width: 24px; height: 24px; border-radius: 50%; background: {COBALT}; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 12px; }}
.step div {{ display: grid; gap: 1px; }}
.step b {{ font-size: 13px; }}
.step span {{ font-size: 11.5px; color: {MUTED}; }}
.good {{ margin: 0; padding: 0; list-style: none; display: grid; gap: 9px; }}
.good li {{ display: grid; grid-template-columns: 14px 1fr; gap: 6px; font-size: 12.5px; color: {INK}; }}
.good li::before {{ content: '•'; color: {COBALT}; font-weight: 700; }}
.devs {{ display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }}
.dev {{ background: #fff; border: 1px solid {LINE}; border-radius: 9px; padding: 8px 10px; display: grid; gap: 2px; align-content: start; }}
.dev b {{ font-size: 12px; }}
.dev code {{ font-size: 10.5px; color: {MUTED}; }}
.dev span {{ font-size: 11px; color: {MUTED}; }}
'''

html = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Counter Demo: live links</title><style>{CSS}</style></head><body>{page1}{page2}</body></html>'
(HERE / 'links.html').write_text(html, encoding='utf-8')
print('links.html written')
