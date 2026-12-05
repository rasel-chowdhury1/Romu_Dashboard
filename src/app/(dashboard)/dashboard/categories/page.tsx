"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Plus,
  ChevronRight,
  Sprout,
  Headphones,
  Moon,
  Sun,
  UploadCloud,
  X,
  RotateCw,
} from "lucide-react";
import type { Category, CategoryInput } from "@/types/api";
import { categoriesApi } from "@/lib/api/categories";
import { ApiError, errorMessage, toastApiError } from "@/lib/api/errors";
import { useApiQuery } from "@/hooks/use-api-query";
import { checkIconFile, formatFileSize, ICON_ACCEPT } from "@/lib/icon-file";
import { ROMU_COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";

// Server limits (studioCategory.validation).
const NAME_MAX = 20;
const DESCRIPTION_MAX = 60;

const DEFAULT_TILE_BG = "#F3EFEA";
const DEFAULT_GLYPH = "#574A3D";

// Fallback glyphs for categories without an uploaded icon.
const FALLBACK_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "calm-down": Sprout,
  overthinking: Headphones,
  "for-sleep": Moon,
  "for-mornings": Sun,
};

const glyphColor = (slug: string) =>
  (ROMU_COLORS.categories as Record<string, { text: string }>)[slug]?.text ?? DEFAULT_GLYPH;

function CategoryIconTile({ category, size }: { category: Category; size: "md" | "sm" }) {
  const Fallback = FALLBACK_ICONS[category.slug] ?? Sun;
  return (
    <div
      className={cn(
        "rounded-full flex items-center justify-center shrink-0 overflow-hidden",
        size === "md" ? "size-11 shadow-2xs" : "size-9"
      )}
      style={{ backgroundColor: category.color ?? DEFAULT_TILE_BG, color: glyphColor(category.slug) }}
    >
      {category.iconUrl ? (
        // Uploaded SVG/PNG from media storage (any origin), so no next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={category.iconUrl}
          alt=""
          className={size === "md" ? "size-6" : "size-5"}
        />
      ) : (
        <Fallback className={size === "md" ? "size-5" : "size-4.5"} />
      )}
    </div>
  );
}

const sessionsLine = (c: Category) =>
  `${c.sessions.published} published${c.sessions.draft ? ` · ${c.sessions.draft} draft` : ""}`;

const formatIconSize = (icon: NonNullable<Category["icon"]>) => {
  const kb = icon.sizeBytes == null ? null : Math.max(1, Math.round(icon.sizeBytes / 1024));
  return [kb == null ? null : `${kb} KB`, icon.format?.toUpperCase()].filter(Boolean).join(" · ");
};

const inputClass =
  "w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors";

