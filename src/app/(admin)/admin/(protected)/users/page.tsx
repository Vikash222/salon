import { AdminUsersClient } from "@/components/admin/admin-users-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminUsersPage() {
  const admin = await requirePageAdmin("users:manage");
  const [admins, roles] = await Promise.all([
    prisma.adminUser.findMany({
      where: { salonId: admin.salonId },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true } },
        role: { select: { name: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.role.findMany({ select: { id: true, name: true, description: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin Users &amp; RBAC</h1>
        <p className="text-xs text-muted-foreground">Manage staff roles, permissions, and account access.</p>
      </div>
      <AdminUsersClient admins={admins} roles={roles} />
    </div>
  );
}
