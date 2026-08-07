import { useServerFn } from "@tanstack/react-start";
import { Download, ImagePlus, Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { RestyleCanvas } from "@/components/atelier/restyle-canvas";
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
  hint,
  value,
  onPick,
}: {
  label: string;
  hint: string;
  value: string | null;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="group relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden border border-border bg-secondary transition-colors hover:border-foreground"
      >
        {value ? (
          <img src={value} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 px-4 text-center">
            <ImagePlus className="h-5 w-5 text-muted-foreground" />
            <span className="micro">{label}</span>
            <span className="copy-sm text-muted-foreground">{hint}</span>
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          event.target.value = "";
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
  const run = useServerFn(guestTryOn);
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
      const output = await run({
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
      toast.success("Draped. That was your free render.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The render failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Slot
          label="Your photo"
          hint="Full body, front on"
          value={person}
          onPick={pick(setPerson)}
        />
        <Slot
          label="The garment"
          hint="Flat lay or product shot"
          value={garment}
          onPick={pick(setGarment)}
        />
        <div className="col-span-2">
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={120}
            placeholder="Describe the piece — e.g. oversized black wool coat"
            className="copy-sm w-full border border-border bg-background px-4 py-3 outline-none transition-colors focus:border-foreground"
          />
          <button
            type="button"
            disabled={pending || used}
            onClick={render}
            className="micro mt-3 inline-flex w-full items-center justify-center gap-2 bg-foreground px-7 py-4 text-background ink-fill ink-fill-invert disabled:cursor-not-allowed disabled:opacity-40"
          >
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Draping
              </>
            ) : used ? (
              "Free render used"
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Drape it — one free render
              </>
            )}
          </button>
          <p className="copy-sm mt-3 text-muted-foreground">
            {used
              ? "Sign in to keep rendering, save looks and build your rail."
              : "No account, no card. One render per browser."}
          </p>
        </div>
      </div>

      <figure className="relative aspect-[3/4] w-full border border-border bg-secondary">
        {pending ? (
          <RestyleCanvas src={person} label="Draping" className="absolute inset-0" />
        ) : result ? (
          <>
            <img src={result} alt="Your try-on result" className="h-full w-full object-cover" />
            <a
              href={result}
              download="drapr-try-on.png"
              className="micro absolute bottom-3 right-3 inline-flex items-center gap-2 border border-foreground bg-background px-4 py-2 ink-fill"
            >
              <Download className="h-3.5 w-3.5" /> Save
            </a>
          </>
        ) : (
          <figcaption className="micro absolute inset-0 flex items-center justify-center px-6 text-center text-muted-foreground">
            Your result lands here
          </figcaption>
        )}
      </figure>
    </div>
  );
}
