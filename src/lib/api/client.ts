import type { AdminSession, ApiEnvelope, ApiResult } from "@/types/api";
import { ApiError } from "./errors";

// Same-origin: next.config.ts rewrites /api/v1/* to BACKEND_URL. Keeps the
// admin refresh cookie (httpOnly, SameSite=Lax, Path=/api/v1/admin/auth)
// first-party and avoids CORS.
export const API_BASE = "/api/v1";

// ---- Access token: memory only (never localStorage) ----
let accessToken: string | null = null;

export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

// Called when a request needed a session and none could be restored.
let sessionEndedHandler: (() => void) | null = null;
export const setSessionEndedHandler = (handler: (() => void) | null) => {
  sessionEndedHandler = handler;
};

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  method?: Method;
  body?: unknown; // JSON-encoded unless FormData
  token?: string | null;
  signal?: AbortSignal;
}

// One HTTP call: envelope in, ApiResult out, ApiError on failure.
async function rawRequest<T>(path: string, { method = "GET", body, token, signal }: RequestOptions = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: payload,
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    // Non-JSON (e.g. the proxy's own error page)
  }

  if (!res.ok || !json || json.success === false) {
    // A 5xx without the API's JSON envelope comes from the /api/v1 proxy itself:
    // the backend is down or BACKEND_URL is wrong (it's read when `next dev` starts).
    const proxyFailure = !json && res.status >= 500;
    throw new ApiError(
      res.status,
      json?.message ||
        (proxyFailure
          ? "Can't reach the Romù API server. Please try again in a moment."
          : `Something went wrong (HTTP ${res.status}). Please try again.`),
      json?.errorSources ?? [],
    );
  }
  return { data: json.data, meta: json.meta, message: json.message };
}

// ---- Session refresh (single-flight) ----
// The refresh cookie rotates on every use and reusing an old one signs the
// admin out everywhere, so concurrent callers share one request.
let refreshing: Promise<AdminSession | null> | null = null;

export function refreshSession(): Promise<AdminSession | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const { data } = await rawRequest<AdminSession>("/admin/auth/refresh", { method: "POST" });
        accessToken = data.accessToken;
        return data;
      } catch (err) {
        accessToken = null;
        if (err instanceof ApiError && err.status === 401) return null; // not signed in
        throw err;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

// Authenticated call: sends the access token; on 401 refreshes once and
// retries. If the session can't be restored, notifies the AuthProvider.
export async function apiRequest<T>(path: string, options: Omit<RequestOptions, "token"> = {}): Promise<ApiResult<T>> {
  try {
    return await rawRequest<T>(path, { ...options, token: accessToken });
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;

    const session = await refreshSession().catch(() => null);
    if (!session) {
      sessionEndedHandler?.();
      throw err;
    }
    return rawRequest<T>(path, { ...options, token: session.accessToken });
  }
}

// ---- File downloads (CSV exports, M6) ----
// A non-JSON success body comes back as a Blob; failures still carry the API's
// JSON envelope (400/403/429/500) and become an ApiError like any call.
async function rawDownload(path: string, token: string | null, signal?: AbortSignal): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  if (res.ok) {
    try {
      return await res.blob();
    } catch (err) {
      if ((err as Error)?.name === "AbortError") throw err;
      // The server cuts the connection when the export fails mid-stream.
      throw new ApiError(0, "The download was interrupted. Please try again.");
    }
  }

  let json: ApiEnvelope<unknown> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<unknown>;
  } catch {
    // Non-JSON (e.g. the proxy's own error page)
  }
  throw new ApiError(
    res.status,
    json?.message ||
      (!json && res.status >= 500
        ? "Can't reach the Romù API server. Please try again in a moment."
        : `Something went wrong (HTTP ${res.status}). Please try again.`),
    json?.errorSources ?? [],
  );
}

// Authenticated download, with the same single refresh-and-retry on 401.
export async function apiDownload(path: string, signal?: AbortSignal): Promise<Blob> {
  try {
    return await rawDownload(path, accessToken, signal);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;

    const session = await refreshSession().catch(() => null);
    if (!session) {
      sessionEndedHandler?.();
      throw err;
    }
    return rawDownload(path, session.accessToken, signal);
  }
}

// Unauthenticated call (sign-in, password reset).
export const publicRequest = <T>(path: string, options: Omit<RequestOptions, "token"> = {}) =>
  rawRequest<T>(path, options);
