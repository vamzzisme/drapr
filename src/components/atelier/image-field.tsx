import { Camera, ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { fileToCompressedDataUrl } from "@/lib/image-compress";
import { getBgRemovalEnabled } from "@/lib/preferences";
import { PhotoEditor } from "@/components/atelier/photo-editor";

type Props = {
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  aspect?: string;
  /** Run client-side background removal on the uploaded image when enabled in settings. */
  enableCutout?: boolean;
  /** Accept a screenshot pasted anywhere on the page while this field is empty. */
  acceptPaste?: boolean;
  /** Locks the crop box to this width / height (3 / 4 for body shots). */
  cropAspect?: number;
};

export function ImageField({
  value,
  onChange,
  label = "Add image",
  aspect = "aspect-[3/4]",
  enableCutout = false,
  acceptPaste = false,
  cropAspect,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("Compressing");
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);

  useEffect(() => {
    if (!acceptPaste || value) return;
    const onPaste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find(
        (entry) => entry.kind === "file" && entry.type.startsWith("image/"),
      );
      const file = item?.getAsFile();
      if (!file) return;
      event.preventDefault();
      setPendingPhoto(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [acceptPaste, value]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setStage("Compressing");
    try {
      const compressed = await fileToCompressedDataUrl(file);
      onChange(compressed);
      if (enableCutout && getBgRemovalEnabled()) {
        setStage("Cutting out");
        try {
          const { removeBackground } = await import("@/lib/background-removal");
          onChange(await removeBackground(compressed));
        } catch {
          toast.info("Couldn't cut out the background on this device, so we kept the original.");
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that image");
    } finally {
      setBusy(false);
    }
  }

  return (
    // Capped at half the screen so a dialog's buttons stay in view on phones.
    <div
      className={`relative ${aspect} max-h-[50dvh] w-full overflow-hidden rounded-3xl border-2 border-dashed border-border bg-card`}
    >
      {value ? (
        <>
          <img src={value} alt="Selected" className="h-full w-full object-contain" />
          {busy ? (
            <div className="absolute inset-0 flex items-end bg-background/70 p-3">
              <p className="micro flex items-center gap-2">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent" />
                {stage}…
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute right-2 top-2 rounded-full bg-background/85 p-2 shadow backdrop-blur"
            aria-label="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files?.[0];
            if (file) setPendingPhoto(file);
          }}
          className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted-foreground"
        >
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex flex-col items-center gap-3 transition-colors hover:text-foreground"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-foreground text-background shadow-[0_12px_24px_-12px_rgb(0_0_0/0.5)]">
              <ImagePlus className="h-6 w-6" />
            </span>
            <span className="micro">{busy ? `${stage}…` : label}</span>
          </button>
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="micro inline-flex items-center gap-1.5 bg-secondary px-3.5 py-2 transition-colors hover:bg-sand hover:text-foreground"
          >
            <Camera className="h-3.5 w-3.5" /> Camera
          </button>
        </div>
      )}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) setPendingPhoto(file);
          event.target.value = "";
        }}
      />
      <PhotoEditor
        file={pendingPhoto}
        aspect={cropAspect}
        onCancel={() => setPendingPhoto(null)}
        onConfirm={(file) => {
          setPendingPhoto(null);
          void handleFile(file);
        }}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) setPendingPhoto(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}
