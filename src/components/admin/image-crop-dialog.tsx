"use client";

import { Crop, RotateCcw, ZoomIn } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type AspectPreset = { label: string; ratio: number | null };

const ASPECTS: AspectPreset[] = [
  { label: "4:3 Card", ratio: 4 / 3 },
  { label: "1:1 Square", ratio: 1 },
  { label: "16:9 Hero", ratio: 16 / 9 },
  { label: "Original", ratio: null },
];

export function ImageCropDialog({
  file,
  open,
  onClose,
  onConfirm,
}: {
  file: File | null;
  open: boolean;
  onClose: () => void;
  onConfirm: (croppedFile: File) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [aspectIdx, setAspectIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    if (!file || !open) return;
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setImgLoaded(true);
    };
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
      setImgLoaded(false);
    };
  }, [file, open]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !imgLoaded) return;

    const aspect = ASPECTS[aspectIdx]?.ratio ?? img.width / img.height;
    const width = 420;
    const height = Math.round(width / aspect);
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#1C1917";
    ctx.fillRect(0, 0, width, height);

    const baseScale = Math.max(width / img.width, height / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const maxOffsetX = Math.max(0, (drawW - width) / 2);
    const maxOffsetY = Math.max(0, (drawH - height) / 2);
    const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offset.x));
    const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offset.y));

    const x = (width - drawW) / 2 + clampedX;
    const y = (height - drawH) / 2 + clampedY;

    ctx.drawImage(img, x, y, drawW, drawH);

    // Subtle rule-of-thirds crop guide lines
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((width / 3) * i, 0);
      ctx.lineTo((width / 3) * i, height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (height / 3) * i);
      ctx.lineTo(width, (height / 3) * i);
      ctx.stroke();
    }
  }, [aspectIdx, zoom, offset, imgLoaded]);

  function exportCropped() {
    const img = imgRef.current;
    if (!img || !file) return;

    const aspect = ASPECTS[aspectIdx]?.ratio ?? img.width / img.height;
    const targetW = aspect >= 1 ? 1200 : Math.round(1200 * aspect);
    const targetH = Math.round(targetW / aspect);

    const out = document.createElement("canvas");
    out.width = targetW;
    out.height = targetH;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    const previewW = 420;
    const ratioScale = targetW / previewW;

    const baseScale = Math.max(targetW / img.width, targetH / img.height);
    const scale = baseScale * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;

    const maxOffsetX = Math.max(0, (drawW - targetW) / 2);
    const maxOffsetY = Math.max(0, (drawH - targetH) / 2);
    const clampedX = Math.max(-maxOffsetX, Math.min(maxOffsetX, offset.x * ratioScale));
    const clampedY = Math.max(-maxOffsetY, Math.min(maxOffsetY, offset.y * ratioScale));

    const x = (targetW - drawW) / 2 + clampedX;
    const y = (targetH - drawH) / 2 + clampedY;
    ctx.drawImage(img, x, y, drawW, drawH);

    out.toBlob(
      (blob) => {
        if (!blob) return;
        const baseName = file.name.replace(/\.[^.]+$/, "") || "salon-image";
        const outFile = new File([blob], `${baseName}.webp`, { type: "image/webp" });
        onConfirm(outFile);
      },
      "image/webp",
      0.9,
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Crop className="size-4" /> Crop &amp; Optimize Image
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {ASPECTS.map((preset, idx) => (
              <Button
                key={preset.label}
                type="button"
                size="sm"
                variant={aspectIdx === idx ? "default" : "outline"}
                className="rounded-full text-xs"
                onClick={() => setAspectIdx(idx)}
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="flex justify-center overflow-hidden rounded-xl bg-stone-950 p-2">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                setDragging(true);
                dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                setOffset({
                  x: dragStart.current.ox + (e.clientX - dragStart.current.x),
                  y: dragStart.current.oy + (e.clientY - dragStart.current.y),
                });
              }}
              onPointerUp={() => setDragging(false)}
              className="max-h-72 w-full cursor-grab touch-none rounded-lg object-contain active:cursor-grabbing"
            />
          </div>

          <div className="flex items-center gap-3">
            <ZoomIn className="size-4 shrink-0 text-muted-foreground" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-primary"
              aria-label="Zoom image"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              title="Reset crop"
            >
              <RotateCcw className="size-4" />
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Drag image to adjust framing. Automatically compresses to WebP for fast mobile loading.
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={exportCropped} disabled={!imgLoaded}>
            Crop &amp; Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
