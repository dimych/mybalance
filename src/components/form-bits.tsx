"use client";

import { CURRENCIES, CURRENCY_LABELS, isCurrency } from "@/lib/currencies";

/** Shows the message of a failed mutation (ApiError messages are written for people). */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400">
      {message}
    </p>
  );
}

export function CurrencySelect({ defaultValue = "USD", name = "currency" }: { defaultValue?: string; name?: string }) {
  const list: string[] = [...CURRENCIES];
  if (!list.includes(defaultValue)) list.unshift(defaultValue);
  return (
    <select
      name={name}
      aria-label="Currency"
      defaultValue={defaultValue}
      className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      {list.map((c) => (
        <option key={c} value={c}>
          {isCurrency(c) ? CURRENCY_LABELS[c] : c}
        </option>
      ))}
    </select>
  );
}

/** Reads trimmed text fields from a form. */
export function formValues<K extends string>(form: HTMLFormElement, keys: readonly K[]): Record<K, string> {
  const fd = new FormData(form);
  return Object.fromEntries(keys.map((k) => [k, String(fd.get(k) ?? "").trim()])) as Record<K, string>;
}

export function Loading() {
  return <p className="text-sm text-zinc-500">Loading…</p>;
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <p role="alert" className="text-sm text-red-600">
      Could not load data: {error instanceof Error ? error.message : "unknown error"}
    </p>
  );
}