export default function CategoriesPage() {
  const { data, error, isLoading, refetch, setData } = useApiQuery(categoriesApi.list);
  const categories = data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const selectedCategory = categories.find((c) => c.id === selectedId) ?? categories[0];

  const replaceCategory = (updated: Category) =>
    setData((prev) => prev?.map((c) => (c.id === updated.id ? updated : c)));

  // C7 (no target) / C8 (sessions moved to `target`).
  const handleDeleted = (removedId: string, target?: Category) => {
    setData((prev) =>
      prev
        ?.filter((c) => c.id !== removedId)
        .map((c) => (target && c.id === target.id ? target : c))
    );
    setSelectedId(target?.id ?? null);
  };

  const addCategory = (created: Category) => {
    setData((prev) => [...(prev ?? []), created]);
    setSelectedId(created.id);
    setIsAddModalOpen(false);
  };

  const firstLoad = isLoading && !data;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-stone-400">
            Content / Categories
          </span>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">
            Categories
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            {firstLoad ? "Loading…" : `${categories.length} ${categories.length === 1 ? "category" : "categories"}`}
            <span className="mx-1">·</span> shown in the Library grid in the app
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          disabled={firstLoad}
          className="inline-flex items-center gap-1.5 bg-[#22201E] text-white px-4 py-2 rounded-full text-xs font-medium hover:bg-[#33302C] transition-colors shadow-2xs cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="size-3.5" />
          Add new category
        </button>
      </div>

      {/* 2. Main Two-Column Layout */}
      {firstLoad ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-7 space-y-3.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-[#EAE5DD] p-4.5 flex items-center gap-3.5 animate-pulse">
                <div className="size-11 rounded-full bg-stone-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-32 rounded bg-stone-100" />
                  <div className="h-2.5 w-56 rounded bg-stone-100" />
                </div>
              </div>
            ))}
          </div>
          <div className="md:col-span-5 h-96 bg-white rounded-2xl border border-[#EAE5DD] animate-pulse" />
        </div>
      ) : error && !data ? (
        <div className="bg-white rounded-2xl border border-[#EAE5DD] p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-stone-900">Couldn&apos;t load categories</p>
          <p className="text-xs text-stone-500">{errorMessage(error)}</p>
          <button
            type="button"
            onClick={refetch}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
          >
            <RotateCw className="size-3.5" />
            Retry
          </button>
        </div>
      ) : !selectedCategory ? (
        <div className="bg-white rounded-2xl border border-[#EAE5DD] p-8 text-center space-y-1">
          <p className="text-sm font-semibold text-stone-900">No categories yet</p>
          <p className="text-xs text-stone-500">Add the first one with &ldquo;Add new category&rdquo;.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Column: Categories List (7 cols) */}
          <div className="md:col-span-7 space-y-3.5">
            {categories.map((cat) => {
              const isSelected = cat.id === selectedCategory.id;
              return (
                <div
                  key={cat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(cat.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(cat.id);
                    }
                  }}
                  className={cn(
                    "bg-white rounded-2xl border p-4.5 flex items-center justify-between transition-all cursor-pointer shadow-2xs group outline-none focus-visible:ring-2 focus-visible:ring-[#D4704B]",
                    isSelected
                      ? "border-stone-800 ring-1 ring-stone-800"
                      : "border-[#EAE5DD] hover:border-stone-400"
                  )}
                >
                  {/* Left: Icon + Titles */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <CategoryIconTile category={cat} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-stone-900 group-hover:text-[#D4704B] transition-colors leading-tight">
                        {cat.name}
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  {/* Right: Sessions count & chevron */}
                  <div className="flex items-center gap-3 text-right shrink-0">
                    <div>
                      <span className="text-xs font-semibold text-stone-800 block">
                        {cat.sessions.total} {cat.sessions.total === 1 ? "session" : "sessions"}
                      </span>
                      <span className="text-[11px] text-stone-400 block mt-0.5">
                        {sessionsLine(cat)}
                      </span>
                    </div>
                    <ChevronRight
                      className={cn(
                        "size-4 transition-colors",
                        isSelected ? "text-stone-800" : "text-stone-400 group-hover:text-stone-700"
                      )}
                    />
                  </div>
                </div>
              );
            })}

            <p className="text-xs text-stone-400 pt-1">
              Sessions are ordered by newest first inside each category.
            </p>
          </div>

          {/* Right Column: Edit Category Panel (5 cols). Re-keyed per category
              so the form resets on another selection; an icon change keeps
              unsaved name/description edits. */}
          <EditCategoryPanel
            key={selectedCategory.id}
            category={selectedCategory}
            otherCategories={categories.filter((c) => c.id !== selectedCategory.id)}
            onSaved={replaceCategory}
            onDeleted={handleDeleted}
            onStale={refetch}
          />
        </div>
      )}

      {/* 3. Add New Category Modal */}
      {isAddModalOpen && (
        <AddCategoryModal onClose={() => setIsAddModalOpen(false)} onCreated={addCategory} />
      )}
    </div>
  );
}

