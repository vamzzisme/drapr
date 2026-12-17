import { Check, RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Rect = { x: number; y: number; w: number; h: number };
type Corner = "nw" | "ne" | "sw" | "se";
type Gesture = { mode: "move" | Corner; from: { x: number; y: number }; start: Rect };

type Props = {
  /** Photo to edit; the dialog is open whenever this is set. */
  file: File | null;
  /** Locks the crop box to this width / height (3 / 4 for body shots). Free when unset. */
  aspect?: number | undefined;
  onCancel: () => void;
  onConfirm: (file: File) => void;
};

const MIN = 0.08;
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Crop + rotate pass for every photo a person adds. A crop box with a thirds
 * grid sits on the photo: drag inside it to move it, pull a corner to resize.
 * With `aspect` set the box keeps that shape, so the result fits its frame.
 */
export function PhotoEditor({ file, aspect, onCancel, onConfirm }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState<Rect | null>(null);
  // Where the rotated photo sits in the frame (fractions) and its size on screen (px).
  const [imgBox, setImgBox] = useState<(Rect & { pxW: number; pxH: number }) | null>(null);
  const gesture = useRef<Gesture | null>(null);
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

  /** Crop width per unit of crop height, in fractions of the photo, for the locked aspect. */
  const ratio = aspect && imgBox ? (aspect * imgBox.pxH) / imgBox.pxW : null;

  /** The biggest centred box: the locked shape, or the whole photo. */
  function fullCrop(k: number | null): Rect {
    if (!k) return { x: 0, y: 0, w: 1, h: 1 };
    const w = Math.min(1, k);
    const h = w / k;
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }

  function measure() {
    const frame = frameRef.current?.getBoundingClientRect();
    const box = imgRef.current?.getBoundingClientRect();
    if (!frame || !box || !box.width) return;
    setImgBox({
      x: (box.left - frame.left) / frame.width,
      y: (box.top - frame.top) / frame.height,
      w: box.width / frame.width,
      h: box.height / frame.height,
      pxW: box.width,
      pxH: box.height,
    });
  }

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [src, rotation]);

  // A new photo or a turn starts from the biggest box that fits.
  useEffect(() => {
    if (imgBox) setCrop(fullCrop(aspect ? (aspect * imgBox.pxH) / imgBox.pxW : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, rotation, imgBox?.pxW, imgBox?.pxH, aspect]);

  function pointIn(event: React.PointerEvent) {
    const box = imgRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  function begin(mode: Gesture["mode"]) {
    return (event: React.PointerEvent) => {
      if (!crop) return;
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = { mode, from: pointIn(event), start: crop };
    };
  }

  function move(event: React.PointerEvent) {
    const g = gesture.current;
    if (!g) return;
    const p = pointIn(event);
    const s = g.start;
    if (g.mode === "move") {
      setCrop({
        ...s,
        x: clamp(s.x + p.x - g.from.x, 0, 1 - s.w),
        y: clamp(s.y + p.y - g.from.y, 0, 1 - s.h),
      });
      return;
    }
    // Resize from the dragged corner; the opposite corner stays put.
    const dx = g.mode.includes("e") ? 1 : -1;
    const dy = g.mode.includes("s") ? 1 : -1;
    const ax = dx > 0 ? s.x : s.x + s.w;
    const ay = dy > 0 ? s.y : s.y + s.h;
    const roomW = dx > 0 ? 1 - ax : ax;
    const roomH = dy > 0 ? 1 - ay : ay;
    let w = clamp(dx * (p.x - ax), MIN, roomW);
    let h = clamp(dy * (p.y - ay), MIN, roomH);
    if (ratio) {
      // Follow whichever side the finger pulled further, then keep the shape.
      h = Math.max(h, w / ratio);
      w = h * ratio;
      if (w > roomW) [w, h] = [roomW, roomW / ratio];
      if (h > roomH) [w, h] = [roomH * ratio, roomH];
    }
    setCrop({ x: dx > 0 ? ax : ax - w, y: dy > 0 ? ay : ay - h, w, h });
  }

  function end() {
    gesture.current = null;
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
    const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
    const region: Rect = { x: c.x * frameW, y: c.y * frameH, w: c.w * frameW, h: c.h * frameH };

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
  const pill =
    "micro inline-flex items-center gap-1.5 rounded-full bg-secondary px-3.5 py-2 transition-colors hover:bg-sand";

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => (open ? null : onCancel())}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle className="copy">Crop &amp; rotate</DialogTitle>
          <DialogDescription className="micro">
            {aspect
              ? "Drag the box to move it and pull a corner to resize. It keeps the Try on shape."
              : "Drag the box to move it and pull a corner to resize."}
          </DialogDescription>
        </DialogHeader>

        <div
          ref={frameRef}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          // Width capped from the screen height, so the 3:4 frame plus its buttons fit on a phone.
          className="relative mx-auto w-full max-w-[calc(55dvh*3/4)] touch-none select-none overflow-hidden rounded-2xl bg-black"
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
              onPointerDown={begin("move")}
              className="absolute cursor-move shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] ring-1 ring-white"
              style={{
                left: `${(imgBox.x + crop.x * imgBox.w) * 100}%`,
                top: `${(imgBox.y + crop.y * imgBox.h) * 100}%`,
                width: `${crop.w * imgBox.w * 100}%`,
                height: `${crop.h * imgBox.h * 100}%`,
              }}
            >
              {/* Rule-of-thirds grid */}
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/45" />
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/45" />
              <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/45" />
              <span aria-hidden className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/45" />
              {CORNERS.map((corner) => (
                <span
                  key={corner}
                  onPointerDown={begin(corner)}
                  aria-hidden
                  className={`absolute flex h-9 w-9 items-center justify-center ${
                    corner.includes("n") ? "-top-[11px]" : "-bottom-[11px]"
                  } ${corner.includes("w") ? "-left-[11px]" : "-right-[11px]"} ${
                    corner === "nw" || corner === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full bg-white shadow-[0_1px_4px_rgb(0_0_0/0.5)]" />
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setRotation((value) => (value + 270) % 360)} className={pill}>
            <RotateCcw className="h-3.5 w-3.5" /> Left
          </button>
          <button type="button" onClick={() => setRotation((value) => (value + 90) % 360)} className={pill}>
            <RotateCw className="h-3.5 w-3.5" /> Right
          </button>
          <button type="button" onClick={() => setCrop(fullCrop(ratio))} className={pill}>
            Reset
          </button>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={onCancel} className={pill}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void apply()}
              className="micro inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-background"
            >
              <Check className="h-3.5 w-3.5" /> Use photo
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
