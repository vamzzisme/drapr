import { Link } from "@tanstack/react-router";
import { Camera, Download, ImagePlus, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
import { PhotoEditor } from "@/components/atelier/photo-editor";
import { guestTryOn } from "@/lib/guest-tryon.functions";
import { fileToCompressedDataUrl } from "@/lib/image-compress";

const USED_KEY = "drapr.instant-tryon.used";
const ID_KEY = "drapr.instant-tryon.client";

function clientId() {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

function Slot({
  label,
  value,
  onPick,
}: {
  label: string;
  value: string | null;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="group relative flex aspect-square w-full items-center justify-center overflow-hidden border border-border bg-secondary transition-colors hover:border-foreground"
      >
        {value ? (
          <img src={value} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 px-3 text-center">
            <ImagePlus className="h-4 w-4 text-muted-foreground" />
            <span className="micro">{label}</span>
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => cameraRef.current?.click()}
        className="micro mt-2 inline-flex w-full items-center justify-center gap-1.5 border border-border px-2 py-1.5 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
      >
        <Camera className="h-3 w-3" /> Camera
      </button>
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
        onCancel={() => setPendingPhoto(null)}
        onConfirm={(file) => {
          setPendingPhoto(null);
          onPick(file);
        }}
      />
    </div>
  );
}

/**
 * One free, no-account try-on for visitors. The single use is remembered in
 * this browser; the server also throttles by client id.
 */
export function InstantTryOn() {
  const [person, setPerson] = useState<string | null>(null);
  const [garment, setGarment] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [used, setUsed] = useState(false);

  useEffect(() => {
    setUsed(localStorage.getItem(USED_KEY) === "1");
  }, []);

  const pick = (setter: (value: string) => void) => async (file: File) => {
    try {
      setter(await fileToCompressedDataUrl(file));
    } catch {
      toast.error("That image could not be read");
    }
  };

  async function render() {
    if (!person || !garment) {
      toast.error("Add a body shot and a garment first");
      return;
    }
    setPending(true);
    try {
      const output = await guestTryOn({
        data: {
          personDataUrl: person,
          garmentDataUrl: garment,
          garmentDescription: note,
          clientId: clientId(),
        },
      });
      setResult(output.imageDataUrl);
      localStorage.setItem(USED_KEY, "1");
      setUsed(true);
      toast.success("Draped. That was your free drape.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The drape failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Slot label="Your photo" value={person} onPick={pick(setPerson)} />
        <Slot label="The garment" value={garment} onPick={pick(setGarment)} />

        <figure className="relative aspect-square w-full border border-border bg-secondary">
          {pending ? (
            <RestyleCanvas src={person} label="Draping" className="absolute inset-0" />
          ) : result ? (
            <>
              <img src={result} alt="Your try-on result" className="h-full w-full object-cover" />
              <a
                href={result}
                download="drapr-try-on.png"
                className="micro absolute bottom-2 right-2 inline-flex items-center gap-1.5 border border-foreground bg-background px-2.5 py-1.5 ink-fill"
              >
                <Download className="h-3 w-3" /> Save
              </a>
            </>
          ) : (
            <figcaption className="micro absolute inset-0 flex items-center justify-center px-3 text-center text-muted-foreground">
              Result
            </figcaption>
          )}
        </figure>
      </div>

      <div>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={120}
            placeholder="Describe the piece, e.g. oversized black wool coat"
            className="copy-sm w-full border border-border bg-background px-3 py-2 outline-none transition-colors focus:border-foreground"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
            type="button"
            disabled={pending || used}
            onClick={render}
            className="micro inline-flex items-center justify-center gap-2 bg-foreground px-4 py-2 text-background ink-fill ink-fill-invert disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Draping
              </>
            ) : used ? (
              "Free drape used"
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Drape it
              </>
            )}
            </button>
            <p className="micro text-muted-foreground">
            {used
              ? "Sign in to keep rendering and save looks."
              : "No account, no card. One render per browser."}
            </p>
          </div>
          <p className="micro mt-3 text-muted-foreground">
            Both photos go to an AI provider (Google Gemini, the Lovable AI gateway or a free Hugging
            Face Space) to make the render. Drapr doesn't keep them.{" "}
            <Link to="/privacy" hash="ai" className="underline underline-offset-4">
              Privacy policy
            </Link>
          </p>
      </div>
    </div>
  );
}
