import type { AdminPaymentList, AdminPaymentRow, AdminPaymentsQuery } from "@/types/api";
import { apiDownload, apiRequest } from "./client";

// The list's filters; shared by list and exportCsv so "Export" downloads
// exactly what the table shows (every page).
const filterParams = (query: Omit<AdminPaymentsQuery, "page" | "limit">) => {
  const params = new URLSearchParams();
  const search = query.searchTerm?.trim();
  if (search) params.set("searchTerm", search);
  if (query.store) params.set("store", query.store);
  if (query.type) params.set("type", query.type);
  if (query.month) params.set("month", query.month);
  return params;
};

// Revenue → Earnings payments (/admin/payments, M4 + M6b). Owner only: editors
// get 403. The query is strict on the server (400 on unknown values), so
// callers pass sanitized values.
export const paymentsApi = {
  async list(query: AdminPaymentsQuery, signal?: AbortSignal): Promise<AdminPaymentList> {
    const params = filterParams(query);
    if (query.page && query.page > 1) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));

    const qs = params.toString();
    const { data, meta } = await apiRequest<AdminPaymentRow[]>(`/admin/payments${qs ? `?${qs}` : ""}`, { signal });
    return {
      payments: data,
      meta: meta ?? { page: query.page ?? 1, limit: data.length, total: data.length, totalPage: 1 },
    };
  },

  // M6b: every payment matching the filters as a CSV file. 10 per 15 min, audited.
  async exportCsv(query: Omit<AdminPaymentsQuery, "page" | "limit">, signal?: AbortSignal): Promise<Blob> {
    const qs = filterParams(query).toString();
    return apiDownload(`/admin/payments/export.csv${qs ? `?${qs}` : ""}`, signal);
  },
};
