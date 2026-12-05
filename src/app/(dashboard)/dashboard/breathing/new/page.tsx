"use client";

import { BreathingForm } from "@/components/romu/breathing-form";

// P3: the first save creates a draft, then opens /edit/[id] (the icon needs an id).
export default function NewBreathingPage() {
  return <BreathingForm mode="create" />;
}
