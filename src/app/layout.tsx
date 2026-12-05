import type { Metadata } from "next";
import "@fontsource/open-sauce-two/latin.css";
import "@fontsource/open-sauce-two/latin-italic.css";
import "./globals.css";
import { Toaster } from "sonner";
import { AuthProvider } from "@/components/auth/auth-provider";

export const metadata: Metadata = {
  title: "Romu - Content Studio",
  description: "Romu Content Studio Dashboard for Meditation & Breathing",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="stylesheet" href="/fonts/open-sauce-two.css" />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <Toaster
          position="top-right"
          toastOptions={{
            classNames: {
              toast:
                "!bg-card !text-foreground !border !border-card-border !rounded-xl !shadow-md",
              title: "!text-foreground !font-medium",
              description: "!text-muted-foreground",
              success: "!border-status-complete/40",
              error: "!border-status-failed/40",
              actionButton: "!bg-primary !text-primary-foreground",
              cancelButton:
                "!bg-cancel !text-cancel-foreground !border !border-cancel-border",
            },
          }}
        />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
