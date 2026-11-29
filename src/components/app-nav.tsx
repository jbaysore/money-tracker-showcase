"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SettingsMenu } from "@/components/settings-menu";
import { isNavActive } from "@/lib/nav";
import type {
  ManagedBucket,
  ManagedCategory,
} from "@/lib/category-manager";
import type { ManagedContext } from "@/lib/contexts";

// Import intentionally isn't a nav tab — it's a rare "replace everything"
// action, so it lives in the Settings menu instead of the header.
const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/transactions/new", label: "Add" },
  { href: "/analysis", label: "Analysis" },
  { href: "/net-worth", label: "Net Worth" },
  { href: "/subscriptions", label: "Subscriptions" },
  { href: "/reimbursements", label: "Reimbursements" },
  { href: "/personal-debts", label: "Debts I owe" },
  { href: "/review-notes", label: "Review notes" },
];

export function AppNav({
  theme,
  categories,
  excluded,
  managedCategories,
  managedBuckets,
  managedContexts,
}: {
  theme: "dark" | "light";
  categories: string[];
  excluded: string[];
  managedCategories: ManagedCategory[];
  managedBuckets: ManagedBucket[];
  managedContexts: ManagedContext[];
}) {
  const pathname = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Let server-rendered "Settings" links (e.g. dashboard/analysis notes) open
  // the menu via a window event, since there's no settings page to link to.
  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener("open-settings", open);
    return () => window.removeEventListener("open-settings", open);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="text-lg font-semibold tracking-tight text-zinc-900"
          >
            Spending Tracker
          </Link>
          {/* Desktop tabs; the mobile equivalent is the fixed BottomNav bar. */}
          <nav className="hidden flex-wrap gap-1 text-sm md:flex">
            {links.map((link) => {
              const active = isNavActive(link.href, pathname);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={
                    active
                      ? "rounded-md bg-zinc-900 px-3 py-1.5 text-white"
                      : "rounded-md px-3 py-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Settings"
            aria-haspopup="dialog"
            title="Settings"
            onClick={() => setSettingsOpen(true)}
            className={
              settingsOpen
                ? "rounded-md bg-zinc-900 p-2 text-white"
                : "rounded-md border border-zinc-300 p-2 text-zinc-700 hover:bg-zinc-50"
            }
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
            >
              <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
          <form method="POST" action="/api/auth/logout">
            <button
              type="submit"
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              Log out
            </button>
          </form>
        </div>
      </div>

      <SettingsMenu
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        categories={categories}
        excluded={excluded}
        managedCategories={managedCategories}
        managedBuckets={managedBuckets}
        managedContexts={managedContexts}
      />
    </header>
  );
}
