import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found | Spending Tracker",
};

const receiptRows = [
  ["Requested page", "Unknown"],
  ["Ledger status", "Unreconciled"],
  ["Reference", "#404"],
] as const;

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-dvh overflow-hidden bg-zinc-50 px-4 py-8 sm:px-6 lg:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="not-found-orb absolute -left-24 top-[-6rem] h-72 w-72 rounded-full bg-emerald-200/35 blur-3xl" />
        <div className="not-found-orb not-found-orb-late absolute -right-24 bottom-[-7rem] h-80 w-80 rounded-full bg-sky-200/35 blur-3xl" />
        <svg
          viewBox="0 0 1200 600"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-2/3 w-full text-zinc-200/70"
        >
          <path
            d="M0 480 C120 460 170 505 285 430 S465 360 565 395 720 315 835 345 1010 200 1200 245"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="6 12"
          />
        </svg>
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-col">
        <Link
          href="/dashboard"
          className="group inline-flex w-fit items-center gap-2 text-sm font-semibold tracking-tight text-zinc-900"
        >
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-zinc-900 text-white shadow-sm transition-transform group-hover:-rotate-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <path d="M5 18V9" />
              <path d="M12 18V5" />
              <path d="M19 18v-6" />
            </svg>
          </span>
          Spending Tracker
        </Link>

        <div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.78fr)] lg:gap-20 lg:py-16">
          <section className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
              Ledger exception · 404
            </div>

            <h1 className="font-serif text-5xl font-semibold leading-[0.98] tracking-tight text-zinc-900 sm:text-6xl lg:text-7xl">
              This page doesn&apos;t add up.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600">
              We checked the books twice. The link may be outdated, or the page
              may have moved somewhere this ledger can&apos;t follow.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-zinc-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-zinc-800 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
              >
                Back to dashboard
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="m7 4 6 6-6 6" />
                </svg>
              </Link>
              <Link
                href="/transactions"
                className="inline-flex items-center justify-center rounded-md border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-700 shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500"
              >
                Browse transactions
              </Link>
            </div>
          </section>

          <section
            aria-label="Page not found receipt"
            className="not-found-receipt relative mx-auto w-full max-w-md rotate-[1.5deg] rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.45)] sm:p-7"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-600/70 to-transparent"
            />

            <div className="flex items-start justify-between gap-6 border-b border-dashed border-zinc-300 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  Reconciliation slip
                </p>
                <p className="mt-1 font-serif text-xl font-semibold text-zinc-900">
                  Missing entry
                </p>
              </div>
              <div className="grid h-11 w-11 place-items-center rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                >
                  <path d="M12 8v5" />
                  <path d="M12 17.01 12.01 17" />
                  <path d="M10.3 3.5 2.4 17.2A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.8L13.7 3.5a2 2 0 0 0-3.4 0Z" />
                </svg>
              </div>
            </div>

            <div className="relative my-8 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-7 text-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-zinc-200)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-zinc-200)_1px,transparent_1px)] bg-[size:24px_24px] opacity-35"
              />
              <p className="relative font-serif text-7xl font-semibold tracking-[-0.07em] text-zinc-900 sm:text-8xl">
                404
              </p>
              <div className="relative mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                Not found
              </div>
            </div>

            <dl className="space-y-3">
              {receiptRows.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-6 text-sm"
                >
                  <dt className="text-zinc-500">{label}</dt>
                  <dd className="font-medium text-zinc-800">{value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 border-t border-dashed border-zinc-300 pt-5 text-center">
              <p className="text-xs text-zinc-500">
                No financial data was harmed in this detour.
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
