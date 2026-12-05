"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { authApi } from "@/lib/api/auth";
import { ApiError, toastApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

export default function ResetPasswordPage() {
  // useSearchParams (?token=) needs a Suspense boundary in Next 16.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ResetPasswordForm />
    </Suspense>
  );
}

const backToSignIn = (
  <Link
    href="/sign-in"
    className="inline-flex items-center gap-1.5 font-semibold text-stone-700 hover:text-[#D4704B] transition-colors"
  >
    <ArrowLeft className="size-3.5" />
    Back to sign in
  </Link>
);

// Opened from the emailed link: /reset-password?token=… (decision B1).
function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [linkInvalid, setLinkInvalid] = useState(token.length < 20);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Password strength calculation
  const getPasswordStrength = () => {
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (/[0-9]/.test(newPassword) && /[a-zA-Z]/.test(newPassword)) score++;
    if (newPassword.length >= 10 && /[^a-zA-Z0-9]/.test(newPassword)) score++;
    return score;
  };
  const strengthScore = getPasswordStrength();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (newPassword.length > 128) {
      toast.error("Password must be at most 128 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    setIsLoading(true);
    try {
      const message = await authApi.resetPassword(token, newPassword);
      toast.success(message || "Password updated. Sign in with your new password.");
      router.replace("/sign-in");
    } catch (err) {
      // 400: used, expired or unknown link
      if (err instanceof ApiError && err.status === 400 && err.message !== "Validation Error") {
        setLinkInvalid(true);
      }
      toastApiError(err, "Couldn't reset the password. Please try again.");
      setIsLoading(false);
    }
  };

  if (linkInvalid) {
    return (
      <AuthLayout
        heroQuote="Create a new strong password for your studio account."
        title="Link expired"
        subtitle="This reset link was already used, has expired, or was replaced by a newer one. Use the link in your most recent email, or request a new one: links work once, for 30 minutes."
        footerHelp={backToSignIn}
      >
        <Link
          href="/forgot-password"
          className="block w-full text-center bg-[#22201E] text-white py-3.5 rounded-full text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs"
        >
          Request a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      heroQuote="Create a new strong password for your studio account."
      title="Reset password"
      subtitle="Enter your new password below. Make sure it's at least 8 characters."
      footerHelp={backToSignIn}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* New password */}
        <div className="space-y-1.5">
          <label
            htmlFor="reset-new-pw"
            className="block text-xs font-semibold text-stone-700"
          >
            New password
          </label>
          <div className="relative">
            <input
              id="reset-new-pw"
              type={showNewPassword ? "text" : "password"}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-white border border-[#E2DDD5] rounded-xl pl-4 pr-11 py-3 text-sm text-stone-900 outline-none focus:border-[#D4704B] transition-colors shadow-2xs placeholder:text-stone-400"
              placeholder="Enter new password"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1 cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showNewPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>

        {/* Confirm password */}
        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-pw"
            className="block text-xs font-semibold text-stone-700"
          >
            Confirm new password
          </label>
          <div className="relative">
            <input
              id="reset-confirm-pw"
              type={showConfirmPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-white border border-[#E2DDD5] rounded-xl pl-4 pr-11 py-3 text-sm text-stone-900 outline-none focus:border-[#D4704B] transition-colors shadow-2xs placeholder:text-stone-400"
              placeholder="Re-enter new password"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1 cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showConfirmPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>

        {/* Password strength progress bar */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-3 gap-2 h-1.5">
            <div
              className={cn(
                "rounded-full transition-colors",
                strengthScore >= 1 ? "bg-[#5B9B78]" : "bg-stone-200"
              )}
            />
            <div
              className={cn(
                "rounded-full transition-colors",
                strengthScore >= 2 ? "bg-[#5B9B78]" : "bg-stone-200"
              )}
            />
            <div
              className={cn(
                "rounded-full transition-colors",
                strengthScore >= 3 ? "bg-[#5B9B78]" : "bg-stone-200"
              )}
            />
          </div>
          <p className="text-xs text-stone-400">
            At least 8 characters. Add a number to make it stronger.
          </p>
        </div>

        {/* Submit button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#22201E] text-white py-3.5 rounded-full text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            {isLoading ? "Updating password..." : "Reset password"}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
