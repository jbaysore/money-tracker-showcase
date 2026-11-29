import { ImportForm } from "@/components/import-form";
import { NetWorthImportForm } from "@/components/net-worth-import-form";

export default async function ImportPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    success?: string;
    summary?: string;
    nwError?: string;
    nwSuccess?: string;
    nwSummary?: string;
  }>;
}) {
  const params = await searchParams;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">
          Import from Excel
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-600">
          Spending and net worth use separate imports so one cannot overwrite
          the other. Use the same workbook if you like — each form reads only
          its own sheets.
        </p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Transactions</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            Upload the spending workbook to replace all transactions. A full
            database snapshot is created automatically before a confirmed
            import.
          </p>
        </div>
        <ImportForm
          error={params.error}
          success={params.success}
          summary={params.summary}
        />
      </section>

      <section className="space-y-4 border-t border-zinc-200 pt-8">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">Net worth</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            Reads only the{" "}
            <code className="rounded bg-zinc-100 px-1">Net Worth</code> history
            sheet. Transactions are never replaced. After this bootstrap, log
            new snapshots in the app.
          </p>
        </div>
        <NetWorthImportForm
          error={params.nwError}
          success={params.nwSuccess}
          summary={params.nwSummary}
        />
      </section>
    </div>
  );
}
