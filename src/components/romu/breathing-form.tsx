"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, UploadCloud } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/romu/confirm-delete-dialog";
import {
  ActionBar,
  announceReplaced,
  card,
  formatBytes,
  FormHeader,
  inputClass,
  isPublishBlocker,
  PlacementCard,
  PracticeDetailsCard,
  SaveErrorBanner,
  StatusCard,
} from "@/components/romu/practice-form-parts";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { practicesApi } from "@/lib/api/practices";
import { ApiError, errorMessage, toastApiError } from "@/lib/api/errors";
import { checkIconFile, ICON_ACCEPT } from "@/lib/icon-file";
import { fallbackIconTheme, formatSessionLengths } from "@/lib/practice-format";
import { cn } from "@/lib/utils";
import type { BreathingUpdateInput, PracticeStatus, StudioPracticeDetail } from "@/types/api";

// Server limits (trimmed values; whole seconds).
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 240;
const SUBTITLE_MAX = 60;
const PHASE_MAX = 60;
// B6: every exercise offers the same lengths; the server doesn't take them.
const DEFAULT_LENGTHS = [1, 3, 5];

const LIST_PATH = "/dashboard/meditation?tab=breathing";
const editPath = (id: string) => `/dashboard/breathing/edit/${id}`;

type PhaseKey = "inhaleSec" | "holdInSec" | "exhaleSec" | "holdOutSec";

// Inhale and exhale need at least 1 s; a hold of 0 skips it.
const PHASES: { key: PhaseKey; label: string; min: number }[] = [
  { key: "inhaleSec", label: "Inhale", min: 1 },
  { key: "holdInSec", label: "Hold", min: 0 },
  { key: "exhaleSec", label: "Exhale", min: 1 },
  { key: "holdOutSec", label: "Hold", min: 0 },
];

interface FormValues {
  title: string;
  description: string;
  subtitle: string;
  status: PracticeStatus;
  isFeatured: boolean;
  isRecommended: boolean;
  // Kept as typed, so an empty box is an error instead of a silent 0.
  inhaleSec: string;
  holdInSec: string;
  exhaleSec: string;
  holdOutSec: string;
}

const BLANK: FormValues = {
  title: "",
  description: "",
  subtitle: "",
  status: "draft",
  isFeatured: false,
  isRecommended: false,
  inhaleSec: "4",
  holdInSec: "0",
  exhaleSec: "4",
  holdOutSec: "0",
};

const fromPractice = (p: StudioPracticeDetail): FormValues => {
  const pattern = p.breathing?.pattern;
  return {
    title: p.title,
    description: p.description ?? "",
    subtitle: p.breathing?.subtitle ?? "",
    status: p.status,
    isFeatured: p.isFeatured,
    isRecommended: p.isRecommended,
    inhaleSec: String(pattern?.inhaleSec ?? ""),
    holdInSec: String(pattern?.holdInSec ?? 0),
    exhaleSec: String(pattern?.exhaleSec ?? ""),
    holdOutSec: String(pattern?.holdOutSec ?? 0),
  };
};

// What the server would store: trimmed text, phases as numbers (NaN when the
// box isn't a whole number; validate() reports it first).
const parsePhase = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

const normalize = (v: FormValues) => ({
  title: v.title.trim(),
  description: v.description.trim(),
  subtitle: v.subtitle.trim(),
  status: v.status,
  isFeatured: v.isFeatured,
  isRecommended: v.isRecommended,
  inhaleSec: parsePhase(v.inhaleSec),
  holdInSec: parsePhase(v.holdInSec),
  exhaleSec: parsePhase(v.exhaleSec),
  holdOutSec: parsePhase(v.holdOutSec),
});

const samePhase = (a: number, b: number) => a === b || (Number.isNaN(a) && Number.isNaN(b));

// PATCH body: only the fields that differ from the saved practice.
function changedFields(saved: FormValues, current: FormValues): BreathingUpdateInput {
  const a = normalize(saved);
  const b = normalize(current);
  const out: BreathingUpdateInput = {};
  if (a.title !== b.title) out.title = b.title;
  if (a.description !== b.description) out.description = b.description;
  if (a.subtitle !== b.subtitle) out.subtitle = b.subtitle;
  if (a.status !== b.status) out.status = b.status;
  if (a.isFeatured !== b.isFeatured) out.isFeatured = b.isFeatured;
  if (a.isRecommended !== b.isRecommended) out.isRecommended = b.isRecommended;
  for (const { key } of PHASES) if (!samePhase(a[key], b[key])) out[key] = b[key];
  return out;
}

