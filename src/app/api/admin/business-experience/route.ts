import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { GenderSegment, SalonBusinessType } from "@/generated/prisma/client";
import { handleApiError, NotFoundError } from "@/lib/errors";
import { businessExperienceUpdateSchema } from "@/lib/validations/admin";
import { requireApiAdmin, requireApiSuperAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { assertSameOrigin } from "@/server/security/csrf";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    const admin = await requireApiAdmin("settings:manage");
    const salon = await prisma.salon.findUnique({
      where: { id: admin.salonId },
      select: {
        id: true,
        slug: true,
        businessType: true,
        genderExperiences: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!salon) throw new NotFoundError("Salon");
    return NextResponse.json({
      businessType: salon.businessType,
      experiences: salon.genderExperiences,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const superAdmin = await requireApiSuperAdmin();
    const input = businessExperienceUpdateSchema.parse(await request.json());

    const businessType = input.businessType as SalonBusinessType;

    const result = await prisma.$transaction(async (tx) => {
      const updatedSalon = await tx.salon.update({
        where: { id: superAdmin.salonId },
        data: { businessType },
      });

      const updatedExperiences = [];
      for (const exp of input.experiences) {
        const seg = exp.segment as GenderSegment;
        // Align enablement with single-gender salon modes while allowing UNISEX independent ON/OFF
        const effectiveEnabled =
          businessType === SalonBusinessType.MEN_ONLY
            ? seg === GenderSegment.MEN
              ? exp.isEnabled
              : false
            : businessType === SalonBusinessType.WOMEN_ONLY
              ? seg === GenderSegment.WOMEN
                ? exp.isEnabled
                : false
              : exp.isEnabled;

        const row = await tx.genderExperience.upsert({
          where: { salonId_segment: { salonId: superAdmin.salonId, segment: seg } },
          update: {
            title: exp.title,
            subtitle: exp.subtitle,
            description: exp.description || null,
            imageUrl: exp.imageUrl || (seg === "MEN" ? "/images/salon/gender-men.png" : "/images/salon/gender-women.png"),
            isEnabled: effectiveEnabled,
          },
          create: {
            salonId: superAdmin.salonId,
            segment: seg,
            title: exp.title,
            subtitle: exp.subtitle,
            description: exp.description || null,
            imageUrl: exp.imageUrl || (seg === "MEN" ? "/images/salon/gender-men.png" : "/images/salon/gender-women.png"),
            isEnabled: effectiveEnabled,
            sortOrder: seg === "MEN" ? 1 : 2,
          },
        });
        updatedExperiences.push(row);
      }

      return { businessType: updatedSalon.businessType, experiences: updatedExperiences };
    });

    await recordAuditLog({
      salonId: superAdmin.salonId,
      actorUserId: superAdmin.id,
      action: "business_experience.updated",
      entityType: "salon",
      entityId: superAdmin.salonId,
      metadata: {
        businessType: result.businessType,
        experiences: result.experiences.map((e) => ({
          segment: e.segment,
          isEnabled: e.isEnabled,
        })),
      },
    });

    revalidateTag("salon", { expire: 0 });
    revalidateTag("gender-experience", { expire: 0 });
    revalidateTag("catalog", { expire: 0 });
    revalidatePath("/");
    revalidatePath("/services");
    revalidatePath("/book");

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
