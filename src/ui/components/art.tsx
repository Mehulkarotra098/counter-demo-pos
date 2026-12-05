import type { ReactNode } from 'react';

/**
 * Original flat illustrations, bundled with the app so they work offline. One ink outline, two or three
 * flat fills, rounded joins and one light saffron disc behind each object. Decorative only: always aria-hidden.
 */
const INK = '#182235';
const SAFFRON = '#FFC857';
const DEEP = '#E89B2E';
const BROWN = '#9A5B34';
const WHITE = '#FFFFFF';
const GREEN = '#5DB37E';
const RED = '#E0624F';
const DISC = '#FFEDC4';
const o = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const, fill: 'none' };

const Disc = () => <circle cx="24" cy="25.5" r="18.5" fill={DISC} />;

function Chai() {
  const glass = 'M15 17h18l-2.4 20.2a3 3 0 0 1-3 2.6h-7.2a3 3 0 0 1-3-2.6z';
  return <>
    <Disc />
    <path d={glass} fill={WHITE} />
    <path d="M16.1 23.5h15.8l-1.6 13.4a1.6 1.6 0 0 1-1.6 1.4h-9.4a1.6 1.6 0 0 1-1.6-1.4z" fill={DEEP} />
    <path d="M20 19.5v4M28 19.5v4" stroke={INK} strokeWidth="1.4" strokeLinecap="round" opacity=".35" />
    <path d={glass} {...o} />
    <path d="M20.5 13c-1.6-1.6 1.6-3 0-5.5M27.5 13c-1.6-1.6 1.6-3 0-5.5" {...o} />
  </>;
}

function Cup() {
  const cup = 'M12 19h22v8A9.5 9.5 0 0 1 24.5 36.5h-3A9.5 9.5 0 0 1 12 27z';
  return <>
    <Disc />
    <ellipse cx="23" cy="38" rx="14" ry="3" fill={WHITE} {...{ stroke: INK, strokeWidth: 2 }} />
    <path d={cup} fill={WHITE} />
    <ellipse cx="23" cy="19.2" rx="10.4" ry="2.4" fill={BROWN} />
    <path d="M34 21.5h1.6a3.8 3.8 0 0 1 0 7.6H33" {...o} />
    <path d={cup} {...o} />
    <path d="M19.5 14.5c-1.4-1.4 1.4-2.6 0-4.8M26.5 14.5c-1.4-1.4 1.4-2.6 0-4.8" {...o} />
  </>;
}

function Glass({ drink, ice = false }: { drink: string; ice?: boolean }) {
  const glass = 'M15.5 10h17l-2.3 27.5a3 3 0 0 1-3 2.7h-6.4a3 3 0 0 1-3-2.7z';
  return <>
    <Disc />
    <path d={glass} fill={WHITE} />
    <path d="M16.5 18.5h15l-1.7 19a1.6 1.6 0 0 1-1.6 1.4h-8.4a1.6 1.6 0 0 1-1.6-1.4z" fill={drink} />
    {ice && <>
      <rect x="18.6" y="20.6" width="6" height="6" rx="1.4" fill={WHITE} stroke={INK} strokeWidth="1.6" transform="rotate(-10 21.6 23.6)" />
      <rect x="24.2" y="24.4" width="5.6" height="5.6" rx="1.4" fill={WHITE} stroke={INK} strokeWidth="1.6" transform="rotate(12 27 27.2)" />
    </>}
    <path d="M28.5 4.5 25 21" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    <path d="M28.5 4.5 25 21" stroke={SAFFRON} strokeWidth="2.4" strokeLinecap="round" />
    <path d={glass} {...o} />
  </>;
}

