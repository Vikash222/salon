import { MediaLibraryClient } from "@/components/admin/media-library-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminMediaPage() {
  const admin = await requirePageAdmin("cms:manage");
  const media = await prisma.media.findMany({
    where: { salonId: admin.salonId },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Media Library</h1>
        <p className="text-xs text-muted-foreground">Upload images via Cloudinary (or local fallback) and copy URLs into CMS or services.</p>
      </div>
      <MediaLibraryClient items={media} />
    </div>
  );
}
