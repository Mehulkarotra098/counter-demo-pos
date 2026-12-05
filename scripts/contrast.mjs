// WCAG 2.2 contrast ratios for the design tokens as they are paired in the UI. Text needs 4.5:1 (3:1 at 24 px,
// or 18.66 px bold); control boundaries and focus indicators need 3:1 against what is next to them.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const L = (h) => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const pairs = [
  ['Ink text on Surface', '#182235', '#FFFFFF', 4.5],
  ['Ink text on Canvas', '#182235', '#F7F6F2', 4.5],
  ['Muted ink on Surface', '#526078', '#FFFFFF', 4.5],
  ['Muted ink on Canvas', '#526078', '#F7F6F2', 4.5],
  ['On rail (active) on Rail', '#E7EDFA', '#151F33', 4.5],
  ['On rail, inactive labels (#B6C0D4) on Rail', '#B6C0D4', '#151F33', 4.5],
  ['White on Cobalt (primary button)', '#FFFFFF', '#254AE4', 4.5],
  ['White on Deep cobalt (hover/pressed)', '#FFFFFF', '#1B39BE', 4.5],
  ['Cobalt text on Pale cobalt (selected)', '#254AE4', '#ECF0FF', 4.5],
  ['Ink on Saffron', '#182235', '#FFC857', 4.5],
  ['Green ink on green background', '#1B6948', '#EAF6EF', 4.5],
  ['Amber ink on amber background', '#855000', '#FFF2D6', 4.5],
  ['Red ink on red background', '#A9272B', '#FDECEE', 4.5],
  ['Red text on Surface (risky action)', '#A9272B', '#FFFFFF', 4.5],
  ['Disabled label on disabled fill (exempt, shown for reference)', '#5F6B80', '#EDEFF3', 4.5],
  ['Control border on Surface', '#7B889D', '#FFFFFF', 3],
  ['Control border on Canvas', '#7B889D', '#F7F6F2', 3],
  ['Cobalt focus ring on Surface', '#254AE4', '#FFFFFF', 3],
  ['Cobalt focus ring on Canvas', '#254AE4', '#F7F6F2', 3],
  ['Cobalt selection border on Pale cobalt', '#254AE4', '#ECF0FF', 3],
  ['White focus ring on Rail', '#FFFFFF', '#151F33', 3],
];
console.log('| Pair | Foreground | Background | Ratio | Needs | Result |\n|---|---|---|---|---|---|');
let fails = 0;
for (const [name, fg, bg, need] of pairs) {
  const r = ratio(fg, bg);
  const ok = r >= need;
  if (!ok && !name.includes('exempt')) fails++;
  console.log(`| ${name} | \`${fg}\` | \`${bg}\` | ${r.toFixed(2)}:1 | ${need}:1 | ${ok ? 'Pass' : name.includes('exempt') ? 'Exempt' : 'FAIL'} |`);
}
process.exit(fails ? 1 : 0);
