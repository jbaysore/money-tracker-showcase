import {
  netWorthAccountTypes,
  type NetWorthAccountType,
} from "@/lib/db/schema";
import { formatAmount } from "@/lib/validation";

export { netWorthAccountTypes, type NetWorthAccountType };

export const NET_WORTH_ACCOUNT_TYPE_LABELS: Record<NetWorthAccountType, string> =
  {
    cash: "Cash",
    investment: "Investment",
    retirement: "Retirement",
    liability: "Liability",
    other: "Other",
  };

export type NetWorthTotals = {
  assets: number;
  liabilities: number;
  netWorth: number;
};

export type NetWorthImportAccount = {
  name: string;
  institution: string;
  type: NetWorthAccountType;
  sortOrder: number;
};

export type NetWorthImportSnapshot = {
  date: string;
  balances: Array<{ accountName: string; amount: string }>;
};

export type NetWorthImportError = { row: number; message: string };

export type NetWorthImportPreview = {
  snapshotCount: number;
  accountCount: number;
  balanceCount: number;
  minDate: string | null;
  maxDate: string | null;
  latest: {
    date: string;
    assets: number;
    liabilities: number;
    netWorth: number;
  } | null;
  accounts: Array<{
    name: string;
    institution: string;
    type: NetWorthAccountType;
  }>;
  sampleSnapshots: Array<{
    date: string;
    accounts: number;
    netWorth: number;
  }>;
  skipped: number;
  errors: NetWorthImportError[];
  sheetName: string;
};

export type NetWorthBalanceLine = {
  accountId: number;
  name: string;
  institution: string;
  type: NetWorthAccountType;
  archived: boolean;
  sortOrder: number;
  amount: number;
};

export type NetWorthSnapshotView = {
  id: number;
  date: string;
  createdAt: string;
  updatedAt: string;
  totals: NetWorthTotals;
  balances: NetWorthBalanceLine[];
};

function cents(value: string | number) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error("Amount must be a number.");
  return Math.round(number * 100);
}

export function isLiabilityType(type: NetWorthAccountType) {
  return type === "liability";
}

export function parseAccountType(raw: string): NetWorthAccountType {
  const key = raw.trim().toLowerCase();
  if (key === "cash") return "cash";
  if (key === "investment" || key === "investments") return "investment";
  if (key === "retirement") return "retirement";
  if (
    key === "liability" ||
    key === "liabilities" ||
    key === "debt" ||
    key === "debts"
  ) {
    return "liability";
  }
  if (key === "other") return "other";
  return "other";
}

export function isNetWorthAccountType(
  value: string,
): value is NetWorthAccountType {
  return (netWorthAccountTypes as readonly string[]).includes(value);
}

/**
 * Liabilities are stored negative so net worth is the sum of every line.
 * Import values that are already negative are kept; a positive liability is
 * treated as an amount owed and negated.
 */
export function storageAmountFromParsed(
  type: NetWorthAccountType,
  amount: number,
): string {
  if (!Number.isFinite(amount)) throw new Error("Amount must be a number.");
  if (isLiabilityType(type) && amount > 0) return formatAmount(-amount);
  return formatAmount(amount);
}

/** Convert a form entry (liabilities as a positive amount owed) to storage. */
export function storageAmountFromEntry(
  type: NetWorthAccountType,
  entered: string,
): string {
  const trimmed = entered.trim();
  if (!trimmed) return formatAmount(0);
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new Error("Amount must be a number with up to two decimal places.");
  }
  const amount = Number(trimmed);
  if (!Number.isFinite(amount)) throw new Error("Amount must be a number.");
  if (isLiabilityType(type) && amount < 0) {
    throw new Error("Enter the amount owed as a positive number.");
  }
  if (isLiabilityType(type)) return formatAmount(-amount);
  return formatAmount(amount);
}

/** Inverse of storageAmountFromEntry for prefilling the snapshot form. */
export function entryAmountFromStorage(
  type: NetWorthAccountType,
  stored: string | number,
): string {
  const amount = Number(stored);
  if (!Number.isFinite(amount)) return "0.00";
  if (isLiabilityType(type)) return formatAmount(Math.abs(amount));
  return formatAmount(amount);
}

export function netWorthTotals(
  lines: Array<{ type: NetWorthAccountType; amount: string | number }>,
): NetWorthTotals {
  let assetCents = 0;
  let liabilityCents = 0;
  for (const line of lines) {
    const value = cents(line.amount);
    if (isLiabilityType(line.type)) liabilityCents += value;
    else assetCents += value;
  }
  return {
    assets: assetCents / 100,
    liabilities: liabilityCents / 100,
    netWorth: (assetCents + liabilityCents) / 100,
  };
}
