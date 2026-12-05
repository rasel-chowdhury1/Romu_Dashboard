import { toast } from "sonner";
import type { ApiErrorSource } from "@/types/api";

// A failed API call. `status` is the HTTP status (0 = the server couldn't be reached).
export class ApiError extends Error {
  readonly status: number;
  readonly errorSources: ApiErrorSource[];

  constructor(status: number, message: string, errorSources: ApiErrorSource[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errorSources = errorSources;
  }
}

const GENERIC = "Something went wrong. Please try again.";

// The most useful text for the user: a field message for validation errors,
// otherwise the server's message.
export const errorMessage = (err: unknown, fallback = GENERIC): string => {
  if (err instanceof ApiError) {
    if (err.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
    if (err.message === "Validation Error" && err.errorSources[0]?.message) {
      return err.errorSources[0].message;
    }
    return err.message || fallback;
  }
  return fallback;
};

export const toastApiError = (err: unknown, fallback?: string) => {
  toast.error(errorMessage(err, fallback));
};
