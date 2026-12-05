"""Builds docs/qa-report.md from docs/qa/baseline, docs/qa/baseline-q01 and docs/qa/final results.json."""
import json, statistics, sys

def load(label):
    return json.load(open(f'docs/qa/{label}/results.json'))

base, fin = load('baseline'), load('final')
try:
    bq01 = {r['id']: r for r in load('baseline-q01')['results']}
except FileNotFoundError:
    bq01 = {}
b = {r['id']: r for r in base['results']}
for k, r in bq01.items():
    b[k] = {**r, 'detail': (r.get('detail') or '') + ' (rerun on 7c52243 with the corrected test)'}

def summ(rs):
    out = {}
    for r in rs:
        out[r['status']] = out.get(r['status'], 0) + 1
    return ', '.join(f'{v} {k}' for k, v in sorted(out.items(), key=lambda x: -x[1]))

def m(d):
    x = d['metrics']; ten = x['tenBillsMs']
    return x, ten

bm, bten = m(base); fm, ften = m(fin)
L = []
L.append('# QA report: audit and build\n')
L.append('| | Baseline | Final |\n|---|---|---|')
L.append(f"| Run at (UTC) | {base['ranAt']} | {fin['ranAt']} |")
L.append(f"| Code | `7c52243` (UI redesign, before the audit fixes) | `{fin['commit']}` |")
L.append(f"| Browser / Node | {base['browser']} / {base['node']} | {fin['browser']} / {fin['node']} |")
L.append(f"| Build | production (`vite build` + `vite preview`) | production (`vite build` + `vite preview`) |")
L.append(f"| Matrix result | {summ(list(b.values()))} | {summ(fin['results'])} |\n")
L.append('Commands: `npm run build && QA_LABEL=final node scripts/qa.mjs` (exit 0) and `npm run verify` (exit 0: type check, 46/46 unit tests, 21/21 contrast pairs, build, 82/82 browser checks). Raw results and screenshots: `docs/qa/<label>/`. A provider **simulator** modelled on Paytm\'s documented status API was used for every payment check; no sandbox or live account was used.\n')
L.append('Baseline Q01.2 first failed because the test read the rail before React re-rendered; it was rerun on the baseline code with the corrected test and passes, so it is not counted as a product defect.\n')
L.append('## Timings (scripted, headless Chromium, same machine)\n')
L.append('| Measure | Baseline | Final | Gate |\n|---|---|---|---|')
L.append(f"| First bill, keyboard (₹430.50 fixture) | {bm['keyboardFixtureMs']} ms | {fm['keyboardFixtureMs']} ms | scripted, not a person |")
L.append(f"| First bill, touch | {bm['touchFixtureMs']} ms | {fm['touchFixtureMs']} ms | scripted, not a person |")
L.append(f"| Add-item latency p50 / p95 (n={fm['addLatency']['n']}) | {bm['addLatency']['p50']} / {bm['addLatency']['p95']} ms | {fm['addLatency']['p50']} / {fm['addLatency']['p95']} ms | p95 ≤ 150 ms: {'PASS' if fm['addLatency']['p95'] <= 150 else 'FAIL'} |")
L.append(f"| Ten consecutive bills, median each | {statistics.median(bten):.0f} ms | {statistics.median(ften):.0f} ms | — |")
L.append(f"| Cold load / cached reload | {bm['coldLoadMs']} / {bm['cachedReloadMs']} ms | {fm['coldLoadMs']} / {fm['cachedReloadMs']} ms | local preview server, no network throttling |\n")
L.append('## Matrix, baseline vs final\n')
L.append('| ID | Check | Baseline | Final | Final detail |\n|---|---|---|---|---|')
for r in fin['results']:
    br = b.get(r['id'])
    bs = br['status'] if br else 'NEW'
    det = (r.get('detail') or '').replace('|', '/').replace('\n', ' ')[:160]
    bdet = (br.get('detail') or '').replace('|', '/')[:80] if br and br['status'] != 'PASS' else ''
    bcell = f"{bs}" + (f" ({bdet})" if bdet else '')
    L.append(f"| {r['id']} | {r['name'].replace('|','/')} | {bcell} | **{r['status']}** | {det} |")
L.append('\n## Defects fixed in this audit (baseline FAIL → final PASS)\n')
fixed = [r for r in fin['results'] if r['status'] == 'PASS' and b.get(r['id'], {}).get('status') == 'FAIL']
for r in fixed:
    L.append(f"- **{r['id']}** {r['name']}")
open_ = [r for r in fin['results'] if r['status'] not in ('PASS',)]
L.append('\n## Not passing in the final run, and why\n')
for r in open_:
    L.append(f"- **{r['id']} {r['status']}**: {r['name']}. {r.get('detail') or ''}")
L.append('\n**Q03.3 is intermittent.** It timed out once in the full final run (the test waits 8 s for a line to appear) and passed in two immediate reruns on the same build (`docs/qa/final-q03/`). The same behaviour passes in the unit tests and in `npm run verify`. It is recorded as FAIL here because that is what the full run showed; the likely cause is test timing, not yet proven.')
L.append('\n## Limits of this evidence\n')
L.append('- Timings are scripted in headless Chromium on a cloud container, not a cashier on café hardware.')
L.append('- No real printer, cash drawer, payment account, second device or people were available.')
L.append('- Payment checks use the built-in simulator, not a Paytm sandbox.')
open('docs/qa-report.md', 'w').write('\n'.join(L) + '\n')
print('fixed', len(fixed), 'open', [(r['id'], r['status']) for r in open_])
