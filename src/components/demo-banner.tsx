import { isDemoMode } from "@/lib/demo";

/**
 * Persistent demo marker so the surface cannot be mistaken for the live ledger,
 * including when opened outside the Hub iframe.
 */
export function DemoBanner() {
  if (!isDemoMode()) return null;

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500"
      />
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-16 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-amber-500/80 bg-zinc-950/90 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-amber-300 shadow-lg md:bottom-4"
      >
        <span className="font-bold text-white">DEMO</span>
        <span>Sample data — not your real books</span>
      </div>
    </>
  );
}
