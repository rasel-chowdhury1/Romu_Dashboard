import type { AdminEarningsSummary } from "@/types/api";
import { apiRequest } from "./client";

// Revenue → Earnings (/admin/earnings, M5). Owner only: editors get 403.
export const earningsApi = {
  // `month` = "YYYY-MM" (UTC); omitted = the current month.
  async summary(month: string | undefined, signal?: AbortSignal): Promise<AdminEarningsSummary> {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return (await apiRequest<AdminEarningsSummary>(`/admin/earnings/summary${qs}`, { signal })).data;
  },
};
