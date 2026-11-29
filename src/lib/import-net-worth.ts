import * as XLSX from "xlsx";
import {
  netWorthTotals,
  parseAccountType,
  storageAmountFromParsed,
  type NetWorthImportAccount,
  type NetWorthImportError,
  type NetWorthImportPreview,
  type NetWorthImportSnapshot,
  type NetWorthAccountType,
} from "@/lib/net-worth-core";

const REQUIRED_HEADERS = [
  "Date",
  "Account Name",
  "Institution",
  "Type",
  "Balance",
] as const;

const SHEET_NAME = "Net Worth";

type HeaderMap = Record<string, number>;

export type { NetWorthImportError, NetWorthImportPreview };

export type ParsedNetWorthWorkbook = {
  accounts: NetWorthImportAccount[];
  snapshots: NetWorthImportSnapshot[];
  preview: NetWorthImportPreview;
};

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

function parseExcelDate(value: unknown): string | null {
  if (value == null || value === "") return null;

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return null;
    const yyyy = String(parsed.y).padStart(4, "0");
    const mm = String(parsed.m).padStart(2, "0");
    const dd = String(parsed.d).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const month = slash[1].padStart(2, "0");
    const day = slash[2].padStart(2, "0");
    let year = slash[3];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  const asDate = new Date(text);
  if (!Number.isNaN(asDate.getTime())) {
    const yyyy = asDate.getUTCFullYear();
    const mm = String(asDate.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(asDate.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return null;
}

function parseSignedMoney(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  const text = String(value).trim();
  if (!text) return null;
  const stripped = text.replace(/\$/g, "").trim();
  const paren = /^\(.*\)$/.test(stripped);
  const cleaned = stripped.replace(/[,\s()]/g, "");
  if (!cleaned || cleaned === "-") return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount)) return null;
  if (paren) return -Math.abs(amount);
  return amount;
}

function sheetToMatrix(sheet: XLSX.WorkSheet): unknown[][] {
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
  });
}

function findHeaderMap(matrix: unknown[][]): { map: HeaderMap; headerRow: number } | null {
  const minWidth = REQUIRED_HEADERS.length;
  const maxWidth = minWidth + 2;
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    for (let start = 0; start < row.length; start++) {
      for (
        let width = minWidth;
        width <= maxWidth && start + width <= row.length;
        width++
      ) {
        const map: HeaderMap = {};
        let duplicate = false;
        for (let c = start; c < start + width; c++) {
          const name = normalizeHeader(row[c]);
          if (!name) continue;
          if (map[name] != null) {
            duplicate = true;
            break;
          }
          map[name] = c;
        }
        if (duplicate) continue;
        if (REQUIRED_HEADERS.every((name) => map[name] != null)) {
          return { map, headerRow: r };
        }
      }
    }
  }
  return null;
}

function cell(row: unknown[], map: HeaderMap, name: string): unknown {
  const idx = map[name];
  return idx == null ? undefined : row[idx];
}

function isSeparatorRow(row: unknown[]): boolean {
  return row.some((value) =>
    /end of .+ entry/i.test(String(value ?? "").trim()),
  );
}

function isBlankRow(row: unknown[], map: HeaderMap): boolean {
  return REQUIRED_HEADERS.every((name) => {
    const value = cell(row, map, name);
    return value == null || String(value).trim() === "";
  });
}

