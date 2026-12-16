import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { getRazorpayClient } from "@/server/integrations/razorpay";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";
import {
  getMaskedIntegrationSettings,
  saveIntegrationSettings,
} from "@/server/services/integration-config.service";
import { sendEmailNotification } from "@/server/services/notification.service";

const integrationsUpdateSchema = z.object({
  razorpay: z
    .object({
      enabled: z.boolean(),
      keyId: z.string().trim().optional(),
      keySecret: z.string().trim().optional(),
      webhookSecret: z.string().trim().optional(),
    })
    .optional(),
  smtp: z
    .object({
      host: z.string().trim().optional(),
      port: z.coerce.number().int().positive().max(65535).optional(),
      user: z.string().trim().optional(),
      pass: z.string().trim().optional(),
      from: z.string().trim().optional(),
    })
    .optional(),
  cloudinary: z
    .object({
      cloudName: z.string().trim().optional(),
      apiKey: z.string().trim().optional(),
      apiSecret: z.string().trim().optional(),
    })
    .optional(),
  google: z
    .object({
      clientId: z.string().trim().optional(),
      clientSecret: z.string().trim().optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const admin = await requireApiAdmin("settings:manage");
    const masked = await getMaskedIntegrationSettings(admin.salonId);
    return NextResponse.json(masked);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireApiAdmin("settings:manage");
    const input = integrationsUpdateSchema.parse(await request.json());

    const masked = await saveIntegrationSettings(input, admin.salonId);

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "settings.integration_secrets_updated",
      entityType: "setting",
      entityId: "integrations_vault",
      metadata: {
        updatedRazorpay: Boolean(input.razorpay),
        updatedSmtp: Boolean(input.smtp),
        updatedCloudinary: Boolean(input.cloudinary),
      },
    });

    revalidateTag("settings", { expire: 0 });
    return NextResponse.json(masked);
  } catch (error) {
    return handleApiError(error);
  }
}

const testActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("test_email"), to: z.string().email() }),
  z.object({ action: z.literal("test_razorpay") }),
]);

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireApiAdmin("settings:manage");
    const input = testActionSchema.parse(await request.json());

    if (input.action === "test_email") {
      const res = await sendEmailNotification({
        salonId: admin.salonId,
        to: input.to,
        subject: "Atelier Luxe Salon — SMTP Test",
        text: "Your SMTP email integration is working properly.",
      });
      if (!res.delivered) {
        return NextResponse.json(
          { error: { code: "SMTP_TEST_FAILED", message: res.error || "Email failed" } },
          { status: 502 },
        );
      }
      return NextResponse.json({ ok: true, message: `Test email dispatched to ${input.to}` });
    }

    const { client } = await getRazorpayClient(admin.salonId);
    await client.orders.all({ count: 1 });
    return NextResponse.json({ ok: true, message: "Razorpay credentials verified successfully" });
  } catch (error) {
    return handleApiError(error);
  }
}
