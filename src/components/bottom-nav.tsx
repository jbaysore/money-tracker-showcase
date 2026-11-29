"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavActive } from "@/lib/nav";

// Mobile-only (below md) fixed bottom tab bar. Import intentionally isn't
// here — it's a rare, "replace everything" action, reachable from the
// Settings menu and the transactions empty state.
const TABS = [
  { href: "/dashboard", label: "Home", icon: HomeIcon },
  { href: "/transactions", label: "Activity", icon: ListIcon },
  { href: "/transactions/new", label: "Add", icon: PlusIcon },
  { href: "/analysis", label: "Analysis", icon: ChartIcon },
  { href: "/subscriptions", label: "Subs", icon: SubscriptionIcon },
  // "Owed" sat next to "I owe" and did not say which direction it meant.
  // Paired as "To me" / "I owe", the two are unambiguous and still fit.
  { href: "/reimbursements", label: "To me", icon: OwedIcon },
  { href: "/personal-debts", label: "I owe", icon: DebtIcon },
  { href: "/review-notes", label: "Notes", icon: NoteIcon },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-xl grid-cols-8">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isNavActive(href, pathname);
          const isAdd = href === "/transactions/new";
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              aria-label={isAdd ? "Add transaction" : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? "text-zinc-900" : "text-zinc-500"
              }`}
            >
              {isAdd ? (
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    active
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-100 text-zinc-700"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
              ) : (
                <>
                  <Icon className="h-5 w-5" />
                  {label}
                </>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

type IconProps = { className?: string };

function iconProps(className?: string) {
  return {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
  };
}

function HomeIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M10 21v-6h4v6" />
    </svg>
  );
}

function ListIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </svg>
  );
}

function PlusIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function ChartIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M3 3v18h18" />
      <path d="M7 15v3M12 10v8M17 6v12" />
    </svg>
  );
}

function SubscriptionIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5" />
      <path d="M19 7a7 7 0 0 1 0 10M5 17A7 7 0 0 1 5 7" />
    </svg>
  );
}

function OwedIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M17 3 21 7l-4 4" />
      <path d="M21 7H8a5 5 0 0 0 0 10h2" />
      <path d="M7 21l-4-4 4-4" />
      <path d="M3 17h13" />
    </svg>
  );
}

function DebtIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M7 3 3 7l4 4" />
      <path d="M3 7h13a5 5 0 0 1 0 10h-2" />
      <path d="m17 21 4-4-4-4" />
      <path d="M21 17H8" />
    </svg>
  );
}

function NoteIcon({ className }: IconProps) {
  return (
    <svg {...iconProps(className)}>
      <path d="M5 3h14v18H5z" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}
