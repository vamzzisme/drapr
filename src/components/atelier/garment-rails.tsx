import { useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { SmartImage } from "@/components/atelier/smart-image";

/**
 * The Try on piece picker: one row of layer tabs (Top, Bottom, Outer,
 * Accessories, plus Dress) over a single swipeable row of that layer's pieces. A tab shows
 * the piece picked for it, so the whole outfit reads at a glance.
 */
export type RailGarment = { id: string; name: string; thumbSrc: string | null; category: string };

export type PickerLayer = {
  key: string;
  title: string;
  hint?: string;
  empty: string;
  garments: RailGarment[];
  isSelected: (id: string) => boolean;
  onPick: (id: string) => void;
  /** Why this layer can't be picked right now (a dress blocks top and bottom); null when it can. */
  blockedBy?: string | null;
};

export function LayerPicker({ layers }: { layers: PickerLayer[] }) {
  const [activeKey, setActiveKey] = useState(layers[0]?.key);
  const layer = layers.find((item) => item.key === activeKey) ?? layers[0];
  const panelRef = useRef<HTMLDivElement | null>(null);
  const firstPicked = layer?.garments.find((garment) => layer.isSelected(garment.id))?.id;
  // Open each row on its picked piece instead of the start, so changing it needs no hunting.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const picked = panel?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!panel || !picked) return;
    const box = picked.getBoundingClientRect();
    const view = panel.getBoundingClientRect();
    // Already in view (it was just tapped): leave the row where it is.
    if (box.left >= view.left && box.right <= view.right) return;
    panel.scrollLeft += box.left - view.left - parseFloat(getComputedStyle(panel).paddingLeft || "0");
  }, [layer?.key, firstPicked]);
  if (!layer) return null;

  return (
    <div>
      <div role="tablist" aria-label="Layers" data-tour="layers" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {layers.map((item) => {
          const picked = item.garments.filter((garment) => item.isSelected(garment.id));
          const active = item.key === layer.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveKey(item.key)}
              className={`ui-label inline-flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 transition-colors ${
                active ? "bg-foreground text-background" : "bg-card text-foreground ring-1 ring-border/70"
              } ${item.blockedBy && !active ? "opacity-45" : ""}`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center overflow-hidden rounded-full ${
                  active ? "bg-background/15" : "bg-secondary"
                }`}
              >
                {picked[0]?.thumbSrc ? (
                  <img src={picked[0].thumbSrc} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[10px] font-semibold">{item.garments.length}</span>
                )}
              </span>
              {item.title}
              {picked.length > 1 ? <span className="text-[11px] opacity-70">×{picked.length}</span> : null}
            </button>
          );
        })}
      </div>

      {layer.blockedBy ? (
        <p className="copy-sm mt-3 rounded-2xl bg-sand/60 px-4 py-2.5 text-sand-foreground">{layer.blockedBy}</p>
      ) : layer.hint ? (
        <p className="copy-sm mt-3 text-muted-foreground">{layer.hint}</p>
      ) : null}

      {layer.garments.length === 0 ? (
        <p className="copy-sm mt-4 rounded-2xl bg-card px-4 py-6 text-center text-muted-foreground">{layer.empty}</p>
      ) : (
        <div
          ref={panelRef}
          role="tabpanel"
          aria-label={layer.title}
          className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-2.5 [scrollbar-width:none] sm:mx-0 sm:px-0"
        >
          {layer.garments.map((garment) => {
            const selected = layer.isSelected(garment.id);
            return (
              <button
                key={garment.id}
                type="button"
                onClick={() => layer.onPick(garment.id)}
                aria-pressed={selected}
                disabled={Boolean(layer.blockedBy)}
                className="w-[7.25rem] shrink-0 snap-start text-left transition-opacity disabled:cursor-not-allowed disabled:opacity-40 sm:w-36"
              >
                <span
                  className={`relative block aspect-[3/4] overflow-hidden rounded-2xl bg-card transition-all duration-300 ${
                    selected
                      ? "scale-[0.97] ring-2 ring-foreground ring-offset-2 ring-offset-background"
                      : "ring-1 ring-border/70"
                  }`}
                >
                  <SmartImage src={garment.thumbSrc} alt={garment.name} fallback={garment.name} />
                  <span
                    className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-background transition-all duration-300 ${
                      selected ? "scale-100 opacity-100" : "scale-50 opacity-0"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                </span>
                <span className="copy-sm mt-1.5 block truncate px-0.5">{garment.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
