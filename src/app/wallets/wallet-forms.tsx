"use client";

import { useState, type FormEvent } from "react";
import type { IncomeSourceDto, WalletDto } from "@/lib/api-types";
import { CurrencySelect, FormError, formValues } from "@/components/form-bits";
import { buttonCls, Field, inputCls } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { useDeleteIncome, useDeleteWallet, useSaveIncome, useSaveWallet } from "@/client/queries";

// ---------- wallets ----------

export function WalletForm({ wallet, onDone }: { wallet?: WalletDto; onDone?: () => void }) {
  const save = useSaveWallet();

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = formValues(form, ["name", "currency", "amount", "note"] as const);
    save.mutate(
      { id: wallet?.id, ...v, note: v.note || null },
      { onSuccess: () => (wallet ? onDone?.() : form.reset()) },
    );
  };

  return (
    <form onSubmit={onSubmit} aria-label={wallet ? "Edit wallet" : "Add wallet"} className="flex flex-col gap-2">
      <fieldset disabled={save.isPending} className="m-0 min-w-0 border-0 p-0">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1.5fr_2fr_auto] md:items-end">
          <Field label="Name">
            <input name="name" defaultValue={wallet?.name} placeholder="Cash, Revolut, …" className={inputCls} />
          </Field>
          <Field label="Currency">
            <CurrencySelect defaultValue={wallet?.currency ?? "USD"} />
          </Field>
          <Field label="Amount">
            <input
              name="amount"
              inputMode="decimal"
              defaultValue={wallet?.amount ?? ""}
              placeholder="0.00"
              className={`${inputCls} num`}
            />
          </Field>
          <Field label="Note (optional)">
            <input name="note" defaultValue={wallet?.note ?? ""} className={inputCls} />
          </Field>
          <div className="col-span-2 flex gap-2 md:col-span-1">
            <button type="submit" className={buttonCls("primary")}>
              {wallet ? "Save" : "Add wallet"}
            </button>
            {wallet && (
              <button type="button" onClick={onDone} className={buttonCls("ghost")}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </fieldset>
      <FormError error={save.error} />
    </form>
  );
}

export function WalletRow({ wallet }: { wallet: WalletDto }) {
  const [editing, setEditing] = useState(false);
  const del = useDeleteWallet();
  if (editing) {
    return (
      <div className="py-3">
        <WalletForm wallet={wallet} onDone={() => setEditing(false)} />
      </div>
    );
  }
  return (
    <div data-testid="wallet-row" className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
      <div className="min-w-40 flex-1">
        <div className="font-medium">{wallet.name}</div>
        <div className="text-xs text-zinc-500">
          {wallet.note && <span>{wallet.note} · </span>}
          updated {new Date(wallet.updatedAt).toLocaleDateString("en-GB")}
        </div>
      </div>
      <div className="num text-right">
        <div className="font-medium">{formatMoney(wallet.amountMinor, wallet.currency)}</div>
        {wallet.currency !== "USD" && (
          <div className="text-xs text-zinc-500">
            {wallet.usdMinor === null ? "no rate" : `≈ ${formatMoney(wallet.usdMinor)}`}
          </div>
        )}
      </div>
      <div className="flex gap-1">
        <button type="button" onClick={() => setEditing(true)} className={buttonCls("ghost", "sm")}>
          Edit
        </button>
        <button
          type="button"
          disabled={del.isPending}
          onClick={() => del.mutate(wallet.id)}
          className={buttonCls("danger", "sm")}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

// ---------- income ----------

export function IncomeForm({ source, onDone }: { source?: IncomeSourceDto; onDone?: () => void }) {
  const save = useSaveIncome();

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = formValues(form, ["name", "currency", "amount", "tag", "description"] as const);
    save.mutate(
      { id: source?.id, ...v, description: v.description || null },
      { onSuccess: () => (source ? onDone?.() : form.reset()) },
    );
  };

  return (
    <form onSubmit={onSubmit} aria-label={source ? "Edit income" : "Add income"} className="flex flex-col gap-2">
      <fieldset disabled={save.isPending} className="m-0 min-w-0 border-0 p-0">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1.3fr_1fr_1.3fr_2fr_auto] md:items-end">
          <Field label="Name">
            <input name="name" defaultValue={source?.name} placeholder="Salary, YouTube, …" className={inputCls} />
          </Field>
          <Field label="Per month">
            <input
              name="amount"
              inputMode="decimal"
              defaultValue={source?.amount ?? ""}
              placeholder="0.00"
              className={`${inputCls} num`}
            />
          </Field>
          <Field label="Currency">
            <CurrencySelect defaultValue={source?.currency ?? "USD"} />
          </Field>
          <Field label="Tag">
            <input name="tag" defaultValue={source?.tag} placeholder="#work" className={inputCls} />
          </Field>
          <Field label="Description (optional)">
            <input name="description" defaultValue={source?.description ?? ""} className={inputCls} />
          </Field>
          <div className="col-span-2 flex gap-2 md:col-span-1">
            <button type="submit" className={buttonCls("primary")}>
              {source ? "Save" : "Add income"}
            </button>
            {source && (
              <button type="button" onClick={onDone} className={buttonCls("ghost")}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </fieldset>
      <FormError error={save.error} />
    </form>
  );
}

export function IncomeRow({ source }: { source: IncomeSourceDto }) {
  const [editing, setEditing] = useState(false);
  const save = useSaveIncome();
  const del = useDeleteIncome();
  if (editing) {
    return (
      <div className="py-3">
        <IncomeForm source={source} onDone={() => setEditing(false)} />
      </div>
    );
  }
  return (
    <div
      data-testid="income-row"
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-3 ${source.enabled ? "" : "opacity-50"}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={source.enabled}
        aria-label={`Count ${source.name}`}
        disabled={save.isPending}
        onClick={() => save.mutate({ id: source.id, enabled: !source.enabled })}
        className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${
          source.enabled ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-400 bg-white dark:bg-zinc-900"
        }`}
      >
        {source.enabled ? "✓" : ""}
      </button>
      <div className="min-w-40 flex-1">
        <div className="font-medium">
          {source.name} <span className="text-xs font-normal text-zinc-500">#{source.tag}</span>
        </div>
        {source.description && <div className="text-xs text-zinc-500">{source.description}</div>}
      </div>
      <div className="num text-right">
        <div className="font-medium">{formatMoney(source.amountMinor, source.currency)} / mo</div>
        {source.currency !== "USD" && (
          <div className="text-xs text-zinc-500">
            {source.usdMinor === null ? "no rate" : `≈ ${formatMoney(source.usdMinor)}`}
          </div>
        )}
      </div>
      <div className="flex gap-1">
        <button type="button" onClick={() => setEditing(true)} className={buttonCls("ghost", "sm")}>
          Edit
        </button>
        <button
          type="button"
          disabled={del.isPending}
          onClick={() => del.mutate(source.id)}
          className={buttonCls("danger", "sm")}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
