import { Check, RotateCcw, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Rect = { x: number; y: number; w: number; h: number };

type Props = {
  /** Photo to edit; the dialog is open whenever this is set. */
  file: File | null;
  onCancel: () => void;
  onConfirm: (file: File) => void;
};

/**
 * Optional crop + rotate pass for every photo a person adds, whether picked
 * from their files, dropped in or shot on the camera. Drag on the preview to
 * pick a crop region; skip the drag to keep the full frame.
 */
export function PhotoEditor({ file, onCancel, onConfirm }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState<Rect | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    setRotation(0);
    setCrop(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const [imgBox, setImgBox] = useState<Rect | null>(null);

  function measure() {
    const frame = frameRef.current?.getBoundingClientRect();
    const box = imgRef.current?.getBoundingClientRect();
    if (!frame || !box) return;
    setImgBox({
      x: (box.left - frame.left) / frame.width,
      y: (box.top - frame.top) / frame.height,
      w: box.width / frame.width,
      h: box.height / frame.height,
    });
  }

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [src, rotation]);

  function pointIn(event: React.PointerEvent) {
    const box = imgRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
    };
  }

  function startDrag(event: React.PointerEvent) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointIn(event);
    setDrag(point);
    setCrop(null);
  }

  function moveDrag(event: React.PointerEvent) {
    if (!drag) return;
    const point = pointIn(event);
    setCrop({
      x: Math.min(drag.x, point.x),
      y: Math.min(drag.y, point.y),
      w: Math.abs(point.x - drag.x),
      h: Math.abs(point.y - drag.y),
    });
  }

  function endDrag() {
    setDrag(null);
    setCrop((current) => (current && current.w > 0.05 && current.h > 0.05 ? current : null));
  }

  async function apply() {
    const image = imgRef.current;
    if (!file || !image) return;
    const rotated = rotation % 180 !== 0;
    const naturalW = image.naturalWidth;
    const naturalH = image.naturalHeight;
    // Crop is expressed against the rendered (already rotated) frame.
    const frameW = rotated ? naturalH : naturalW;
    const frameH = rotated ? naturalW : naturalH;
    const region: Rect = crop
      ? {
          x: crop.x * frameW,
          y: crop.y * frameH,
          w: crop.w * frameW,
          h: crop.h * frameH,
        }
      : { x: 0, y: 0, w: frameW, h: frameH };

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(region.w));
    canvas.height = Math.max(1, Math.round(region.h));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(-region.x, -region.y);
    ctx.translate(frameW / 2, frameH / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(image, -naturalW / 2, -naturalH / 2);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    if (!blob) return;
    onConfirm(new File([blob], file.name.replace(/\.\w+$/, "") + "-edited.jpg", { type: "image/jpeg" }));
  }

  const rotated = rotation % 180 !== 0;

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => (open ? null : onCancel())}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="copy">Crop &amp; rotate</DialogTitle>
          <DialogDescription className="micro">
            Drag on the photo to crop. Optional: skip it to keep the whole frame.
          </DialogDescription>
        </DialogHeader>

        <div
          ref={frameRef}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          // Width capped from the screen height, so the 3:4 frame plus its buttons fit on a phone.
          className="relative mx-auto w-full max-w-[calc(55dvh*3/4)] touch-none select-none overflow-hidden border border-border bg-secondary"
          style={{ aspectRatio: "3 / 4" }}
        >
          {src ? (
            <img
              ref={imgRef}
              src={src}
              alt="Captured photo"
              draggable={false}
              onLoad={measure}
              className="pointer-events-none absolute left-1/2 top-1/2 max-h-full max-w-full object-contain"
              style={{
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                maxHeight: rotated ? "100%" : undefined,
                width: rotated ? "auto" : undefined,
              }}
            />
          ) : null}
          {crop && imgBox ? (
            <div
              className="pointer-events-none absolute border border-accent bg-accent/10"
              style={{
                left: `${(imgBox.x + crop.x * imgBox.w) * 100}%`,
                top: `${(imgBox.y + crop.y * imgBox.h) * 100}%`,
                width: `${crop.w * imgBox.w * 100}%`,
                height: `${crop.h * imgBox.h * 100}%`,
              }}
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRotation((value) => (value + 270) % 360)}
            className="micro inline-flex items-center gap-1.5 border border-border px-2.5 py-1.5 transition-colors hover:border-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Left
          </button>
          <button
            type="button"
            onClick={() => setRotation((value) => (value + 90) % 360)}
            className="micro inline-flex items-center gap-1.5 border border-border px-2.5 py-1.5 transition-colors hover:border-foreground"
          >
            <RotateCw className="h-3.5 w-3.5" /> Right
          </button>
          <button
            type="button"
            onClick={() => setCrop(null)}
            disabled={!crop}
            className="micro inline-flex items-center gap-1.5 border border-border px-2.5 py-1.5 transition-colors hover:border-foreground disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" /> Clear crop
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="micro border border-border px-2.5 py-1.5 transition-colors hover:border-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void apply()}
              className="micro inline-flex items-center gap-1.5 bg-foreground px-3 py-1.5 text-background"
            >
              <Check className="h-3.5 w-3.5" /> Use photo
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
