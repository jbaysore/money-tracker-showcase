export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.MONEY_TRACKER_DEMO !== "1") return;

  const { startDemoRuntime } = await import("./lib/demo-runtime");
  startDemoRuntime();
}
