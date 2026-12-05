"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Admin } from "@/types/api";
import { authApi } from "@/lib/api/auth";
import { setAccessToken, setSessionEndedHandler } from "@/lib/api/client";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
// Why the admin is signed out: their own action, or the session ended.
export type SignedOutReason = "signed_out" | "expired" | null;

interface AuthContextValue {
  status: AuthStatus;
  admin: Admin | null;
  signedOutReason: SignedOutReason;
  signIn: (email: string, password: string, keepSignedIn: boolean) => Promise<Admin>;
  signOut: () => Promise<void>;
  updateAdmin: (admin: Admin) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Restores the session from the refresh cookie on page load and owns the
// signed-in admin. The access token itself lives in lib/api/client (memory).
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [signedOutReason, setSignedOutReason] = useState<SignedOutReason>(null);

  useEffect(() => {
    let cancelled = false;

    // A request needed a session and refresh failed (expired, revoked, deactivated).
    setSessionEndedHandler(() => {
      setAccessToken(null);
      setAdmin((current) => {
        if (current) toast.error("Your session has ended. Please sign in again.");
        return null;
      });
      setSignedOutReason("expired");
      setStatus("unauthenticated");
    });

    authApi
      .refresh()
      .then((session) => {
        if (cancelled) return;
        if (session) {
          setAdmin(session.admin);
          setStatus("authenticated");
        } else {
          setStatus("unauthenticated");
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("unauthenticated");
      });

    return () => {
      cancelled = true;
      setSessionEndedHandler(null);
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string, keepSignedIn: boolean) => {
    const signedIn = await authApi.login(email, password, keepSignedIn);
    setAdmin(signedIn);
    setSignedOutReason(null);
    setStatus("authenticated");
    return signedIn;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Local sign-out still happens; the server session expires on its own.
    }
    setAdmin(null);
    setSignedOutReason("signed_out");
    setStatus("unauthenticated");
  }, []);

  const updateAdmin = useCallback((next: Admin) => setAdmin(next), []);

  const value = useMemo(
    () => ({ status, admin, signedOutReason, signIn, signOut, updateAdmin }),
    [status, admin, signedOutReason, signIn, signOut, updateAdmin],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// Only same-app dashboard paths are allowed as a post-sign-in target.
export const safeNextPath = (next: string | null | undefined, fallback = "/dashboard/overview") =>
  next && next.startsWith("/dashboard") && !next.startsWith("//") ? next : fallback;
