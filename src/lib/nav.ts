/**
 * Shared active-state logic for the top tab nav and the mobile bottom tab bar,
 * so the two can't drift.
 *
 * - /transactions matches exactly, so /transactions/new (the Add tab) doesn't
 *   also highlight the Transactions tab.
 * - /dashboard matches by prefix (month/year query views).
 * - Everything else matches itself or any sub-path.
 */
export function isNavActive(href: string, pathname: string): boolean {
  if (href === "/transactions") return pathname === "/transactions";
  if (href === "/dashboard") return pathname.startsWith("/dashboard");
  return pathname === href || pathname.startsWith(`${href}/`);
}
