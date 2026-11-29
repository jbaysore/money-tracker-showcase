import { ReviewNotesWorkspace } from "@/components/review-notes-workspace";
import { toISODate } from "@/lib/date-ranges";
import { getTransaction } from "@/lib/transactions";
import {
  listReviewNotes,
  listReviewNoteTransactionOptions,
} from "@/lib/review-notes";

export default async function ReviewNotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsedTransactionId = Number(
    typeof params.transactionId === "string" ? params.transactionId : "",
  );
  const requestedTransaction =
    Number.isInteger(parsedTransactionId) && parsedTransactionId > 0
      ? getTransaction(parsedTransactionId)
      : undefined;
  const transactions = listReviewNoteTransactionOptions();
  if (
    requestedTransaction &&
    !transactions.some((transaction) => transaction.id === requestedTransaction.id)
  ) {
    transactions.unshift(requestedTransaction);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-zinc-900">Review notes</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Keep a simple queue of pending charges, websites to check, and other financial follow-ups. Complete a note when nothing else needs attention.
        </p>
      </div>
      <ReviewNotesWorkspace
        notes={listReviewNotes(toISODate(new Date()))}
        transactions={transactions}
        prefillTransactionId={requestedTransaction?.id}
      />
    </div>
  );
}
