import type { Category, CategoryInput, MoveAndDeleteResult } from "@/types/api";
import { apiRequest } from "./client";

// Content → Categories (/admin/categories). The list is small and not
// paginated, in Library order.
export const categoriesApi = {
  async list(signal?: AbortSignal): Promise<Category[]> {
    return (await apiRequest<Category[]>("/admin/categories", { signal })).data;
  },

  // 201; the server generates a unique slug from the name.
  async create(input: Required<Pick<CategoryInput, "name">> & CategoryInput): Promise<Category> {
    return (await apiRequest<Category>("/admin/categories", { method: "POST", body: input })).data;
  },

  // Renaming regenerates the slug: use the returned category.
  async update(id: string, input: CategoryInput): Promise<Category> {
    return (await apiRequest<Category>(`/admin/categories/${encodeURIComponent(id)}`, { method: "PATCH", body: input })).data;
  },

  // C5: multipart field `icon`. The server checks and re-encodes it (400 for a
  // bad image, 413 over 1 MB) and deletes the previous file.
  async replaceIcon(id: string, file: File): Promise<Category> {
    const form = new FormData();
    form.append("icon", file);
    return (await apiRequest<Category>(`/admin/categories/${encodeURIComponent(id)}/icon`, { method: "PUT", body: form })).data;
  },

  // C6: back to the default glyph.
  async removeIcon(id: string): Promise<Category> {
    return (await apiRequest<Category>(`/admin/categories/${encodeURIComponent(id)}/icon`, { method: "DELETE" })).data;
  },

  // C7: hard delete, only when no practice (even a soft-deleted one) uses the
  // category; 409 otherwise.
  async remove(id: string): Promise<void> {
    await apiRequest<null>(`/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  // C8: moves every practice to the target, then deletes the category (one
  // transaction). 400 for the same or an unknown target.
  async moveAndDelete(id: string, targetCategoryId: string): Promise<MoveAndDeleteResult> {
    return (
      await apiRequest<MoveAndDeleteResult>(`/admin/categories/${encodeURIComponent(id)}/move-and-delete`, {
        method: "POST",
        body: { targetCategoryId },
      })
    ).data;
  },
};
