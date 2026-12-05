"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BreathingForm } from "@/components/romu/breathing-form";
import { useApiQuery } from "@/hooks/use-api-query";
import { practicesApi } from "@/lib/api/practices";
import { ApiError, errorMessage } from "@/lib/api/errors";

// P2 load → P4 save / P5 delete (the form). Icon upload: P9.
export default function EditBreathingPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";

  const detail = useApiQuery((signal) => practicesApi.get(id, signal), [id]);
  const practice = detail.data?.id === id ? detail.data : undefined;

  // A meditation opened on this route goes to its own editor.
  useEffect(() => {
    if (practice?.type === "meditation") router.replace(`/dashboard/meditation/edit/${practice.id}`);
  }, [practice, router]);

  // 404 (unknown or deleted) and 400 (malformed id) both mean "no such practice".
  const notFound = detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.status === 400);

  if (detail.error && !practice) {
    return (
      <div className="p-8 max-w-5xl mx-auto space-y-4">
        <Link
          href="/dashboard/meditation?tab=breathing"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          Meditation & Breathing
        </Link>
        <div className="bg-white rounded-2xl border border-[#EAE5DD] p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-stone-900">
            {notFound ? "This breathing exercise doesn't exist or was deleted." : errorMessage(detail.error, "Couldn't load this breathing exercise.")}
          </p>
          {notFound ? (
            <Link href="/dashboard/meditation?tab=breathing" className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37]">
              Back to the list
            </Link>
          ) : (
            <button
              type="button"
              onClick={detail.refetch}
              className="text-xs font-semibold text-[#D4704B] hover:text-[#b85b37] cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!practice || practice.type !== "breathing") return <EditSkeleton />;

  return <BreathingForm key={practice.id} mode="edit" practice={practice} />;
}

function EditSkeleton() {
  const block = "bg-white rounded-2xl border border-[#EAE5DD] animate-pulse";
  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6" aria-busy="true">
      <div className="space-y-2">
        <div className="h-3 w-48 rounded bg-stone-200/70 animate-pulse" />
        <div className="h-8 w-80 rounded bg-stone-200/70 animate-pulse" />
        <div className="h-3 w-32 rounded bg-stone-200/70 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-8 space-y-6">
          <div className={`${block} h-80`} />
          <div className={`${block} h-32`} />
          <div className={`${block} h-40`} />
        </div>
        <div className="md:col-span-4 space-y-6">
          <div className={`${block} h-28`} />
          <div className={`${block} h-36`} />
          <div className={`${block} h-36`} />
        </div>
      </div>
    </div>
  );
}
