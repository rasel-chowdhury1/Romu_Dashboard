"use client";

import React, { useEffect, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import { Check, Copy, ExternalLink, FileText, Info, Send } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";
import { useApiQuery } from "@/hooks/use-api-query";
import { legalApi } from "@/lib/api/legal";
import { ApiError, errorMessage, toastApiError } from "@/lib/api/errors";
import type { LegalDoc, LegalLanguage, LegalType } from "@/types/api";

// Settings → Terms & Privacy (B9). Markdown, one document per language, no
// drafts: Publish is live at once in the app and on the public page. Only the
// owner can publish; editors see the published text read-only. The server
// renders and sanitizes the public page itself; this preview mirrors it.

const TYPES: { value: LegalType; label: string }[] = [
  { value: "terms", label: "Terms of use" },
  { value: "privacy", label: "Privacy policy" },
];
const LANGUAGES: { value: LegalLanguage; label: string }[] = [
  { value: "en", label: "EN" },
  { value: "lt", label: "LT" },
];
const LANGUAGE_NAME: Record<LegalLanguage, string> = { en: "English", lt: "Lithuanian" };
const TYPE_LABEL: Record<LegalType, string> = { terms: "Terms of use", privacy: "Privacy policy" };
const MAX_LENGTH = 100_000;

// Same rules as the server: raw HTML shown as text, no images, safe links only.
const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const marked = new Marked({
  gfm: true,
  async: false,
  renderer: { html: ({ text }) => escapeHtml(text), image: ({ text }) => escapeHtml(text) },
});
const SAFE_URI = /^(?:https?:|mailto:)/i;
const renderMarkdown = (markdown: string) =>
  DOMPurify.sanitize(marked.parse(markdown) as string, {
    ALLOWED_TAGS: ["h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "blockquote", "ul", "ol", "li", "strong", "em", "del", "code", "pre", "a", "table", "thead", "tbody", "tr", "th", "td"],
    ALLOWED_ATTR: ["href", "title"],
    ALLOWED_URI_REGEXP: SAFE_URI,
  });

// What the server stores (so "unchanged" matches its no-op rule).
const normalize = (s: string) =>
  s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();

const formatUpdated = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : null;

function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex p-0.5 rounded-full bg-[#F3EFEA] border border-[#EAE5DD]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
            value === o.value ? "bg-white text-stone-900 shadow-2xs" : "text-stone-500 hover:text-stone-800"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const PROSE =
  "text-sm text-stone-700 leading-relaxed break-words [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-stone-900 [&_h1]:mt-4 [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-stone-900 [&_h2]:mt-5 [&_h2]:mb-1.5 [&_h3]:font-semibold [&_h3]:text-stone-900 [&_h3]:mt-4 [&_h3]:mb-1 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_a]:text-[#B2533B] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-[#E2DDD5] [&_blockquote]:pl-3 [&_blockquote]:text-stone-500 [&_code]:font-mono [&_code]:text-xs [&_code]:bg-[#F3EFEA] [&_code]:px-1 [&_code]:rounded [&_hr]:my-4 [&_hr]:border-[#EAE5DD] [&_table]:border-collapse [&_td]:border [&_td]:border-[#EAE5DD] [&_td]:px-2 [&_th]:border [&_th]:border-[#EAE5DD] [&_th]:px-2 [&_th]:text-left";

function Preview({ markdown }: { markdown: string }) {
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  if (!markdown.trim()) return <p className="text-sm text-stone-400 italic py-6 text-center">Nothing to preview yet.</p>;
  // Sanitized above with an allow-list (no scripts, attributes or unsafe links).
  return <div className={PROSE} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function LegalDocumentsCard() {
  const { admin } = useAuth();
  const isOwner = admin?.role === "owner";

  const [type, setType] = useState<LegalType>("terms");
  const [language, setLanguage] = useState<LegalLanguage>("en");
  const [draft, setDraft] = useState<string | null>(null); // null = not edited
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [pendingSwitch, setPendingSwitch] = useState<{ type: LegalType; language: LegalLanguage } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data, error, isLoading, refetch, setData } = useApiQuery(
    (signal) => legalApi.get(type, language, signal),
    [type, language]
  );
  // While the next document loads, the hook still holds the previous one.
  const doc: LegalDoc | undefined = data && data.type === type && data.language === language ? data : undefined;

  const published = doc?.content ?? "";
  const value = draft ?? published;
  const dirty = !!doc && draft !== null && normalize(draft) !== normalize(published);
  const tooLong = value.length > MAX_LENGTH;
  const updated = formatUpdated(doc?.updatedAt ?? null);

  // Leaving the page with unpublished edits asks first.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const switchTo = (next: { type: LegalType; language: LegalLanguage }) => {
    if (next.type === type && next.language === language) return;
    if (dirty) return setPendingSwitch(next);
    applySwitch(next);
  };
  const applySwitch = (next: { type: LegalType; language: LegalLanguage }) => {
    setType(next.type);
    setLanguage(next.language);
    setDraft(null);
    setTab("edit");
    setPendingSwitch(null);
    setCopied(false);
  };

  const publish = async () => {
    setPublishing(true);
    try {
      const saved = await legalApi.publish(type, language, value);
      setData(() => saved);
      setDraft(null);
      setConfirmOpen(false);
      toast.success(`${TYPE_LABEL[type]} (${language.toUpperCase()}) published`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        toast.error("Only the owner can publish legal documents.");
        setConfirmOpen(false);
      } else {
        toastApiError(err, "Couldn't publish the document. Please try again.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const copyUrl = async () => {
    if (!doc?.publicUrl) return;
    try {
      await navigator.clipboard.writeText(doc.publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy the link.");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#EAE5DD] p-6 shadow-2xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-900 leading-tight">Terms &amp; Privacy</h2>
          <p className="text-xs text-stone-400 mt-0.5">Shown in the app and on the public pages for the store listings</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Document" options={TYPES} value={type} onChange={(t) => switchTo({ type: t, language })} />
          <Segmented label="Language" options={LANGUAGES} value={language} onChange={(l) => switchTo({ type, language: l })} />
        </div>
      </div>

      {!doc && error && !isLoading ? (
        <div className="py-10 text-center space-y-2">
          <p className="text-sm text-stone-600">{errorMessage(error, "Couldn't load the document.")}</p>
          <button type="button" onClick={refetch} className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer">
            Retry
          </button>
        </div>
      ) : !doc ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading document">
          <div className="h-4 w-48 rounded bg-stone-200/70 animate-pulse" />
          <div className="h-64 rounded-xl bg-stone-100 animate-pulse" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Status line + public URL */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-stone-500">
              {updated ? (
                <>
                  Last updated <span className="font-semibold text-stone-800">{updated}</span>
                </>
              ) : (
                <span className="text-[#9E641B] font-semibold">
                  Not written yet in {LANGUAGE_NAME[language]}
                  {language === "lt" && " — the app shows the English version"}
                </span>
              )}
              {dirty && <span className="ml-2 text-[#B2533B] font-semibold">· Unpublished changes</span>}
            </span>
            {doc.publicUrl && (
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <a
                  href={doc.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-stone-500 hover:text-stone-800 truncate max-w-72 inline-flex items-center gap-1"
                  title="Open the public page"
                >
                  {doc.publicUrl}
                  <ExternalLink className="size-3 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={copyUrl}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#E2DDD5] text-[11px] font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  aria-label="Copy the public link"
                >
                  {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </span>
            )}
          </div>

          {isOwner ? (
            <>
              <div className="flex items-center gap-4 border-b border-[#F0ECE5]">
                {(["edit", "preview"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={cn(
                      "pb-2 -mb-px text-xs font-semibold border-b-2 transition-colors cursor-pointer",
                      tab === t ? "border-stone-900 text-stone-900" : "border-transparent text-stone-400 hover:text-stone-700"
                    )}
                  >
                    {t === "edit" ? "Edit" : "Preview"}
                  </button>
                ))}
              </div>

              {tab === "edit" ? (
                <div className="space-y-1.5">
                  <textarea
                    aria-label={`${TYPE_LABEL[type]} (${LANGUAGE_NAME[language]}), Markdown`}
                    value={value}
                    onChange={(e) => setDraft(e.target.value)}
                    spellCheck
                    lang={language}
                    placeholder={"# Title\n\n## Section\n\nText with **bold**, *italic* and [links](https://romu.app)."}
                    className="w-full min-h-80 bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3.5 py-3 text-[13px] leading-relaxed font-mono text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors resize-y"
                  />
                  <div className="flex items-center justify-between text-[11px] text-stone-400">
                    <span>
                      Markdown: <code># Heading</code>, <code>**bold**</code>, <code>*italic*</code>, <code>- list</code>,{" "}
                      <code>[text](https://…)</code>. HTML is shown as text.
                    </span>
                    <span className={cn(tooLong && "text-[#D44333] font-semibold")}>
                      {value.length.toLocaleString("en-GB")} / {MAX_LENGTH.toLocaleString("en-GB")}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="min-h-80 max-h-[32rem] overflow-y-auto bg-[#FAF8F5] border border-[#EAE5DD] rounded-xl px-5 py-4">
                  <Preview markdown={value} />
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5">
                {dirty && (
                  <button
                    type="button"
                    onClick={() => setDraft(null)}
                    className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    Discard changes
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={!dirty || !normalize(value) || tooLong}
                  className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Publish
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="min-h-40 max-h-[32rem] overflow-y-auto bg-[#FAF8F5] border border-[#EAE5DD] rounded-xl px-5 py-4">
                <Preview markdown={published} />
              </div>
              <div className="bg-[#FEF7E8] border border-[#FCE3B4] rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#7A4E15]">
                <Info className="size-4 shrink-0 text-[#9E641B] mt-0.5" />
                <p className="leading-snug">Read-only. Only the owner can edit and publish legal documents.</p>
              </div>
            </>
          )}
        </div>
      )}

      {/* Publish confirmation */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[#F3EFEA] text-[#574A3D] flex items-center justify-center shrink-0">
                <Send className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Publish {TYPE_LABEL[type]} ({language.toUpperCase()})?
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  It goes live in the app and on the public page now, and the &quot;Last updated&quot; date changes to today.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={publish}
                disabled={publishing}
                className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {publishing ? "Publishing..." : "Publish"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved changes when switching document or language */}
      {pendingSwitch && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[#FDECE7] text-[#D44333] flex items-center justify-center shrink-0">
                <FileText className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">Discard unpublished changes?</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Your edits to {TYPE_LABEL[type]} ({language.toUpperCase()}) haven&apos;t been published.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSwitch(null)}
                className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => applySwitch(pendingSwitch)}
                className="px-5 py-2 rounded-full bg-[#D44333] text-white text-xs font-semibold hover:bg-[#b93a2c] transition-colors shadow-2xs cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