function Sandwich() {
  return <>
    <Disc />
    <path d="M9 31.5 22.7 11.3a1.6 1.6 0 0 1 2.6 0L39 31.5z" fill={SAFFRON} />
    <path d="M8.5 31.5h31v3.2h-31z" fill={GREEN} />
    <path d="M8.5 34.7h31v1.8a2 2 0 0 1-2 2h-27a2 2 0 0 1-2-2z" fill={DEEP} />
    <path d="M17 26.5 22.5 19M22.5 30 28 22.5" stroke={BROWN} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M9 31.5 22.7 11.3a1.6 1.6 0 0 1 2.6 0L39 31.5z M8.5 31.5h31v5a2 2 0 0 1-2 2h-27a2 2 0 0 1-2-2z" {...o} />
  </>;
}

function Bun() {
  return <>
    <Disc />
    <path d="M10 25a14 11 0 0 1 28 0z" fill={DEEP} />
    <path d="M9 25h30v5H9z" fill={SAFFRON} />
    <path d="M9.5 25.6h29" stroke={GREEN} strokeWidth="2.6" />
    <path d="M10 30h28v2.5a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill={DEEP} />
    <path d="M10 25a14 11 0 0 1 28 0z M9 25h30v5H9z M10 30h28v2.5a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" {...o} />
    <path d="M19 18.5h.01M24 16.5h.01M29 18.5h.01" stroke={WHITE} strokeWidth="2.2" strokeLinecap="round" />
  </>;
}

