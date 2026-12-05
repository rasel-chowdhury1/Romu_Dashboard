import type { PracticeCounts, PracticeList, PracticeListQuery, StudioPracticeRow } from "@/types/api";
import { apiRequest } from "./client";

// Content → Meditation & Breathing (/admin/practices). Soft-deleted practices
// are never listed or counted.
export const practicesApi = {
  // P1. The server rejects an unknown status, a malformed categoryId or a page
  // outside 1–10000 with 400, so callers pass sanitized values.
  async list(query: PracticeListQuery, signal?: AbortSignal): Promise<PracticeList> {
    const params = new URLSearchParams({ type: query.type });
    const search = query.search?.trim();
    if (search) params.set("search", search);
    if (query.type === "meditation" && query.categoryId) params.set("categoryId", query.categoryId);
    if (query.status && query.status !== "all") params.set("status", query.status);
    if (query.page && query.page > 1) params.set("page", String(query.page));

    const { data, meta } = await apiRequest<{ counts: PracticeCounts; practices: StudioPracticeRow[] }>(
      `/admin/practices?${params.toString()}`,
      { signal },
    );
    return {
      ...data,
      meta: meta ?? { page: query.page ?? 1, limit: data.practices.length, total: data.practices.length, totalPage: 1 },
    };
  },
};
