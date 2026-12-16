"use client";

import { Copy, Crop, Link2, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImageCropDialog } from "@/components/admin/image-crop-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadImageAsset } from "@/lib/client-upload";

interface MediaRow {
  id: string;
  title: string;
  url: string;
  folder: string;
  provider: string;
}

export function MediaLibraryClient({ items }: { items: MediaRow[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState("");
  const [folder, setFolder] = useState("salon");
  const [pastedUrl, setPastedUrl] = useState("");
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  async function uploadCropped(cropped: File) {
    setCropFile(null);
    setUploading(true);
    try {
      await uploadImageAsset({
        file: cropped,
        title: title || cropped.name,
        folder: folder || "salon",
      });
      toast.success("Cropped image uploaded to library");
      setTitle("");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function savePastedUrl() {
    if (!pastedUrl.trim()) return;
    setUploading(true);
    try {
      const res = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "External Image",
          folder: folder || "salon",
          url: pastedUrl.trim(),
          provider: "LOCAL",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Invalid image URL");
        return;
      }
      toast.success("Image address saved to library");
      setPastedUrl("");
      setTitle("");
      router.refresh();
    } finally {
      setUploading(false);
    }
  }

  async function deleteAsset(id: string) {
    await fetch("/api/admin/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    toast.success("Asset removed");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="app-card space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1 space-y-1">
            <Label htmlFor="media-title">Asset Title</Label>
            <Input
              id="media-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bridal Styling Banner"
            />
          </div>
          <div className="w-36 space-y-1">
            <Label htmlFor="media-folder">Folder</Label>
            <Input id="media-folder" value={folder} onChange={(e) => setFolder(e.target.value)} />
          </div>
          <Button
            type="button"
            className="rounded-full"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <Crop className="mr-1.5 size-3.5" />
            {uploading ? "Uploading..." : "Upload & Crop"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setCropFile(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <div className="relative min-w-60 flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={pastedUrl}
              onChange={(e) => setPastedUrl(e.target.value)}
              placeholder="Or paste any copied image address (https://...)"
              className="pl-9 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="rounded-full text-xs"
            disabled={uploading || !pastedUrl.trim()}
            onClick={savePastedUrl}
          >
            <Upload className="mr-1.5 size-3.5" /> Save Image URL
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.id} className="app-card overflow-hidden">
            <div className="relative aspect-[4/3] bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={item.title} className="h-full w-full object-cover" />
            </div>
            <div className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold">{item.title}</p>
                <Badge variant="secondary" className="text-[10px]">
                  {item.provider}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 flex-1 rounded-full text-[11px]"
                  onClick={async () => {
                    await navigator.clipboard.writeText(item.url);
                    toast.success("Copied URL");
                  }}
                >
                  <Copy className="mr-1 size-3" /> Copy URL
                </Button>
                <Button variant="ghost" size="icon" className="size-7" onClick={() => deleteAsset(item.id)}>
                  <Trash2 className="size-3.5 text-muted-foreground" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ImageCropDialog
        file={cropFile}
        open={Boolean(cropFile)}
        onClose={() => setCropFile(null)}
        onConfirm={uploadCropped}
      />
    </div>
  );
}
