"use client";

import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  CategoryDto,
  ForecastResponse,
  IncomeSourceDto,
  IncomeSourcesResponse,
  PaymentDto,
  PaymentsResponse,
  RatesDto,
  WalletDto,
  WalletsResponse,
} from "@/lib/api-types";
import type { MeResponse } from "@/app/api/me/route";
import { api, qs } from "./api";

export type PaymentFilters = { month?: string; categoryId?: number; tag?: string; status?: "paid" | "unpaid" };

export const queries = {
  forecast: (year: number | undefined, withIncome: boolean) =>
    queryOptions({
      queryKey: ["forecast", { year, withIncome }],
      queryFn: () => api.get<ForecastResponse>(`/api/forecast${qs({ year, income: withIncome })}`),
    }),
  wallets: () => queryOptions({ queryKey: ["wallets"], queryFn: () => api.get<WalletsResponse>("/api/wallets") }),
  income: () =>
    queryOptions({ queryKey: ["income-sources"], queryFn: () => api.get<IncomeSourcesResponse>("/api/income-sources") }),
  payments: (filters: PaymentFilters) =>
    queryOptions({
      queryKey: ["payments", filters],
      queryFn: () => api.get<PaymentsResponse>(`/api/payments${qs(filters)}`),
    }),
  categories: () => queryOptions({ queryKey: ["categories"], queryFn: () => api.get<CategoryDto[]>("/api/categories") }),
  tags: () => queryOptions({ queryKey: ["tags"], queryFn: () => api.get<string[]>("/api/tags") }),
  rates: () => queryOptions({ queryKey: ["rates"], queryFn: () => api.get<RatesDto>("/api/rates") }),
  me: () => queryOptions({ queryKey: ["me"], queryFn: () => api.get<MeResponse>("/api/me"), staleTime: 5 * 60_000 }),
};

/**
 * Every mutation can change the forecast, balances, categories and tags at once,
 * so on success we refetch all active queries (cheap: a local single-user app).
 */
function useApiMutation<TVars, TResult>(mutationFn: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

// ---------- wallets ----------

export type WalletInput = { name: string; currency: string; amount: string; note: string | null };

export const useSaveWallet = () =>
  useApiMutation(({ id, ...body }: WalletInput & { id?: number }) =>
    id ? api.patch<WalletDto>(`/api/wallets/${id}`, body) : api.post<WalletDto>("/api/wallets", body),
  );
export const useDeleteWallet = () => useApiMutation((id: number) => api.delete(`/api/wallets/${id}`));

// ---------- income ----------

export type IncomeInput = {
  name: string;
  currency: string;
  amount: string;
  tag: string;
  description: string | null;
  enabled?: boolean;
};

export const useSaveIncome = () =>
  useApiMutation(({ id, ...body }: Partial<IncomeInput> & { id?: number }) =>
    id
      ? api.patch<IncomeSourceDto>(`/api/income-sources/${id}`, body)
      : api.post<IncomeSourceDto>("/api/income-sources", body),
  );
export const useDeleteIncome = () => useApiMutation((id: number) => api.delete(`/api/income-sources/${id}`));

// ---------- payments ----------

export type PaymentInput = {
  amount: string;
  currency: string;
  dueDate: string;
  categoryId?: number;
  category?: string;
  tag: string;
  description: string | null;
  paid?: boolean;
};

export const useSavePayment = () =>
  useApiMutation(({ id, ...body }: Partial<PaymentInput> & { id?: number }) =>
    id ? api.patch<PaymentDto>(`/api/payments/${id}`, body) : api.post<PaymentDto>("/api/payments", body),
  );
export const useDeletePayment = () => useApiMutation((id: number) => api.delete(`/api/payments/${id}`));
export const useCopyPayment = () =>
  useApiMutation(({ id, months }: { id: number; months: number }) =>
    api.post<PaymentsResponse>(`/api/payments/${id}/copy`, { months }),
  );

// ---------- categories ----------

export const useDeleteCategory = () => useApiMutation((id: number) => api.delete(`/api/categories/${id}`));