function catalogFromSnapshots(
  snapshots: Array<{
    date: string;
    lines: Array<{
      name: string;
      institution: string;
      type: NetWorthAccountType;
      amount: string;
    }>;
  }>,
): NetWorthImportAccount[] {
  const byName = new Map<string, NetWorthImportAccount>();
  for (const snapshot of snapshots) {
    snapshot.lines.forEach((line, index) => {
      byName.set(line.name.trim().toLowerCase(), {
        name: line.name.trim(),
        institution: line.institution,
        type: line.type,
        sortOrder: index,
      });
    });
  }
  return [...byName.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function summarizeNetWorthImport(
  accounts: NetWorthImportAccount[],
  snapshots: NetWorthImportSnapshot[],
  extras: {
    skipped: number;
    errors: NetWorthImportError[];
    sheetName: string;
  },
): NetWorthImportPreview {
  const dates = snapshots.map((snapshot) => snapshot.date).sort();
  const latestSnapshot = [...snapshots].sort((a, b) =>
    a.date.localeCompare(b.date),
  )[snapshots.length - 1];
  const accountByName = new Map(
    accounts.map((account) => [account.name.trim().toLowerCase(), account]),
  );
  const latestLines = (latestSnapshot?.balances ?? []).flatMap((balance) => {
    const account = accountByName.get(balance.accountName.trim().toLowerCase());
    return account ? [{ type: account.type, amount: balance.amount }] : [];
  });
  const latestTotals = latestSnapshot ? netWorthTotals(latestLines) : null;

  return {
    snapshotCount: snapshots.length,
    accountCount: accounts.length,
    balanceCount: snapshots.reduce(
      (sum, snapshot) => sum + snapshot.balances.length,
      0,
    ),
    minDate: dates[0] ?? null,
    maxDate: dates[dates.length - 1] ?? null,
    latest: latestSnapshot
      ? { date: latestSnapshot.date, ...latestTotals! }
      : null,
    accounts: accounts.map((account) => ({
      name: account.name,
      institution: account.institution,
      type: account.type,
    })),
    sampleSnapshots: [...snapshots]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8)
      .map((snapshot) => {
        const lines = snapshot.balances.flatMap((balance) => {
          const account = accountByName.get(
            balance.accountName.trim().toLowerCase(),
          );
          return account
            ? [{ type: account.type, amount: balance.amount }]
            : [];
        });
        return {
          date: snapshot.date,
          accounts: snapshot.balances.length,
          netWorth: netWorthTotals(lines).netWorth,
        };
      }),
    skipped: extras.skipped,
    errors: extras.errors,
    sheetName: extras.sheetName,
  };
}

export function parseNetWorthWorkbook(buffer: ArrayBuffer): ParsedNetWorthWorkbook {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
  const sheetName =
    workbook.SheetNames.find((name) => name.trim() === SHEET_NAME) ?? null;
  if (!sheetName) {
    throw new Error(
      `No sheet named "${SHEET_NAME}" was found. Spending sheets are ignored by this import.`,
    );
  }
  const sheet = workbook.Sheets[sheetName];
  const matrix = sheetToMatrix(sheet);
  const header = findHeaderMap(matrix);
  if (!header) {
    throw new Error(
      `The "${SHEET_NAME}" sheet needs columns named Date, Account Name, Institution, Type, and Balance.`,
    );
  }

  const errors: NetWorthImportError[] = [];
  let skipped = 0;
  let lastDate: string | null = null;
  const grouped = new Map<
    string,
    Map<
      string,
      {
        name: string;
        institution: string;
        type: NetWorthAccountType;
        amount: string;
      }
    >
  >();

  for (let r = header.headerRow + 1; r < matrix.length; r++) {
    const row = matrix[r] ?? [];
    const excelRow = r + 1;
    if (isSeparatorRow(row) || isBlankRow(row, header.map)) {
      skipped += isSeparatorRow(row) ? 1 : 0;
      continue;
    }

    const name = String(cell(row, header.map, "Account Name") ?? "").trim();
    if (!name || /^account name$/i.test(name)) {
      skipped += 1;
      continue;
    }

    const dateRaw = cell(row, header.map, "Date");
    const parsedDate: string | null = parseExcelDate(dateRaw) ?? lastDate;
    if (!parsedDate) {
      errors.push({ row: excelRow, message: "Missing date." });
      skipped += 1;
      continue;
    }
    lastDate = parsedDate;

    const typeRaw = String(cell(row, header.map, "Type") ?? "").trim();
    if (!typeRaw) {
      errors.push({
        row: excelRow,
        message: `“${name}” is missing an account type.`,
      });
      skipped += 1;
      continue;
    }

    const moneyRaw = cell(row, header.map, "Balance");
    const parsedMoney =
      moneyRaw == null || String(moneyRaw).trim() === ""
        ? 0
        : parseSignedMoney(moneyRaw);
    if (parsedMoney == null) {
      errors.push({
        row: excelRow,
        message: `“${name}” has an unreadable balance.`,
      });
      skipped += 1;
      continue;
    }

    const type = parseAccountType(typeRaw);
    const institution = String(
      cell(row, header.map, "Institution") ?? "",
    ).trim();
    const key = name.toLowerCase();
    let snapshot = grouped.get(parsedDate);
    if (!snapshot) {
      snapshot = new Map();
      grouped.set(parsedDate, snapshot);
    }
    snapshot.set(key, {
      name,
      institution: institution === "N/A" ? "" : institution,
      type,
      amount: storageAmountFromParsed(type, parsedMoney),
    });
  }

  const orderedDates = [...grouped.keys()].sort();
  const snapshotViews = orderedDates.map((date) => ({
    date,
    lines: [...grouped.get(date)!.values()],
  }));
  const accounts = catalogFromSnapshots(snapshotViews);
  const snapshots: NetWorthImportSnapshot[] = snapshotViews.map((snapshot) => ({
    date: snapshot.date,
    balances: snapshot.lines.map((line) => ({
      accountName: line.name,
      amount: line.amount,
    })),
  }));

  return {
    accounts,
    snapshots,
    preview: summarizeNetWorthImport(accounts, snapshots, {
      skipped,
      errors,
      sheetName,
    }),
  };
}
