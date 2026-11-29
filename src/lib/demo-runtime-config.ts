/** Mirrors demo/config.mjs reset knobs for the Next.js process. */

export const RESET_AFTER_HOURS = parseFloat(
  process.env.DEMO_RESET_HOURS || "6",
);
export const RESET_IDLE_SECONDS = parseInt(
  process.env.DEMO_RESET_IDLE_SECONDS || "90",
  10,
);
export const RESET_EXIT_CODE = 42;
