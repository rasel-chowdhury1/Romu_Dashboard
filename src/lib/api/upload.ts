import type { ApiEnvelope } from "@/types/api";
import { API_BASE, getAccessToken, refreshSession } from "./client";
import { ApiError } from "./errors";

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number; // 0–100
}

export interface UploadOptions {
  onProgress?: (progress: UploadProgress) => void;
  // Every byte has been sent; the server is now checking and storing the file.
  // An abort from here on no longer stops the server.
  onUploaded?: () => void;
  signal?: AbortSignal;
  // Shown for a 413 without the API's JSON body (e.g. a reverse proxy's limit).
  tooLargeMessage?: string;
}

const abortError = () => new DOMException("The upload was cancelled", "AbortError");

// One XHR PUT with a multipart body. `fetch` can't report upload progress,
// so large files (meditation audio) go through here. Goes through the same
// /api/v1 proxy as every other call (next.config.ts sets its timeout).
function send<T>(path: string, form: FormData, token: string | null, opts: UploadOptions): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (opts.signal?.aborted) return reject(abortError());

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `${API_BASE}${path}`);
    xhr.setRequestHeader("Accept", "application/json");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.withCredentials = false; // same origin: no refresh cookie needed here

    const onAbort = () => xhr.abort();
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    const done = () => opts.signal?.removeEventListener("abort", onAbort);

    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      opts.onProgress?.({ loaded: e.loaded, total: e.total, percent: Math.min(100, Math.round((e.loaded / e.total) * 100)) });
    };
    xhr.upload.onload = () => opts.onUploaded?.();

    xhr.onabort = () => {
      done();
      reject(abortError());
    };
    xhr.onerror = () => {
      done();
      reject(new ApiError(0, "Can't reach the server. Check your connection and try again."));
    };
    xhr.onload = () => {
      done();
      let json: ApiEnvelope<T> | null = null;
      try {
        json = JSON.parse(xhr.responseText) as ApiEnvelope<T>;
      } catch {
        // Non-JSON (the proxy's own error page)
      }
      if (xhr.status >= 200 && xhr.status < 300 && json && json.success !== false) {
        resolve(json.data);
        return;
      }
      const message =
        json?.message ||
        (xhr.status === 413 && opts.tooLargeMessage) ||
        // Node's requestTimeout (300 s) on the Next and backend servers.
        (xhr.status === 408 &&
          "The upload took longer than 5 minutes and was stopped. Try again on a faster connection, or use a smaller file.") ||
        (!json && xhr.status >= 500
          ? "Can't reach the Romù API server. Please try again in a moment."
          : `Something went wrong (HTTP ${xhr.status}). Please try again.`);
      reject(new ApiError(xhr.status, message, json?.errorSources ?? []));
    };

    xhr.send(form);
  });
}

// Authenticated upload with progress. On 401 it refreshes the session once and
// sends the file again (callers should make a cheap authenticated call first,
// so an expired token is refreshed before a large body is sent).
export async function uploadWithProgress<T>(path: string, form: FormData, opts: UploadOptions = {}): Promise<T> {
  try {
    return await send<T>(path, form, getAccessToken(), opts);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err;
    const session = await refreshSession().catch(() => null);
    if (!session) throw err;
    opts.onProgress?.({ loaded: 0, total: 0, percent: 0 });
    return send<T>(path, form, session.accessToken, opts);
  }
}
