import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { destroySession } from "@/server/auth/session";

export async function POST() {
  try {
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
