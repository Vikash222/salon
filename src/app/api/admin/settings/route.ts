import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { salonSettingsUpdateSchema } from "@/lib/validations/cms";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    const admin = await requireApiAdmin("settings:manage");
    const [salon, settings] = await Promise.all([
      prisma.salon.findUnique({ where: { id: admin.salonId } }),
      prisma.setting.findMany({ where: { salonId: admin.salonId } }),
    ]);
    return NextResponse.json({
      salon,
      settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("settings:manage");
    const input = salonSettingsUpdateSchema.parse(await request.json());

    const existing = await prisma.salon.findUnique({ where: { id: admin.salonId } });
    if (!existing) throw new NotFoundError("Salon");

    const { socialLinks, ...salonData } = input;
    const salon = await prisma.salon.update({
      where: { id: existing.id },
      data: {
        ...salonData,
        tagline: salonData.tagline || null,
        description: salonData.description || null,
        whatsapp: salonData.whatsapp || null,
        addressLine2: salonData.addressLine2 || null,
        googleMapsUrl: salonData.googleMapsUrl || null,
        logoUrl: salonData.logoUrl || existing.logoUrl,
        businessHours: salonData.businessHours as Prisma.InputJsonValue,
      },
    });

    if (socialLinks) {
      await prisma.setting.upsert({
        where: { salonId_key: { salonId: admin.salonId, key: "social_links" } },
        update: { value: socialLinks as Prisma.InputJsonValue },
        create: { salonId: admin.salonId, key: "social_links", value: socialLinks as Prisma.InputJsonValue },
      });
    }

    await prisma.setting.upsert({
      where: { salonId_key: { salonId: admin.salonId, key: "theme" } },
      update: {
        value: {
          primaryColor: input.primaryColor,
          accentColor: input.accentColor,
        } as Prisma.InputJsonValue,
      },
      create: {
        salonId: admin.salonId,
        key: "theme",
        value: {
          primaryColor: input.primaryColor,
          accentColor: input.accentColor,
        } as Prisma.InputJsonValue,
      },
    });

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "settings.updated",
      entityType: "salon",
      entityId: salon.id,
    });

    revalidateTag("salon", { expire: 0 });
    revalidateTag("settings", { expire: 0 });
    revalidatePath("/");

    return NextResponse.json({ salon });
  } catch (error) {
    return handleApiError(error);
  }
}
