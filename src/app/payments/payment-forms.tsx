"use client";

import { useState, type FormEvent } from "react";
import { CurrencySelect, FormError, formValues } from "@/components/form-bits";
import { buttonCls, Field, inputCls } from "@/components/ui";
import type { PaymentDto } from "@/lib/api-types";
import { formatMoney } from "@/lib/money";
import { useCopyPayment, useDeletePayment, useSavePayment, type PaymentInput } from "@/client/queries";

type CategoryOption = { id: number; name: string };
type FormProps = {
  payment?: PaymentDto;
  categories: CategoryOption[];
  tags: string[];
  defaultDate?: string;
  onDone?: () => void;
};

const NEW_CATEGORY = "__new__";

export function PaymentForm({ payment, categories, tags, defaultDate, onDone }: FormProps) {
  const [category, setCategory] = useState<string>(
    payment ? String(payment.categoryId) : categories.length ? String(categories[0].id) : NEW_CATEGORY,
  );
  const save = useSavePayment();
  const listId = payment ? `tags-${payment.id}` : "tags-new";

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = formValues(form, ["amount", "currency", "dueDate", "categoryId", "newCategory", "tag", "description"] as const);
    const body: PaymentInput = {
      amount: v.amount,
      currency: v.currency,
      dueDate: v.dueDate,
      tag: v.tag,
      description: v.description || null,
      ...(v.categoryId === NEW_CATEGORY ? { category: v.newCategory } : { categoryId: Number(v.categoryId) }),
    };
    save.mutate(
      { id: payment?.id, ...body },
      {
        onSuccess: () => {
          if (payment) return onDone?.();
          // Keep date/currency/category for quick entry of several payments; clear the rest.
          for (const name of ["amount", "tag", "description", "newCategory"]) {
            const el = form.elements.namedItem(name) as HTMLInputElement | null;
            if (el) el.value = "";
          }
        },
      },
    );
  };

  return (
    <form onSubmit={onSubmit} aria-label={payment ? "Edit payment" : "Add payment"} className="flex flex-col gap-2">
      <fieldset disabled={save.isPending} className="m-0 min-w-0 border-0 p-0">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.2fr_1fr_1.3fr_1.6fr_1.3fr_2fr_auto] md:items-end">
          <Field label="Amount">
            <input
              name="amount"
              inputMode="decimal"
              defaultValue={payment?.amount ?? ""}
              placeholder="0.00"
              className={`${inputCls} num`}
            />
          </Field>
          <Field label="Currency">
            <CurrencySelect defaultValue={payment?.currency ?? "USD"} />
          </Field>
          <Field label="Date">
            <input type="date" name="dueDate" defaultValue={payment?.dueDate ?? defaultDate} className={inputCls} />
          </Field>
          <Field label="Category">
            <select name="categoryId" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={NEW_CATEGORY}>+ New category…</option>
            </select>
            {category === NEW_CATEGORY && (
              <input
                name="newCategory"
                placeholder="New category name"
                aria-label="New category"
                className={`${inputCls} mt-1`}
              />
            )}
          </Field>
          <Field label="Tag">
            <input name="tag" list={listId} defaultValue={payment?.tag} placeholder="#rent" className={inputCls} />
            <datalist id={listId}>
              {tags.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <Field label="Description (optional)">
            <input name="description" defaultValue={payment?.description ?? ""} className={inputCls} />
          </Field>
          <div className="col-span-2 flex gap-2 md:col-span-1">
            <button type="submit" className={buttonCls("primary")}>
              {payment ? "Save" : "Add"}
            </button>
            {payment && (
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

export function PaymentRowView({ payment, ...formProps }: { payment: PaymentDto } & Omit<
  FormProps,
  "payment" | "onDone" | "defaultDate"
>) {
  const [mode, setMode] = useState<"view" | "edit" | "copy">("view");
  const save = useSavePayment();
  const del = useDeletePayment();

  if (mode === "edit") {
    return (
      <div className="py-3">
        <PaymentForm payment={payment} {...formProps} onDone={() => setMode("view")} />
      </div>
    );
  }

  return (
    <div data-testid="payment-row" className="flex flex-col gap-2 py-3">
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${payment.paid ? "opacity-60" : ""}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={payment.paid}
          aria-label="Paid"
          title={payment.paid ? "Mark as unpaid" : "Mark as paid"}
          disabled={save.isPending}
          onClick={() => save.mutate({ id: payment.id, paid: !payment.paid })}
          className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${
            payment.paid ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-400 bg-white dark:bg-zinc-900"
          }`}
        >
          {payment.paid ? "✓" : ""}
        </button>
        <div className="num w-24 text-sm text-zinc-500">{payment.dueDate}</div>
        <div className="min-w-40 flex-1">
          <div className={`font-medium ${payment.paid ? "line-through" : ""}`}>
            {payment.category} <span className="text-xs font-normal text-zinc-500">#{payment.tag}</span>
            {payment.overdue && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                overdue
              </span>
            )}
          </div>
          {payment.description && <div className="text-xs text-zinc-500">{payment.description}</div>}
        </div>
        <div className="num text-right">
          <div className="font-medium">{formatMoney(payment.amountMinor, payment.currency)}</div>
          {payment.currency !== "USD" && (
            <div className="text-xs text-zinc-500">
              {payment.usdMinor === null ? "no rate" : `≈ ${formatMoney(payment.usdMinor)}`}
            </div>
          )}
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => setMode("edit")} className={buttonCls("ghost", "sm")}>
            Edit
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "copy" ? "view" : "copy")}
            className={buttonCls("ghost", "sm")}
          >
            Copy forward
          </button>
          <button
            type="button"
            disabled={del.isPending}
            onClick={() => del.mutate(payment.id)}
            className={buttonCls("danger", "sm")}
          >
            Delete
          </button>
        </div>
      </div>
      {mode === "copy" && <CopyForwardForm paymentId={payment.id} onDone={() => setMode("view")} />}
    </div>
  );
}

function CopyForwardForm({ paymentId, onDone }: { paymentId: number; onDone: () => void }) {
  const copy = useCopyPayment();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const months = Number(new FormData(e.currentTarget).get("months"));
    copy.mutate({ id: paymentId, months }, { onSuccess: onDone });
  };
  return (
    <form onSubmit={onSubmit} aria-label="Copy forward" className="ml-9 flex flex-wrap items-center gap-2 text-sm">
      <span>Copy to the next</span>
      <input
        type="number"
        name="months"
        min={1}
        max={36}
        defaultValue={11}
        aria-label="Months"
        className={`${inputCls} num w-20`}
      />
      <span>months (same day, unpaid)</span>
      <button type="submit" disabled={copy.isPending} className={buttonCls("secondary", "sm")}>
        Copy
      </button>
      <button type="button" onClick={onDone} className={buttonCls("ghost", "sm")}>
        Cancel
      </button>
      <FormError error={copy.error} />
    </form>
  );
}
