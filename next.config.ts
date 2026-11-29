import type { NextConfig } from "next";

/**
 * Demo builds are a separate artefact: basePath=/money-demo and distDir=.next-demo
 * so production's .next on :3000/:8443 is never overwritten. The demo launcher
 * sets MONEY_TRACKER_DEMO=1 for both build and start.
 */
const isDemo = process.env.MONEY_TRACKER_DEMO === "1";
const demoPathPrefix = process.env.DEMO_PATH_PREFIX?.trim() || "/money-demo";

const nextConfig: NextConfig = {
  ...(isDemo
    ? {
        basePath: demoPathPrefix,
        distDir: ".next-demo",
      }
    : {}),
  serverExternalPackages: ["better-sqlite3"],
  // Runtime backup paths are intentionally dynamic because DATABASE_PATH can
  // live outside the project. Next's conservative file tracer otherwise pulls
  // the whole checkout into route manifests. Keep private data and build-only
  // sources out; Drizzle's SQL files and meta/_journal.json remain traceable.
  outputFileTracingExcludes: {
    "**/*": [
      "./data/**/*",
      "./demo/data/**/*",
      "./uploads/**/*",
      "./.env*",
      "./*.sqlite*",
      "./*.db*",
      "./AGENTS.md",
      "./CLAUDE.md",
      "./README.md",
      "./feature-ideas.txt",
      "./drizzle.config.ts",
      "./eslint.config.mjs",
      "./next.config.ts",
      "./postcss.config.mjs",
      "./tsconfig*.json",
      "./scripts/**/*",
      "./src/**/*",
      "./public/**/*",
      "./drizzle/meta/*_snapshot.json",
    ],
  },
};

export default nextConfig;
