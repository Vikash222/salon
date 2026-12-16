import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { GenderSegment, Prisma } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { cmsPageUpdateSchema, cmsSectionUpdateSchema } from "@/lib/validations/cms";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { recordAuditLog } from "@/server/services/audit.service";

export async function GET() {
  try {
    const admin = await requireApiAdmin("cms:manage");
    const pages = await prisma.cmsPage.findMany({
      where: { salonId: admin.salonId },
      include: { sections: { orderBy: { sortOrder: "asc" } } },
      orderBy: { slug: "asc" },
    });
    return NextResponse.json({ pages });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("cms:manage");
    const body = await request.json();

    if (body.kind === "section") {
      const input = cmsSectionUpdateSchema.parse(body.data);
      const section = await prisma.cmsSection.upsert({
        where: {
          salonId_pageSlug_key: {
            salonId: admin.salonId,
            pageSlug: input.pageSlug,
            key: input.key,
          },
        },
        update: {
          ...(input.segment !== undefined
            ? { segment: (input.segment as GenderSegment | null) ?? null }
            : {}),
          title: input.title ?? null,
          subtitle: input.subtitle ?? null,
          badge: input.badge ?? null,
          ctaText: input.ctaText ?? null,
          ctaHref: input.ctaHref ?? null,
          imageUrl: input.imageUrl ?? null,
          data: (input.data as Prisma.InputJsonValue) ?? undefined,
          isActive: input.isActive,
        },
        create: {
          salonId: admin.salonId,
          pageSlug: input.pageSlug,
          segment: (input.segment as GenderSegment | null) ?? null,
          key: input.key,
          title: input.title ?? null,
          subtitle: input.subtitle ?? null,
          badge: input.badge ?? null,
          ctaText: input.ctaText ?? null,
          ctaHref: input.ctaHref ?? null,
          imageUrl: input.imageUrl ?? null,
          data: (input.data as Prisma.InputJsonValue) ?? undefined,
          isActive: input.isActive,
        },
      });
      await recordAuditLog({
        salonId: admin.salonId,
        actorUserId: admin.id,
        action: "cms.section_updated",
        entityType: "cms_section",
        entityId: section.id,
      });
      revalidateTag("cms", { expire: 0 });
      revalidatePath("/");
      return NextResponse.json({ section });
    }

    const input = cmsPageUpdateSchema.parse(body.data ?? body);
    const page = await prisma.cmsPage.upsert({
      where: { salonId_slug: { salonId: admin.salonId, slug: input.slug } },
      update: {
        title: input.title,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        content: input.content as Prisma.InputJsonValue,
        isPublished: input.isPublished,
      },
      create: {
        salonId: admin.salonId,
        slug: input.slug,
        title: input.title,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        content: input.content as Prisma.InputJsonValue,
        isPublished: input.isPublished,
      },
    });

    await recordAuditLog({
      salonId: admin.salonId,
      actorUserId: admin.id,
      action: "cms.page_updated",
      entityType: "cms_page",
      entityId: page.id,
      metadata: { slug: page.slug },
    });

    revalidateTag("cms", { expire: 0 });
    revalidatePath("/");
    revalidatePath(`/${page.slug === "home" ? "" : page.slug}`);
    return NextResponse.json({ page });
  } catch (error) {
    return handleApiError(error);
  }
}
