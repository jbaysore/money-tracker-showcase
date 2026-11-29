/**
 * Demo-process runtime: idle tracking + scheduled reset (exit 42 so the
 * watchdog reseeds). Only started from instrumentation.ts when demo mode is on.
 */

import {
  RESET_AFTER_HOURS,
  RESET_EXIT_CODE,
  RESET_IDLE_SECONDS,
} from "./demo-runtime-config";

const startedAt = Date.now();
let lastRequestAt = Date.now();

export function noteDemoRequest() {
  lastRequestAt = Date.now();
}

export function demoRuntimeSnapshot() {
  return {
    startedAt: new Date(startedAt).toISOString(),
    lastRequestAt: new Date(lastRequestAt).toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    idleSeconds: Math.floor((Date.now() - lastRequestAt) / 1000),
    resetAfterHours: RESET_AFTER_HOURS,
    resetIdleSeconds: RESET_IDLE_SECONDS,
  };
}

export function startDemoRuntime() {
  if (!(RESET_AFTER_HOURS > 0)) {
    console.log("[demo] periodic reset disabled (DEMO_RESET_HOURS=0)");
    return;
  }

  console.log(
    `[demo] periodic reset armed: after ${RESET_AFTER_HOURS}h uptime once idle ≥${RESET_IDLE_SECONDS}s`,
  );

  const timer = setInterval(() => {
    const uptimeHours = (Date.now() - startedAt) / 3_600_000;
    const idleSeconds = (Date.now() - lastRequestAt) / 1000;
    if (
      uptimeHours >= RESET_AFTER_HOURS &&
      idleSeconds >= RESET_IDLE_SECONDS
    ) {
      console.log(
        `[demo] scheduled reset after ${uptimeHours.toFixed(1)}h uptime — exiting ${RESET_EXIT_CODE} for a clean reseed`,
      );
      process.exit(RESET_EXIT_CODE);
    }
  }, 60_000);
  timer.unref();
}
