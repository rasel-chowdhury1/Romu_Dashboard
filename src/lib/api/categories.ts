import type { Category, CategoryInput } from "@/types/api";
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
};