type FieldErrors = Partial<Record<"title" | "description" | "subtitle" | PhaseKey, string>>;

function validate(v: FormValues): FieldErrors {
  const n = normalize(v);
  const errors: FieldErrors = {};
  if (!n.title) errors.title = "Title is required";
  else if (n.title.length > TITLE_MAX) errors.title = `Title can be at most ${TITLE_MAX} characters`;
  if (n.description.length > DESCRIPTION_MAX) errors.description = `Description can be at most ${DESCRIPTION_MAX} characters`;
  if (n.subtitle.length > SUBTITLE_MAX) errors.subtitle = `Subtitle can be at most ${SUBTITLE_MAX} characters`;
  for (const { key, min } of PHASES) {
    const s = n[key];
    if (Number.isNaN(s)) errors[key] = "Whole seconds";
    else if (s < min || s > PHASE_MAX) errors[key] = `${min}–${PHASE_MAX} s`;
  }
  return errors;
}

// Same as the server's pattern text and cycles per minute (zero holds skipped).
function patternSummary(v: FormValues) {
  const n = normalize(v);
  const secs = PHASES.map(({ key }) => n[key]);
  if (secs.some((s) => Number.isNaN(s)) || n.inhaleSec < 1 || n.exhaleSec < 1) return null;
  const cycle = secs.reduce((sum, s) => sum + s, 0);
  return {
    text: secs.filter((s) => s > 0).join(" · "),
    cyclesPerMinute: Math.round((60 / cycle) * 10) / 10,
  };
}

const isFileRejected = (err: unknown) => err instanceof ApiError && (err.status === 400 || err.status === 413);
const UPLOAD_LEAVE_MESSAGE = "The icon is still uploading. Leave this page anyway?";

type Props = { mode: "create" } | { mode: "edit"; practice: StudioPracticeDetail };

