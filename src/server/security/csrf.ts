import "server-only";
import type { NextRequest } from "next/server";
import { ForbiddenError } from "@/lib/errors";

export function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  if (!origin) return;

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return;

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new ForbiddenError("Cross-origin mutation blocked by CSRF policy");
    }
  } catch (error) {
    if (error instanceof ForbiddenError) throw error;
    throw new ForbiddenError("Invalid request origin");
  }
}
