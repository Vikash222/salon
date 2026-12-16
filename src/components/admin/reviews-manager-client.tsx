"use client";

import { Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export function ReviewsManagerClient({
  reviews,
}: {
  reviews: Array<{
    id: string;
    authorName: string;
    rating: number;
    comment: string;
    isVerified: boolean;
    isPublished: boolean;
  }>;
}) {
  const router = useRouter();

  async function togglePublish(id: string, isPublished: boolean) {
    const res = await fetch("/api/admin/reviews", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isPublished }),
    });
    if (res.ok) {
      toast.success(isPublished ? "Review published" : "Review hidden");
      router.refresh();
    }
  }

  async function deleteReview(id: string) {
    await fetch("/api/admin/reviews", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    toast.success("Review deleted");
    router.refresh();
  }

  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      {reviews.map((r) => (
        <div key={r.id} className="app-card space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">{r.authorName}</p>
              <div className="mt-0.5 flex items-center gap-1">
                {Array.from({ length: r.rating }).map((_, i) => (
                  <Star key={i} className="size-3.5 fill-amber-500 text-amber-500" />
                ))}
                {r.isVerified ? (
                  <Badge variant="secondary" className="ml-1 rounded-full text-[10px]">
                    Verified
                  </Badge>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={r.isPublished}
                onCheckedChange={(v) => togglePublish(r.id, v)}
                aria-label="Publish review"
              />
              <Button variant="ghost" size="icon" onClick={() => deleteReview(r.id)} aria-label="Delete">
                <Trash2 className="size-4 text-muted-foreground" />
              </Button>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">&ldquo;{r.comment}&rdquo;</p>
        </div>
      ))}
    </div>
  );
}
