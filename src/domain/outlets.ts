import { BIRYANI_MENU_CSV, CHAAT_MENU_CSV, THALI_MENU_CSV, UDUPI_MENU_CSV } from '../data/menus';
import { SAMPLE_MENU_CSV } from '../data/sampleMenu';

/**
 * The demo restaurants. Each one is a separate outlet with its own register, menu, shifts and ledger, kept in its
 * own Postgres schema, so a sale at one can never touch another's receipt numbers or cash drawer.
 *
 * Everything here is synthetic: invented restaurants, staff and trading patterns for a demo.
 * `sim` describes how a normal day goes there; the demo generator uses it to build history and a live day.
 */
export interface SimProfile {
  /** Seed for the random generator, so the same outlet always gets the same history for the same day. */
  seed: number;
  /** Typical orders on a weekday and on Saturday/Sunday. */
  ordersWeekday: number;
  ordersWeekend: number;
  /** Trading hours, IST (24 h). The shift opens a little before `open` and closes after `close`. */
  open: number;
  close: number;
  /** Relative order volume by hour of day (IST). Hours not listed are quiet (weight 0.15). */
  peaks: Record<number, number>;
  /** Share of payments made by UPI (the rest cash). */
  upiShare: number;
  dineInShare: number;
  /** Most orders have this many different dishes (1 to max). */
  maxLines: number;
  /** Minutes the kitchen typically takes for a ticket. */
  prepMinutes: [number, number];
  cashiers: string[];
  managers: string[];
  /** Usual opening float in rupees. */
  float: number;
}

export interface Outlet {
  slug: string;
  /** Postgres schema holding this outlet's tables. */
  schema: string;
  /** Second key of the outlet's write lock (the first is fixed): restaurants never wait for each other. */
  lockKey: number;
  outletId: string;
  name: string;
  area: string;
  city: string;
  cuisine: string;
  tagline: string;
  registerLabel: string;
  menuCsv: string;
  /** Identity colour for cards and chart series: slots of one categorical palette, validated in this order (adjacent
   *  CVD and normal-vision separation, each at least 3:1 on white). Keep the order: stacked charts rely on it. */
  accent: string;
  /** Listed on the home page and admin panel, and kept busy by the demo generator. */
  showcase: boolean;
  sim?: SimProfile;
}

