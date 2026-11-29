"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog behavior: close on Escape, lock background scroll, and keep
 * keyboard focus inside the dialog — without the trap, tabbing walks the page
 * behind it while the overlay makes that page unusable. Focus returns to
 * whatever opened the dialog.
 *
 * Pass `autoFocusFirst: false` when the dialog places initial focus itself
 * (a wizard focuses its current step's control instead of the first tab stop).
 */
export function useDialogBehavior(
  open: boolean,
  onClose: () => void,
  dialogRef: RefObject<HTMLElement | null>,
  { autoFocusFirst = true }: { autoFocusFirst?: boolean } = {},
) {
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (element) => element.offsetParent !== null,
      );

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && (current === first || !dialogRef.current?.contains(current))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (autoFocusFirst) focusable()[0]?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose, dialogRef, autoFocusFirst]);
}
