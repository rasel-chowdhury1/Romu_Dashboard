"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Music2,
  Folder,
  Users,
  CreditCard,
  SunMedium,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/auth-provider";

import Image from "next/image";
import AllImages from "@/assets/AllImages";

type NavGroup = {
  title: string;
  items: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    href: string;
    ownerOnly?: boolean; // hidden for editors (the API answers 403 too)
  }[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    title: "CONTENT",
    items: [
      { label: "Overview", icon: LayoutGrid, href: "/dashboard/overview" },
      {
        label: "Meditation & Breathing",
        icon: Music2,
        href: "/dashboard/meditation",
      },
      { label: "Categories", icon: Folder, href: "/dashboard/categories" },
    ],
  },
  {
    title: "PEOPLE",
    items: [{ label: "Users", icon: Users, href: "/dashboard/users" }],
  },
  {
    title: "REVENUE",
    items: [{ label: "Earnings", icon: CreditCard, href: "/dashboard/earnings", ownerOnly: true }],
  },
  {
    title: "SYSTEM",
    items: [{ label: "Settings", icon: SunMedium, href: "/dashboard/settings" }],
  },
];

function isItemActive(pathname: string, href: string) {
  if (href === "/dashboard/overview") {
    return pathname === "/dashboard/overview" || pathname === "/dashboard";
  }
  // The breathing editor lives under /dashboard/breathing but belongs to this list.
  if (href === "/dashboard/meditation" && pathname.startsWith("/dashboard/breathing/")) return true;
  return pathname === href || pathname.startsWith(href + "/");
}

export function AppSidebar() {
  const { state, toggleSidebar } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = usePathname();
  const { admin, signOut } = useAuth();
  const [signingOut, setSigningOut] = React.useState(false);
  const displayName = admin?.name || admin?.email || "";
  const initial = (displayName.charAt(0) || "A").toUpperCase();

  // AuthGate sends the admin to /sign-in once the session is cleared.
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
  };

  return (
    <Sidebar className="sticky top-0 bg-white border-r border-[#EFEBE4]">
      {/* Brand Header with Close/Open Option */}
      <SidebarHeader
        className={cn(
          "pt-5 pb-3 px-4 border-b-0 h-auto",
          collapsed && "px-2 items-center justify-center pt-4"
        )}
      >
        {collapsed ? (
          /* Collapsed Mode: Small Logo that transforms into Open Sidebar button on hover */
          <button
            onClick={toggleSidebar}
            className="relative group size-10 flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-[#F6F3EE] active:scale-95 transition-all cursor-pointer"
            title="Open sidebar"
            aria-label="Open sidebar"
          >
            {/* Small Logo by default */}
            <div className="flex items-center justify-center transition-all duration-200 group-hover:opacity-0 group-hover:scale-75">
              <Image
                src={AllImages.logo}
                alt="Romu logo"
                width={96}
                height={44}
                priority
                className="w-7 h-auto object-contain"
              />
            </div>

            {/* Open icon that takes the place of the logo on hover */}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 transition-all duration-200 text-stone-700">
              <PanelLeftOpen className="size-5" />
            </div>
          </button>
        ) : (
          /* Expanded Mode: Full Logo on Left, Close Button on Top Right */
          <div className="flex items-center justify-between w-full">
            <Link
              href="/dashboard/overview"
              className="block focus:outline-none"
              title="Romu Studio"
            >
              <Image
                src={AllImages.logo}
                alt="Romu logo"
                width={96}
                height={44}
                priority
                className="w-[96px] h-auto object-contain transition-all"
              />
            </Link>

            <button
              onClick={toggleSidebar}
              className="size-8 flex items-center justify-center rounded-lg text-stone-400 hover:text-stone-800 hover:bg-[#F6F3EE] active:scale-95 transition-all cursor-pointer shrink-0"
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <PanelLeftClose className="size-4" />
            </button>
          </div>
        )}
      </SidebarHeader>

      {/* Nav Content */}
      <SidebarContent className="px-3 py-2 space-y-6">
        {NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.ownerOnly || admin?.role === "owner") }))
          .filter((g) => g.items.length > 0)
          .map((group) => (
          <div key={group.title} className="space-y-1.5">
            {!collapsed && (
              <p className="px-3 text-[11px] font-bold tracking-[0.12em] text-stone-400 uppercase">
                {group.title}
              </p>
            )}
            <SidebarMenu>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(pathname, item.href);

                return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                    >
                      <Link href={item.href}>
                        <Icon className={cn("size-4 shrink-0", active ? "text-stone-900" : "text-stone-500")} />
                        {!collapsed && (
                          <span className={cn("truncate", active ? "text-stone-900 font-semibold" : "text-stone-600 font-medium")}>
                            {item.label}
                          </span>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </div>
        ))}
      </SidebarContent>

      {/* Footer Profile */}
      <SidebarFooter className="p-3">
        <div
          className={cn(
            "flex items-center gap-3 bg-[#F6F3EE] p-2 rounded-2xl border border-stone-200/50",
            collapsed && "flex-col p-1.5"
          )}
        >
          <div className="size-9 rounded-full bg-[#EBDCCB] text-[#574A3D] flex items-center justify-center font-semibold text-sm shrink-0">
            {initial}
          </div>

          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="truncate text-sm font-semibold text-stone-900 leading-tight">
                {admin?.name || "Admin"}
              </p>
              <p className="truncate text-xs text-stone-500">
                {admin?.email}
              </p>
            </div>
          )}

          <button
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex shrink-0 items-center justify-center rounded-lg p-1.5 text-stone-400 hover:text-stone-800 transition-colors cursor-pointer disabled:opacity-50"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
