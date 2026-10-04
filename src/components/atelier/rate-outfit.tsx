import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { ZoomImage } from "@/components/atelier/zoom-image";
import { matchPieces } from "@/lib/match-garments";
import { isPendingId, tryOnJobsQuery, wardrobeQuery } from "@/lib/queries";
import type { ChatRating } from "@/lib/stylist-chat.server";
import { addBodyShot, processTryOn, queueTryOn } from "@/lib/wardrobe.functions";

/** Reads a stored photo back as a data URL - body shots are uploaded that way. */
async function asDataUrl(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const blob = await fetch(src).then((response) => response.blob());
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Couldn't read the rated photo"));
    reader.readAsDataURL(blob);
  });
}

/**
 * A "Rate my outfit" result as it appears in the stylist chat: the score, how
 * it suits the client, why, and fixes - wardrobe pieces can be draped onto the
 * rated photo with "Visualise on me".
 */
export function RatingCard({ rating }: { rating: ChatRating }) {
  const queryClient = useQueryClient();
  const wardrobe = useQuery(wardrobeQuery);
  const jobs = useQuery({
    ...tryOnJobsQuery,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => job.status === "queued" || job.status === "running")
        ? 4000
        : false,
  });
  /** The rated photo saved as a body shot, so try-ons can run against it. */
  const [bodyPhotoId, setBodyPhotoId] = useState<string | null>(null);
  /** Try-on job per suggestion index. */
  const [renders, setRenders] = useState<Record<number, string>>({});

  const visualise = useMutation({
    mutationFn: async (vars: { index: number; garmentId: string }) => {
      if (!rating.imageSrc) throw new Error("The rated photo is no longer available");
      let photoId = bodyPhotoId;
      if (!photoId) {
        const imageDataUrl = await asDataUrl(rating.imageSrc);
        photoId = (await addBodyShot({ data: { imageDataUrl, label: "Rate my outfit" } })).id;
        setBodyPhotoId(photoId);
        void queryClient.invalidateQueries({ queryKey: ["wardrobe"] });
      }
      const job = await queueTryOn({ data: { bodyPhotoId: photoId, garmentIds: [vars.garmentId] } });
      setRenders((prev) => ({ ...prev, [vars.index]: job.id }));
      void queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });
      return processTryOn({ data: { jobId: job.id } });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["tryon-jobs"] });
      if (result.status === "failed") toast.error(result.error ?? "The try-on failed");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  // Only suggestions that name a wardrobe piece are matched; generic ones go to shopping.
  const garments = (wardrobe.data?.garments ?? []).filter((garment) => !isPendingId(garment.id));
  const named = rating.improve
    .map((item, index) => ({ index, label: item.wardrobePiece }))
    .filter((item): item is { index: number; label: string } => !!item.label);
  const matched = matchPieces(
    named.map((item) => item.label),
    garments,
  );
  const garmentFor = new Map(named.map((item, i) => [item.index, matched[i]?.garment ?? null]));

  return (
    <div className="space-y-6 border border-border p-5">
      <div>
        <p className="micro text-muted-foreground">Outfit rating</p>
        <p className="display mt-2 text-display-lg leading-none">
          {rating.score}
          <span className="text-display-sm text-muted-foreground">/10</span>
        </p>
        <p className="copy mt-3 text-base">{rating.verdict}</p>
      </div>

      {rating.colours ? (
        <div>
          <h3 className="micro text-muted-foreground">Colour check</h3>
          <dl className="mt-2 space-y-2">
            {rating.colours.together ? (
              <div>
                <dt className="micro">Top with bottom</dt>
                <dd className="copy-sm mt-1">{rating.colours.together}</dd>
              </div>
            ) : null}
            {rating.colours.nearFace ? (
              <div>
                <dt className="micro">Near your face</dt>
                <dd className="copy-sm mt-1">{rating.colours.nearFace}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      {rating.suitsYou ? (
        <div>
          <h3 className="micro text-muted-foreground">On you</h3>
          <p className="copy-sm mt-2">{rating.suitsYou}</p>
        </div>
      ) : null}

      {rating.reasoning.length ? (
        <div>
          <h3 className="micro text-muted-foreground">Why this score</h3>
          <ul className="mt-2 space-y-1.5">
            {rating.reasoning.map((line) => (
              <li key={line} className="copy-sm">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rating.works.length ? (
        <div>
          <h3 className="micro text-muted-foreground">What works</h3>
          <ul className="mt-2 space-y-1.5">
            {rating.works.map((line) => (
              <li key={line} className="copy-sm">
                ✓ {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rating.improve.length ? (
        <div>
          <h3 className="micro text-muted-foreground">Make it better</h3>
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {rating.improve.map((item, index) => {
              const garment = garmentFor.get(index) ?? null;
              const job = (jobs.data ?? []).find((j) => j.id === renders[index]);
              const rendering =
                (visualise.isPending && visualise.variables?.index === index) ||
                job?.status === "queued" ||
                job?.status === "running";
              return (
                <li key={item.suggestion} className="flex gap-4 py-4">
                  {garment ? (
                    <div className="h-20 w-16 shrink-0">
                      <ZoomImage
                        src={garment.thumbSrc}
                        fullSrc={garment.imageSrc}
                        alt={garment.name}
                        className="h-full w-full"
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="copy-sm font-medium">{item.suggestion}</p>
                    <p className="copy-sm mt-1 text-muted-foreground">{item.why}</p>
                    {garment ? (
                      <button
                        type="button"
                        disabled={rendering || !rating.imageSrc}
                        onClick={() => visualise.mutate({ index, garmentId: garment.id })}
                        className="micro mt-3 border border-foreground px-4 py-2 ink-fill disabled:opacity-40"
                      >
                        {rendering ? "Draping…" : job?.resultSrc ? "Try again" : "Visualise on me"}
                      </button>
                    ) : (
                      <a
                        href={`https://www.google.com/search?tbm=shop&q=${encodeURIComponent(item.suggestion)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="micro mt-3 inline-block underline underline-offset-4"
                      >
                        Not in your wardrobe? Shop it
                      </a>
                    )}
                  </div>
                  {job?.resultSrc ? (
                    <ZoomImage
                      src={job.resultThumb}
                      fullSrc={job.resultSrc}
                      alt={`You with ${garment?.name ?? "the piece"}`}
                      className="h-28 w-20 shrink-0"
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {garmentFor.size && [...garmentFor.values()].some(Boolean) ? (
            <p className="micro mt-3 text-muted-foreground">
              Visualise on me saves this photo to your body shots. Delete it there when you're done;
              deleting this chat doesn't remove it.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
