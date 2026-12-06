import type { AdminOverview } from "@/types/api";
import { apiRequest } from "./client";

// Overview stats (/admin/overview, M1). Users block now; trial/subscribed
// comes with M3 and earnings with M5.
export const overviewApi = {
  async get(signal?: AbortSignal): Promise<AdminOverview> {
    return (await apiRequest<AdminOverview>("/admin/overview", { signal })).data;
  },
};
