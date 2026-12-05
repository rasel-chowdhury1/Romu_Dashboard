// Shapes returned by the Romù backend (docs/API.md in Romu_Backend).

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPage: number;
}

export interface ApiErrorSource {
  path: string | number;
  message: string;
}

// Every response: { success, message, meta?, data } or
// { success: false, message, errorSources }.
export interface ApiEnvelope<T> {
  success: boolean;
  statusCode?: number;
  message: string;
  meta?: PageMeta;
  data: T;
  errorSources?: ApiErrorSource[];
}

export interface ApiResult<T> {
  data: T;
  meta?: PageMeta;
  message: string;
}

// ---- Admin (Content Studio account) ----

export type AdminRole = "owner" | "editor";

export interface Admin {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  lastLoginAt: string | null;
  lastLoginCity: string | null;
}

export interface AdminSession {
  accessToken: string;
  admin: Admin;
}

export interface UpdateProfileInput {
  name?: string;
  email?: string;
  currentPassword?: string;
}
