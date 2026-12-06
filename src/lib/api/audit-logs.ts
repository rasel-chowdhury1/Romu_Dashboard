import type { AuditLogItem, AuditLogList, AuditLogQuery } from "@/types/api";
import { apiRequest } from "./client";

// Audit log (/admin/audit-logs, M2). The query is strict on the server: an
// unknown parameter, more than 20 ids, `latest` without ids or a limit
// outside 1–50 is a 400, so callers pass sanitized values.
export const auditLogsApi = {
  async list(query: AuditLogQuery, signal?: AbortSignal): Promise<AuditLogList> {
    const params = new URLSearchParams();
    if (query.entityType) params.set("entityType", query.entityType);
    if (query.entityIds?.length) params.set("entityId", query.entityIds.join(","));
    if (query.latest && query.entityIds?.length) params.set("latest", "true");
    if (query.page && query.page > 1) params.set("page", String(query.page));
    if (query.limit) params.set("limit", String(query.limit));

    const qs = params.toString();
    const { data, meta } = await apiRequest<AuditLogItem[]>(`/admin/audit-logs${qs ? `?${qs}` : ""}`, { signal });
    return {
      items: data,
      meta: meta ?? { page: query.page ?? 1, limit: data.length, total: data.length, totalPage: 1 },
    };
  },
};
