import { AppSidebar } from "@/components/layout/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AuthGate } from "@/components/auth/auth-gate";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate>
      <SidebarProvider defaultOpen={true}>
        <AppSidebar />

        <SidebarInset className="bg-[#F7F5F0] min-h-screen">
          <main className="flex-1 min-w-0">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </AuthGate>
  );
}
