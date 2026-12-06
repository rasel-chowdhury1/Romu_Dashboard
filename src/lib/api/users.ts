import type {
  AdminUserDeleteResult,
  AdminUserDetail,
  AdminUserList,
  AdminUserRow,
  AdminUsersQuery,
  AdminUserStatus,
  AdminUserStatusResult,
} from "@/types/api";
import { apiRequest } from "./client";

// People → Users (/admin/users). App users only; admins are a separate model.
export const usersApi = {
  // U1. The query is strict on the server: an unknown parameter, a status
  // other than active/blocked, an unknown sort, a search over 100 characters
  // or a limit outside 1–100 is a 400, so callers pass sanitized values.
  async list(query: AdminUsersQuery, signal?: AbortSignal): Promise<AdminUserList> {
    const params = new URLSearchParams();
    const search = query.searchTerm?.trim();
    if (search) params.set("searchTerm", search);
    if (query.status) params.set("status", query.status);
    if (query.sort) params.set("sort", query.sort);
    if (query.page && query.page > 1) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));

    const qs = params.toString();
    const { data, meta } = await apiRequest<AdminUserRow[]>(`/admin/users${qs ? `?${qs}` : ""}`, { signal });
    return {
      users: data,
      meta: meta ?? { page: query.page ?? 1, limit: data.length, total: data.length, totalPage: 1 },
    };
  },

  // The row + the live production subscription (for the delete warning, D5).
  async get(id: string, signal?: AbortSignal): Promise<AdminUserDetail> {
    return (await apiRequest<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`, { signal })).data;
  },

  // M7. Hard delete: account, sessions, favourites, practice history (can't
  // be undone; payment records stay without the user). The store
  // subscription is NOT cancelled; the result says if one was live. Audited.
  async remove(id: string): Promise<AdminUserDeleteResult> {
    return (
      await apiRequest<AdminUserDeleteResult>(`/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" })
    ).data;
  },

  // U2. Blocking revokes every session of the user at once (their app is
  // signed out on its next request) and stops sign-in; unblocking doesn't
  // restore sessions. Store subscriptions are not touched. Audited.
  async setStatus(id: string, status: AdminUserStatus): Promise<AdminUserStatusResult> {
    return (
      await apiRequest<AdminUserStatusResult>(`/admin/users/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: { status },
      })
    ).data;
  },
};
