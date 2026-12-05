import type { Outlet } from './outlets';
import type { Actor, Role } from './types';

/**
 * Demo-only controls. Roles are a simulation: there are no accounts yet, so a device says which role it is using.
 * The manager PIN below is checked by the engine on the server so no screen can skip it, but it is not security.
 * Real staff accounts and server-enforced permissions are a pilot requirement (docs/roadmap.md).
 */
export const DEMO_MANAGER_PIN = '2468';

/** The two demo people. The server builds each request's actor from the role alone, never from a client-sent name. */
export const PEOPLE: Record<Role, Actor> = {
  cashier: { role: 'cashier', name: 'Asha (demo cashier)' },
  manager: { role: 'manager', name: 'Rohan (demo manager)' },
};

/** The two people on duty at a restaurant: its first cashier and its manager (the test outlet keeps Asha and Rohan). */
export function peopleFor(outlet: Outlet): Record<Role, Actor> {
  if (!outlet.sim) return PEOPLE;
  return { cashier: { role: 'cashier', name: outlet.sim.cashiers[0]! }, manager: { role: 'manager', name: outlet.sim.managers[0]! } };
}
