import type { LegalDoc, LegalLanguage, LegalType } from "@/types/api";
import { apiRequest } from "./client";

// Settings → Terms & Privacy (B9, /admin/legal/:type).
export const legalApi = {
  // Exactly this language (content null if not written yet). Any admin.
  async get(type: LegalType, language: LegalLanguage, signal?: AbortSignal): Promise<LegalDoc> {
    return (await apiRequest<LegalDoc>(`/admin/legal/${type}?lang=${language}`, { signal })).data;
  },

  // Owner only (403 for editors). Live immediately in the app and on the
  // public page; the same text again is a no-op on the server.
  async publish(type: LegalType, language: LegalLanguage, content: string): Promise<LegalDoc> {
    return (await apiRequest<LegalDoc>(`/admin/legal/${type}`, { method: "PUT", body: { content, language } })).data;
  },
};
