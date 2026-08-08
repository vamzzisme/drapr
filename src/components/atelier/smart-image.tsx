import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Image with a built-in placeholder.
 *
 * The wrapper fills its parent (parents supply the aspect ratio), so nothing
 * reflows once the file decodes: a shimmering paper block holds the exact box,
 * then the picture cross-fades in. Missing or broken sources fall back to a
 * quiet caption instead of a torn-image glyph.
 */
export function SmartImage({
  src,
  alt,
  fallback = "No image",
  className,
  imgClassName,
  loading = "lazy",
  onError,
}: {
  src?: string | null;
  alt: string;
  /** Caption shown when there is no source or the source fails. */
  fallback?: string;
  /** Classes for the wrapper. */
  className?: string;
  /** Classes for the <img> itself (object-fit, hover transforms, …). */
  imgClassName?: string;
  loading?: "lazy" | "eager";
  onError?: () => void;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  // Signed URLs carry an expiring query string, so the same picture can arrive
  // with a different `src`. Key the reset on the object path only — otherwise a
  // re-signed URL would blink an already-decoded image back to its skeleton.
  const identity = src ? src.split("?")[0] : null;

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  }, [identity]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center bg-secondary p-2 text-center",
          className,
        )}
      >
        <span className="micro line-clamp-3 text-muted-foreground">{fallback}</span>
      </div>
    );
  }

  return (
    <div className={cn("relative h-full w-full overflow-hidden bg-secondary", className)}>
      <span
        aria-hidden
        className={cn(
          "img-shimmer pointer-events-none absolute inset-0 transition-opacity duration-500",
          loaded ? "opacity-0" : "opacity-100",
        )}
      />
      <img
        ref={ref}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setFailed(true);
          onError?.();
        }}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-500",
          loaded ? "opacity-100" : "opacity-0",
          imgClassName,
        )}
      />
    </div>
  );
}
