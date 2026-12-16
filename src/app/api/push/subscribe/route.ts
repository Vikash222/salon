import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";

const subscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    const input = subscriptionSchema.parse(await request.json());

    await prisma.pushSubscription.upsert({
      where: { endpoint: input.endpoint },
      update: {
        userId: user?.id ?? null,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
      },
      create: {
        userId: user?.id ?? null,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
      },
    });

    return NextResponse.json({ subscribed: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { endpoint } = z.object({ endpoint: z.string().url() }).parse(await request.json());
    await prisma.pushSubscription.deleteMany({ where: { endpoint } });
    return NextResponse.json({ unsubscribed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
