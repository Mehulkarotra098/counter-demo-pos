import { DEFAULT_OUTLET, outletBySlug, type Outlet } from '../domain/outlets';
import type { Actor, Role } from '../domain/types';
import { peopleFor } from '../domain/demo';

/**
 * Which restaurant this browser tab is the register for. Set once from the URL (/r/<restaurant>) before the
 * first sync; every API call goes to that restaurant's routes.
 */
let current: Outlet = DEFAULT_OUTLET;
export function setClientOutlet(slug: string) {
  current = outletBySlug(slug) ?? DEFAULT_OUTLET;
}
export const clientOutlet = () => current;
export const apiBase = () => `/api/o/${current.slug}`;
export const clientPeople = (): Record<Role, Actor> => peopleFor(current);