function EditCategoryPanel({
  category,
  otherCategories,
  onSaved,
  onDeleted,
  onStale,
}: {
  category: Category;
  otherCategories: Category[];
  onSaved: (c: Category) => void;
  onDeleted: (removedId: string, target?: Category) => void;
  onStale: () => void;
}) {
  const [editName, setEditName] = useState(category.name);
  const [editDesc, setEditDesc] = useState(category.description);
  const [isSaving, setIsSaving] = useState(false);

  const name = editName.trim();
  const description = editDesc.trim();
  const changes: CategoryInput = {
    ...(name !== category.name && { name }),
    ...(description !== category.description && { description }),
  };
  const isDirty = Object.keys(changes).length > 0;
  const canSave = isDirty && name.length > 0 && !isSaving;

  const handleSaveChanges = async () => {
    if (!canSave) return;
    setIsSaving(true);
    try {
      const updated = await categoriesApi.update(category.id, changes);
      toast.success("Category saved");
      onSaved(updated);
      setEditName(updated.name);
      setEditDesc(updated.description);
    } catch (err) {
      toastApiError(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Icon replace (C5) / remove (C6).
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [iconBusy, setIconBusy] = useState<"uploading" | "removing" | null>(null);

  const handleIconPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again
    if (!file || iconBusy) return;
    const problem = await checkIconFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setIconBusy("uploading");
    try {
      onSaved(await categoriesApi.replaceIcon(category.id, file));
      toast.success("Icon replaced");
    } catch (err) {
      toastApiError(err);
    } finally {
      setIconBusy(null);
    }
  };

  const handleRemoveIcon = async () => {
    if (iconBusy) return;
    setIconBusy("removing");
    try {
      onSaved(await categoriesApi.removeIcon(category.id));
      toast.success("Icon removed");
    } catch (err) {
      toastApiError(err);
    } finally {
      setIconBusy(null);
    }
  };

  const total = category.sessions.total;

  // Delete (C7) / move sessions & delete (C8), confirmed inline (B8).
  // "move" also opens after a 409: the list counts live sessions only, so a
  // "0 sessions" category can still hold soft-deleted ones.
  const [deleteMode, setDeleteMode] = useState<"delete" | "move" | null>(null);
  const [targetId, setTargetId] = useState("");
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const target = otherCategories.find((c) => c.id === targetId);
  const busy = isSaving || iconBusy !== null || isDeleting;

  const closeDelete = () => {
    setDeleteMode(null);
    setTargetId("");
    setConflictMessage(null);
  };

  const handleDeleteFailed = (err: unknown) => {
    toastApiError(err);
    // Deleted elsewhere, or the chosen target is gone: reload the list.
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) onStale();
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await categoriesApi.remove(category.id);
      toast.success(`"${category.name}" deleted`);
      onDeleted(category.id); // unmounts this panel
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMessage(err.message);
        setDeleteMode("move");
      } else {
        handleDeleteFailed(err);
      }
      setIsDeleting(false);
    }
  };

  const handleMoveAndDelete = async () => {
    if (isDeleting || !target) return;
    setIsDeleting(true);
    try {
      const result = await categoriesApi.moveAndDelete(category.id, target.id);
      toast.success(`Sessions moved to "${result.target.name}" and "${category.name}" deleted`);
      onDeleted(category.id, result.target); // unmounts this panel
    } catch (err) {
      handleDeleteFailed(err);
      setIsDeleting(false);
    }
  };

  return (
    <div className="md:col-span-5 bg-white rounded-2xl border border-[#EAE5DD] p-6 shadow-2xs space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-stone-900">Edit category</h2>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F1ECE6] text-[#6E645A]">
          {total} {total === 1 ? "session" : "sessions"}
        </span>
      </div>

      {/* Name field */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
          <label htmlFor="edit-name">Name</label>
          <span className="text-stone-400">{editName.length} / {NAME_MAX}</span>
        </div>
        <input
          id="edit-name"
          type="text"
          maxLength={NAME_MAX}
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          className={inputClass}
        />
        {name.length === 0 && (
          <p className="text-[11px] text-[#E56B55]">Name is required</p>
        )}
      </div>

      {/* Description field */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
          <label htmlFor="edit-desc">Description</label>
          <span className="text-stone-400">{editDesc.length} / {DESCRIPTION_MAX}</span>
        </div>
        <textarea
          id="edit-desc"
          rows={2}
          maxLength={DESCRIPTION_MAX}
          value={editDesc}
          onChange={(e) => setEditDesc(e.target.value)}
          className={cn(inputClass, "resize-none leading-relaxed")}
        />
        <p className="text-[11px] text-stone-400">
          Shown under the name on the category tile. Keep it to two short lines.
        </p>
      </div>

      {/* Icon field (replace: C5, remove: C6) */}
      <div className="space-y-1.5">
        <label className="block text-xs text-stone-600 font-medium">Icon</label>
        <div className="bg-[#FAF7F2] border border-[#EAE5DD] rounded-xl p-3 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <CategoryIconTile category={category} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-stone-900 truncate">
                {category.icon ? category.icon.fileName ?? "Icon" : "No icon"}
              </p>
              <p className="text-[10px] text-stone-400">
                {category.icon ? formatIconSize(category.icon) : "Showing the default glyph"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept={ICON_ACCEPT}
              className="hidden"
              onChange={handleIconPicked}
            />
            <button
              type="button"
              disabled={iconBusy !== null || isDeleting}
              onClick={() => fileInputRef.current?.click()}
              className="font-semibold text-stone-800 cursor-pointer hover:text-stone-950 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {iconBusy === "uploading" ? "Uploading…" : category.iconUrl ? "Replace" : "Upload"}
            </button>
            {category.iconUrl && (
              <button
                type="button"
                disabled={iconBusy !== null || isDeleting}
                onClick={handleRemoveIcon}
                className="font-semibold text-[#E56B55] cursor-pointer hover:text-[#c9533f] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {iconBusy === "removing" ? "Removing…" : "Remove"}
              </button>
            )}
          </div>
        </div>
        <p className="text-[11px] text-stone-400">
          SVG or PNG <span className="mx-1">·</span> at least 96 × 96 <span className="mx-1">·</span> transparent background
        </p>
      </div>

      {/* URL slug (from the server) */}
      <div className="space-y-1.5">
        <label htmlFor="edit-slug" className="block text-xs text-stone-600 font-medium">URL slug</label>
        <input
          id="edit-slug"
          type="text"
          readOnly
          value={category.slug}
          className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3.5 py-2 text-xs text-stone-500 font-mono outline-none cursor-default"
        />
        <p className="text-[11px] text-stone-400">
          Set automatically from the name. Used in links to this category.
        </p>
      </div>

      {/* Replace or delete: C7 when empty, C8 with a target dropdown (B8) */}
      <div className="pt-2 border-t border-[#F0ECE5] space-y-1">
        <p className="text-xs font-semibold text-stone-800">
          Replace or delete
        </p>

        {deleteMode === null && (
          <>
            <p className="text-[11px] text-stone-400 leading-snug">
              {total > 0
                ? `Move this category's ${total} ${total === 1 ? "session" : "sessions"} to another category first. Sessions are never deleted with a category.`
                : "This category has no sessions."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => setDeleteMode(total > 0 ? "move" : "delete")}
              className="text-xs font-semibold text-[#E56B55] pt-0.5 block cursor-pointer hover:text-[#c9533f] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {total > 0 ? "Move sessions & delete" : "Delete category"}
            </button>
          </>
        )}

        {deleteMode === "delete" && (
          <div className="bg-[#FDF6F4] border border-[#F3D9D2] rounded-xl p-3 space-y-2.5 mt-1.5">
            <p className="text-xs text-stone-700 leading-snug">
              Delete &ldquo;{category.name}&rdquo;? This can&apos;t be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeDelete}
                disabled={isDeleting}
                className="px-3.5 py-1 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-3.5 py-1 rounded-full bg-[#E56B55] text-white text-xs font-semibold hover:bg-[#c9533f] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isDeleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        )}

        {deleteMode === "move" && (
          <div className="bg-[#FDF6F4] border border-[#F3D9D2] rounded-xl p-3 space-y-2.5 mt-1.5">
            {conflictMessage && (
              <p className="text-[11px] text-[#c9533f] leading-snug">{conflictMessage}</p>
            )}
            {otherCategories.length === 0 ? (
              <p className="text-xs text-stone-700 leading-snug">
                Create another category to move these sessions to first.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <label htmlFor="move-target" className="block text-xs text-stone-600 font-medium">
                    Move sessions to
                  </label>
                  <select
                    id="move-target"
                    value={targetId}
                    disabled={isDeleting}
                    onChange={(e) => setTargetId(e.target.value)}
                    className={cn(inputClass, "bg-white cursor-pointer")}
                  >
                    <option value="" disabled>
                      Choose a category
                    </option>
                    {otherCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.sessions.total} {c.sessions.total === 1 ? "session" : "sessions"})
                      </option>
                    ))}
                  </select>
                </div>
                <p className="text-[11px] text-stone-600 leading-snug">
                  {target ? (
                    <>
                      {total > 0
                        ? `${total} ${total === 1 ? "session" : "sessions"} will move to `
                        : "Its sessions will move to "}
                      <span className="font-semibold">&ldquo;{target.name}&rdquo;</span>.{" "}
                    </>
                  ) : null}
                  &ldquo;{category.name}&rdquo; will be deleted. This can&apos;t be undone.
                </p>
              </>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeDelete}
                disabled={isDeleting}
                className="px-3.5 py-1 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              {otherCategories.length > 0 && (
                <button
                  type="button"
                  onClick={handleMoveAndDelete}
                  disabled={!target || isDeleting}
                  className="px-3.5 py-1 rounded-full bg-[#E56B55] text-white text-xs font-semibold hover:bg-[#c9533f] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isDeleting ? "Moving…" : "Move & delete"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={!isDirty || isSaving || isDeleting}
          onClick={() => {
            setEditName(category.name);
            setEditDesc(category.description);
          }}
          className="px-4 py-1.5 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSaveChanges}
          disabled={!canSave || isDeleting}
          className="px-4 py-1.5 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}

function AddCategoryModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: Category) => void }) {
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [step, setStep] = useState<"creating" | "uploading" | null>(null);
  const isCreating = step !== null;

  // Optional icon, uploaded (C5) right after the category is created.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [icon, setIcon] = useState<{ file: File; previewUrl: string } | null>(null);
  const iconFile = icon?.file ?? null;
  const [iconError, setIconError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Frees the preview's object URL when it is replaced, cleared or unmounted.
  useEffect(() => {
    if (!icon) return;
    return () => URL.revokeObjectURL(icon.previewUrl);
  }, [icon]);

  const pickIcon = async (file: File | undefined) => {
    if (!file || isCreating) return;
    const problem = await checkIconFile(file);
    setIconError(problem);
    setIcon(problem ? null : { file, previewUrl: URL.createObjectURL(file) });
  };

  const name = newCatName.trim();
  const description = newCatDesc.trim();

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || isCreating) return;
    setStep("creating");
    let created: Category;
    try {
      created = await categoriesApi.create({ name, ...(description && { description }) });
    } catch (err) {
      toastApiError(err);
      setStep(null);
      return;
    }

    if (iconFile) {
      setStep("uploading");
      try {
        created = await categoriesApi.replaceIcon(created.id, iconFile);
      } catch (err) {
        // The category is valid without an icon: keep it, explain, move on.
        toast.warning(
          `Category created, but the icon wasn't uploaded: ${errorMessage(err)}. Try Upload in the edit panel.`
        );
        onCreated(created);
        return;
      }
    }
    toast.success("Category created");
    onCreated(created); // closes (unmounts) the modal
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-category-title"
        className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-md p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between">
          <div>
            <h2 id="add-category-title" className="text-lg font-bold text-stone-900 leading-tight">
              Add new category
            </h2>
            <p className="text-xs text-stone-500 mt-1">
              It appears in the app&apos;s Library once it has a published session.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            aria-label="Close"
            className="size-7 rounded-full bg-stone-100 text-stone-400 hover:text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleCreateCategory} className="space-y-4">
          {/* Name */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
              <label htmlFor="new-cat-name">Name</label>
              <span className="text-stone-400">{newCatName.length} / {NAME_MAX}</span>
            </div>
            <input
              id="new-cat-name"
              type="text"
              maxLength={NAME_MAX}
              placeholder="e.g. For focus"
              autoFocus
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className={inputClass}
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
              <label htmlFor="new-cat-desc">Description</label>
              <span className="text-stone-400">{newCatDesc.length} / {DESCRIPTION_MAX}</span>
            </div>
            <textarea
              id="new-cat-desc"
              rows={2}
              maxLength={DESCRIPTION_MAX}
              placeholder="One short line shown under the name on the tile"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              className={cn(inputClass, "resize-none leading-relaxed")}
            />
          </div>

          {/* Icon dropzone (optional; uploaded with C5 after create) */}
          <div className="space-y-1.5">
            <label className="block text-xs text-stone-600 font-medium">Icon</label>
            <input
              ref={fileInputRef}
              type="file"
              accept={ICON_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void pickIcon(file);
              }}
            />
            {icon ? (
              <div className="bg-[#FAF7F2] border border-[#EAE5DD] rounded-xl p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-full bg-[#F3EFEA] flex items-center justify-center shrink-0 overflow-hidden">
                    {/* Local object URL preview, so no next/image. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={icon.previewUrl} alt="" className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-stone-900 truncate">{icon.file.name}</p>
                    <p className="text-[10px] text-stone-400">{formatFileSize(icon.file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIcon(null)}
                  disabled={isCreating}
                  aria-label="Remove the selected icon"
                  className="size-6 rounded-full bg-stone-100 text-stone-400 hover:text-stone-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload an icon"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void pickIcon(e.dataTransfer.files?.[0]);
                }}
                className={cn(
                  "border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-colors outline-none focus-visible:border-[#D4704B]",
                  isDragging ? "border-[#D4704B] bg-[#FDF6F1]" : "border-[#DDD7CC] bg-[#FAFAF8] hover:bg-[#F6F3EE]"
                )}
              >
                <UploadCloud className="size-5 text-stone-400 mb-1.5" />
                <p className="text-xs font-semibold text-stone-800">
                  Drop an icon here, or click to choose
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  SVG or PNG <span className="mx-1">·</span> at least 96 × 96 <span className="mx-1">·</span> transparent background
                </p>
              </div>
            )}
            {iconError && <p className="text-[11px] text-[#E56B55]">{iconError}</p>}
          </div>

          {/* Modal Footer */}
          <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name || isCreating}
              className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {step === "creating" ? "Creating…" : step === "uploading" ? "Uploading icon…" : "Create category"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
