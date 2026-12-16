import { type ReactNode, Suspense } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageAdmin } from "@/server/auth/guards";

export default function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <Skeleton className="h-[80vh] rounded-2xl" />
        </div>
      }
    >
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: ReactNode }) {
  const admin = await requirePageAdmin();
  return (
    <AdminShell
      adminName={admin.name}
      adminRole={admin.adminRoleName ?? "Admin"}
      permissions={admin.permissions}
    >
      {children}
    </AdminShell>
  );
}
