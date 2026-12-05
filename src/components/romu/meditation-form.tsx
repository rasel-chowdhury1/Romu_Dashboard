"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft, Info, Loader2, Music, UploadCloud } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { ConfirmDeleteDialog } from "@/components/romu/confirm-delete-dialog";
import { useApiQuery } from "@/hooks/use-api-query";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { categoriesApi } from "@/lib/api/categories";
import { practicesApi } from "@/lib/api/practices";
import { ApiError, errorMessage, toastApiError } from "@/lib/api/errors";
import { formatRelativeTime } from "@/lib/format-relative-time";
import { AUDIO_ACCEPT, checkAudioFile, checkCoverFile, COVER_ACCEPT } from "@/lib/media-file";
import { fallbackGradient, formatDuration } from "@/lib/practice-format";
import { cn } from "@/lib/utils";
import type { MeditationUpdateInput, PracticeStatus, StudioPracticeDetail } from "@/types/api";

// Server limits (trimmed values).
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 240;
const NARRATOR_MAX = 100;

const LIST_PATH = "/dashboard/meditation";
const editPath = (id: string) => `/dashboard/meditation/edit/${id}`;

interface FormValues {
  title: string;
  description: string;
  narratorName: string;
  categoryId: string;
  status: PracticeStatus;
  isFeatured: boolean;
  isRecommended: boolean;
}

const BLANK: FormValues = {
  title: "",
  description: "",
  narratorName: "",
  categoryId: "",
  status: "draft",
  isFeatured: false,
  isRecommended: false,
};

const fromPractice = (p: StudioPracticeDetail): FormValues => ({
  title: p.title,
  description: p.description ?? "",
  narratorName: p.meditation?.narratorName ?? "",
  categoryId: p.meditation?.categoryId ?? "",
  status: p.status,
  isFeatured: p.isFeatured,
  isRecommended: p.isRecommended,
});

// What the server would store: text fields are compared and sent trimmed.
const normalize = (v: FormValues): FormValues => ({
  ...v,
  title: v.title.trim(),
  description: v.description.trim(),
  narratorName: v.narratorName.trim(),
});

// PATCH body: only the fields that differ from the saved practice.
function changedFields(saved: FormValues, current: FormValues): MeditationUpdateInput {
  const a = normalize(saved);
  const b = normalize(current);
  const out: MeditationUpdateInput = {};
  if (a.title !== b.title) out.title = b.title;
  if (a.description !== b.description) out.description = b.description;
  if (a.narratorName !== b.narratorName) out.narratorName = b.narratorName;
  if (a.categoryId !== b.categoryId) out.categoryId = b.categoryId;
  if (a.status !== b.status) out.status = b.status;
  if (a.isFeatured !== b.isFeatured) out.isFeatured = b.isFeatured;
  if (a.isRecommended !== b.isRecommended) out.isRecommended = b.isRecommended;
  return out;
}

type FieldErrors = Partial<Record<"title" | "description" | "narratorName" | "categoryId", string>>;

function validate(v: FormValues): FieldErrors {
  const n = normalize(v);
  const errors: FieldErrors = {};
  if (!n.title) errors.title = "Title is required";
  else if (n.title.length > TITLE_MAX) errors.title = `Title can be at most ${TITLE_MAX} characters`;
  if (n.description.length > DESCRIPTION_MAX) errors.description = `Description can be at most ${DESCRIPTION_MAX} characters`;
  if (n.narratorName.length > NARRATOR_MAX) errors.narratorName = `Narrator can be at most ${NARRATOR_MAX} characters`;
  if (!n.categoryId) errors.categoryId = "Choose a category";
  return errors;
}

