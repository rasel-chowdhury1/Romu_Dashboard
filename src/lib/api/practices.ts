import type {
  BulkAction,
  BulkResult,
  MeditationCreateInput,
  MeditationUpdateInput,
  PracticeCounts,
  PracticeList,
  PracticeListQuery,
  PracticeWriteResult,
  StudioPracticeDetail,
  StudioPracticeRow,
} from "@/types/api";
import { apiRequest } from "./client";

const practicePath = (id: string) => `/admin/practices/${encodeURIComponent(id)}`;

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

  // P2: 404 for an unknown or soft-deleted id (a malformed one is a 400).
  async get(id: string, signal?: AbortSignal): Promise<StudioPracticeDetail> {
    return (await apiRequest<StudioPracticeDetail>(practicePath(id), { signal })).data;
  },

  // P3 (201). New meditations are created as drafts: publishing needs audio
  // and a cover, which can only be uploaded once the practice exists.
  async create(input: MeditationCreateInput): Promise<PracticeWriteResult> {
    return (await apiRequest<PracticeWriteResult>("/admin/practices", { method: "POST", body: input })).data;
  },

  // P4: send only changed fields (an empty body is a 400). Publishing a
  // meditation without audio or a cover is a 400 with the reason.
  async update(id: string, input: MeditationUpdateInput): Promise<PracticeWriteResult> {
    return (await apiRequest<PracticeWriteResult>(practicePath(id), { method: "PATCH", body: input })).data;
  },

  // P5: soft delete (no restore in the Studio); clears Featured/Recommended.
  async remove(id: string): Promise<void> {
    await apiRequest<null>(practicePath(id), { method: "DELETE" });
  },

  // P6: 1–100 ids in one transaction (a server error changes nothing). Rows
  // that can't take the action come back in `skipped` with a reason. Delete is
  // a soft delete with no restore in the Studio.
  async bulk(action: BulkAction, ids: string[]): Promise<BulkResult> {
    return (await apiRequest<BulkResult>("/admin/practices/bulk", { method: "POST", body: { action, ids } })).data;
  },
};