const ALL: Outlet[] = [
  {
    slug: 'counter-cafe', schema: 'o_counter_cafe', lockKey: 1, outletId: 'outlet_counter_cafe',
    name: 'Counter Café', area: 'Bandra West', city: 'Mumbai', cuisine: 'Chai, coffee & sandwiches',
    tagline: 'Cutting chai to cold coffee, all day', registerLabel: 'R1', menuCsv: SAMPLE_MENU_CSV, accent: '#2F5BEA', showcase: true,
    sim: {
      seed: 101, ordersWeekday: 92, ordersWeekend: 118, open: 8, close: 22,
      peaks: { 8: 0.7, 9: 1, 10: 0.8, 11: 0.6, 12: 0.7, 13: 0.8, 14: 0.5, 15: 0.5, 16: 0.8, 17: 1, 18: 0.9, 19: 0.7, 20: 0.5, 21: 0.3 },
      upiShare: 0.68, dineInShare: 0.35, maxLines: 3, prepMinutes: [4, 12],
      cashiers: ['Asha Pawar', 'Imran Shaikh', 'Neha Kulkarni'], managers: ['Rohan Mehta'], float: 2000,
    },
  },
  {
    slug: 'udupi-tiffin', schema: 'o_udupi_tiffin', lockKey: 2, outletId: 'outlet_udupi_tiffin',
    name: 'Udupi Tiffin Room', area: 'Jayanagar', city: 'Bengaluru', cuisine: 'South Indian tiffin',
    tagline: 'Dosa, idli-vada and filter kaapi since sunrise', registerLabel: 'R1', menuCsv: UDUPI_MENU_CSV, accent: '#D9622B', showcase: true,
    sim: {
      seed: 202, ordersWeekday: 150, ordersWeekend: 190, open: 7, close: 21,
      peaks: { 7: 0.9, 8: 1, 9: 0.9, 10: 0.6, 11: 0.4, 12: 0.7, 13: 0.8, 14: 0.4, 15: 0.3, 16: 0.5, 17: 0.7, 18: 0.6, 19: 0.4, 20: 0.25 },
      upiShare: 0.74, dineInShare: 0.6, maxLines: 3, prepMinutes: [3, 10],
      cashiers: ['Kavya Rao', 'Manjunath K', 'Deepa Shetty'], managers: ['Prakash Hegde'], float: 3000,
    },
  },
  {
    slug: 'nawab-biryani', schema: 'o_nawab_biryani', lockKey: 3, outletId: 'outlet_nawab_biryani',
    name: 'Nawab Dum Biryani', area: 'Banjara Hills', city: 'Hyderabad', cuisine: 'Biryani & kebabs',
    tagline: 'Slow-cooked dum biryani, kebabs off the grill', registerLabel: 'R1', menuCsv: BIRYANI_MENU_CSV, accent: '#00957A', showcase: true,
    sim: {
      seed: 303, ordersWeekday: 72, ordersWeekend: 104, open: 12, close: 23,
      peaks: { 12: 0.6, 13: 1, 14: 0.8, 15: 0.35, 16: 0.25, 17: 0.3, 18: 0.45, 19: 0.75, 20: 1, 21: 0.95, 22: 0.5 },
      upiShare: 0.6, dineInShare: 0.55, maxLines: 4, prepMinutes: [6, 18],
      cashiers: ['Sameer Khan', 'Farah Siddiqui', 'Ravi Teja'], managers: ['Ayesha Qureshi'], float: 3000,
    },
  },
  {
    slug: 'chaat-gali', schema: 'o_chaat_gali', lockKey: 4, outletId: 'outlet_chaat_gali',
    name: 'Chaat Gali', area: 'Rajouri Garden', city: 'Delhi', cuisine: 'Street food & chaat',
    tagline: 'Golgappe, chole bhature and jalebi, hot', registerLabel: 'R1', menuCsv: CHAAT_MENU_CSV, accent: '#6A4CE2', showcase: true,
    sim: {
      seed: 404, ordersWeekday: 110, ordersWeekend: 150, open: 10, close: 22,
      peaks: { 10: 0.4, 11: 0.6, 12: 0.8, 13: 0.9, 14: 0.6, 15: 0.5, 16: 0.8, 17: 1, 18: 1, 19: 0.9, 20: 0.7, 21: 0.4 },
      upiShare: 0.7, dineInShare: 0.3, maxLines: 3, prepMinutes: [2, 9],
      cashiers: ['Pooja Arora', 'Vikram Singh', 'Harpreet Kaur'], managers: ['Anil Malhotra'], float: 2500,
    },
  },
  {
    slug: 'thali-ghar', schema: 'o_thali_ghar', lockKey: 5, outletId: 'outlet_thali_ghar',
    name: 'Thali Ghar', area: 'Navrangpura', city: 'Ahmedabad', cuisine: 'Gujarati thali & farsan',
    tagline: 'Unlimited Gujarati thali, fresh farsan every morning', registerLabel: 'R1', menuCsv: THALI_MENU_CSV, accent: '#C2437F', showcase: true,
    sim: {
      seed: 505, ordersWeekday: 66, ordersWeekend: 96, open: 8, close: 22,
      peaks: { 8: 0.5, 9: 0.6, 10: 0.4, 11: 0.5, 12: 0.9, 13: 1, 14: 0.8, 15: 0.3, 16: 0.3, 17: 0.4, 18: 0.5, 19: 0.8, 20: 0.9, 21: 0.5 },
      upiShare: 0.64, dineInShare: 0.7, maxLines: 3, prepMinutes: [4, 14],
      cashiers: ['Hetal Patel', 'Jignesh Shah', 'Krupa Desai'], managers: ['Nirav Parikh'], float: 2500,
    },
  },
  {
    // The automated browser checks run here and reset it constantly, so they never touch the restaurants above.
    slug: 'e2e', schema: 'o_e2e', lockKey: 99, outletId: 'outlet_demo',
    name: 'Demo Café', area: 'Test counter', city: 'Mumbai', cuisine: 'Test outlet for automated checks',
    tagline: 'Used by the automated checks', registerLabel: 'R1', menuCsv: SAMPLE_MENU_CSV, accent: '#5B6478', showcase: false,
  },
];

export const OUTLETS: readonly Outlet[] = ALL;
export const SHOWCASE: readonly Outlet[] = ALL.filter((o) => o.showcase);
export const outletBySlug = (slug: string | null | undefined): Outlet | undefined => ALL.find((o) => o.slug === slug);
/** "Counter Café, Mumbai": the name printed on receipts and shown in the register. */
export const outletDisplayName = (o: Outlet) => `${o.name}, ${o.city}`;

/**
 * The outlet the engine uses when nothing else is set (unit tests, the original single-register demo):
 * the classic "Demo Café, Mumbai" with the sample menu.
 */
export const DEFAULT_OUTLET: Outlet = ALL.find((o) => o.slug === 'e2e')!;
