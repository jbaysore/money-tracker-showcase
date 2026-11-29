import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import {
  closeDatabaseConnection,
  getDb,
  getSqliteConnection,
  resolveDbPath,
} from "@/lib/db";
import * as schema from "@/lib/db/schema";

export const MAX_BACKUP_BYTES = 250 * 1024 * 1024;
const AUTOMATIC_RETENTION = 10;
export type SnapshotKind =
  | "manual"
  | "before-import"
  | "before-restore"
  | "before-net-worth-import";

export type DatabaseSnapshot = {
  name: string;
  kind: SnapshotKind;
  createdAt: string;
  size: number;
};

export type BackupPreview = {
  sourceName: string;
  size: number;
  transactionCount: number;
  reimbursementCount: number;
  personalDebtCount: number;
  reviewNoteCount: number;
  netWorthSnapshotCount: number;
  firstTransactionDate: string | null;
  lastTransactionDate: string | null;
  integrity: "ok";
};

type PreparedBackup = {
  buffer: Buffer;
  preview: BackupPreview;
};

function backupDirectory() {
  return path.join(
    /* turbopackIgnore: true */ path.dirname(resolveDbPath()),
    "backups",
  );
}

function ensureBackupDirectory() {
  const directory = backupDirectory();
  fs.mkdirSync(directory, { recursive: true });
  return directory;
}

function timestamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").replace(/\.\d{3}Z$/, "Z");
}

function snapshotName(kind: SnapshotKind) {
  return `${kind}-${timestamp()}-${randomBytes(2).toString("hex")}.sqlite`;
}

function parseSnapshotName(name: string): SnapshotKind | null {
  const match =
    /^(manual|before-import|before-restore|before-net-worth-import)-\d{8}-\d{6}Z-[a-f0-9]{4}\.sqlite$/.exec(
      name,
    );
  return match ? (match[1] as SnapshotKind) : null;
}

function snapshotPath(name: string) {
  if (!parseSnapshotName(name) || path.basename(name) !== name) {
    throw new Error("Invalid snapshot name.");
  }
  const directory = path.resolve(ensureBackupDirectory());
  const resolved = path.resolve(/* turbopackIgnore: true */ directory, name);
  if (path.dirname(resolved) !== directory) throw new Error("Invalid snapshot path.");
  return resolved;
}