// Breathing create (/dashboard/breathing/new) and edit (/edit/[id]) form.
export function BreathingForm(props: Props) {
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

  // Icon (P9)
  const [iconUploading, setIconUploading] = useState(false);
  const [iconError, setIconError] = useState<string | null>(null);
  const [iconDragging, setIconDragging] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const iconInputRef = useRef<HTMLInputElement>(null);
  const unmountedRef = useRef(false);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
    };
  }, []);

  const changes = changedFields(saved, values);
  const dirty = isCreate
    ? JSON.stringify(normalize(values)) !== JSON.stringify(normalize(BLANK))
    : Object.keys(changes).length > 0;
  const confirmLeave = useUnsavedChanges(
    (dirty || iconUploading) && !deleting,
    iconUploading ? UPLOAD_LEAVE_MESSAGE : undefined,
  );

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (key in errors) setErrors((e) => ({ ...e, [key]: undefined }));
    setSaveError(null);
    if (key === "isFeatured") setReplacedNotice(null);
  };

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
        // Always a draft: the icon can only be uploaded once it exists.
        const result = await practicesApi.create({
          type: "breathing",
          title: n.title,
          description: n.description || undefined,
          subtitle: n.subtitle || undefined,
          status: "draft",
          isFeatured: n.isFeatured,
          isRecommended: n.isRecommended,
          inhaleSec: n.inhaleSec,
          holdInSec: n.holdInSec,
          exhaleSec: n.exhaleSec,
          holdOutSec: n.holdOutSec,
        });
        toast.success("Breathing exercise created as a draft");
        const replaced = announceReplaced(result.replacedFeatured);
        if (replaced) toast.info(replaced);
        router.replace(editPath(result.practice.id));
        return; // stays "saving" until the edit page takes over
      }

      if (!practice || !Object.keys(changes).length) return;
      const result = await practicesApi.update(practice.id, changes);
      setPractice(result.practice);
      setValues(fromPractice(result.practice));
      setIconFailed(false);
      setReplacedNotice(announceReplaced(result.replacedFeatured));
      toast.success("Changes saved");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404 && !isCreate) {
        toast.error("This breathing exercise no longer exists.");
        router.push(LIST_PATH);
        return;
      }
      if (err instanceof ApiError && err.status === 400) {
        // Shown in the form: a limit, a phase out of range, …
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
        toast.error("This breathing exercise was already deleted.");
        router.push(LIST_PATH);
        return;
      }
      toastApiError(err);
    }
  };

  const handleCancel = () => {
    if (confirmLeave()) router.push(LIST_PATH);
  };

  // The upload response is the full detail, but only the icon is taken from
  // it: the form keeps its unsaved edits and the saved baseline for them.
  const handleIconFile = async (file: File | undefined) => {
    if (!file || !practice || iconUploading) return;
    setIconError(null);
    const problem = await checkIconFile(file);
    if (problem) {
      setIconError(problem);
      return;
    }
    setIconUploading(true);
    try {
      const detail = await practicesApi.uploadIcon(practice.id, file);
      if (unmountedRef.current) return;
      setPractice((p) =>
        p?.breathing && detail.breathing
          ? { ...p, updatedAt: detail.updatedAt, breathing: { ...p.breathing, iconUrl: detail.breathing.iconUrl, icon: detail.breathing.icon } }
          : p,
      );
      setIconFailed(false);
      toast.success("Icon updated");
    } catch (err) {
      if (unmountedRef.current) return;
      if (err instanceof ApiError && err.status === 404) {
        toast.error("This breathing exercise no longer exists.");
        router.push(LIST_PATH);
      } else if (isFileRejected(err)) {
        setIconError(errorMessage(err));
      } else {
        toastApiError(err);
      }
    } finally {
      if (!unmountedRef.current) setIconUploading(false);
    }
  };

  const busy = saving || deleting;
  // Save/Delete wait for the upload: a PATCH response could otherwise put back
  // the icon from before the upload.
  const actionsLocked = busy || iconUploading;
  const canUpload = !!practice && !busy && !iconUploading;
  const publishBlocked = isPublishBlocker(saveError);
  const icon = practice?.breathing?.icon ?? null;
  const iconUrl = practice?.breathing?.iconUrl ?? null;
  const lengths = practice?.breathing?.sessionLengthsMinutes ?? DEFAULT_LENGTHS;
  const summary = patternSummary(values);
  const theme = fallbackIconTheme(practice?.id ?? "new");

  const titleLength = values.title.trim().length;
  const descriptionLength = values.description.trim().length;
  const subtitleLength = values.subtitle.trim().length;

  const openIconPicker = () => {
    if (canUpload) iconInputRef.current?.click();
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      <FormHeader
        crumb={`Meditation & Breathing / Breathing / ${isCreate ? "New" : "Edit"}`}
        backHref={LIST_PATH}
        title={values.title.trim() || (isCreate ? "New breathing exercise" : "Untitled exercise")}
        practice={practice}
        dirty={dirty}
      />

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
                rows={3}
                value={values.description}
                maxLength={DESCRIPTION_MAX + 20}
                onChange={(e) => set("description", e.target.value)}
                aria-invalid={!!errors.description}
                className={cn(inputClass(!!errors.description), "resize-none leading-relaxed")}
              />
              {errors.description && <p className="text-xs text-[#E56B55]">{errors.description}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-600 font-medium">
                <label htmlFor="subtitle">Short subtitle</label>
                <span className={cn("text-stone-400", subtitleLength > SUBTITLE_MAX && "text-[#E56B55]")}>
                  {subtitleLength} / {SUBTITLE_MAX}
                </span>
              </div>
              <input
                id="subtitle"
                type="text"
                value={values.subtitle}
                maxLength={SUBTITLE_MAX + 20}
                onChange={(e) => set("subtitle", e.target.value)}
                aria-invalid={!!errors.subtitle}
                className={inputClass(!!errors.subtitle)}
              />
              {errors.subtitle && <p className="text-xs text-[#E56B55]">{errors.subtitle}</p>}
            </div>
          </div>

          {/* Breathing pattern + session lengths */}
          <div className={cn(card, "p-6 space-y-5")}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold text-stone-900">Breathing pattern</h2>
              <span className="text-xs text-stone-400">Seconds per phase · set a hold to 0 to skip it</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PHASES.map(({ key, label, min }) => (
                <div key={key} className="space-y-1.5">
                  <label htmlFor={key} className="block text-xs font-medium text-stone-600">
                    {label}
                  </label>
                  <div className="relative">
                    <input
                      id={key}
                      type="number"
                      inputMode="numeric"
                      min={min}
                      max={PHASE_MAX}
                      step={1}
                      value={values[key]}
                      onChange={(e) => set(key, e.target.value)}
                      aria-invalid={!!errors[key]}
                      className={cn(inputClass(!!errors[key]), "pr-10 py-2")}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400 pointer-events-none">
                      sec
                    </span>
                  </div>
                  {errors[key] && <p className="text-xs text-[#E56B55]">{errors[key]}</p>}
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2">
              <span className="text-xs font-medium text-stone-600">Session lengths</span>
              <div className="flex items-center gap-2" aria-label={`Session lengths: ${formatSessionLengths(lengths)}`}>
                {lengths.map((m) => (
                  <span
                    key={m}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#22201E] text-white shadow-2xs"
                  >
                    {m} min
                  </span>
                ))}
                <span className="text-[11px] text-stone-400 ml-1">Same for every exercise</span>
              </div>
            </div>

            <p className="text-xs text-stone-400 pt-1">
              {summary
                ? `The pattern repeats until the chosen length ends — roughly ${summary.cyclesPerMinute} cycles per minute at ${summary.text}.`
                : "The pattern repeats until the chosen length ends."}
            </p>
          </div>
        </div>

        {/* Right column */}
        <div className="md:col-span-4 space-y-6">
          <StatusCard
            value={values.status}
            onChange={(s) => set("status", s)}
            lockPublished={isCreate}
            blocked={publishBlocked}
            hint={
              isCreate
                ? "New exercises start as drafts. Once it's created, add an icon, then publish."
                : "Published exercises appear in the app straight away. Drafts stay hidden."
            }
          />

          {/* Icon (P9) */}
          <div className={cn(card, "p-5 space-y-3")}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">Icon</h2>
              {practice && (
                <button
                  type="button"
                  onClick={openIconPicker}
                  disabled={!canUpload}
                  className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {iconUploading ? "Uploading…" : iconUrl ? "Replace" : "Upload"}
                </button>
              )}
              <input
                ref={iconInputRef}
                type="file"
                accept={ICON_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = ""; // the same file can be picked again
                  void handleIconFile(file);
                }}
              />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (canUpload) setIconDragging(true);
              }}
              onDragLeave={() => setIconDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIconDragging(false);
                if (canUpload) void handleIconFile(e.dataTransfer.files?.[0]);
              }}
              className={cn(
                "border rounded-xl p-3 flex items-center gap-3 transition-colors",
                iconDragging ? "border-[#D4704B] border-dashed bg-[#FDF6F1]" : "border-[#EAE5DD] bg-[#FAF7F2]",
              )}
            >
              <div
                className="relative size-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden"
                style={{ backgroundColor: theme.bg, color: theme.color }}
              >
                {iconUploading && (
                  <div className="absolute inset-0 z-10 bg-black/40 flex items-center justify-center">
                    <Loader2 className="size-4 text-white animate-spin" />
                  </div>
                )}
                {iconUrl && !iconFailed ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={iconUrl} alt="" onError={() => setIconFailed(true)} className="size-6 object-contain" />
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-5"
                  >
                    <circle cx="12" cy="12" r="9" opacity="0.3" />
                    <circle cx="12" cy="12" r="5" />
                    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                  </svg>
                )}
              </div>
              <div className="flex-1 min-w-0">
                {icon ? (
                  <>
                    <p className="text-xs font-semibold text-stone-900 truncate">{icon.fileName || "Icon"}</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      {[
                        icon.format?.toUpperCase(),
                        formatBytes(icon.sizeBytes),
                        icon.width && icon.height ? `${icon.width}×${icon.height}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-stone-700">No icon yet</p>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      {practice
                        ? iconDragging
                          ? "Drop to upload"
                          : "The app shows the default rings until you add one."
                        : "Create the exercise first, then add its icon."}
                    </p>
                  </>
                )}
              </div>
              {practice && !icon && !iconUploading && (
                <UploadCloud className="size-4 text-stone-400 shrink-0" aria-hidden />
              )}
            </div>

            {iconError && <p className="text-xs text-[#E56B55]">{iconError}</p>}
            <p className="text-[11px] text-stone-400">SVG or PNG, square, min 96px (PNG) · up to 1 MB</p>
          </div>

          <PlacementCard
            isFeatured={values.isFeatured}
            isRecommended={values.isRecommended}
            savedFeatured={saved.isFeatured}
            replacedNotice={replacedNotice}
            onChange={set}
          />

          {practice && <PracticeDetailsCard practice={practice} playsLabel="Sessions" />}
        </div>

        <SaveErrorBanner message={saveError} />

        <ActionBar
          deleteLabel="Delete exercise"
          onDelete={() => setConfirmDelete(true)}
          onCancel={handleCancel}
          saveLabel={saving ? (isCreate ? "Creating…" : "Saving…") : isCreate ? "Create exercise" : "Save changes"}
          canDelete={!!practice}
          actionsLocked={actionsLocked}
          busy={busy}
          saveDisabled={actionsLocked || (!isCreate && !dirty)}
          lockedTitle={iconUploading ? "Wait for the upload to finish" : undefined}
        />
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
