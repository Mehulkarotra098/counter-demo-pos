/** One stroke icon set for every action: 24-unit grid, 1.8 stroke, round joins, drawn at 20 px by default. */
const P: Record<string, React.ReactNode> = {
  register: <><path d="M4.5 11h15l1 8.5h-17z" /><path d="M8 11V5.5h8V11" /><path d="M8.5 15h.01M12 15h.01M15.5 15h.01" /></>,
  orders: <><path d="M6.5 3.5h11v17l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.3-1.5z" /><path d="M9.5 8.5h5M9.5 12h5M9.5 15.5h3" /></>,
  kitchen: <><path d="M6.5 13.5A3.5 3.5 0 0 1 7.8 7a4.4 4.4 0 0 1 8.4 0 3.5 3.5 0 0 1 1.3 6.5V19h-11z" /><path d="M6.5 16h11" /></>,
  shift: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  menu: <><path d="M5.5 4.5h10a3 3 0 0 1 3 3v12h-10a3 3 0 0 1-3-3z" /><path d="M9 9.5h6M9 13h6" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevronDown: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  edit: <><path d="M4.5 19.5h4l10-10-4-4-10 10z" /><path d="m13 7 4 4" /></>,
  hold: <><circle cx="12" cy="12" r="8.5" /><path d="M10 9v6M14 9v6" /></>,
  discount: <><path d="M3.8 12.2 11.5 4.5h8v8l-7.7 7.7a1.4 1.4 0 0 1-2 0l-6-6a1.4 1.4 0 0 1 0-2z" /><circle cx="15.5" cy="8.5" r="1.2" /></>,
  void: <><circle cx="12" cy="12" r="8.5" /><path d="m6 6 12 12" /></>,
  bell: <><path d="M3.5 17.5h17" /><path d="M5.5 17.5a6.5 6.5 0 0 1 13 0" /><path d="M12 11V8.5M10 8.5h4" /></>,
  keyboard: <><rect x="3" y="6.5" width="18" height="11" rx="2" /><path d="M7 10.5h.01M10.3 10.5h.01M13.7 10.5h.01M17 10.5h.01M8 14h8" /></>,
  online: <><path d="M4.5 10a10.6 10.6 0 0 1 15 0" /><path d="M7.7 13.3a6.1 6.1 0 0 1 8.6 0" /><path d="M12 17h.01" /></>,
  offline: <><path d="M4.5 10a10.6 10.6 0 0 1 15 0" /><path d="M7.7 13.3a6.1 6.1 0 0 1 8.6 0" /><path d="M12 17h.01" /><path d="m4 4 16 16" /></>,
  device: <><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6" /><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></>,
  printer: <><path d="M7 9V4.5h10V9" /><rect x="3.5" y="9" width="17" height="7.5" rx="2" /><path d="M7 14h10v6H7z" /></>,
  cash: <><rect x="3" y="6.5" width="18" height="11" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 9.5v.01M17.5 14.5v.01" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2.2" /><path d="M11 17.5h2" /></>,
  alert: <><path d="M12 4.5 3 19.5h18z" /><path d="M12 10v4M12 16.8v.01" /></>,
  star: <path d="m12 4.5 2.3 4.8 5.2.6-3.9 3.6 1 5.2L12 16.1l-4.6 2.6 1-5.2-3.9-3.6 5.2-.6z" />,
  held: <><rect x="5.5" y="4.5" width="13" height="16" rx="2" /><path d="M9 4.5V3.5h6v1M9 10h6M9 14h4" /></>,
  receipt: <><path d="M6.5 3.5h11v17l-2.2-1.5-2.1 1.5-2.2-1.5-2.2 1.5-2.3-1.5z" /><path d="M9.5 8.5h5M9.5 12h5" /></>,
  arrowRight: <path d="M5 12h14m-5-5 5 5-5 5" />,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>,
  chart: <><path d="M4 20h16" /><path d="M7.5 16v-5M12 16V7M16.5 16v-8" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></>,
};
export type IconName = keyof typeof P;

export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[name]}
    </svg>
  );
}

/** Product mark: a cobalt tile holding a thermal receipt. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#254AE4" />
      <path d="M10 7.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z" fill="#fff" />
      <path d="M13 12.5h6M13 16h6M13 19.5h3.5" stroke="#254AE4" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
