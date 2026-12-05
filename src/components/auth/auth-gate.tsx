"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingScreen } from "@/components/layout/loading-screen";
import { useAuth } from "./auth-provider";

// Protects /dashboard/*: renders children only with a live session. Otherwise
// sends the admin to /sign-in (with ?next= when the session ended on its own).
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, signedOutReason } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status !== "unauthenticated") return;
    router.replace(
      signedOutReason === "signed_out" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(pathname)}`,
    );
  }, [status, signedOutReason, pathname, router]);

  if (status !== "authenticated") return <LoadingScreen />;
  return <>{children}</>;
}
