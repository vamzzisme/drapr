import { useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SmartImage } from "@/components/atelier/smart-image";
import { cn } from "@/lib/utils";

/** A thumbnail that opens the full picture in a closable dialog. */
export function ZoomImage({
  src,
  fullSrc,
  alt,
  className,
}: {
  src?: string | null;
  /** Larger version for the dialog; defaults to `src`. */
  fullSrc?: string | null;
  alt: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const large = fullSrc ?? src;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!src}
        aria-label={`Enlarge: ${alt}`}
        className={cn("block cursor-zoom-in", className)}
      >
        <SmartImage src={src ?? null} alt={alt} />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl p-3 sm:p-4">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          {large ? (
            <img src={large} alt={alt} className="mx-auto max-h-[85vh] w-auto object-contain" />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
