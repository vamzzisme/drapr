import { Link } from "@tanstack/react-router";
import { Shuffle, Sparkles } from "lucide-react";
import { useState } from "react";

import { SmartImage } from "@/components/atelier/smart-image";
import { rollFit } from "@/lib/studio-feed";
import type { Garment } from "@/lib/wardrobe.server";

/** Home's "Spin a fit": a random outfit from your own wardrobe, one tap to drape it. */
export function ShuffleFit({ garments }: { garments: Garment[] }) {
  const day = Math.floor(Date.now() / 86_400_000);
  const [roll, setRoll] = useState(0);
  const fit = rollFit(garments, day * 97 + roll);
  if (fit.length < 2) return null;

  return (
    <section className="mt-5 rounded-[1.75rem] bg-card p-2 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
      <div className="flex items-center justify-between gap-3 px-2 pb-2.5 pt-1.5">
        <div>
          <h2 className="ui-label text-base font-semibold">Spin a fit</h2>
          <p className="copy-sm text-muted-foreground">A random outfit from your wardrobe.</p>
        </div>
        <button
          type="button"
          onClick={() => setRoll((value) => value + 1)}
          aria-label="Shuffle"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary transition-transform hover:bg-sand active:rotate-180 active:scale-90"
        >
          <Shuffle className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {fit.map((garment, index) => (
          <div
            key={`${roll}-${garment.id}`}
            className="aspect-[3/4] overflow-hidden rounded-[1.25rem] bg-secondary animate-in fade-in zoom-in-95 duration-500"
            style={{ animationDelay: `${index * 90}ms`, animationFillMode: "both" }}
          >
            <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
          </div>
        ))}
      </div>
      <Link
        to="/try-on"
        search={{ pieces: fit.map((garment) => garment.id).join(",") }}
        className="micro mt-2 flex items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-background transition-transform active:scale-[0.98]"
      >
        <Sparkles className="h-4 w-4" /> Drape this fit
      </Link>
    </section>
  );
}
