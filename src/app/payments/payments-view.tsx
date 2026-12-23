"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LoadError, Loading } from "@/components/form-bits";
import { buttonCls, Card, Field, inputCls } from "@/components/ui";
import type { PaymentDto } from "@/lib/api-types";
import { formatMonth, isValidMonthKey, monthOf, toIsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { queries, useDeleteCategory, type PaymentFilters } from "@/client/queries";
import { PaymentForm, PaymentRowView } from "./payment-forms";

function readFilters(sp: URLSearchParams): PaymentFilters {
  const f: PaymentFilters = {};
  const month = sp.get("month");
  if (month && isValidMonthKey(month)) f.month = month;
  const categoryId = Number(sp.get("category"));
  if (Number.isInteger(categoryId) && categoryId > 0) f.categoryId = categoryId;
  const tag = sp.get("tag")?.trim().replace(/^#+/, "");
  if (tag) f.tag = tag;
  const status = sp.get("status");
  if (status === "paid" || status === "unpaid") f.status = status;
  return f;
}

export function PaymentsView() {
  const searchParams = useSearchParams();
  const filters = readFilters(searchParams);
  const payments = useQuery(queries.payments(filters));
  const categories = useQuery(queries.categories());
  const tags = useQuery(queries.tags());
  const [today] = useState(() => toIsoDate(new Date()));

  const defaultDate = filters.month && filters.month !== monthOf(today) ? `${filters.month}-01` : today;
  const hasFilters = Object.keys(filters).length > 0;
  const categoryOptions = (categories.data ?? []).map(({ id, name }) => ({ id, name }));
  const tagList = tags.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <Card title="Add payment">
        {categories.data ? (
          <PaymentForm key={defaultDate} categories={categoryOptions} tags={tagList} defaultDate={defaultDate} />
        ) : (
          <Loading />
        )}
      </Card>

      <FiltersForm key={searchParams.toString()} filters={filters} categories={categoryOptions} tags={tagList} />

      {payments.error && <LoadError error={payments.error} />}
      {!payments.data && !payments.error && <Loading />}
      {payments.data && payments.data.items.length === 0 && (
        <p className="text-sm text-zinc-500">{hasFilters ? "No payments match the filters." : "No payments yet."}</p>
      )}

      {payments.data &&
        groupByMonth(payments.data.items).map(([m, items]) => {
          let total = 0;
          let unpaid = 0;
          for (const p of items) {
            total += p.usdMinor ?? 0;
            if (!p.paid) unpaid += p.usdMinor ?? 0;
          }
          return (
            <Card
              key={m}
              title={formatMonth(m)}
              actions={
                <span className="num text-sm text-zinc-500">
                  {formatMoney(total)} planned ·{" "}
                  <span className="text-zinc-900 dark:text-zinc-100">{formatMoney(unpaid)} unpaid</span>
                </span>
              }
            >
              <div className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-800">
                {items.map((p) => (
                  <PaymentRowView key={p.id} payment={p} categories={categoryOptions} tags={tagList} />
                ))}
              </div>
            </Card>
          );
        })}

      <CategoriesCard />
    </div>
  );
}

function groupByMonth(items: PaymentDto[]): [string, PaymentDto[]][] {
  const groups = new Map<string, PaymentDto[]>();
  for (const p of items) {
    const key = monthOf(p.dueDate);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.entries()];
}

function FiltersForm({ filters, categories, tags }: {
  filters: PaymentFilters;
  categories: { id: number; name: string }[];
  tags: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const sp = new URLSearchParams();
    for (const [k, v] of new FormData(e.currentTarget)) if (String(v).trim()) sp.set(k, String(v).trim());
    const q = sp.toString();
    router.push(q ? `${pathname}?${q}` : pathname);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3" aria-label="Filters">
      <Field label="Month">
        <input type="month" name="month" defaultValue={filters.month} className={inputCls} />
      </Field>
      <Field label="Category">
        <select name="category" defaultValue={filters.categoryId ?? ""} className={inputCls}>
          <option value="">All</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Tag">
        <input name="tag" list="tag-filter-list" defaultValue={filters.tag} className={inputCls} />
        <datalist id="tag-filter-list">
          {tags.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Field>
      <Field label="Status">
        <select name="status" defaultValue={filters.status ?? ""} className={inputCls}>
          <option value="">All</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
        </select>
      </Field>
      <button type="submit" className={buttonCls("secondary")}>
        Apply
      </button>
      {Object.keys(filters).length > 0 && (
        <Link href="/payments" className={buttonCls("ghost")}>
          Reset
        </Link>
      )}
    </form>
  );
}

function CategoriesCard() {
  const categories = useQuery(queries.categories());
  const del = useDeleteCategory();
  const rows = categories.data ?? [];
  return (
    <Card title="Categories">
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">Categories are created from the payment form.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rows.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-2 rounded-full border border-zinc-200 py-1 pl-3 pr-1 text-sm dark:border-zinc-700"
            >
              {c.name}
              <span className="text-xs text-zinc-500">{c.paymentCount}</span>
              {c.paymentCount === 0 ? (
                <button
                  type="button"
                  aria-label={`Delete category ${c.name}`}
                  disabled={del.isPending}
                  onClick={() => del.mutate(c.id)}
                  className={buttonCls("danger", "sm")}
                >
                  ✕
                </button>
              ) : (
                <span className="w-2" />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
