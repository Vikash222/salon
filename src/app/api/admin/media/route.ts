import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MediaProvider } from "@/generated/prisma/client";
import { handleApiError, ValidationError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";
import { deleteFromCloudinary, uploadBufferToCloudinary } from "@/server/integrations/cloudinary";
import { assertSameOrigin } from "@/server/security/csrf";
import { getEffectiveCloudinaryConfig } from "@/server/services/integration-config.service";
import { assertSalonOwnership } from "@/server/tenant/resolve-salon";

const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
};

const MAX_BYTES = 8 * 1024 * 1024;

function isSafeImageUrl(url: string): boolean {
  if (url.startsWith("/")) return !url.startsWith("//");
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const admin = await requireApiAdmin("cms:manage");
    const media = await prisma.media.findMany({
      where: { salonId: admin.salonId },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ media });
  } catch (error) {
    return handleApiError(error);
  }
}

const registerSchema = z.object({
  title: z.string().trim().min(1).max(120),
  altText: z.string().trim().max(240).optional(),
  folder: z.string().trim().default("salon"),
  url: z
    .string()
    .trim()
    .min(1)
    .refine(isSafeImageUrl, "Provide a valid https:// URL or relative / path"),
  publicId: z.string().optional(),
  provider: z.enum(["CLOUDINARY", "LOCAL"]).default("CLOUDINARY"),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  bytes: z.number().int().optional(),
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireApiAdmin("cms:manage");
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const title = String(formData.get("title") ?? "").trim() || "Salon Upload";
      const altText = String(formData.get("altText") ?? "").trim() || null;
      const folder = String(formData.get("folder") ?? "salon").replace(/[^a-zA-Z0-9_-]/g, "");

      if (!(file instanceof File)) {
        throw new ValidationError("Select an image file to upload");
      }
      if (!ALLOWED_MIME[file.type]) {
        throw new ValidationError("Unsupported file type. Upload PNG, JPG, WebP, or AVIF.");
      }
      if (file.size > MAX_BYTES) {
        throw new ValidationError("Image exceeds 8 MB limit");
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const cloudCfg = await getEffectiveCloudinaryConfig(admin.salonId);

      if (cloudCfg.isConfigured) {
        const uploaded = await uploadBufferToCloudinary(buffer, {
          folder: folder || "salon",
          salonId: admin.salonId,
        });
        const media = await prisma.media.create({
          data: {
            salonId: admin.salonId,
            title,
            altText,
            folder: folder || "salon",
            url: uploaded.url,
            publicId: uploaded.publicId,
            provider: MediaProvider.CLOUDINARY,
            mimeType: file.type,
            width: uploaded.width,
            height: uploaded.height,
            bytes: uploaded.bytes,
            createdById: admin.id,
          },
        });
        return NextResponse.json({ media }, { status: 201 });
      }

      // Local storage fallback served dynamically via /api/media/local/[filename]
      const ext = ALLOWED_MIME[file.type];
      const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const uploadDir = path.join(process.cwd(), "uploads");
      await fs.mkdir(uploadDir, { recursive: true });
      await fs.writeFile(path.join(uploadDir, fileName), buffer);

      const media = await prisma.media.create({
        data: {
          salonId: admin.salonId,
          title,
          altText,
          folder: folder || "salon",
          url: `/api/media/local/${fileName}`,
          publicId: `local-${fileName}`,
          provider: MediaProvider.LOCAL,
          mimeType: file.type,
          bytes: file.size,
          createdById: admin.id,
        },
      });
      return NextResponse.json({ media }, { status: 201 });
    }

    const input = registerSchema.parse(await request.json());
    const media = await prisma.media.create({
      data: {
        salonId: admin.salonId,
        title: input.title,
        altText: input.altText ?? null,
        folder: input.folder,
        url: input.url,
        publicId: input.publicId ?? null,
        provider: input.provider as MediaProvider,
        width: input.width ?? null,
        height: input.height ?? null,
        bytes: input.bytes ?? null,
        createdById: admin.id,
      },
    });
    return NextResponse.json({ media }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const admin = await requireApiAdmin("cms:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(await request.json());
    const item = await prisma.media.findUnique({ where: { id } });
    if (!item) return NextResponse.json({ ok: true });
    assertSalonOwnership(item.salonId, admin.salonId, "Media asset");

    if (item.provider === MediaProvider.CLOUDINARY && item.publicId) {
      await deleteFromCloudinary(item.publicId, admin.salonId).catch(() => undefined);
    }
    await prisma.media.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
