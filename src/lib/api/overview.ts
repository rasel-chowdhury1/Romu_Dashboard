import type { AdminOverview } from "@/types/api";
import { apiRequest } from "./client";

// Overview stats (/admin/overview, M1). Users block with trial/subscribed
// (M3); earnings come with M5.
export const overviewApi = {
  async get(signal?: AbortSignal): Promise<AdminOverview> {
    return (await apiRequest<AdminOverview>("/admin/overview", { signal })).data;
  },
};
