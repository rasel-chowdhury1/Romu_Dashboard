"use client";

import { MeditationForm } from "@/components/romu/meditation-form";

// P3: the first save creates a draft, then opens /edit/[id] (uploads need an id).
export default function NewMeditationPage() {
  return <MeditationForm mode="create" />;
}
