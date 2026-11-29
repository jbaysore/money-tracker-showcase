import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseNetWorthWorkbook } from "@/lib/import-net-worth";

function workbookBuffer(rows: unknown[][], extraSheets?: Record<string, unknown[][]>) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(rows),
    "Net Worth",
  );
  if (extraSheets) {
    for (const [name, data] of Object.entries(extraSheets)) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(data), name);
    }
  }
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

describe("parseNetWorthWorkbook", () => {
  it("reads the history log by header name and ignores spending sheets", () => {
    const buffer = workbookBuffer(
      [
        [
          "Date",
          "Account Name",
          "Institution",
          "Type",
          "Balance",
          "",
          "",
          "Date",
          "Total Assets",
          "Liability",
          "Net Worth",
        ],
        [
          "10/06/2025",
          "Checking",
          "UICCU",
          "Cash",
          1000,
          "",
          "",
          "10/06/2025",
          19000,
          -3000,
          22000,
        ],
        ["10/06/2025", "Credit Cards", "Multiple", "Liability", -300],
        ["----- End of 10/06/2025 Entry -----", "", "", "", ""],
        ["03/12/2026", "Checking", "UICCU", "Cash", 2751.35],
        ["03/12/2026", "Credit Cards", "Multiple", "Liability", "(2371.70)"],
        ["03/12/2026", "Real Estate", "N/A", "Investment", 0],
      ],
      {
        "Spending Entry": [
          ["Date", "Description", "Category", "Bucket", "Income", "Spending"],
          ["2026-01-01", "Should be ignored", "Food", "Essential", "", 12],
        ],
      },
    );

    const parsed = parseNetWorthWorkbook(buffer);
    expect(parsed.snapshots).toHaveLength(2);
    expect(parsed.accounts.map((account) => account.name)).toEqual([
      "Checking",
      "Credit Cards",
      "Real Estate",
    ]);
    expect(
      parsed.accounts.find((account) => account.name === "Real Estate")
        ?.institution,
    ).toBe("");

    const latest = parsed.snapshots.find((snapshot) => snapshot.date === "2026-03-12");
    expect(latest?.balances).toEqual(
      expect.arrayContaining([
        { accountName: "Checking", amount: "2751.35" },
        { accountName: "Credit Cards", amount: "-2371.70" },
        { accountName: "Real Estate", amount: "0.00" },
      ]),
    );
    expect(parsed.preview.latest?.netWorth).toBe(379.65);
    expect(parsed.preview.skipped).toBeGreaterThanOrEqual(1);
  });

  it("negates a liability entered as a positive Excel number", () => {
    const buffer = workbookBuffer([
      ["Date", "Account Name", "Institution", "Type", "Balance"],
      ["2026-01-01", "Cards", "Bank", "Liability", 500],
    ]);
    const parsed = parseNetWorthWorkbook(buffer);
    expect(parsed.snapshots[0].balances[0].amount).toBe("-500.00");
    expect(parsed.preview.latest?.liabilities).toBe(-500);
    expect(parsed.preview.latest?.netWorth).toBe(-500);
  });

  it("rejects a workbook with no Net Worth sheet", () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([["Date", "Description"]]),
      "Spending Entry",
    );
    const buffer = XLSX.write(workbook, {
      type: "array",
      bookType: "xlsx",
    }) as ArrayBuffer;
    expect(() => parseNetWorthWorkbook(buffer)).toThrow(/Net Worth/);
  });

  it("carries a date down through a block that only fills the first row", () => {
    const buffer = workbookBuffer([
      ["Date", "Account Name", "Institution", "Type", "Balance"],
      ["2026-02-01", "Checking", "UICCU", "Cash", 10],
      ["", "Savings", "UICCU", "Cash", 20],
    ]);
    const parsed = parseNetWorthWorkbook(buffer);
    expect(parsed.snapshots).toHaveLength(1);
    expect(parsed.snapshots[0].balances).toHaveLength(2);
  });
});
