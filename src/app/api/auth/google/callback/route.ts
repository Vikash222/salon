import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { UserRoleType } from "@/generated/prisma/client";
import { clientEnv } from "@/lib/env";
import { createSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";
import { getEffectiveGoogleOAuthConfig } from "@/server/services/integration-config.service";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const cookieStore = await cookies();
  const rawState = cookieStore.get("google_oauth_state")?.value;
  cookieStore.delete("google_oauth_state");

  if (!code || !state || !rawState) {
    return NextResponse.redirect(new URL("/login?error=google_cancelled", request.url));
  }

  let parsedState: { state: string; codeVerifier: string; nextUrl: string };
  try {
    parsedState = JSON.parse(rawState);
  } catch {
    return NextResponse.redirect(new URL("/login?error=google_state_invalid", request.url));
  }

  if (parsedState.state !== state) {
    return NextResponse.redirect(new URL("/login?error=google_state_mismatch", request.url));
  }

  const google = await getEffectiveGoogleOAuthConfig();
  if (!google.isConfigured) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", request.url));
  }

  const redirectUri = `${clientEnv.NEXT_PUBLIC_APP_URL}/api/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: parsedState.codeVerifier,
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(new URL("/login?error=google_token_failed", request.url));
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return NextResponse.redirect(new URL("/login?error=google_token_missing", request.url));
  }

  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!profileRes.ok) {
    return NextResponse.redirect(new URL("/login?error=google_profile_failed", request.url));
  }

  const profile = (await profileRes.json()) as {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!profile.email || !profile.email_verified) {
    return NextResponse.redirect(new URL("/login?error=google_email_unverified", request.url));
  }

  const email = profile.email.toLowerCase();
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: profile.name?.trim() || email.split("@")[0],
        avatarUrl: profile.picture ?? null,
        roleType: UserRoleType.CUSTOMER,
        emailVerifiedAt: new Date(),
        customerProfile: { create: {} },
      },
    });
  } else if (!user.isActive) {
    return NextResponse.redirect(new URL("/login?error=account_disabled", request.url));
  } else {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        avatarUrl: user.avatarUrl ?? profile.picture ?? null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  await createSession(user.id);
  await recordAuditLog({
    actorUserId: user.id,
    action: "auth.google_login",
    entityType: "user",
    entityId: user.id,
  });

  const safeNext = parsedState.nextUrl.startsWith("/") ? parsedState.nextUrl : "/my-bookings";
  return NextResponse.redirect(new URL(safeNext, request.url));
}
