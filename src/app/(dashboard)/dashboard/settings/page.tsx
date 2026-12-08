"use client";

import React, { useState } from "react";
import {
  Eye,
  EyeOff,
  LogOut,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";
import { settingsApi } from "@/lib/api/settings";
import { toastApiError } from "@/lib/api/errors";
import { formatLastSignIn } from "@/lib/format-date";
import { SubscriptionPlansCard } from "@/components/romu/subscription-plans-card";
import { LegalDocumentsCard } from "@/components/romu/legal-documents-card";
import type { UpdateProfileInput } from "@/types/api";

export default function SettingsPage() {
  const { admin, signOut, updateAdmin } = useAuth();

  // Profile Form States (AuthGate renders this page only once the admin is loaded)
  const [profileName, setProfileName] = useState(admin?.name ?? "");
  const [profileEmail, setProfileEmail] = useState(admin?.email ?? "");
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Decision B2: changing the email asks for the current password in a dialog.
  const [emailPasswordOpen, setEmailPasswordOpen] = useState(false);
  const [emailPassword, setEmailPassword] = useState("");
  const [showEmailPassword, setShowEmailPassword] = useState(false);

  // Password Form States
  const [currentPassword, setCurrentPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Sign out confirmation modal
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const lastSignIn = formatLastSignIn(admin?.lastLoginAt, admin?.lastLoginCity);

  // Password strength calculation
  const getPasswordStrength = () => {
    let score = 0;
    if (newPassword.length >= 8) score++;
    if (/[0-9]/.test(newPassword) && /[a-zA-Z]/.test(newPassword)) score++;
    if (newPassword.length >= 10 && /[^a-zA-Z0-9]/.test(newPassword)) score++;
    return score;
  };
  const strengthScore = getPasswordStrength();

  // Handlers
  const saveProfile = async (input: UpdateProfileInput) => {
    setIsSavingProfile(true);
    try {
      const updated = await settingsApi.updateProfile(input);
      updateAdmin(updated);
      setProfileName(updated.name);
      setProfileEmail(updated.email);
      setEmailPasswordOpen(false);
      setEmailPassword("");
      toast.success("Profile updated successfully");
    } catch (err) {
      toastApiError(err, "Couldn't update your profile. Please try again.");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const name = profileName.trim();
    const email = profileEmail.trim().toLowerCase();
    if (!name) {
      toast.error("Name cannot be empty");
      return;
    }
    if (name.length > 100) {
      toast.error("Name must be at most 100 characters");
      return;
    }
    if (!email.includes("@")) {
      toast.error("Please enter a valid email address");
      return;
    }

    const nameChanged = name !== admin?.name;
    const emailChanged = email !== admin?.email;
    if (!nameChanged && !emailChanged) {
      toast("No changes to save");
      return;
    }
    if (emailChanged) {
      setEmailPasswordOpen(true); // confirm with the current password (B2)
      return;
    }
    void saveProfile({ name });
  };

  const handleConfirmEmailChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPassword) {
      toast.error("Please enter your current password");
      return;
    }
    const name = profileName.trim();
    void saveProfile({
      ...(name !== admin?.name && { name }),
      email: profileEmail.trim().toLowerCase(),
      currentPassword: emailPassword,
    });
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Please enter your current password");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword.length > 128) {
      toast.error("New password must be at most 128 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    setIsUpdatingPassword(true);
    try {
      // Keeps this browser signed in (fresh token); other sessions are signed out.
      await settingsApi.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated. Other devices were signed out.");
    } catch (err) {
      toastApiError(err, "Couldn't update your password. Please try again.");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // AuthGate sends the admin to /sign-in once the session is cleared.
  const handleSignOut = async () => {
    setIsSigningOut(true);
    await signOut();
    toast.success("Signed out successfully");
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* 1. Page Header */}
      <div>
        <span className="text-xs font-semibold tracking-wider text-stone-400 uppercase">
          System / Settings
        </span>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-stone-900 mt-0.5">
          Settings
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Your admin account, the app&apos;s subscription plans and its legal documents.
        </p>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* ================= Left Column: Profile & Password (7 cols) ================= */}
        <div className="md:col-span-7 space-y-6">
          {/* Card: Your profile */}
          <div className="bg-white rounded-2xl border border-[#EAE5DD] p-6 shadow-2xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-stone-900">Your profile</h2>
              <div className="size-11 rounded-full bg-[#EBDCCB] text-[#574A3D] flex items-center justify-center font-bold text-base shrink-0 shadow-2xs">
                {profileName.charAt(0) || "A"}
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-name"
                  className="block text-xs text-stone-600 font-medium"
                >
                  Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-email"
                  className="block text-xs text-stone-600 font-medium"
                >
                  Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                />
                <p className="text-xs text-stone-400">
                  Used to sign in to the studio.
                </p>
              </div>

              {/* Save profile button */}
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  {isSavingProfile ? "Saving..." : "Save profile"}
                </button>
              </div>
            </form>
          </div>

          {/* Card: Change password */}
          <div className="bg-white rounded-2xl border border-[#EAE5DD] p-6 shadow-2xs space-y-5">
            <h2 className="text-base font-bold text-stone-900">Change password</h2>

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              {/* Current password */}
              <div className="space-y-1.5">
                <label
                  htmlFor="current-pw"
                  className="block text-xs text-stone-600 font-medium"
                >
                  Current password
                </label>
                <div className="relative">
                  <input
                    id="current-pw"
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowCurrentPassword(!showCurrentPassword)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1"
                    aria-label="Toggle password visibility"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* New password & Confirm password row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* New password */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-pw"
                    className="block text-xs text-stone-600 font-medium"
                  >
                    New password
                  </label>
                  <div className="relative">
                    <input
                      id="new-pw"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1"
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

                {/* Confirm new password */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-pw"
                    className="block text-xs text-stone-600 font-medium"
                  >
                    Confirm new password
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-pw"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1"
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

              {/* Update password button */}
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isUpdatingPassword}
                  className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  {isUpdatingPassword ? "Updating..." : "Update password"}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* ================= Right Column: Subscription Plans (5 cols, read-only, B3) ================= */}
        <SubscriptionPlansCard />
      </div>

      {/* Terms & Privacy (B9): Markdown, EN/LT, owner publishes */}
      <LegalDocumentsCard />

      {/* 3. Bottom Row: Signed In & Sign out Card */}
      <div className="bg-white rounded-2xl border border-[#EAE5DD] p-4.5 flex items-center justify-between shadow-2xs">
        <div>
          <p className="text-xs font-semibold text-stone-900">
            Signed in as {admin?.email}
          </p>
          {lastSignIn && (
            <p className="text-[11px] text-stone-400 mt-0.5">{lastSignIn}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowSignOutModal(true)}
          className="px-5 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors shadow-2xs cursor-pointer"
        >
          Sign out
        </button>
      </div>

      {/* 4. Sign Out Confirmation Modal */}
      {showSignOutModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[#FDECE7] text-[#D44333] flex items-center justify-center shrink-0">
                <LogOut className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">Sign out</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Are you sure you want to sign out of Romu?
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowSignOutModal(false)}
                className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isSigningOut}
                className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {isSigningOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Confirm email change with the current password (decision B2) */}
      {emailPasswordOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-2xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmEmailChange}
            className="bg-white rounded-2xl border border-[#EAE5DD] shadow-xl w-full max-w-sm p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[#F3EFEA] text-[#574A3D] flex items-center justify-center shrink-0">
                <KeyRound className="size-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900">Confirm email change</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Enter your current password to sign in with {profileEmail.trim().toLowerCase()}.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email-change-pw" className="block text-xs text-stone-600 font-medium">
                Current password
              </label>
              <div className="relative">
                <input
                  id="email-change-pw"
                  type={showEmailPassword ? "text" : "password"}
                  autoFocus
                  autoComplete="current-password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E2DDD5] rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-stone-900 outline-none focus:border-[#D4704B] focus:bg-white transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPassword(!showEmailPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 transition-colors p-1"
                  aria-label="Toggle password visibility"
                >
                  {showEmailPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0ECE5] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setEmailPasswordOpen(false);
                  setEmailPassword("");
                }}
                className="px-4 py-2 rounded-full border border-[#E2DDD5] bg-white text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="px-5 py-2 rounded-full bg-[#22201E] text-white text-xs font-semibold hover:bg-[#383430] transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {isSavingProfile ? "Saving..." : "Change email"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
