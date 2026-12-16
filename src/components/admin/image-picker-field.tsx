"use client";

import { ImageIcon, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImageCropDialog } from "@/components/admin/image-crop-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadImageAsset } from "@/lib/client-upload";

interface LibraryItem {
  id: string;
  title: string;
  url: string;
}

export function ImagePickerField({
  label = "Image URL",
  value,
  onChange,
  folder = "salon",
}: {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  folder?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [libOpen, setLibOpen] = useState(false);
  const [library, setLibrary] = useState<LibraryItem[]>([]);

  async function openLibrary() {
    setLibOpen(true);
    const res = await fetch("/api/admin/media");
    if (res.ok) {
      const data = (await res.json()) as { media: LibraryItem[] };
      setLibrary(data.media ?? []);
    }
  }

  async function handleCroppedUpload(cropped: File) {
    setCropFile(null);
    setUploading(true);
    try {
      const uploaded = await uploadImageAsset({ file: cropped, folder });
      onChange(uploaded.url);
      toast.success("Image cropped & uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Paste https:// image address or upload..."
          className="min-w-44 flex-1 text-xs"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full text-xs"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="mr-1.5 size-3.5" />
          {uploading ? "Uploading..." : "Upload & Crop"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full text-xs"
          onClick={openLibrary}
        >
          <ImageIcon className="mr-1.5 size-3.5" /> Library
        </Button>
        <input
          ref={inputRef}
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

      {value ? (
        <div className="relative h-24 w-36 overflow-hidden rounded-xl border border-border bg-muted">
          {/* Native img ensures pasted third-party image addresses preview reliably */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Preview" className="h-full w-full object-cover" />
        </div>
      ) : null}

      <ImageCropDialog
        file={cropFile}
        open={Boolean(cropFile)}
        onClose={() => setCropFile(null)}
        onConfirm={handleCroppedUpload}
      />

      <Dialog open={libOpen} onOpenChange={setLibOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>Select from Media Library</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {library.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChange(item.url);
                  setLibOpen(false);
                }}
                className="app-card overflow-hidden text-left transition-transform hover:scale-[1.02]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.title} className="aspect-[4/3] w-full object-cover" />
                <p className="truncate p-2 text-[11px] font-medium">{item.title}</p>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