export function listDatabaseSnapshots(): DatabaseSnapshot[] {
  const directory = ensureBackupDirectory();
  return fs
    .readdirSync(/* turbopackIgnore: true */ directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && parseSnapshotName(entry.name))
    .map((entry) => {
      const stats = fs.statSync(
        /* turbopackIgnore: true */ path.join(directory, entry.name),
      );
      return {
        name: entry.name,
        kind: parseSnapshotName(entry.name)!,
        createdAt: stats.mtime.toISOString(),
        size: stats.size,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function pruneAutomaticSnapshots(kind: Exclude<SnapshotKind, "manual">) {
  const extras = listDatabaseSnapshots()
    .filter((snapshot) => snapshot.kind === kind)
    .slice(AUTOMATIC_RETENTION);
  for (const snapshot of extras) fs.rmSync(snapshotPath(snapshot.name));
}

export async function createDatabaseSnapshot(kind: SnapshotKind) {
  const name = snapshotName(kind);
  const destination = snapshotPath(name);
  await getSqliteConnection().backup(destination);
  if (kind !== "manual") pruneAutomaticSnapshots(kind);
  return listDatabaseSnapshots().find((snapshot) => snapshot.name === name)!;
}

export function deleteDatabaseSnapshot(name: string) {
  const target = snapshotPath(name);
  if (!fs.existsSync(target)) throw new Error("Snapshot not found.");
  fs.rmSync(target);
}

export function readDatabaseSnapshot(name: string) {
  const target = snapshotPath(name);
  if (!fs.existsSync(target)) throw new Error("Snapshot not found.");
  return fs.readFileSync(/* turbopackIgnore: true */ target);
}

export function serializeCurrentDatabase() {
  return getSqliteConnection().serialize();
}

export function currentBackupFilename() {
  return `financial-tracker-${timestamp()}.sqlite`;
}

function countTable(sqlite: Database.Database, table: string) {
  const exists = sqlite
    .prepare(
      "select 1 as ok from sqlite_master where type = 'table' and name = ?",
    )
    .get(table);
  if (!exists) return 0;
  const row = sqlite.prepare(`select count(*) as count from "${table}"`).get() as
    | { count: number }
    | undefined;
  return Number(row?.count ?? 0);
}

export function prepareBackup(buffer: Buffer, sourceName: string): PreparedBackup {
  if (buffer.length === 0) throw new Error("The backup file is empty.");
  if (buffer.length > MAX_BACKUP_BYTES) throw new Error("Backup exceeds the 250 MB limit.");
  if (buffer.subarray(0, 16).toString("binary") !== "SQLite format 3\u0000") {
    throw new Error("This is not a valid SQLite database backup.");
  }

  const directory = path.dirname(resolveDbPath());
  fs.mkdirSync(directory, { recursive: true });
  const token = randomBytes(6).toString("hex");
  const validationPath = path.join(
    /* turbopackIgnore: true */ directory,
    `.backup-validation-${token}.sqlite`,
  );
  let sqlite: Database.Database | undefined;
  try {
    fs.writeFileSync(validationPath, buffer, { flag: "wx" });
    sqlite = new Database(validationPath);
    sqlite.pragma("foreign_keys = ON");
    const initialIntegrity = sqlite.pragma("quick_check", { simple: true });
    if (initialIntegrity !== "ok") throw new Error(`SQLite integrity check failed: ${String(initialIntegrity)}`);

    const migrationsFolder = path.join(
      /* turbopackIgnore: true */ process.cwd(),
      "drizzle",
    );
    migrate(drizzle(sqlite, { schema }), { migrationsFolder });

    const finalIntegrity = sqlite.pragma("quick_check", { simple: true });
    if (finalIntegrity !== "ok") throw new Error(`SQLite integrity check failed after migration: ${String(finalIntegrity)}`);
    const required = sqlite
      .prepare("select name from sqlite_master where type = 'table' and name = 'transactions'")
      .get();
    if (!required) throw new Error("Backup does not contain the Financial Tracker schema.");

    const dates = sqlite
      .prepare("select min(date) as firstDate, max(date) as lastDate from transactions")
      .get() as { firstDate: string | null; lastDate: string | null };
    const counts = {
      transactionCount: countTable(sqlite, "transactions"),
      reimbursementCount: countTable(sqlite, "reimbursement_cases"),
      personalDebtCount: countTable(sqlite, "personal_debt_cases"),
      reviewNoteCount: countTable(sqlite, "review_notes"),
      netWorthSnapshotCount: countTable(sqlite, "net_worth_snapshots"),
    };
    // Flush any migration changes from a WAL sidecar into the portable main
    // database image before returning it to the restore workflow.
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
    sqlite.close();
    sqlite = undefined;
    const migratedBuffer = fs.readFileSync(
      /* turbopackIgnore: true */ validationPath,
    );
    return {
      buffer: migratedBuffer,
      preview: {
        sourceName,
        size: migratedBuffer.length,
        ...counts,
        firstTransactionDate: dates.firstDate,
        lastTransactionDate: dates.lastDate,
        integrity: "ok",
      },
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("SQLite integrity")) throw error;
    throw new Error(
      error instanceof Error
        ? `Backup could not be opened: ${error.message}`
        : "Backup could not be opened.",
    );
  } finally {
    sqlite?.close();
    for (const file of [validationPath, `${validationPath}-wal`, `${validationPath}-shm`]) {
      if (fs.existsSync(file)) fs.rmSync(file);
    }
  }
}

function removeDatabaseSidecars(dbPath: string) {
  for (const sidecar of [`${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(sidecar)) fs.rmSync(sidecar);
  }
}

let restoreInProgress = false;

export async function restorePreparedBackup(prepared: PreparedBackup) {
  if (restoreInProgress) throw new Error("Another restore is already in progress.");
  restoreInProgress = true;

  const dbPath = resolveDbPath();
  const directory = path.dirname(dbPath);
  const token = randomBytes(6).toString("hex");
  const candidatePath = path.join(
    /* turbopackIgnore: true */ directory,
    `.restore-candidate-${token}.sqlite`,
  );
  const rollbackPath = path.join(
    /* turbopackIgnore: true */ directory,
    `.restore-rollback-${token}.sqlite`,
  );
  let movedOriginal = false;
  let preRestoreSnapshot: DatabaseSnapshot;

  try {
    preRestoreSnapshot = await createDatabaseSnapshot("before-restore");
    fs.writeFileSync(candidatePath, prepared.buffer, { flag: "wx" });
    closeDatabaseConnection();
    removeDatabaseSidecars(dbPath);
    if (fs.existsSync(dbPath)) {
      fs.renameSync(dbPath, rollbackPath);
      movedOriginal = true;
    }
    fs.renameSync(candidatePath, dbPath);

    const restored = getDb();
    restored.select().from(schema.transactions).limit(1).all();
    const integrity = getSqliteConnection().pragma("quick_check", { simple: true });
    if (integrity !== "ok") throw new Error(`Restored database failed integrity check: ${String(integrity)}`);

    if (movedOriginal && fs.existsSync(rollbackPath)) fs.rmSync(rollbackPath);
    return { preRestoreSnapshot };
  } catch (error) {
    closeDatabaseConnection();
    removeDatabaseSidecars(dbPath);
    if (movedOriginal && fs.existsSync(rollbackPath)) {
      if (fs.existsSync(dbPath)) fs.rmSync(dbPath);
      fs.renameSync(rollbackPath, dbPath);
      getDb();
    }
    throw error;
  } finally {
    if (fs.existsSync(candidatePath)) fs.rmSync(candidatePath);
    // A rollback file only remains if restoring the original itself failed. In
    // that exceptional case it is the last recoverable copy and must never be
    // deleted by cleanup.
    restoreInProgress = false;
  }
}
