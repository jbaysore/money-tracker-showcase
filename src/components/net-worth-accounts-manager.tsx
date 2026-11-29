"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  NET_WORTH_ACCOUNT_TYPE_LABELS,
  netWorthAccountTypes,
  type NetWorthAccountType,
} from "@/lib/net-worth-core";
import type { NetWorthAccount } from "@/lib/db/schema";

export function NetWorthAccountsManager({
  accounts,
}: {
  accounts: NetWorthAccount[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [type, setType] = useState<NetWorthAccountType>("cash");
  const [editingId, setEditingId] = useState<number | null>(null);

  async function post(path: string, body: FormData, key: string) {
    setPending(key);
    setError(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { Accept: "application/json" },
        body,
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Could not update accounts.");
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError("Something went wrong. Please try again.");
      return false;
    } finally {
      setPending(null);
    }
  }

  async function createAccount(event: React.FormEvent) {
    event.preventDefault();
    const body = new FormData();
    body.set("name", name);
    body.set("institution", institution);
    body.set("type", type);
    if (await post("/api/net-worth/accounts", body, "create")) {
      setName("");
      setInstitution("");
      setType("cash");
    }
  }

  async function saveEdit(account: NetWorthAccount, form: HTMLFormElement) {
    const body = new FormData(form);
    body.set("intent", "update");
    if (await post(`/api/net-worth/accounts/${account.id}`, body, `edit-${account.id}`)) {
      setEditingId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-zinc-900">Accounts</h2>
        <p className="text-sm text-zinc-500">
          These names appear on every snapshot. Archived accounts stay on old
          dates and are omitted from new ones. Personal debts and reimbursements
          are not included unless you add an account for them.
        </p>
      </div>
      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <form
        onSubmit={createAccount}
        className="grid gap-3 rounded-md border border-zinc-200 bg-white p-3 sm:grid-cols-[1fr_1fr_10rem_auto]"
      >
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            className="w-full rounded-md border border-zinc-300 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Institution</span>
          <input
            value={institution}
            onChange={(event) => setInstitution(event.target.value)}
            className="w-full rounded-md border border-zinc-300 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-zinc-600">Type</span>
          <select
            value={type}
            onChange={(event) =>
              setType(event.target.value as NetWorthAccountType)
            }
            className="w-full rounded-md border border-zinc-300 px-3 py-2"
          >
            {netWorthAccountTypes.map((value) => (
              <option key={value} value={value}>
                {NET_WORTH_ACCOUNT_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={pending === "create"}
            className="w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:w-auto"
          >
            {pending === "create" ? "Adding…" : "Add account"}
          </button>
        </div>
      </form>
      {accounts.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No accounts yet. Import the Net Worth sheet or add one above.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200 bg-white">
          {accounts.map((account, index) => (
            <li key={account.id} className="p-3">
              {editingId === account.id ? (
                <form
                  className="grid gap-3 sm:grid-cols-[1fr_1fr_10rem_auto]"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveEdit(account, event.currentTarget);
                  }}
                >
                  <input
                    name="name"
                    defaultValue={account.name}
                    required
                    className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                  />
                  <input
                    name="institution"
                    defaultValue={account.institution}
                    className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                  />
                  <select
                    name="type"
                    defaultValue={account.type}
                    className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                  >
                    {netWorthAccountTypes.map((value) => (
                      <option key={value} value={value}>
                        {NET_WORTH_ACCOUNT_TYPE_LABELS[value]}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={pending === `edit-${account.id}`}
                      className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-zinc-900">
                      {account.name}
                      {account.archived ? (
                        <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-normal text-zinc-600">
                          Archived
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {NET_WORTH_ACCOUNT_TYPE_LABELS[account.type]}
                      {account.institution
                        ? ` · ${account.institution}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={index === 0 || pending !== null}
                      onClick={() => {
                        const body = new FormData();
                        body.set("intent", "move");
                        body.set("direction", "up");
                        void post(
                          `/api/net-worth/accounts/${account.id}`,
                          body,
                          `move-${account.id}`,
                        );
                      }}
                      className="rounded-md border border-zinc-300 px-2 py-1 text-xs disabled:opacity-40"
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      disabled={index === accounts.length - 1 || pending !== null}
                      onClick={() => {
                        const body = new FormData();
                        body.set("intent", "move");
                        body.set("direction", "down");
                        void post(
                          `/api/net-worth/accounts/${account.id}`,
                          body,
                          `move-${account.id}`,
                        );
                      }}
                      className="rounded-md border border-zinc-300 px-2 py-1 text-xs disabled:opacity-40"
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(account.id)}
                      className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={pending !== null}
                      onClick={() => {
                        const body = new FormData();
                        body.set(
                          "intent",
                          account.archived ? "restore" : "archive",
                        );
                        void post(
                          `/api/net-worth/accounts/${account.id}`,
                          body,
                          `archive-${account.id}`,
                        );
                      }}
                      className="rounded-md border border-zinc-300 px-2 py-1 text-xs"
                    >
                      {account.archived ? "Restore" : "Archive"}
                    </button>
                    <button
                      type="button"
                      disabled={pending !== null}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Delete ${account.name}? This only works if it has never appeared on a snapshot.`,
                          )
                        ) {
                          return;
                        }
                        const body = new FormData();
                        body.set("intent", "delete");
                        void post(
                          `/api/net-worth/accounts/${account.id}`,
                          body,
                          `delete-${account.id}`,
                        );
                      }}
                      className="rounded-md border border-red-200 px-2 py-1 text-xs text-red-800"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
