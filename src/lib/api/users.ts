import type {
  AdminUserCounts,
  AdminUserDeleteResult,
  AdminUserDetail,
  AdminUserList,
  AdminUserRow,
  AdminUsersQuery,
  AdminUserStatus,
  AdminUserStatusResult,
} from "@/types/api";
import { apiDownload, apiRequest } from "./client";

// The list's filters and sort; shared by list and exportCsv so "Export"
// downloads exactly what the table shows.
const filterParams = (query: Omit<AdminUsersQuery, "page" | "limit">) => {
  const params = new URLSearchParams();
  const search = query.searchTerm?.trim();
  if (search) params.set("searchTerm", search);
  if (query.status) params.set("status", query.status);
  if (query.subscriptionStatus?.length) params.set("subscriptionStatus", query.subscriptionStatus.join(","));
  if (query.plan) params.set("plan", query.plan);
  if (query.joined) params.set("joined", query.joined);
  if (query.sort) params.set("sort", query.sort);
  return params;
};

// People → Users (/admin/users). App users only; admins are a separate model.
export const usersApi = {
  // U1 + M3 filters. The query is strict on the server: an unknown parameter
  // or value, a repeated subscription status, a search over 100 characters or
  // a limit outside 1–100 is a 400, so callers pass sanitized values.
  async list(query: AdminUsersQuery, signal?: AbortSignal): Promise<AdminUserList> {
    const params = filterParams(query);
    if (query.page && query.page > 1) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));

    const qs = params.toString();
    const { data, meta } = await apiRequest<AdminUserRow[]>(`/admin/users${qs ? `?${qs}` : ""}`, { signal });
    return {
      users: data,
      meta: meta ?? { page: query.page ?? 1, limit: data.length, total: data.length, totalPage: 1 },
    };
  },

  // M6a. Every user matching the list's filters, in its order, as a CSV file
  // (no paging). Owner only (403 for editors), 10 per 15 min, audited.
  async exportCsv(query: Omit<AdminUsersQuery, "page" | "limit">, signal?: AbortSignal): Promise<Blob> {
    const qs = filterParams(query).toString();
    return apiDownload(`/admin/users/export.csv${qs ? `?${qs}` : ""}`, signal);
  },

  // M3. Users per subscription status over all users (filters don't apply).
  async counts(signal?: AbortSignal): Promise<AdminUserCounts> {
    return (await apiRequest<AdminUserCounts>("/admin/users/counts", { signal })).data;
  },

  // The row + detail fields (first charge, favourites, device, sandbox flag)
  // + the live production subscription (for the delete warning, D5).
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
