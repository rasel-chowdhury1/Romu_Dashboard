import type {
  BreathingCreateInput,
  BreathingUpdateInput,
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
import { uploadWithProgress, type UploadOptions } from "./upload";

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

  // P3 (201). The Studio creates every practice as a draft: media (audio and
  // cover, or a breathing icon) can only be uploaded once it exists.
  async create(input: MeditationCreateInput | BreathingCreateInput): Promise<PracticeWriteResult> {
    return (await apiRequest<PracticeWriteResult>("/admin/practices", { method: "POST", body: input })).data;
  },

  // P4: send only changed fields (an empty body is a 400). Publishing a
  // meditation without audio or a cover is a 400 with the reason; breathing
  // has no publish blocker.
  async update(id: string, input: MeditationUpdateInput | BreathingUpdateInput): Promise<PracticeWriteResult> {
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

  // P7: M4A/MP3/AAC up to 200 MB (413 above). The server reads the duration,
  // codec and bitrate from the file, replaces the old audio (and deletes its
  // file) and returns the full detail. Through XHR for upload progress.
  uploadAudio(id: string, file: File, opts: UploadOptions = {}): Promise<StudioPracticeDetail> {
    const form = new FormData();
    form.append("audio", file);
    return uploadWithProgress<StudioPracticeDetail>(`${practicePath(id)}/audio`, form, {
      tooLargeMessage: "The audio must be 200 MB or smaller",
      ...opts,
    });
  },

  // P8: JPG/PNG at least 1200×1500, up to 15 MB. Stored centre-cropped to 4:5
  // (1200×1500 JPEG); the old cover file is deleted. Returns the full detail.
  async uploadCover(id: string, file: File): Promise<StudioPracticeDetail> {
    const form = new FormData();
    form.append("cover", file);
    return (await apiRequest<StudioPracticeDetail>(`${practicePath(id)}/cover`, { method: "PUT", body: form })).data;
  },

  // P9 (breathing only): SVG (sanitized, square) or PNG (square, ≥ 96 px,
  // scaled to ≤ 512), up to 1 MB (413 above). The old icon file is deleted.
  // There's no endpoint to remove an icon. Returns the full detail.
  async uploadIcon(id: string, file: File): Promise<StudioPracticeDetail> {
    const form = new FormData();
    form.append("icon", file);
    return (await apiRequest<StudioPracticeDetail>(`${practicePath(id)}/icon`, { method: "PUT", body: form })).data;
  },
};
