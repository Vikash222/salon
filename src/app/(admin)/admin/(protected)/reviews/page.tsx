import { ReviewsManagerClient } from "@/components/admin/reviews-manager-client";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminReviewsPage() {
  const admin = await requirePageAdmin("reviews:manage");
  const reviews = await prisma.review.findMany({
    where: { salonId: admin.salonId },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Customer Reviews</h1>
        <p className="text-xs text-muted-foreground">Moderate and publish guest testimonials.</p>
      </div>
      <ReviewsManagerClient reviews={reviews} />
    </div>
  );
}
