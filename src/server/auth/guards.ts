import "server-only";
import { redirect } from "next/navigation";
import { UserRoleType } from "@/generated/prisma/client";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { getSessionUser, type SessionUser } from "./session";

export async function requireApiAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError("Please sign in to continue");
  return user;
}

export async function requireApiAdmin(permission?: string): Promise<SessionUser> {
  const user = await requireApiAuth();
  if (user.roleType !== UserRoleType.ADMIN || !user.adminRoleName) {
    throw new ForbiddenError("Administrator access required");
  }
  if (permission && !user.permissions.includes(permission)) {
    throw new ForbiddenError(`Missing required permission: ${permission}`);
  }
  return user;
}

export async function requirePageAuth(redirectTo = "/login"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(redirectTo);
  return user;
}

export async function requirePageAdmin(permission?: string | string[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.roleType !== UserRoleType.ADMIN || !user.adminRoleName) {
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
  return user;
}
