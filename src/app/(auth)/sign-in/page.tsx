"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/layout/auth-layout";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { safeNextPath, useAuth } from "@/components/auth/auth-provider";
import { toastApiError } from "@/lib/api/errors";

export default function SignInPage() {
  // useSearchParams (?next=) needs a Suspense boundary in Next 16.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SignInForm />
    </Suspense>
  );
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const { status, signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  // Already signed in (session restored from the cookie): go straight in.
  useEffect(() => {
    if (status === "authenticated") router.replace(nextPath);
  }, [status, nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Please fill in both email and password");
      return;
    }

    setIsLoading(true);
    try {
      const admin = await signIn(email, password, rememberMe);
      toast.success(`Welcome back${admin.name ? `, ${admin.name}` : ""}!`);
      router.replace(nextPath);
    } catch (err) {
      toastApiError(err, "Sign-in failed. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      heroQuote="A quiet place to shape every session."
      title="Sign in to the studio"
      subtitle="Admin access only. Use the account set up for Romù."
      footerHelp={
        <p>
          Trouble signing in?{" "}
          <span className="text-stone-600 font-medium hover:underline cursor-pointer">
            Contact your developer to reset access.
          </span>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email field */}
        <div className="space-y-1.5">
          <label
            htmlFor="signin-email"
            className="block text-xs font-semibold text-stone-700"
          >
            Email
          </label>
          <input
            id="signin-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-white border border-[#E2DDD5] rounded-xl px-4 py-3 text-sm text-stone-900 outline-none focus:border-[#D4704B] transition-colors shadow-2xs placeholder:text-stone-400"
            placeholder="admin@romu.app"
          />
        </div>

        {/* Password field */}
        <div className="space-y-1.5">
          <label
            htmlFor="signin-pw"
            className="block text-xs font-semibold text-stone-700"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signin-pw"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white border border-[#E2DDD5] rounded-xl pl-4 pr-11 py-3 text-sm text-stone-900 outline-none focus:border-[#D4704B] transition-colors shadow-2xs placeholder:text-stone-400"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1 cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>

        {/* Remember me & Forgot password row */}
        <div className="flex items-center justify-between text-xs pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="size-4 rounded accent-[#22201E] border-stone-300 cursor-pointer"
            />
            <span className="text-stone-600 font-medium">Keep me signed in</span>
          </label>

          <Link
            href="/forgot-password"
            className="font-semibold text-stone-800 hover:text-[#D4704B] transition-colors"
          >
            Forgot password?
          </Link>
        </div>

        {/* Submit button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#22201E] text-white py-3.5 rounded-full text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            {isLoading ? "Signing in..." : "Sign in"}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
