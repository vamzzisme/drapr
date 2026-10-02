import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Sparkles, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import { SmartImage } from "@/components/atelier/smart-image";
import { Textarea } from "@/components/ui/textarea";
import { matchPieces } from "@/lib/match-garments";
import {
  optimistic,
  outfitRatingsQuery,
  tryOnJobsQuery,
  wardrobeQuery,
  type OutfitRatingsData,
} from "@/lib/queries";
import {
  addBodyShot,
  processTryOn,
  queueTryOn,
  rateMyOutfit,
  removeOutfitRating,
} from "@/lib/wardrobe.functions";

/** Upload a photo of today's outfit; get a score, the reasons, and fixes you can try on. */
export function RateOutfit() {
  const queryClient = useQueryClient();
  const wardrobe = useQuery(wardrobeQuery);
  const jobs = useQuery({
    ...tryOnJobsQuery,
    refetchInterval: (query) =>
      (query.state.data ?? []).some((job) => job.status === "queued" || job.status === "running")
        ? 4000
        : false,
  });
  const history = useQuery(outfitRatingsQuery);
  /** A past rating opened from the strip; a fresh rating replaces it. */
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  /** The rated photo saved as a body shot, so try-ons can run against it. */
  const [bodyPhotoId, setBodyPhotoId] = useState<string | null>(null);
  /** Try-on job per suggestion index. */
  const [renders, setRenders] = useState<Record<number, string>>({});

  const rating = useMutation({
    mutationFn: () => {
      if (!photo) throw new Error("Add a photo of your outfit first");
      return rateMyOutfit({ data: { imageDataUrl: photo, note } });
    },
    onMutate: () => {
      setBodyPhotoId(null);
      setRenders({});
      setOpenedId(null);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: outfitRatingsQuery.queryKey }),
    onError: (error: Error) => toast.error(error.message),
  });

  const dropRating = useMutation({
    mutationFn: (id: string) => removeOutfitRating({ data: { id } }),
    ...optimistic(queryClient, outfitRatingsQuery.queryKey, (old: OutfitRatingsData, id: string) =>
      old.filter((item) => item.id !== id),
    ),
  });

  const visualise = useMutation({
    mutationFn: async (vars: { index: number; garmentId: string }) => {
      if (!ratedPhoto) throw new Error("Add a photo of your outfit first");
      let photoId = bodyPhotoId;
      if (!photoId) {
        const imageDataUrl = ratedPhoto.startsWith("data:")
          ? ratedPhoto
          : await fetch(ratedPhoto)
              .then((response) => response.blob())
              .then(
                (blob) =>
                  new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result as string);
                    reader.onerror = () => reject(new Error("Couldn't read the rated photo"));
                    reader.readAsDataURL(blob);
                  }),
              );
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

  const opened = (history.data ?? []).find((item) => item.id === openedId) ?? null;
  const result = opened ?? rating.data;
  // Try-ons need the photo that was rated: the fresh upload, or the saved one's image.
  const ratedPhoto = opened ? opened.imageSrc : photo;
  const garments = wardrobe.data?.garments ?? [];
  // Only suggestions that name a wardrobe piece are matched; generic ones go to shopping.
  const named = (result?.improve ?? [])
    .map((item, index) => ({ index, label: item.wardrobePiece }))
    .filter((item): item is { index: number; label: string } => !!item.label);
  const matched = matchPieces(named.map((item) => item.label), garments);
  const garmentFor = new Map(named.map((item, i) => [item.index, matched[i]?.garment ?? null]));

  return (
    <div className="mt-14 border-t border-border pt-8">
      <h2 className="display text-display-sm">Rate my outfit</h2>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        Snap what you're wearing. You get a score, the reasons behind it, and fixes from your own
        rail that you can try on.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <ImageField
            value={photo}
            onChange={(value) => {
              setPhoto(value);
              rating.reset();
              setBodyPhotoId(null);
              setRenders({});
            }}
            label="Photo of your outfit"
          />
          <Textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional: where are you going? e.g. a friend's wedding, first day at work"
            maxLength={300}
            rows={2}
          />
          <button
            type="button"
            onClick={() => rating.mutate()}
            disabled={!photo || rating.isPending}
            className="micro inline-flex w-full items-center justify-center gap-2 bg-foreground px-6 py-3.5 text-background ink-fill ink-fill-invert disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            {rating.isPending ? "Looking you over…" : result ? "Rate again" : "Rate my outfit"}
          </button>
        </div>

        <div aria-live="polite">
          {result ? (
            <div className="space-y-8">
              <div>
                <p className="display text-display-lg leading-none">
                  {result.score}
                  <span className="text-display-sm text-muted-foreground">/10</span>
                </p>
                <p className="copy mt-3 text-base">{result.verdict}</p>
              </div>

              {result.suitsYou ? (
                <div>
                  <h3 className="micro text-muted-foreground">On you</h3>
                  <p className="copy-sm mt-3">{result.suitsYou}</p>
                </div>
              ) : null}

              {result.reasoning.length ? (
                <div>
                  <h3 className="micro text-muted-foreground">Why this score</h3>
                  <ul className="mt-3 space-y-2">
                    {result.reasoning.map((line) => (
                      <li key={line} className="copy-sm">{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {result.works.length ? (
                <div>
                  <h3 className="micro text-muted-foreground">What works</h3>
                  <ul className="mt-3 space-y-2">
                    {result.works.map((line) => (
                      <li key={line} className="copy-sm">✓ {line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {result.improve.length ? (
                <div>
                  <h3 className="micro text-muted-foreground">Make it better</h3>
                  <ul className="mt-3 divide-y divide-border border-y border-border">
                    {result.improve.map((item, index) => {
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
                              <SmartImage src={garment.imageSrc} alt={garment.name} />
                            </div>
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p className="copy-sm font-medium">{item.suggestion}</p>
                            <p className="copy-sm mt-1 text-muted-foreground">{item.why}</p>
                            {garment ? (
                              <button
                                type="button"
                                disabled={rendering}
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
                                Not on your rail - shop it
                              </a>
                            )}
                          </div>
                          {job?.resultSrc ? (
                            <Link to="/try-on" className="block h-28 w-20 shrink-0" aria-label="Open in the fitting room">
                              <SmartImage src={job.resultSrc} alt={`You with ${garment?.name ?? "the piece"}`} />
                            </Link>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex h-full min-h-48 items-center justify-center border border-dashed border-border bg-secondary/40 p-6 text-center">
              <p className="copy-sm text-muted-foreground">
                {rating.isPending
                  ? "Reading colours, fit and proportion…"
                  : "Your score and fixes appear here."}
              </p>
            </div>
          )}
        </div>
      </div>

      {history.data?.length ? (
        <div className="mt-10">
          <h3 className="micro text-muted-foreground">Past ratings</h3>
          <ul className="mt-3 flex gap-3 overflow-x-auto pb-2">
            {history.data.map((item) => (
              <li key={item.id} className="relative w-20 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setOpenedId(item.id);
                    setBodyPhotoId(null);
                    setRenders({});
                  }}
                  aria-pressed={openedId === item.id}
                  aria-label={`Open rating from ${new Date(item.createdAt).toLocaleDateString()}`}
                  className={`block w-full border-2 ${openedId === item.id ? "border-foreground" : "border-transparent"}`}
                >
                  <div className="aspect-[3/4]">
                    <SmartImage src={item.imageSrc} alt="" fallback="" />
                  </div>
                  <p className="micro mt-1 text-center">{item.score}/10</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (openedId === item.id) setOpenedId(null);
                    if (item.id) dropRating.mutate(item.id);
                  }}
                  aria-label="Delete this rating"
                  className="absolute right-1 top-1 rounded-full bg-background/80 p-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
