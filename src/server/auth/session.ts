import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { UserRoleType } from "@/generated/prisma/client";
import { prisma } from "@/server/db/prisma";
import { sha256Hex } from "./password";

export const SESSION_COOKIE_NAME = "salon_session";
const SESSION_TTL_DAYS = 14;

export interface SessionUser {
  id: string;
  sessionId: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  roleType: UserRoleType;
  salonId: string | null;
  adminRoleName: string | null;
  permissions: string[];
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const reqHeaders = await headers();
  const userAgent = reqHeaders.get("user-agent")?.slice(0, 240) ?? null;
  const ipAddress =
    reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    reqHeaders.get("x-real-ip") ??
    null;

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      userAgent,
      ipAddress,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return { token, expiresAt };
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: sha256Hex(rawToken) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256Hex(rawToken) },
    include: {
      user: {
        include: {
          adminUser: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session || session.expiresAt <= new Date() || !session.user.isActive) {
    if (session && session.expiresAt <= new Date()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    }
    return null;
  }

  const adminUser = session.user.adminUser;
  return {
    id: session.user.id,
    sessionId: session.id,
    name: session.user.name,
    email: session.user.email,
    phone: session.user.phone,
    avatarUrl: session.user.avatarUrl,
    roleType: session.user.roleType,
    salonId: adminUser?.salonId ?? null,
    adminRoleName: adminUser?.role.name ?? null,
    permissions: adminUser?.role.permissions.map((rp) => rp.permission.key) ?? [],
  };
}
