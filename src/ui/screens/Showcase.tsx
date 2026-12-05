import { useEffect, useRef, useState } from 'react';
import { Logo } from '../components/ui';

/**
 * Product preview: real screenshots of the demo placed on flat planes in a CSS 3D scene with a till,
 * a kitchen tablet and a thermal printer. The hardware is a concept illustration. Not part of the cashier path.
 */
const SHOTS = [
  { src: 'showcase/register.png', label: 'Register: menu search, basket and totals on one screen' },
  { src: 'showcase/payment.png', label: 'Payment: cash with change due, or simulated UPI pending' },
  { src: 'showcase/kitchen.png', label: 'Kitchen queue: food and drinks stations, ageing, linked changes' },
  { src: 'showcase/close.png', label: 'Shift close: expected vs counted cash, variance, open issues' },
];

export function Showcase() {
  const [flat, setFlat] = useState(() => new URLSearchParams(location.hash.split('?')[1]).get('flat') === '1');
  const stage = useRef<HTMLDivElement>(null);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    const el = stage.current;
    if (!el || flat || reduced) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ry', `${-14 + x * 10}deg`);
      el.style.setProperty('--rx', `${-12 - y * 6}deg`);
    };
    el.addEventListener('pointermove', move);
    return () => el.removeEventListener('pointermove', move);
  }, [flat, reduced]);
  return (
    <div className="showcase">
      <style>{CSS}</style>
      <header className="sc-h">
        <div className="brand"><Logo /> Counter <span className="pill demo">DEMO</span></div>
        <p>Real screens from the running demo. <b>Hardware shown is a concept illustration.</b></p>
        <div className="sc-acts">
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={!flat} onClick={() => setFlat(false)}>3D view</button>
            <button aria-pressed={flat} onClick={() => setFlat(true)}>Flat, accessible view</button>
          </div>
          <a className="btn" href="#/register">Back to the register</a>
        </div>
      </header>
      {flat ? (
        <section className="sc-flat" aria-label="Screens">
          {SHOTS.map((s) => <figure key={s.src}><img src={s.src} alt={s.label} /><figcaption>{s.label}</figcaption></figure>)}
          <figure><img src="showcase/receipt.png" alt="80 mm demo receipt preview for the sample order, total ₹430.50" style={{ maxWidth: 320 }} /><figcaption>Receipt preview: 80 mm, clearly marked DEMO</figcaption></figure>
        </section>
      ) : (
        <div className="sc-stage" ref={stage} aria-label="3D product preview. Switch to the flat view for a description of each screen." role="img">
          <div className="sc-scene">
            <div className="sc-counter" />
            <div className="sc-till">
              <div className="sc-screen"><img src="showcase/register.png" alt="" /></div>
              <div className="sc-neck" /><div className="sc-base" />
            </div>
            <div className="sc-tablet"><div className="sc-tscreen"><img src="showcase/kitchen.png" alt="" /></div></div>
            <div className="sc-printer">
              <div className="sc-paper"><img src="showcase/receipt.png" alt="" /></div>
              <div className="sc-pbody"><span /></div>
            </div>
          </div>
          <p className="sc-note">Till · kitchen tablet · 80 mm thermal printer (concept). The prototype runs every workflow on these screens.</p>
        </div>
      )}
    </div>
  );
}

const CSS = `
.showcase { min-height: 100%; background: radial-gradient(1200px 600px at 50% 0%, #f9f4ea, #e9e0cf); color: var(--ink); display: grid; grid-template-rows: auto 1fr; overflow: auto; }
.sc-h { display: flex; align-items: center; gap: 16px; padding: 14px 22px; flex-wrap: wrap; }
.sc-h .brand { font-size: 18px; }
.sc-h p { color: var(--ink-2); font-size: 14px; }
.sc-acts { margin-left: auto; display: flex; gap: 10px; align-items: center; }
.sc-stage { --rx: -12deg; --ry: -14deg; position: relative; perspective: 1700px; display: grid; place-items: center; padding: 10px 0 40px; min-height: 640px; overflow: hidden; }
.sc-scene { position: relative; width: 980px; height: 560px; transform-style: preserve-3d; transform: rotateX(var(--rx)) rotateY(var(--ry)); transition: transform .5s cubic-bezier(.2,.8,.2,1); }
.sc-counter { position: absolute; left: -60px; right: -60px; top: 430px; height: 420px; background: linear-gradient(#6b4a3a, #4f3428); transform-origin: top; transform: rotateX(90deg); border-radius: 6px; box-shadow: inset 0 0 0 6px rgba(255,255,255,.04); }
.sc-till { position: absolute; left: 40px; top: 20px; width: 620px; height: 410px; transform-style: preserve-3d; transform: translateZ(40px); }
.sc-screen { position: absolute; inset: 0 0 50px 0; background: #111; border-radius: 16px; padding: 12px; box-shadow: 0 30px 60px -20px rgba(0,0,0,.55); transform: rotateX(-6deg); }
.sc-screen img, .sc-tscreen img { width: 100%; height: 100%; object-fit: cover; object-position: top left; border-radius: 6px; display: block; background: #f6f1e7; }
.sc-neck { position: absolute; left: 285px; bottom: 6px; width: 50px; height: 60px; background: linear-gradient(90deg, #2a2a2a, #444, #2a2a2a); }
.sc-base { position: absolute; left: 220px; bottom: -14px; width: 180px; height: 26px; background: #262626; border-radius: 10px; transform: rotateX(70deg); }
.sc-tablet { position: absolute; left: 690px; top: 110px; width: 330px; height: 250px; transform: translateZ(60px) rotateY(-26deg); background: #161016; border-radius: 18px; padding: 11px; box-shadow: 0 30px 50px -18px rgba(0,0,0,.6); }
.sc-tscreen { width: 100%; height: 100%; }
.sc-printer { position: absolute; left: 560px; top: 338px; width: 170px; transform-style: preserve-3d; transform: translateZ(230px) rotateY(-10deg); }
.sc-pbody { position: relative; height: 92px; background: linear-gradient(#f3f0ea, #d9d4ca); border-radius: 14px 14px 10px 10px; box-shadow: 0 24px 30px -14px rgba(0,0,0,.5); }
.sc-pbody span { position: absolute; left: 22px; right: 22px; top: 10px; height: 6px; background: #2b2b2b; border-radius: 3px; }
.sc-paper { position: absolute; left: 30px; width: 110px; bottom: 82px; height: 210px; overflow: hidden; background: #fff; box-shadow: 0 6px 16px -8px rgba(0,0,0,.4); transform-origin: bottom; transform: rotateX(-12deg); }
.sc-paper img { width: 100%; display: block; }
.sc-note { position: absolute; bottom: 14px; left: 0; right: 0; text-align: center; font-size: 13px; color: var(--ink-2); }
.sc-flat { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 18px; padding: 10px 22px 40px; align-items: start; }
.sc-flat figure { margin: 0; background: var(--paper); border: 1px solid var(--line); border-radius: 14px; padding: 10px; }
.sc-flat img { width: 100%; border-radius: 8px; display: block; }
.sc-flat figcaption { font-size: 14px; color: var(--ink-2); padding: 8px 2px 0; }
@media (max-width: 1100px) { .sc-scene { transform: scale(.72) rotateX(var(--rx)) rotateY(var(--ry)); } }
@media (prefers-reduced-motion: reduce) { .sc-scene { transition: none; } }
`;
