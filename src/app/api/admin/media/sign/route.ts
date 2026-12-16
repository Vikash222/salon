import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { createCloudinarySignedUpload } from "@/server/integrations/cloudinary";

const signSchema = z.object({
  folder: z.string().regex(/^[a-zA-Z0-9/_-]+$/).default("salon"),
});

export async function POST(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("cms:manage");
    const body = await request.json().catch(() => ({}));
    const { folder } = signSchema.parse(body);
    const signed = await createCloudinarySignedUpload(folder, admin.salonId);
    return NextResponse.json(signed);
  } catch (error) {
    return handleApiError(error);
  }
}
