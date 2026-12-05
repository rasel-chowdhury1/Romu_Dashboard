import React from "react";
import Image from "next/image";
import AllImages from "@/assets/AllImages";

// Full-page loader (route loading and the auth gate while the session is restored).
export function LoadingScreen({ label = "Loading Romu..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center min-h-screen bg-[#F7F5F0]">
      <div className="text-center space-y-4">
        {/* Logo */}
        <div className="flex justify-center">
          <Image
            src={AllImages.logo}
            alt="Romu"
            width={100}
            height={46}
            className="h-auto object-contain"
            priority
          />
        </div>

        {/* Text */}
        <p className="text-stone-500 text-xs font-medium tracking-wide">{label}</p>

        {/* Spinner */}
        <div className="flex justify-center">
          <div className="w-5 h-5 border-2 border-[#D4704B] border-t-transparent rounded-full animate-spin"></div>
        </div>
      </div>
    </div>
  );
}
