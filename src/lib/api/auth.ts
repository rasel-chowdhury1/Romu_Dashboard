import type { Admin, AdminSession } from "@/types/api";
import { publicRequest, refreshSession, setAccessToken } from "./client";

// Content Studio sign-in (POST /admin/auth/*). The refresh token is only ever
// the httpOnly cookie; the body carries the 15-minute access token.
export const authApi = {
  async login(email: string, password: string, keepSignedIn: boolean): Promise<Admin> {
    const { data } = await publicRequest<AdminSession>("/admin/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password, keepSignedIn },
    });
    setAccessToken(data.accessToken);
    return data.admin;
  },

  refresh: refreshSession,

  // Revokes the session in the cookie; always clears local state.
  async logout(): Promise<void> {
    try {
      await publicRequest<null>("/admin/auth/logout", { method: "POST" });
    } finally {
      setAccessToken(null);
    }
  },

  // Always the same answer, whether or not the email is an admin's.
  async forgotPassword(email: string): Promise<string> {
    const { message } = await publicRequest<null>("/admin/auth/forgot-password", {
      method: "POST",
      body: { email: email.trim().toLowerCase() },
    });
    return message;
  },

  // Token from the emailed link (/reset-password?token=…). Signs the admin out everywhere.
  async resetPassword(token: string, password: string): Promise<string> {
    const { message } = await publicRequest<null>("/admin/auth/reset-password", {
      method: "POST",
      body: { token, password },
    });
    return message;
  },
};