function SnackPlate() {
  return <>
    <Disc />
    <ellipse cx="24" cy="34.5" rx="17.5" ry="5.5" fill={WHITE} stroke={INK} strokeWidth="2" />
    <path d="M10.5 33 18.6 17.2l8.1 15.8z" fill={SAFFRON} {...{ stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' }} />
    <path d="M21.5 33.5 29.6 18.5l8.1 15z" fill={DEEP} {...{ stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' }} />
  </>;
}

function Fries() {
  return <>
    <Disc />
    <path d="M17 9.5 18.8 24M21.5 7.5v16.5M26 8.5v15.5M30.8 10 29 24" stroke={INK} strokeWidth="5.2" strokeLinecap="round" />
    <path d="M17 9.5 18.8 24M21.5 7.5v16.5M26 8.5v15.5M30.8 10 29 24" stroke={SAFFRON} strokeWidth="2.8" strokeLinecap="round" />
    <path d="M13 21h22l-2.6 17.5a2 2 0 0 1-2 1.7H17.6a2 2 0 0 1-2-1.7z" fill={RED} {...{ stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' }} />
    <path d="M14.2 27h19.6" stroke={WHITE} strokeWidth="2.2" />
  </>;
}

function Roll() {
  return <>
    <Disc />
    <g transform="rotate(-32 24 25)">
      <rect x="8" y="19" width="32" height="12" rx="6" fill="#F6D38A" />
      <path d="M8 25a6 6 0 0 1 6-6h8v12h-8a6 6 0 0 1-6-6z" fill={WHITE} />
      <ellipse cx="34.5" cy="25" rx="4" ry="6" fill={GREEN} />
      <circle cx="34" cy="23" r="1.4" fill={RED} />
      <rect x="8" y="19" width="32" height="12" rx="6" {...o} />
      <path d="M22 19v12" {...o} />
    </g>
  </>;
}

function Bowl({ food, garnish, pav = false, sweets = false }: { food: string; garnish?: string; pav?: boolean; sweets?: boolean }) {
  return <>
    <Disc />
    {pav && <rect x="29" y="12" width="12" height="10" rx="3.5" fill={DEEP} {...{ stroke: INK, strokeWidth: 2 }} />}
    {sweets
      ? <><circle cx="19" cy="22.5" r="5" fill={BROWN} stroke={INK} strokeWidth="2" /><circle cx="28.5" cy="22" r="5" fill={BROWN} stroke={INK} strokeWidth="2" /></>
      : <path d="M11.5 25.5a12.5 8 0 0 1 25 0z" fill={food} stroke={INK} strokeWidth="2" strokeLinejoin="round" />}
    {garnish && <path d="M18 21.5h.01M23 19.5h.01M28 21h.01M21 23.5h.01" stroke={garnish} strokeWidth="2.6" strokeLinecap="round" />}
    <path d="M8 25.5h32a16 13 0 0 1-32 0z" fill={WHITE} {...{ stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' }} />
    <path d="M13 30.5h22" stroke={SAFFRON} strokeWidth="2.6" strokeLinecap="round" />
  </>;
}

function Cake({ sponge }: { sponge: string }) {
  return <>
    <Disc />
    <path d="M9.5 22.5 29 15.5l10 4.5v13l-29.5 6z" fill={sponge} />
    <path d="M9.5 22.5 29 15.5l10 4.5-29.5 6.5z" fill={WHITE} />
    <path d="M9.5 22.5 29 15.5l10 4.5v13l-29.5 6z M9.5 22.5 39 20" {...o} />
    <path d="M9.5 29.5 39 26.5" stroke={WHITE} strokeWidth="2" opacity=".7" />
  </>;
}

/** Larger empty-state art: a thermal receipt with a serrated edge. */
export function ReceiptArt({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <circle cx="32" cy="35" r="25" fill={DISC} />
      <path d="M18 8h28v45l-3.5-2.5-3.5 2.5-3.5-2.5-3.5 2.5-3.5-2.5-3.5 2.5-3.5-2.5-3.5 2.5z" fill={WHITE} {...{ stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' }} />
      <path d="M24 17h16M24 23h16M24 29h9" {...o} />
      <rect x="23" y="35" width="18" height="7" rx="2" fill={SAFFRON} />
      <path d="M24 38.5h6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

type Art = { key: string; node: ReactNode };
const ART: { test: RegExp; art: Art }[] = [
  { test: /cold coffee/, art: { key: 'cold-coffee', node: <Glass drink="#B97B4B" ice /> } },
  { test: /iced (lemon )?tea/, art: { key: 'iced-tea', node: <Glass drink={DEEP} ice /> } },
  { test: /lime soda/, art: { key: 'lime-soda', node: <Glass drink="#CFE7A6" ice /> } },
  { test: /lassi/, art: { key: 'lassi', node: <Glass drink="#FFE09A" /> } },
  { test: /chaas|buttermilk/, art: { key: 'chaas', node: <Glass drink="#E4EED8" /> } },
  { test: /juice/, art: { key: 'juice', node: <Glass drink="#F29A8D" /> } },
  { test: /chai|ginger lemon tea|\btea\b/, art: { key: 'chai', node: <Chai /> } },
  { test: /coffee|cappuccino|latte|americano|chocolate/, art: { key: 'cup', node: <Cup /> } },
  { test: /sandwich|toast/, art: { key: 'sandwich', node: <Sandwich /> } },
  { test: /vada pav/, art: { key: 'bun', node: <Bun /> } },
  { test: /samosa|puff/, art: { key: 'snack-plate', node: <SnackPlate /> } },
  { test: /fries/, art: { key: 'fries', node: <Fries /> } },
  { test: /roll/, art: { key: 'roll', node: <Roll /> } },
  { test: /pav bhaji|misal/, art: { key: 'bowl-pav', node: <Bowl food="#D9653B" garnish={GREEN} pav /> } },
  { test: /poha/, art: { key: 'poha', node: <Bowl food={SAFFRON} garnish={GREEN} /> } },
  { test: /upma/, art: { key: 'upma', node: <Bowl food="#FFF3D6" garnish={GREEN} /> } },
  { test: /jamun/, art: { key: 'jamun', node: <Bowl food={BROWN} sweets /> } },
  { test: /brownie/, art: { key: 'brownie', node: <Cake sponge={BROWN} /> } },
  { test: /cake/, art: { key: 'cake', node: <Cake sponge={SAFFRON} /> } },
];

/** The illustration for a dish, or null so the card stands on its name and price alone. */
export function artFor(name: string): Art | null {
  const n = name.toLowerCase();
  return ART.find((a) => a.test.test(n))?.art ?? null;
}

export function FoodArt({ name, size = 36 }: { name: string; size?: number }) {
  const a = artFor(name);
  if (!a) return null;
  return <svg className="food-art" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" data-art={a.key}>{a.node}</svg>;
}
