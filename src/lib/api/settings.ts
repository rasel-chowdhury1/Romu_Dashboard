import type { Admin, SubscriptionPlans, UpdateProfileInput } from "@/types/api";
import { apiRequest, setAccessToken } from "./client";

// Settings → profile, password and plans (/admin/settings/*).
export const settingsApi = {
  async getProfile(): Promise<Admin> {
    return (await apiRequest<Admin>("/admin/settings/profile")).data;
  },

  // Changing the email needs currentPassword (400 otherwise; 409 if taken).
  async updateProfile(input: UpdateProfileInput): Promise<Admin> {
    return (await apiRequest<Admin>("/admin/settings/profile", { method: "PATCH", body: input })).data;
  },

  // Signs out the admin's other sessions; this browser gets a fresh access
  // token (and refresh cookie).
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const { data } = await apiRequest<{ accessToken: string }>("/admin/settings/password", {
      method: "PATCH",
      body: { currentPassword, newPassword },
    });
    setAccessToken(data.accessToken);
  },

  // Read-only (B3): static server config, no write endpoint.
  async getPlans(signal?: AbortSignal): Promise<SubscriptionPlans> {
    return (await apiRequest<SubscriptionPlans>("/admin/settings/plans", { signal })).data;
  },
};
