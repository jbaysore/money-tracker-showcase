"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * Row actions for a transaction: Edit stays visible because it is the common
 * one, and the rest live in a menu so fifty rows do not render two hundred and
 * fifty competing buttons. Shared by the desktop table and the mobile cards so
 * the two cannot drift.
 */
export function TransactionRowActions({
  id,
  isSplit,
  layout,
}: {
  id: number;
  isSplit: boolean;
  layout: "table" | "card";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Close on outside pointer, on Escape, and move focus into the menu when it
  // opens so it can be driven from the keyboard.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    menuRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const itemClass =
    "flex min-h-11 w-full items-center px-3 text-left text-sm text-zinc-700 hover:bg-zinc-100 focus-visible:bg-zinc-100 focus-visible:outline-none md:min-h-9";

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center gap-1.5 ${
        layout === "card" ? "" : "justify-end"
      }`}
    >
      <Link
        href={`/transactions/${id}/edit`}
        className="inline-flex min-h-9 items-center rounded-md border border-zinc-300 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-600"
      >
        Edit
      </Link>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More actions"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-zinc-300 text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-600"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="h-4 w-4"
        >
          <circle cx="5" cy="12" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="19" cy="12" r="1.7" />
        </svg>
      </button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Transaction actions"
          className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-md border border-zinc-300 bg-white py-1 shadow-lg"
        >
          <Link
            role="menuitem"
            href={`/transactions/${id}/split`}
            className={itemClass}
          >
            {isSplit ? "Edit split" : "Split"}
          </Link>
          <Link
            role="menuitem"
            href={`/transactions/new?duplicateId=${id}`}
            className={itemClass}
          >
            Duplicate
          </Link>
          <Link
            role="menuitem"
            href={`/review-notes?transactionId=${id}`}
            className={itemClass}
          >
            Add review note
          </Link>
          <form
            method="POST"
            action={`/api/transactions/${id}`}
            className="border-t border-zinc-200"
          >
            <input type="hidden" name="intent" value="delete" />
            <button
              role="menuitem"
              type="submit"
              onClick={(event) => {
                if (
                  !confirm(
                    "Delete this transaction? You can restore it from the Recycle bin.",
                  )
                ) {
                  event.preventDefault();
                }
              }}
              className={`${itemClass} text-red-700`}
            >
              Delete
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
