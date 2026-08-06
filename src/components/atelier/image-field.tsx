import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { fileToCompressedDataUrl } from "@/lib/image-compress";

type Props = {
  value: string | null;
  onChange: (value: string | null) => void;
  label?: string;
  aspect?: string;
};

export function ImageField({ value, onChange, label = "Add image", aspect = "aspect-[3/4]" }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await fileToCompressedDataUrl(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that image");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`relative ${aspect} w-full border border-dashed border-border bg-secondary/40`}>
      {value ? (
        <>
          <img src={value} alt="Selected" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute right-2 top-2 border border-foreground bg-background p-1.5"
            aria-label="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void handleFile(event.dataTransfer.files?.[0]);
          }}
          className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ImagePlus className="h-6 w-6" />
          <span className="micro">{busy ? "Compressing…" : label}</span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
