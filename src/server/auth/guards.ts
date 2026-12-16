import "server-only";
import { redirect } from "next/navigation";
import { UserRoleType } from "@/generated/prisma/client";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { getSessionUser, type SessionUser } from "./session";

export type AdminSessionUser = SessionUser & {
  salonId: string;
  adminRoleName: string;
};

export function isSuperAdminUser(user: Pick<SessionUser, "roleType" | "adminRoleName">): boolean {
  return user.roleType === UserRoleType.ADMIN && user.adminRoleName === "SUPER_ADMIN";
}

export async function requireApiAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError("Please sign in to continue");
  return user;
}

export async function requireApiAdmin(permission?: string): Promise<AdminSessionUser> {
  const user = await requireApiAuth();
  if (user.roleType !== UserRoleType.ADMIN || !user.adminRoleName || !user.salonId) {
    throw new ForbiddenError("Administrator access required");
  }
  if (permission && !user.permissions.includes(permission)) {
    throw new ForbiddenError(`Missing required permission: ${permission}`);
  }
  return user as AdminSessionUser;
}

export async function requireApiSuperAdmin(): Promise<AdminSessionUser> {
  const user = await requireApiAdmin("settings:manage");
  if (!isSuperAdminUser(user)) {
    throw new ForbiddenError(
      "Only Super Admin can change business type or gender category visibility",
    );
  }
  return user;
}

export async function requirePageAuth(redirectTo = "/login"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(redirectTo);
  return user;
}

export async function requirePageAdmin(
  permission?: string | string[],
): Promise<AdminSessionUser> {
  const user = await getSessionUser();
  if (!user || user.roleType !== UserRoleType.ADMIN || !user.adminRoleName || !user.salonId) {
    redirect("/admin/login");
  }
  if (permission) {
    const allowed = Array.isArray(permission)
      ? permission.some((p) => user.permissions.includes(p))
      : user.permissions.includes(permission);
    if (!allowed) {
      const code = Array.isArray(permission) ? permission[0] : permission;
      redirect(`/admin?denied=${encodeURIComponent(code)}`);
    }
  }
  return user as AdminSessionUser;
}
