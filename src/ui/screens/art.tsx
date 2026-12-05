/** Original, local placeholder art for roomy mode: a simple shape per category, tinted by name. No downloads needed. */
const TINTS = ['#f3d9b1', '#d9ead9', '#f1d3cf', '#e4dcf0', '#f6e6c2', '#d6e6ef'];
export function FoodArt({ category, name }: { category: string; name: string }) {
  const tint = TINTS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  const c = category.toLowerCase();
  const shape = c.includes('chai') || c.includes('coffee')
    ? <><path d="M38 30h36v22a14 14 0 0 1-14 14H52a14 14 0 0 1-14-14z" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" /><path d="M74 36h5a7 7 0 0 1 0 14h-5" fill="none" stroke="#1f121c" strokeWidth="2.5" /><path d="M48 18c0 4 4 4 4 8M58 16c0 4 4 4 4 8" stroke="#1f121c" strokeWidth="2" fill="none" strokeLinecap="round" /></>
    : c.includes('cold')
      ? <><path d="M42 16h28l-4 54H46z" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" /><path d="M44 34h24" stroke="#1f121c" strokeWidth="2" /><path d="M60 8l-2 18" stroke="#1f121c" strokeWidth="2.5" strokeLinecap="round" /><circle cx="52" cy="46" r="3" fill="#1f121c" /><circle cx="60" cy="54" r="2.5" fill="#1f121c" /></>
      : c.includes('sandwich')
        ? <><path d="M24 54 56 22l32 32z" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" strokeLinejoin="round" /><path d="M30 54h52" stroke="#5fd0a0" strokeWidth="5" /><path d="M26 60h60" stroke="#1f121c" strokeWidth="2.5" /></>
        : c.includes('dessert')
          ? <><rect x="34" y="34" width="44" height="28" rx="5" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" /><path d="M34 44h44" stroke="#1f121c" strokeWidth="2" /><circle cx="56" cy="26" r="6" fill="#c4402f" /></>
          : <><ellipse cx="56" cy="54" rx="30" ry="10" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" /><path d="M30 52c4-16 48-16 52 0" fill="#fffcf6" stroke="#1f121c" strokeWidth="2.5" /><circle cx="48" cy="44" r="3" fill="#1f121c" /><circle cx="62" cy="42" r="3" fill="#1f121c" /></>;
  return <svg viewBox="0 0 112 76" width="100%" height="100%" style={{ background: tint }} aria-hidden="true">{shape}</svg>;
}
