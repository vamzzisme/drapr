import { Crown } from "lucide-react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { TryOnJob } from "@/lib/wardrobe.server";

/** Two try-ons side by side, with the stylist's scores deciding. */
export function CompareLooks({
  looks,
  onClose,
  onOpenLook,
}: {
  looks: [TryOnJob, TryOnJob] | null;
  onClose: () => void;
  /** Tapping a look opens it full size. */
  onOpenLook: (id: string) => void;
}) {
  const [a, b] = looks ?? [];
  const winner =
    a?.noteScore != null && b?.noteScore != null && a.noteScore !== b.noteScore
      ? a.noteScore > b.noteScore
        ? a.id
        : b.id
      : null;

  return (
    <Dialog open={Boolean(looks)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] lg:max-w-3xl overflow-y-auto p-3 sm:p-5">
        <DialogTitle className="display text-display-xs px-1 pr-12">Compare looks</DialogTitle>
        <div className="grid grid-cols-2 gap-2.5">
          {[a, b].map((job) =>
            job ? (
              <div key={job.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenLook(job.id)}
                  aria-label="Open this look"
                  className="relative block aspect-[3/4] w-full overflow-hidden rounded-[1.25rem] bg-secondary"
                >
                  {job.resultSrc ? <img src={job.resultSrc} alt="" className="h-full w-full object-cover" /> : null}
                  {winner === job.id ? (
                    <span className="micro absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1.5 text-background">
                      <Crown className="h-3 w-3" /> Stylist's pick
                    </span>
                  ) : null}
                </button>
                <p className="ui-label mt-2 truncate px-1 font-semibold">
                  {job.pieces.map((piece) => piece.name).join(" + ") || job.garmentName || "Try-on"}
                </p>
                <p className="copy-sm px-1 text-muted-foreground">
                  {job.noteScore != null ? `★ ${job.noteScore}/10` : "Not rated yet"}
                  {job.noteOverall ? ` · ${job.noteOverall}` : ""}
                </p>
              </div>
            ) : null,
          )}
        </div>
        <p className="copy-sm rounded-2xl bg-secondary px-4 py-3">
          {winner
            ? `The stylist leans to the ${winner === a?.id ? "left" : "right"} look.`
            : a?.noteScore != null && a.noteScore === b?.noteScore
              ? "A tie. Go with how it feels."
              : "Rate both looks on the Try on page to get the stylist's pick."}
        </p>
      </DialogContent>
    </Dialog>
  );
}
