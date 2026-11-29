import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  sqlite?: Database.Database;
  dbMigrated?: boolean;
};

export function resolveDbPath() {
  const configured = process.env.DATABASE_PATH ?? "data/tracker.sqlite";
  const resolved = path.isAbsolute(configured)
    ? configured
    : path.join(/* turbopackIgnore: true */ process.cwd(), configured);

  // Demo process must never open the production ledger. The launcher also
  // checks this before seed; this is the last line of defence inside the app.
  if (process.env.MONEY_TRACKER_DEMO === "1") {
    const forbidden = [
      path.join(/* turbopackIgnore: true */ process.cwd(), "data", "tracker.sqlite"),
      path.join(/* turbopackIgnore: true */ process.cwd(), "tracker.sqlite"),
    ].map((p) => path.resolve(p));
    if (forbidden.includes(path.resolve(resolved))) {
      throw new Error(
        `[demo] REFUSING TO OPEN production database at ${resolved}`,
      );
    }
  }

  return resolved;
}

function getSqlite() {
  if (globalForDb.sqlite) {
    return globalForDb.sqlite;
  }

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  globalForDb.sqlite = sqlite;
  return sqlite;
}

/** Raw connection for database-level maintenance such as consistent backups. */
export function getSqliteConnection() {
  return getSqlite();
}

/**
 * Release the singleton before atomically replacing the database file. The WAL
 * checkpoint ensures no sidecar contains changes that could be replayed into a
 * restored file.
 */
export function closeDatabaseConnection() {
  const sqlite = globalForDb.sqlite;
  if (sqlite) {
    try {
      sqlite.pragma("wal_checkpoint(TRUNCATE)");
    } finally {
      sqlite.close();
    }
  }
  globalForDb.sqlite = undefined;
  globalForDb.dbMigrated = false;
}

function ensureMigrated(db: ReturnType<typeof drizzle<typeof schema>>) {
  if (globalForDb.dbMigrated) {
    return;
  }
  const migrationsFolder = path.join(
    /* turbopackIgnore: true */ process.cwd(),
    "drizzle",
  );
  if (fs.existsSync(migrationsFolder)) {
    migrate(db, { migrationsFolder });
  }
  globalForDb.dbMigrated = true;
}

export function getDb() {
  const sqlite = getSqlite();
  const db = drizzle(sqlite, { schema });
  ensureMigrated(db);
  return db;
}