const formatBytes = (bytes: number | null) => {
  if (bytes == null) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const inputClass = (invalid?: boolean) =>
  cn(
    "w-full bg-[#FAF8F5] border rounded-xl px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:bg-white transition-colors",
    invalid ? "border-[#E56B55] focus:border-[#E56B55]" : "border-[#E2DDD5] focus:border-[#D4704B]",
  );

const card = "bg-white rounded-2xl border border-[#EAE5DD] shadow-2xs";

interface AudioUpload {
  fileName: string;
  loaded: number;
  total: number;
  percent: number;
  // Every byte is sent; the server is probing and storing the file. Cancel no
  // longer stops it, so it's disabled.
  processing: boolean;
}

const isAbort = (err: unknown) => (err as Error)?.name === "AbortError";
const isFileRejected = (err: unknown) => err instanceof ApiError && (err.status === 400 || err.status === 413);
const UPLOAD_LEAVE_MESSAGE = "An upload is still running. Leave this page and cancel it?";

type Props = { mode: "create" } | { mode: "edit"; practice: StudioPracticeDetail };

// Meditation create (/dashboard/meditation/new) and edit (/edit/[id]) form.
export function MeditationForm(props: Props) {
  const router = useRouter();
  const isCreate = props.mode === "create";

  // The last saved state (edit) — the baseline for "unsaved changes".
  const [practice, setPractice] = useState<StudioPracticeDetail | null>(props.mode === "edit" ? props.practice : null);
  const saved = practice ? fromPractice(practice) : BLANK;
  const [values, setValues] = useState<FormValues>(saved);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [replacedNotice, setReplacedNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  // Uploads (P7 audio, P8 cover)
  const [audioUpload, setAudioUpload] = useState<AudioUpload | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverDragging, setCoverDragging] = useState(false);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const previewRetriedRef = useRef(false);
  const unmountedRef = useRef(false);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      audioAbortRef.current?.abort();
    };
  }, []);
  const uploading = !!audioUpload || coverUploading;

  const categories = useApiQuery((signal) => categoriesApi.list(signal), []);

  const changes = changedFields(saved, values);
  const dirty = isCreate
    ? JSON.stringify(normalize(values)) !== JSON.stringify(normalize(BLANK))
    : Object.keys(changes).length > 0;
  const confirmLeave = useUnsavedChanges(
    (dirty || uploading) && !deleting,
    uploading ? UPLOAD_LEAVE_MESSAGE : undefined,
  );

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
    setSaveError(null);
    if (key === "isFeatured") setReplacedNotice(null);
  };

  const announceReplaced = (replaced: { title: string } | null) =>
    replaced ? `Replaced “${replaced.title}” as featured.` : null;

  const handleSave = async () => {
    if (saving) return;
    const found = validate(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setSaveError(null);
      return;
    }
    const n = normalize(values);
    setSaving(true);
    setSaveError(null);
    try {
      if (isCreate) {
        // Always a draft: audio and a cover can only be added once it exists.
        const result = await practicesApi.create({
          type: "meditation",
          title: n.title,
          description: n.description || undefined,
          narratorName: n.narratorName || undefined,
          categoryId: n.categoryId,
          status: "draft",
          isFeatured: n.isFeatured,
          isRecommended: n.isRecommended,
        });
        toast.success("Meditation created as a draft");
        const replaced = announceReplaced(result.replacedFeatured);
        if (replaced) toast.info(replaced);
        router.replace(editPath(result.practice.id));
        return; // stays "saving" until the edit page takes over
      }

      if (!practice || !Object.keys(changes).length) return;
      const result = await practicesApi.update(practice.id, changes);
      setPractice(result.practice);
      setValues(fromPractice(result.practice));
      setCoverFailed(false);
      setReplacedNotice(announceReplaced(result.replacedFeatured));
      toast.success("Changes saved");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && !isCreate) {
        toast.error("This meditation no longer exists.");
        router.push(LIST_PATH);
        return;
      }
      if (err instanceof ApiError && err.status === 400) {
        // Shown in the form: publish blocked, a limit, an unknown category, …
        setSaveError(errorMessage(err));
      } else {
        toastApiError(err);
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!practice || deleting) return;
    setDeleting(true);
    try {
      await practicesApi.remove(practice.id);
      toast.success(`Deleted “${practice.title}”`);
      router.push(LIST_PATH);
    } catch (err) {
      setDeleting(false);
      setConfirmDelete(false);
      if (err instanceof ApiError && err.status === 404) {
        toast.error("This meditation was already deleted.");
        router.push(LIST_PATH);
        return;
      }
      toastApiError(err);
    }
  };

  const handleCancel = () => {
    if (confirmLeave()) router.push(LIST_PATH);
  };

  // An upload response is the full detail, but only the file fields are taken
  // from it: the form keeps its unsaved edits and the saved baseline for them.
  const mergeMedia = (detail: StudioPracticeDetail, part: "audio" | "cover") => {
    setPractice((p) => {
      if (!p?.meditation || !detail.meditation) return p;
      const meditation =
        part === "audio"
          ? { ...p.meditation, audio: detail.meditation.audio }
          : { ...p.meditation, coverUrl: detail.meditation.coverUrl };
      return { ...p, updatedAt: detail.updatedAt, meditation };
    });
    // A "needs audio/cover before publishing" error may be resolved now.
    setSaveError((e) => (e && /before publishing/i.test(e) ? null : e));
  };

  // A stale or deleted practice found by an upload: same as on save.
  const handleUploadError = (err: unknown, setInline: (message: string) => void) => {
    if (err instanceof ApiError && err.status === 404) {
      toast.error("This meditation no longer exists.");
      router.push(LIST_PATH);
    } else if (isFileRejected(err)) {
      setInline(errorMessage(err));
    } else {
      toastApiError(err);
    }
  };

  const handleAudioFile = async (file: File | undefined) => {
    if (!file || !practice || audioUpload) return;
    setAudioError(null);
    const problem = checkAudioFile(file);
    if (problem) {
      setAudioError(problem);
      return;
    }
    if (audio && !window.confirm(`Replace “${audio.fileName || "the current audio"}” with “${file.name}”? The old file is deleted.`)) {
      return;
    }

    const controller = new AbortController();
    audioAbortRef.current = controller;
    setAudioUpload({ fileName: file.name, loaded: 0, total: file.size, percent: 0, processing: false });
    try {
      // Cheap authenticated call first: refreshes an expired access token and
      // finds a deleted practice before up to 200 MB is sent.
      await practicesApi.get(practice.id, controller.signal);
      const detail = await practicesApi.uploadAudio(practice.id, file, {
        signal: controller.signal,
        onProgress: ({ loaded, total, percent }) =>
          setAudioUpload((u) => (u && !u.processing ? { ...u, loaded, total: total || u.total, percent } : u)),
        onUploaded: () => setAudioUpload((u) => (u ? { ...u, loaded: u.total, percent: 100, processing: true } : u)),
      });
      if (unmountedRef.current) return;
      mergeMedia(detail, "audio");
      previewRetriedRef.current = false;
      setPreviewError(false);
      toast.success("Audio uploaded");
    } catch (err) {
      if (unmountedRef.current) return;
      if (isAbort(err)) toast.info("Upload cancelled. The audio wasn't changed.");
      else handleUploadError(err, setAudioError);
    } finally {
      if (audioAbortRef.current === controller) audioAbortRef.current = null;
      if (!unmountedRef.current) setAudioUpload(null);
    }
  };

  const cancelAudioUpload = () => {
    if (audioUpload?.processing) return;
    audioAbortRef.current?.abort();
  };

  // The signed preview URL lasts 15 minutes: on a load error, fetch a fresh
  // one once (reset when a preview loads).
  const handlePreviewError = async () => {
    if (!practice || previewRetriedRef.current) {
      setPreviewError(true);
      return;
    }
    previewRetriedRef.current = true;
    try {
      const detail = await practicesApi.get(practice.id);
      if (!unmountedRef.current) mergeMedia(detail, "audio");
    } catch {
      if (!unmountedRef.current) setPreviewError(true);
    }
  };

  const handleCoverFile = async (file: File | undefined) => {
    if (!file || !practice || coverUploading) return;
    setCoverError(null);
    const check = await checkCoverFile(file);
    if (check.error) {
      setCoverError(check.error);
      return;
    }
    setCoverUploading(true);
    try {
      const detail = await practicesApi.uploadCover(practice.id, file);
      if (unmountedRef.current) return;
      mergeMedia(detail, "cover");
      setCoverFailed(false);
      toast.success(check.cropped ? "Cover updated (centre-cropped to 4:5)" : "Cover updated");
    } catch (err) {
      if (!unmountedRef.current) handleUploadError(err, setCoverError);
    } finally {
      if (!unmountedRef.current) setCoverUploading(false);
    }
  };

  const busy = saving || deleting;
  // Save/Delete wait for uploads: a PATCH response could otherwise put back
  // the file fields from before the upload.
  const actionsLocked = busy || uploading;
  const canUpload = !!practice && !busy;
  const publishBlocked = !!saveError && /before publishing/i.test(saveError);
  const audio = practice?.meditation?.audio ?? null;
  const coverUrl = practice?.meditation?.coverUrl ?? null;
  const categoryList = categories.data;
  // A category the list doesn't have (e.g. loaded while it was being deleted).
  const currentCategory = practice?.meditation?.category;
  const showCurrentExtra =
    !!categoryList && !!currentCategory && !categoryList.some((c) => c.id === currentCategory.id);

  const titleLength = values.title.trim().length;
  const descriptionLength = values.description.trim().length;

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <Link
          href={LIST_PATH}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="size-3.5" />
          Meditation & Breathing / {isCreate ? "New" : "Edit"}
        </Link>
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 truncate">
            {values.title.trim() || (isCreate ? "New meditation" : "Untitled meditation")}
          </h1>
          <StatusBadge status={practice?.status ?? "draft"}>
            {practice?.status === "published" ? "Published" : "Draft"}
          </StatusBadge>
        </div>
        <p className="text-xs text-stone-400 mt-1" title={practice ? new Date(practice.updatedAt).toLocaleString() : undefined}>
          {practice ? `Last saved ${formatRelativeTime(practice.updatedAt).toLowerCase()}` : "Not saved yet"}
          {dirty && <span className="text-[#B4682F]"> · Unsaved changes</span>}
        </p>
      </div>

      <form
        className="grid grid-cols-1 md:grid-cols-12 gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
      >
        {/* Left column */}
        <div className="md:col-span-8 space-y-6">
          {/* Details */}
          <div className={cn(card, "p-6 space-y-5")}>
            <h2 className="text-base font-bold text-stone-900">Details</h2>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
                <label htmlFor="title">Title</label>
                <span className={cn("text-stone-400", titleLength > TITLE_MAX && "text-[#E56B55]")}>
                  {titleLength} / {TITLE_MAX}
                </span>
              </div>
              <input
                id="title"
                type="text"
                value={values.title}
                maxLength={TITLE_MAX + 20 /* room for surrounding spaces; trimmed on save */}
                onChange={(e) => set("title", e.target.value)}
                aria-invalid={!!errors.title}
                autoFocus={isCreate}
                className={inputClass(!!errors.title)}
              />
              {errors.title && <p className="text-xs text-[#E56B55]">{errors.title}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
                <label htmlFor="description">Description</label>
                <span className={cn("text-stone-400", descriptionLength > DESCRIPTION_MAX && "text-[#E56B55]")}>
                  {descriptionLength} / {DESCRIPTION_MAX}
                </span>
              </div>
              <textarea
                id="description"
                rows={4}
                value={values.description}
                maxLength={DESCRIPTION_MAX + 20}
                onChange={(e) => set("description", e.target.value)}
                aria-invalid={!!errors.description}
                className={cn(inputClass(!!errors.description), "resize-none leading-relaxed")}
              />
              {errors.description && <p className="text-xs text-[#E56B55]">{errors.description}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="narrator" className="block text-xs text-stone-600 font-medium">
                Narrator
              </label>
              <input
                id="narrator"
                type="text"
                value={values.narratorName}
                maxLength={NARRATOR_MAX + 20}
                onChange={(e) => set("narratorName", e.target.value)}
                aria-invalid={!!errors.narratorName}
                className={inputClass(!!errors.narratorName)}
              />
              {errors.narratorName && <p className="text-xs text-[#E56B55]">{errors.narratorName}</p>}
            </div>
          </div>

          {/* Audio (P7) */}
          <div className={cn(card, "p-6 space-y-4")}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">Audio</h2>
              {practice && !audioUpload && (
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  disabled={!canUpload}
                  className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {audio ? "Replace file" : "Upload file"}
                </button>
              )}
              <input
                ref={audioInputRef}
                type="file"
                accept={AUDIO_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = ""; // the same file can be picked again
                  void handleAudioFile(file);
                }}
              />
            </div>

            {audioUpload ? (
              <div className="bg-[#FAF7F2] border border-[#EAE5DD] rounded-xl p-4 space-y-3" aria-live="polite">
                <div className="flex items-center gap-4">
                  <div className="size-10 rounded-full bg-[#22201E]/80 text-white flex items-center justify-center shrink-0">
                    {audioUpload.processing ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate">{audioUpload.fileName}</p>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {audioUpload.processing
                        ? "Processing… reading the duration and saving the file"
                        : `Uploading ${formatBytes(audioUpload.loaded)} of ${formatBytes(audioUpload.total)}`}
                    </p>
                  </div>
                  <span className="text-sm font-mono font-semibold text-stone-800 shrink-0">{audioUpload.percent}%</span>
                  <button
                    type="button"
                    onClick={cancelAudioUpload}
                    disabled={audioUpload.processing}
                    title={audioUpload.processing ? "The server is already saving this file" : "Cancel the upload"}
                    className="px-3 py-1.5 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    Cancel
                  </button>
                </div>
                <div
                  className="h-1.5 rounded-full bg-[#EAE5DD] overflow-hidden"
                  role="progressbar"
                  aria-label="Audio upload"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={audioUpload.percent}
                >
                  <div
                    className={cn("h-full rounded-full bg-[#D4704B] transition-[width] duration-200", audioUpload.processing && "animate-pulse")}
                    style={{ width: `${audioUpload.percent}%` }}
                  />
                </div>
              </div>
            ) : (
            <div className="bg-[#FAF7F2] border border-[#EAE5DD] rounded-xl p-4 flex items-center gap-4">
              <div className="size-10 rounded-full bg-[#22201E]/80 text-white flex items-center justify-center shrink-0">
                <Music className="size-4" />
              </div>
              <div className="flex-1 min-w-0">
                {audio ? (
                  <>
                    <p className="text-sm font-semibold text-stone-900 truncate">{audio.fileName || "Audio file"}</p>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {[
                        formatBytes(audio.sizeBytes),
                        [audio.codec?.toUpperCase(), audio.bitrateKbps ? `${audio.bitrateKbps} kbps` : null]
                          .filter(Boolean)
                          .join(" "),
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-stone-700">No audio yet</p>
                    <p className="text-xs text-stone-400 mt-0.5">
                      {isCreate ? "Create the meditation first, then upload its audio." : "Needed before this meditation can be published."}
                    </p>
                  </>
                )}
              </div>
              {audio && (
                <div className="text-right shrink-0">
                  <span className="text-sm font-mono font-semibold text-stone-800">
                    {formatDuration(audio.durationSeconds)}
                  </span>
                  <p className="text-[10px] text-stone-400 mt-0.5">Duration read from file</p>
                </div>
              )}
            </div>
            )}

            {audio?.previewUrl && !audioUpload && (
              previewError ? (
                <p className="text-xs text-stone-400">Preview unavailable. Reload the page to try again.</p>
              ) : (
                <audio
                  key={audio.previewUrl}
                  controls
                  preload="none"
                  src={audio.previewUrl}
                  onLoadedMetadata={() => {
                    previewRetriedRef.current = false;
                  }}
                  onError={() => void handlePreviewError()}
                  className="w-full h-9"
                />
              )
            )}
            {audioError && <p className="text-xs text-[#E56B55]">{audioError}</p>}
            {practice && !audioUpload && (
              <p className="text-[11px] text-stone-400">M4A, MP3 or AAC · up to 200 MB · the duration is read from the file</p>
            )}
          </div>

          {/* Cover image (P8) */}
          <div className={cn(card, "p-6 space-y-4")}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">Cover image</h2>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative w-24 h-28 rounded-xl overflow-hidden shrink-0 border border-[#EAE5DD] shadow-2xs">
                {coverUploading && (
                  <div className="absolute inset-0 z-10 bg-black/40 flex items-center justify-center">
                    <Loader2 className="size-5 text-white animate-spin" />
                  </div>
                )}
                {coverUrl && !coverFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverUrl} alt="" onError={() => setCoverFailed(true)} className="w-full h-full object-cover" />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white/80 text-[10px] p-2 text-center"
                    style={{ background: practice ? fallbackGradient(practice.id) : "linear-gradient(135deg, #BDB09B, #DCD4C7)" }}
                  >
                    No cover yet
                  </div>
                )}
              </div>

              {practice ? (
                <div
                  role="button"
                  tabIndex={canUpload && !coverUploading ? 0 : -1}
                  aria-label={coverUrl ? "Replace the cover image" : "Upload a cover image"}
                  aria-disabled={!canUpload || coverUploading}
                  onClick={() => {
                    if (canUpload && !coverUploading) coverInputRef.current?.click();
                  }}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && canUpload && !coverUploading) {
                      e.preventDefault();
                      coverInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (canUpload && !coverUploading) setCoverDragging(true);
                  }}
                  onDragLeave={() => setCoverDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setCoverDragging(false);
                    if (canUpload && !coverUploading) void handleCoverFile(e.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "flex-1 border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center transition-colors outline-none focus-visible:border-[#D4704B]",
                    !canUpload || coverUploading
                      ? "border-[#DDD7CC] bg-[#FAFAF8] opacity-60 cursor-not-allowed"
                      : coverDragging
                        ? "border-[#D4704B] bg-[#FDF6F1] cursor-pointer"
                        : "border-[#DDD7CC] bg-[#FAFAF8] hover:bg-[#F6F3EE] cursor-pointer",
                  )}
                >
                  <UploadCloud className="size-5 text-stone-400 mb-1.5" />
                  <p className="text-xs font-semibold text-stone-800">
                    {coverUploading
                      ? "Uploading…"
                      : coverUrl
                        ? "Drop a new cover here, or click to replace"
                        : "Drop a cover here, or click to choose"}
                  </p>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    JPG or PNG <span className="mx-1">·</span> at least 1200 × 1500
                    <span className="mx-1">·</span> centre-cropped to 4:5
                  </p>
                </div>
              ) : (
                <div className="flex-1 border-2 border-dashed border-[#DDD7CC] rounded-xl p-6 flex flex-col items-center justify-center text-center bg-[#FAFAF8] opacity-60">
                  <UploadCloud className="size-5 text-stone-400 mb-1.5" />
                  <p className="text-xs font-semibold text-stone-800">Create the meditation first, then add its cover.</p>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    JPG or PNG <span className="mx-1">·</span> at least 1200 × 1500
                    <span className="mx-1">·</span> centre-cropped to 4:5
                  </p>
                </div>
              )}
              <input
                ref={coverInputRef}
                type="file"
                accept={COVER_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void handleCoverFile(file);
                }}
              />
            </div>
            {coverError && <p className="text-xs text-[#E56B55]">{coverError}</p>}
          </div>
        </div>

        {/* Right column */}
        <div className="md:col-span-4 space-y-6">
          {/* Status */}
          <div className={cn(card, "p-5 space-y-3", publishBlocked && "border-[#E56B55]")}>
            <h2 className="text-sm font-bold text-stone-900">Status</h2>
            <div className="flex items-center bg-[#F1ECE5] p-1 rounded-full" role="radiogroup" aria-label="Status">
              {(["draft", "published"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={values.status === s}
                  disabled={isCreate && s === "published"}
                  onClick={() => set("status", s)}
                  className={cn(
                    "flex-1 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer text-center disabled:cursor-not-allowed disabled:opacity-50",
                    values.status === s
                      ? "bg-[#22201E] text-white shadow-2xs font-semibold"
                      : "text-stone-600 hover:text-stone-900",
                  )}
                >
                  {s === "draft" ? "Draft" : "Published"}
                </button>
              ))}
            </div>
            <p className="text-xs text-stone-400 leading-relaxed">
              {isCreate
                ? "New meditations start as drafts. Once it's created, upload the audio and a cover, then publish."
                : "Published sessions appear in the app straight away. Drafts stay hidden."}
            </p>
          </div>

          {/* Category */}
          <div className={cn(card, "p-5 space-y-3", errors.categoryId && "border-[#E56B55]")}>
            <h2 className="text-sm font-bold text-stone-900">Category</h2>
            {categories.error && !categoryList ? (
              <div className="text-xs text-stone-500 space-y-2">
                <p>{errorMessage(categories.error, "Couldn't load the categories.")}</p>
                <button
                  type="button"
                  onClick={categories.refetch}
                  className="font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : !categoryList ? (
              <div className="grid grid-cols-2 gap-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-8 rounded-xl bg-stone-100 animate-pulse" />
                ))}
              </div>
            ) : categoryList.length === 0 && !showCurrentExtra ? (
              <p className="text-xs text-stone-500">
                No categories yet.{" "}
                <Link href="/dashboard/categories" className="font-semibold text-[#D4704B] hover:text-[#b85b37]">
                  Create one first
                </Link>
                .
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Category">
                {[
                  ...categoryList.map((c) => ({ id: c.id, name: c.name, color: c.color })),
                  ...(showCurrentExtra && currentCategory ? [{ id: currentCategory.id, name: currentCategory.name, color: null }] : []),
                ].map((c) => {
                  const selected = values.categoryId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => set("categoryId", c.id)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer text-left",
                        selected
                          ? "bg-[#F3EFEA] border-stone-800 text-stone-900 font-semibold"
                          : "bg-white border-[#E2DDD5] text-stone-600 hover:border-stone-400",
                      )}
                    >
                      <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: c.color ?? "#A8A29E" }} />
                      <span className="truncate">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {errors.categoryId && <p className="text-xs text-[#E56B55]">{errors.categoryId}</p>}
          </div>

          {/* Placement */}
          <div className={cn(card, "p-5 space-y-4")}>
            <h2 className="text-sm font-bold text-stone-900">Placement</h2>
            <Toggle
              label="Featured"
              hint="Hero card on the Home screen"
              checked={values.isFeatured}
              onChange={(v) => set("isFeatured", v)}
            />
            <Toggle
              label="Recommended"
              hint="Shown in “Recommended for you”"
              checked={values.isRecommended}
              onChange={(v) => set("isRecommended", v)}
            />
            {(replacedNotice || (values.isFeatured && !saved.isFeatured)) && (
              <div className="flex items-start gap-2.5 bg-[#FEF7E8] border border-[#FCE3B4] rounded-xl p-3 text-xs text-[#7A4E15]">
                <Info className="size-4 shrink-0 text-[#9E641B] mt-0.5" />
                <p className="leading-snug">
                  {replacedNotice ?? "Only one session can be featured. Saving takes the spot from the current featured session, if there is one."}
                </p>
              </div>
            )}
          </div>

          {/* Created / Updated / Plays */}
          {practice && (
            <div className={cn(card, "p-5 space-y-3")}>
              <h2 className="text-sm font-bold text-stone-900">Details</h2>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-stone-500">
                  <span>Created</span>
                  <span className="font-medium text-stone-800">{formatDate(practice.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between text-stone-500">
                  <span>Updated</span>
                  <span className="font-medium text-stone-800" title={new Date(practice.updatedAt).toLocaleString()}>
                    {formatRelativeTime(practice.updatedAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-stone-500">
                  <span>Plays</span>
                  <span className="font-semibold text-stone-800">{practice.playCount.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Save error (publish blocked, limits, unknown category) */}
        {saveError && (
          <div
            role="alert"
            className="md:col-span-12 flex items-start gap-2.5 bg-[#FDF0ED] border border-[#F4C7BD] rounded-xl p-3 text-xs text-[#9A3B28]"
          >
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <p className="leading-snug">{saveError}</p>
          </div>
        )}

        {/* Action bar */}
        <div className="md:col-span-12 pt-4 border-t border-[#EAE5DD] flex items-center justify-between">
          {practice ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={actionsLocked}
              title={uploading ? "Wait for the upload to finish" : undefined}
              className="text-xs font-semibold text-[#E56B55] hover:text-[#d45842] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Delete meditation
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy}
              className="px-5 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionsLocked || (!isCreate && !dirty)}
              title={uploading ? "Wait for the upload to finish" : undefined}
              className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (isCreate ? "Creating…" : "Saving…") : isCreate ? "Create meditation" : "Save changes"}
            </button>
          </div>
        </div>
      </form>

      {confirmDelete && practice && (
        <ConfirmDeleteDialog
          title={`Delete “${practice.title}”?`}
          description="It'll be removed from the app and the Studio. This can't be undone here."
          busy={deleting}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => void handleDelete()}
        />
      )}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-stone-800">{label}</p>
        <p className="text-[11px] text-stone-400">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0",
          checked ? "bg-[#22201E]" : "bg-stone-200",
        )}
      >
        <span
          className={cn(
            "size-4 rounded-full bg-white absolute top-1 transition-transform shadow-2xs",
            checked ? "left-6" : "left-1",
          )}
        />
      </button>
    </div>
  );
}
