/**
 * Which layout the transaction form last used: the guided walkthrough or the
 * single screen with every field.
 *
 * The preference is a cookie rather than localStorage so the server can render
 * the remembered layout on the first pass — reading it on the client would show
 * the wrong layout until hydration and mismatch the server's markup. Kept free
 * of `next/headers` so both server pages and the client form can import it.
 */
export type EntryLayout = "guided" | "quick";

export const ENTRY_LAYOUT_COOKIE = "entry_layout";

export function normalizeEntryLayout(value: string | undefined): EntryLayout {
  return value === "quick" ? "quick" : "guided";
}
