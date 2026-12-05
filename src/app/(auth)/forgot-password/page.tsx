"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { authApi } from "@/lib/api/auth";
import { toastApiError } from "@/lib/api/errors";

// Decision B1: the backend emails a single-use reset link
// ({STUDIO_URL}/reset-password?token=…, valid 30 minutes).
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      toast.error("Please enter a valid email address");
      return;
    }

    setIsLoading(true);
    try {
      await authApi.forgotPassword(email);
      setSentTo(email.trim());
    } catch (err) {
      toastApiError(err, "Couldn't send the reset link. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const backToSignIn = (
    <Link
      href="/sign-in"
      className="inline-flex items-center gap-1.5 font-semibold text-stone-700 hover:text-[#D4704B] transition-colors"
    >
      <ArrowLeft className="size-3.5" />
      Back to sign in
    </Link>
  );

  if (sentTo) {
    return (
      <AuthLayout
        heroQuote="Regain access to your content studio."
        title="Check your email"
        subtitle={`If ${sentTo} belongs to a studio account, we've sent it a link to reset your password. The link works once and expires in 30 minutes.`}
        footerHelp={backToSignIn}
      >
        <div className="space-y-4">
          <p className="text-xs text-stone-500">
            Didn&apos;t get it? Check your spam folder, or send it again. Only the newest link works:
            sending a new one cancels the earlier links.
          </p>
          <button
            type="button"
            onClick={() => setSentTo(null)}
            className="w-full bg-white border border-[#E2DDD5] text-stone-800 py-3.5 rounded-full text-xs font-semibold hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
          >
            Send another link
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      heroQuote="Regain access to your content studio."
      title="Forgot password"
      subtitle="Enter your admin email and we'll send you a link to reset your password."
      footerHelp={backToSignIn}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email field */}
        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="block text-xs font-semibold text-stone-700"
          >
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-white border border-[#E2DDD5] rounded-xl px-4 py-3 text-sm text-stone-900 outline-none focus:border-[#D4704B] transition-colors shadow-2xs placeholder:text-stone-400"
            placeholder="admin@romu.app"
          />
        </div>

        {/* Submit button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#22201E] text-white py-3.5 rounded-full text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            {isLoading ? "Sending link..." : "Send reset link"}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
